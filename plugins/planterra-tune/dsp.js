/**
 * planterra-tune - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getPlanterraTuneProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = 6.283185307179586;

  // Analysis ring (mono detector), pitch-shifter delay rings and formant centre frequencies.
  const AN_SIZE = 4096;
  const AN_MASK = AN_SIZE - 1;
  const DL_SIZE = 16384;
  const DL_MASK = DL_SIZE - 1;
  const FRAME_W = 480;
  const MAX_TAU = 1024;
  const FORMANT_BASE = [500, 1300, 2500, 3500];
  const FORMANT_GAIN = [1, 0.8, 0.6, 0.45];
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  const MINOR = [0, 2, 3, 5, 7, 8, 10];
  const PENTA = [0, 2, 4, 7, 9];

  class PocketProdPlanterraTuneProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
      this._anW = 0;
      this._lastDetect = -128;
    }

    _generateWamParameterInfo() {
      return {
        key: new WamParameterInfo('key', { type: 'choice', label: 'Key', defaultValue: 0, minValue: 0, maxValue: 11, choices: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] }),
        scale: new WamParameterInfo('scale', { type: 'choice', label: 'Scale', defaultValue: 2, minValue: 0, maxValue: 3, choices: ['Chromatic', 'Major', 'Minor', 'Pentatonic'] }),
        retune: new WamParameterInfo('retune', { type: 'float', label: 'Retune Speed', defaultValue: 0, minValue: 0, maxValue: 100, units: 'ms' }),
        flexTune: new WamParameterInfo('flexTune', { type: 'float', label: 'Flex-Tune', defaultValue: 0.3, minValue: 0, maxValue: 1, units: '' }),
        vibrato: new WamParameterInfo('vibrato', { type: 'float', label: 'Natural Vibrato', defaultValue: 0.25, minValue: 0, maxValue: 1, units: '' }),
        throat: new WamParameterInfo('throat', { type: 'float', label: 'Throat Length', defaultValue: 0, minValue: -6, maxValue: 6, units: 'st' }),
        tracking: new WamParameterInfo('tracking', { type: 'choice', label: 'Tracking', defaultValue: 0, minValue: 0, maxValue: 1, choices: ['Classic', 'Modern'] }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      this._an = new Float32Array(AN_SIZE);
      this._anW = 0;
      this._lastDetect = -128;
      this._frame = new Float32Array(FRAME_W + MAX_TAU);
      this._diff = new Float32Array(MAX_TAU + 2);
      this._cmnd = new Float32Array(MAX_TAU + 2);

      this._detMidi = 0;
      this._targetMidi = 0;
      this._conf = 0;
      this._active = false;
      this._smoothMidi = 60;
      this._hasPitch = false;
      this._hold = 0;

      this._ratio = 1;
      this._targetRatio = 1;
      this._winMin = Math.max(96, Math.round(sr * 0.004));
      this._winMax = Math.min(4096, Math.max(this._winMin + 64, Math.round(sr * 0.0427)));
      this._win = Math.min(this._winMax, Math.max(this._winMin, 1024));
      this._winTarget = this._win;
      this._dryBlend = 1;
      this._dryTarget = 1;
      this._phase = 0;
      this._dlL = new Float32Array(DL_SIZE);
      this._dlR = new Float32Array(DL_SIZE);
      this._dlW = 0;

      // Four formant resonator states per channel (TPT state-variable filters).
      this._fIc1L = new Float32Array(4);
      this._fIc2L = new Float32Array(4);
      this._fIc1R = new Float32Array(4);
      this._fIc2R = new Float32Array(4);

      this._blocks = 0;
    }

    _quantize(midi, key, scale) {
      const mode = ((Math.round(scale) % 4) + 4) % 4;
      const k = ((Math.round(key) % 12) + 12) % 12;
      if (mode === 0) return Math.round(midi);
      const steps = mode === 1 ? MAJOR : mode === 2 ? MINOR : PENTA;
      const oct = Math.floor((midi - k) / 12);
      let best = midi;
      let bestDist = Infinity;
      for (let o = oct - 1; o <= oct + 1; o++) {
        for (let s = 0; s < steps.length; s++) {
          const cand = k + steps[s] + o * 12;
          const d = Math.abs(cand - midi);
          if (d < bestDist - 1e-9) {
            bestDist = d;
            best = cand;
          }
        }
      }
      return Math.round(best);
    }

    _detect(sr) {
      const tauMin = Math.max(8, Math.floor(sr / 1100));
      const tauMax = Math.min(MAX_TAU - 2, Math.max(tauMin + 12, Math.floor(sr / 65)));
      const total = FRAME_W + tauMax;
      const base = this._anW - total;
      const frame = this._frame;
      const an = this._an;
      for (let j = 0; j < total; j++) frame[j] = an[(base + j) & AN_MASK];

      let sumSq = 0;
      for (let j = 0; j < FRAME_W; j++) {
        const x = frame[j];
        sumSq += x * x;
      }
      const rms = Math.sqrt(sumSq / FRAME_W);
      if (rms < 0.004) {
        this._conf = 0;
        this._active = false;
        return;
      }

      // YIN difference function.
      const diff = this._diff;
      diff[0] = 0;
      for (let tau = 1; tau <= tauMax; tau++) {
        let sum = 0;
        for (let j = 0; j < FRAME_W; j++) {
          const d = frame[j] - frame[j + tau];
          sum += d * d;
        }
        diff[tau] = sum;
      }

      // Cumulative mean normalized difference.
      const cmnd = this._cmnd;
      cmnd[0] = 1;
      let running = 0;
      for (let tau = 1; tau <= tauMax; tau++) {
        running += diff[tau];
        cmnd[tau] = running > 1e-12 ? (diff[tau] * tau) / running : 1;
      }

      // First local minimum below the absolute threshold.
      let bestTau = -1;
      for (let tau = tauMin; tau < tauMax; tau++) {
        if (cmnd[tau] < 0.2 && cmnd[tau] <= cmnd[tau - 1] && cmnd[tau] <= cmnd[tau + 1]) {
          bestTau = tau;
          break;
        }
      }
      if (bestTau < 0) {
        let minVal = 1;
        for (let tau = tauMin; tau < tauMax; tau++) {
          if (cmnd[tau] < minVal) {
            minVal = cmnd[tau];
            bestTau = tau;
          }
        }
      }
      if (bestTau < 1) {
        this._conf = 0;
        this._active = false;
        return;
      }

      // Parabolic interpolation around the minimum.
      const prev = cmnd[bestTau - 1];
      const cur = cmnd[bestTau];
      const next = cmnd[bestTau + 1];
      const denom = prev - 2 * cur + next;
      let shift = 0;
      if (Math.abs(denom) > 1e-9) shift = (0.5 * (prev - next)) / denom;
      shift = Math.max(-0.5, Math.min(0.5, shift));
      const tau = bestTau + shift;
      const conf = Math.max(0, Math.min(1, 1 - cur));
      const freq = sr / Math.max(1e-6, tau);
      if (!Number.isFinite(freq) || freq < 45 || freq > 1500) {
        this._conf = 0;
        this._active = false;
        return;
      }
      const midi = 69 + 12 * Math.log2(freq / 440);
      if (!Number.isFinite(midi) || midi < 28 || midi > 100) {
        this._conf = 0;
        this._active = false;
        return;
      }
      this._conf = conf;
      this._detMidi = midi;
      this._active = conf > 0.2;
      if (this._active) {
        if (!this._hasPitch) {
          this._smoothMidi = midi;
          this._hasPitch = true;
        } else {
          this._smoothMidi += (midi - this._smoothMidi) * 0.3;
        }
      }
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const key = Math.round(at('key'));
      const scale = Math.round(at('scale'));
      const retuneMs = at('retune');
      const flexTune = Math.max(0, Math.min(1, at('flexTune')));
      const vibrato = Math.max(0, Math.min(1, at('vibrato')));
      const throat = Math.max(-6, Math.min(6, at('throat')));
      const modern = at('tracking') >= 0.5;
      const hasInput = Boolean(input && input.length > 0);
      const inChannels = hasInput ? input.length : 0;
      const outChannels = Math.min(2, output.length);

      // Fast tracking: analyze about every 128 samples with the freshest samples.
      if (this._anW - this._lastDetect >= 128) {
        this._lastDetect = this._anW;
        this._detect(sr);
        if (this._active) {
          this._hold = 0;
          const targetMidi = this._quantize(this._smoothMidi, key, scale);
          const smoothHz = 440 * Math.pow(2, (this._smoothMidi - 69) / 12);
          const detHz = 440 * Math.pow(2, (this._detMidi - 69) / 12);
          const targetHz = 440 * Math.pow(2, (targetMidi - 69) / 12);
          const strength = 1 - flexTune * 0.8;
          let tr = Math.pow(targetHz / smoothHz, strength) * Math.pow(detHz / smoothHz, vibrato);
          if (!Number.isFinite(tr)) tr = 1;
          this._targetRatio = Math.max(0.25, Math.min(4, tr));
          this._targetMidi = targetMidi;
          const period = sr / Math.max(45, smoothHz);
          this._winTarget = Math.max(this._winMin, Math.min(this._winMax, Math.round(period * 2)));
          this._dryTarget = 0;
        } else {
          this._hold++;
          if (this._hold > 16) {
            this._targetRatio = 1;
            this._dryTarget = 1;
            if (this._hold > 80) this._hasPitch = false;
          }
        }
      }

      const retune = Math.max(0, retuneMs);
      let ratioCoef = retune < 0.5 ? 1 : 1 - Math.exp(-1 / ((retune / 1000) * 0.35 * sr));
      if (modern && this._active) ratioCoef *= 0.35 + 0.65 * this._conf;
      const dryCoef = 1 - Math.exp(-1 / (0.004 * sr));

      // Throat length: parallel formant resonators scaled around the base vowel centres.
      const formantOn = Math.abs(throat) > 0.05;
      const formantMix = formantOn ? 0.5 + Math.min(0.22, Math.abs(throat) / 50) : 0;
      let fc = null;
      if (formantOn) {
        const fShift = Math.pow(2, throat / 12);
        fc = new Array(12);
        for (let b = 0; b < 4; b++) {
          const f = Math.min(sr * 0.42, FORMANT_BASE[b] * fShift);
          const g = Math.tan((Math.PI * f) / sr);
          const k = 0.32;
          const a1 = 1 / (1 + g * (g + k));
          fc[b * 3] = a1;
          fc[b * 3 + 1] = g * a1;
          fc[b * 3 + 2] = g * g * a1;
        }
      }

      const an = this._an;
      const dlL = this._dlL;
      const dlR = this._dlR;
      const ic1L = this._fIc1L;
      const ic2L = this._fIc2L;
      const ic1R = this._fIc1R;
      const ic2R = this._fIc2R;

      let w = this._dlW;
      let anW = this._anW;
      let phase = this._phase;
      let ratio = this._ratio;
      let win = this._win;
      let dryBlend = this._dryBlend;
      const targetRatio = this._targetRatio;
      const winTarget = this._winTarget;
      const dryTarget = this._dryTarget;

      for (let n = startSample; n < endSample; n++) {
        const xL = hasInput ? input[0][n] : 0;
        const xR = hasInput && inChannels > 1 ? input[1][n] : xL;

        an[anW & AN_MASK] = (xL + xR) * 0.5;
        anW++;
        dlL[w & DL_MASK] = xL;
        dlR[w & DL_MASK] = xR;

        ratio += (targetRatio - ratio) * ratioCoef;
        win += (winTarget - win) * 0.0006;
        dryBlend += (dryTarget - dryBlend) * dryCoef;

        // Dual-tap overlap-add shifter. Window is ~2 pitch periods so the two taps stay phase-locked.
        phase += (1 - ratio) / win;
        if (phase >= 1) phase -= Math.floor(phase);
        else if (phase < 0) phase += 1 + Math.floor(-phase);
        const phiA = phase;
        let phiB = phase + 0.5;
        if (phiB >= 1) phiB -= 1;
        const dA = phiA * win;
        const dB = phiB * win;
        const gA = 0.5 - 0.5 * Math.cos(TAU * phiA);
        const gB = 1 - gA;

        let iA = Math.floor(w - dA);
        let fA = w - dA - iA;
        let iB = Math.floor(w - dB);
        let fB = w - dB - iB;

        const la0 = dlL[iA & DL_MASK];
        const la1 = dlL[(iA + 1) & DL_MASK];
        const ra0 = dlR[iA & DL_MASK];
        const ra1 = dlR[(iA + 1) & DL_MASK];
        const lb0 = dlL[iB & DL_MASK];
        const lb1 = dlL[(iB + 1) & DL_MASK];
        const rb0 = dlR[iB & DL_MASK];
        const rb1 = dlR[(iB + 1) & DL_MASK];

        let shiftL = gA * (la0 + (la1 - la0) * fA) + gB * (lb0 + (lb1 - lb0) * fB);
        let shiftR = gA * (ra0 + (ra1 - ra0) * fA) + gB * (rb0 + (rb1 - rb0) * fB);

        let wetL = shiftL;
        let wetR = shiftR;
        if (fc) {
          let sumL = 0;
          let sumR = 0;
          for (let b = 0; b < 4; b++) {
            const a1 = fc[b * 3];
            const a2 = fc[b * 3 + 1];
            const a3 = fc[b * 3 + 2];
            const gain = FORMANT_GAIN[b] * 0.32;

            let v3 = shiftL - ic2L[b];
            let v1 = a1 * ic1L[b] + a2 * v3;
            let v2 = ic2L[b] + a2 * ic1L[b] + a3 * v3;
            ic1L[b] = 2 * v1 - ic1L[b];
            ic2L[b] = 2 * v2 - ic2L[b];
            sumL += v1 * gain;

            v3 = shiftR - ic2R[b];
            v1 = a1 * ic1R[b] + a2 * v3;
            v2 = ic2R[b] + a2 * ic1R[b] + a3 * v3;
            ic1R[b] = 2 * v1 - ic1R[b];
            ic2R[b] = 2 * v2 - ic2R[b];
            sumR += v1 * gain;
          }
          wetL = shiftL * (1 - formantMix) + (shiftL * 0.4 + sumL * 1.15) * formantMix;
          wetR = shiftR * (1 - formantMix) + (shiftR * 0.4 + sumR * 1.15) * formantMix;
        }

        let outL = wetL * (1 - dryBlend) + xL * dryBlend;
        let outR = wetR * (1 - dryBlend) + xR * dryBlend;
        // Guard against stray non-finite values and soft-limit the output.
        if (!Number.isFinite(outL)) outL = 0;
        if (!Number.isFinite(outR)) outR = 0;
        outL = Math.max(-1.2, Math.min(1.2, outL));
        outR = Math.max(-1.2, Math.min(1.2, outR));
        if (outChannels > 0) output[0][n] = outL;
        if (outChannels > 1) output[1][n] = outR;

        w++;
      }

      this._anW = anW;
      this._dlW = w;
      this._phase = phase;
      this._ratio = ratio;
      this._win = win;
      this._dryBlend = dryBlend;

      this._blocks++;
      if (this._blocks >= 8) {
        this._blocks = 0;
        try {
          this.port.postMessage({
            __ppMeter: {
              midi: this._detMidi,
              targetMidi: this._targetMidi,
              conf: this._conf,
              corr: this._ratio,
              active: this._active ? 1 : 0,
            },
          });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdPlanterraTuneProcessor) {
    ModuleScope.PocketProdPlanterraTuneProcessor = PocketProdPlanterraTuneProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdPlanterraTuneProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdPlanterraTuneProcessor;
};

