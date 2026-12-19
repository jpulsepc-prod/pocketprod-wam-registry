/**
 * moon-tune - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getMoonTuneProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = 6.283185307179586;

  const SCALE_SETS = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], // Chromatic
    [0, 2, 4, 5, 7, 9, 11], // Major
    [0, 2, 3, 5, 7, 8, 10], // Minor
    [0, 2, 4, 7, 9], // Pentatonic
  ];
  const FORMANT_CENTERS = [550, 1450, 2650, 3600];
  const FORMANT_QS = [4.5, 5.5, 5.5, 6];
  const FORMANT_GAINS = [0.55, 0.5, 0.38, 0.26];

  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

  class PocketProdMoonTuneProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        root: new WamParameterInfo('root', {
          type: 'choice',
          label: 'Root',
          defaultValue: 0,
          minValue: 0,
          maxValue: 11,
          choices: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
        }),
        scale: new WamParameterInfo('scale', {
          type: 'choice',
          label: 'Scale',
          defaultValue: 2,
          minValue: 0,
          maxValue: 4,
          choices: ['Chromatic', 'Major', 'Minor', 'Pentatonic'],
        }),
        retune: new WamParameterInfo('retune', { type: 'float', label: 'Retune Speed', defaultValue: 18, minValue: 0, maxValue: 100, units: 'ms' }),
        stabilizer: new WamParameterInfo('stabilizer', { type: 'float', label: 'Note Stabilizer', defaultValue: 0.55, minValue: 0, maxValue: 1, units: '' }),
        humanize: new WamParameterInfo('humanize', { type: 'float', label: 'Humanize', defaultValue: 0.12, minValue: 0, maxValue: 1, units: '' }),
        formant: new WamParameterInfo('formant', { type: 'float', label: 'Formant Shift', defaultValue: 0, minValue: -6, maxValue: 6, units: 'st' }),
        doubler: new WamParameterInfo('doubler', { type: 'float', label: 'Doubler / Spread', defaultValue: 0.25, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;

      // Decimated analysis ring buffer (sr / 2), 2048 samples (~93 ms at 24 kHz).
      this._abuf = new Float32Array(2048);
      this._aW = 0;
      this._decSum = 0;
      this._decCount = 0;
      this._sinceAnalyze = 0;
      this._yinW = 512;
      this._tauMin = Math.max(2, Math.floor((sr * 0.5) / 1100));
      this._tauMax = Math.min(this._abuf.length - this._yinW - 2, Math.floor((sr * 0.5) / 55));
      this._yin = new Float32Array(this._tauMax + 2);
      this._work = new Float32Array(this._yinW + this._tauMax + 4);

      // Main delay ring for the phase-locked pitch shifter.
      const ringSize = 1 << Math.ceil(Math.log2(Math.max(4096, sr * 0.5)));
      this._buf = new Float32Array(ringSize);
      this._mask = ringSize - 1;
      this._w = 0;
      this._phase = 0;
      this._ratio = 1;
      this._targetRatio = 1;
      this._lastTargetRatio = 1;
      this._hold = 0;
      this._win = Math.min(Math.round(sr * 0.024), Math.round(sr * 0.03));
      this._winTarget = this._win;

      this._detMidi = -1;
      this._meterMidi = -1;
      this._meterTarget = -1;
      this._conf = 0;

      // Doubler delay line + LFOs.
      const dSize = 1 << Math.ceil(Math.log2(Math.max(2048, sr * 0.06)));
      this._dbuf = new Float32Array(dSize);
      this._dmask = dSize - 1;
      this._dw = 0;
      this._lfo1 = 0;
      this._lfo2 = 0;

      // Humanize drift LFOs.
      this._hLfo1 = 0.13;
      this._hLfo2 = 0.57;

      // Formant resonator bank.
      this._fB0 = new Float32Array(4);
      this._fA1 = new Float32Array(4);
      this._fA2 = new Float32Array(4);
      this._fS0 = new Float32Array(4);
      this._fS1 = new Float32Array(4);

      this._blocks = 0;
    }

    _snap(midi, root, scaleIdx) {
      const ints = SCALE_SETS[scaleIdx] || SCALE_SETS[0];
      const shifted = midi - root;
      const oct = Math.floor(shifted / 12);
      const rel = shifted - oct * 12;
      let best = 0;
      let bestDist = 1e9;
      for (let o = -1; o <= 1; o++) {
        for (let k = 0; k < ints.length; k++) {
          const cand = ints[k] + o * 12;
          const d = Math.abs(cand - rel);
          if (d < bestDist) {
            bestDist = d;
            best = cand;
          }
        }
      }
      return root + oct * 12 + best;
    }

    _analyze(root, scaleIdx, stabilizer, sr) {
      const W = this._yinW;
      const tauMin = this._tauMin;
      const tauMax = this._tauMax;
      const total = W + tauMax + 1;
      const work = this._work;
      const abuf = this._abuf;
      const len = abuf.length;
      const startRaw = this._aW - total;
      let s = ((startRaw % len) + len) % len;
      for (let i = 0; i < total; i++) {
        work[i] = abuf[s];
        s++;
        if (s >= len) s = 0;
      }

      // RMS over the newest analysis window.
      let rms = 0;
      for (let i = tauMax; i < tauMax + W; i += 2) {
        const x = work[i];
        rms += x * x;
      }
      rms = Math.sqrt(rms / (W * 0.5));

      if (rms < 0.003) {
        if (this._hold > 0) {
          this._hold -= 192;
          this._targetRatio = this._lastTargetRatio;
          this._conf *= 0.85;
        } else {
          this._targetRatio = 1;
          this._detMidi = -1;
          this._meterMidi = -1;
          this._meterTarget = -1;
          this._conf = 0;
        }
        return;
      }

      // YIN difference function and cumulative mean normalized difference.
      const yin = this._yin;
      yin[0] = 1;
      let running = 0;
      for (let tau = 1; tau <= tauMax; tau++) {
        let sum = 0;
        for (let j = 0; j < W; j++) {
          const diff = work[j] - work[j + tau];
          sum += diff * diff;
        }
        running += sum;
        yin[tau] = running > 1e-12 ? (sum * tau) / running : 1;
      }

      let bestTau = -1;
      for (let tau = tauMin; tau < tauMax; tau++) {
        if (yin[tau] < 0.15 && yin[tau] <= yin[tau - 1] && yin[tau] <= yin[tau + 1]) {
          bestTau = tau;
          break;
        }
      }
      if (bestTau < 0) {
        let bestVal = 1e9;
        for (let tau = tauMin; tau < tauMax; tau++) {
          if (yin[tau] < bestVal) {
            bestVal = yin[tau];
            bestTau = tau;
          }
        }
      }
      if (bestTau < 0) return;

      let tauF = bestTau;
      if (bestTau > 1 && bestTau < tauMax) {
        const s0 = yin[bestTau - 1];
        const s1 = yin[bestTau];
        const s2 = yin[bestTau + 1];
        const denom = s0 - 2 * s1 + s2;
        if (Math.abs(denom) > 1e-9) {
          const shift = (0.5 * (s0 - s2)) / denom;
          if (shift > -1 && shift < 1) tauF = bestTau + shift;
        }
      }
      const conf = clampNum(1 - yin[bestTau], 0, 1);
      const freq = (sr * 0.5) / tauF;
      const valid = conf > 0.5 && freq > 45 && freq < 1300;

      if (valid) {
        const midi = 69 + 12 * Math.log2(freq / 440);
        const snapped = this._snap(midi, root, scaleIdx);
        const targetHz = 440 * Math.pow(2, (snapped - 69) / 12);
        let ratio = targetHz / freq;
        ratio = clampNum(ratio, 0.5, 2);
        const strength = clampNum((conf - 0.35) / 0.35, 0, 1);
        const eff = 1 + (ratio - 1) * strength;
        this._targetRatio = eff;
        this._lastTargetRatio = eff;
        this._hold = stabilizer * 0.22 * sr;
        this._detMidi = snapped;
        this._meterMidi = midi;
        this._meterTarget = snapped;
        this._conf = conf;
        const period = sr / Math.max(40, freq);
        this._winTarget = clampNum(Math.round(period * 2.1), Math.round(sr * 0.004), Math.round(sr * 0.045));
      } else if (this._hold > 0) {
        this._hold -= 192;
        this._targetRatio = this._lastTargetRatio;
        this._conf *= 0.85;
      } else {
        this._targetRatio = 1;
        this._detMidi = -1;
        this._meterMidi = -1;
        this._meterTarget = -1;
        this._conf = 0;
      }
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = this._sr || worklet.sampleRate;
      const p = this._parameterInterpolators;
      const v = (id) => p[id].values[startSample];
      const root = clampNum(Math.round(v('root')), 0, 11);
      const scaleIdx = clampNum(Math.round(v('scale')), 0, 3);
      const retuneMs = clampNum(v('retune'), 0, 100);
      const stabilizer = clampNum(v('stabilizer'), 0, 1);
      const humanize = clampNum(v('humanize'), 0, 1);
      const formant = clampNum(v('formant'), -6, 6);
      const doubler = clampNum(v('doubler'), 0, 1);
      const hasInput = Boolean(input && input.length > 0);
      const inChannels = hasInput ? input.length : 0;
      const outChannels = Math.min(2, output.length);
      const blockLen = endSample - startSample;

      const smoothCoef = retuneMs <= 0.25 ? 1 : 1 - Math.exp(-1 / (retuneMs * 0.001 * sr));
      const win = this._win;

      // Humanize: slow drift of a few cents, evaluated per block.
      this._hLfo1 += (0.37 * blockLen) / sr;
      if (this._hLfo1 >= 1) this._hLfo1 -= 1;
      this._hLfo2 += (0.61 * blockLen) / sr;
      if (this._hLfo2 >= 1) this._hLfo2 -= 1;
      const driftCents = humanize * 6 * (0.6 * Math.sin(TAU * this._hLfo1) + 0.4 * Math.sin(TAU * this._hLfo2));
      const driftFactor = Math.pow(2, driftCents / 1200);

      // Formant resonator coefficients.
      const fActive = Math.abs(formant) > 0.05;
      const fAmt = Math.min(1, Math.abs(formant) / 6);
      if (fActive) {
        const fScale = Math.pow(2, formant / 12);
        const maxF = sr * 0.42;
        for (let k = 0; k < 4; k++) {
          const f = clampNum(FORMANT_CENTERS[k] * fScale, 90, maxF);
          const theta = (TAU * f) / sr;
          const R = Math.exp((-Math.PI * (f / FORMANT_QS[k])) / sr);
          const norm = Math.sqrt(Math.max(1e-6, 1 - 2 * R * Math.cos(2 * theta) + R * R));
          this._fA1[k] = 2 * R * Math.cos(theta);
          this._fA2[k] = -R * R;
          this._fB0[k] = FORMANT_GAINS[k] * (1 - R) * norm;
        }
      }

      // Doubler delay modulation endpoints for this block (linear interpolation in the loop).
      let d1Start = (0.011 + 0.00045 * Math.sin(TAU * this._lfo1)) * sr;
      let d2Start = (0.019 + 0.0005 * Math.sin(TAU * this._lfo2)) * sr;
      this._lfo1 += (0.31 * blockLen) / sr;
      if (this._lfo1 >= 1) this._lfo1 -= 1;
      this._lfo2 += (0.47 * blockLen) / sr;
      if (this._lfo2 >= 1) this._lfo2 -= 1;
      const d1End = (0.011 + 0.00045 * Math.sin(TAU * this._lfo1)) * sr;
      const d2End = (0.019 + 0.0005 * Math.sin(TAU * this._lfo2)) * sr;
      const d1Step = (d1End - d1Start) / Math.max(1, blockLen);
      const d2Step = (d2End - d2Start) / Math.max(1, blockLen);

      const buf = this._buf;
      const mask = this._mask;
      const dbuf = this._dbuf;
      const dmask = this._dmask;
      const abuf = this._abuf;
      let winCur = win;

      for (let n = startSample; n < endSample; n++) {
        const xL = hasInput ? input[0][n] : 0;
        const xR = hasInput && inChannels > 1 ? input[1][n] : xL;
        const monoIn = (xL + xR) * 0.5;

        // Decimate x2 into the analysis ring buffer (averaged pairs).
        this._decSum += monoIn;
        this._decCount++;
        if (this._decCount >= 2) {
          abuf[this._aW] = this._decSum * 0.5;
          this._decSum = 0;
          this._decCount = 0;
          this._aW = (this._aW + 1) & 2047;
          this._sinceAnalyze++;
          if (this._sinceAnalyze >= 96) {
            this._sinceAnalyze = 0;
            this._analyze(root, scaleIdx, stabilizer, sr);
            this._win += (this._winTarget - this._win) * 0.02;
            winCur = this._win;
          }
        }

        // Glide correction ratio toward the target (retune speed).
        this._ratio += (this._targetRatio - this._ratio) * smoothCoef;
        const ratioUse = this._ratio * driftFactor;

        // Write input then read two phase-locked taps half a window apart.
        buf[this._w] = monoIn;
        this._phase += (1 - ratioUse) / winCur;
        if (this._phase >= 1) this._phase -= 1;
        else if (this._phase < 0) this._phase += 1;
        const dA = this._phase * winCur;
        let phB = this._phase + 0.5;
        if (phB >= 1) phB -= 1;
        const dB = phB * winCur;

        const idxA = this._w - dA;
        const iA = Math.floor(idxA);
        const fA = idxA - iA;
        const sA = buf[iA & mask] * (1 - fA) + buf[(iA + 1) & mask] * fA;

        const idxB = this._w - dB;
        const iB = Math.floor(idxB);
        const fB = idxB - iB;
        const sB = buf[iB & mask] * (1 - fB) + buf[(iB + 1) & mask] * fB;

        const gA = 0.5 - 0.5 * Math.cos(TAU * this._phase);
        let wet = sA * gA + sB * (1 - gA);
        this._w = (this._w + 1) & mask;

        // Approximate formant colour stage (parallel resonators scaled by formant semitones).
        if (fActive) {
          let sum = 0;
          for (let k = 0; k < 4; k++) {
            const y = this._fB0[k] * wet + this._fA1[k] * this._fS0[k] + this._fA2[k] * this._fS1[k];
            this._fS1[k] = this._fS0[k];
            this._fS0[k] = y;
            sum += y;
          }
          wet += sum * 0.8 * fAmt;
        }

        // Stereo doubler: two modulated short delays with opposite pan.
        dbuf[this._dw] = wet;
        const idx1 = this._dw - d1Start;
        const j1 = Math.floor(idx1);
        const k1 = idx1 - j1;
        const d1 = dbuf[j1 & dmask] * (1 - k1) + dbuf[(j1 + 1) & dmask] * k1;
        const idx2 = this._dw - d2Start;
        const j2 = Math.floor(idx2);
        const k2 = idx2 - j2;
        const d2 = dbuf[j2 & dmask] * (1 - k2) + dbuf[(j2 + 1) & dmask] * k2;
        this._dw = (this._dw + 1) & dmask;
        d1Start += d1Step;
        d2Start += d2Step;

        const db = doubler;
        let outL = wet * (1 - 0.22 * db) + (d1 * 0.9 + d2 * 0.35) * db * 0.75;
        let outR = wet * (1 - 0.22 * db) + (d1 * 0.35 + d2 * 0.9) * db * 0.75;
        if (!Number.isFinite(outL)) outL = 0;
        if (!Number.isFinite(outR)) outR = 0;
        outL = outL > 1.4 ? 1.4 : outL < -1.4 ? -1.4 : outL;
        outR = outR > 1.4 ? 1.4 : outR < -1.4 ? -1.4 : outR;
        if (outChannels > 0) output[0][n] = outL;
        if (outChannels > 1) output[1][n] = outR;
      }

      this._blocks++;
      if (this._blocks >= 6) {
        this._blocks = 0;
        try {
          this.port.postMessage({
            __ppMeter: {
              midi: this._meterMidi,
              targetMidi: this._meterTarget,
              conf: this._conf,
              corr: this._ratio,
            },
          });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdMoonTuneProcessor) {
    ModuleScope.PocketProdMoonTuneProcessor = PocketProdMoonTuneProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdMoonTuneProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdMoonTuneProcessor;
};

