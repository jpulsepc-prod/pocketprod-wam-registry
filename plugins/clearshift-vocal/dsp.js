/**
 * clearshift-vocal - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getClearShiftProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = 6.283185307179586;

  class PocketProdClearShiftProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        semitones: new WamParameterInfo('semitones', { type: 'float', label: 'Semitones', defaultValue: 0, minValue: -12, maxValue: 12, discreteStep: 1, units: 'st' }),
        cents: new WamParameterInfo('cents', { type: 'float', label: 'Fine Cents', defaultValue: 0, minValue: -100, maxValue: 100, units: 'ct' }),
        formant: new WamParameterInfo('formant', { type: 'float', label: 'Formant Shift', defaultValue: 0, minValue: -6, maxValue: 6, units: 'st' }),
        formantLock: new WamParameterInfo('formantLock', { type: 'boolean', label: 'Formant Lock', defaultValue: 1, minValue: 0, maxValue: 1, discreteStep: 1 }),
        smoothness: new WamParameterInfo('smoothness', { type: 'float', label: 'Grain Smoothness', defaultValue: 0.5, minValue: 0, maxValue: 1 }),
        mix: new WamParameterInfo('mix', { type: 'float', label: 'Dry / Wet', defaultValue: 1, minValue: 0, maxValue: 1 }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      let cap = 64;
      while (cap < sr * 0.125 + 64) cap <<= 1;
      this._cap = cap;
      this._mask = cap - 1;
      // One grain delay ring + shifter phase + formant SVF states per channel.
      this._ring = [new Float32Array(cap), new Float32Array(cap)];
      this._write = [0, 0];
      this._phi = [0, 0.5];
      this._lpState = [0, 0];
      this._svf = [
        new Float32Array(12),
        new Float32Array(12),
      ];
      this._meter = { ratio: 1, semis: 0, active: 0, lat: 20 };
      this._env = 0;
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = worklet.sampleRate || 48000;
      const cap = this._cap;
      const mask = this._mask;
      const p = this._parameterInterpolators;
      const v = (id) => p[id].values[startSample];
      const semitones = Math.round(v('semitones'));
      const cents = Math.max(-100, Math.min(100, v('cents')));
      const formant = Math.max(-6, Math.min(6, v('formant')));
      const formantLock = v('formantLock') >= 0.5;
      const smoothness = Math.max(0, Math.min(1, v('smoothness')));
      const mix = Math.max(0, Math.min(1, v('mix')));

      const totalSemis = semitones + cents / 100;
      const ratio = Math.pow(2, totalSemis / 12);
      const hasInput = Boolean(input && input.length > 0);
      const outChannels = Math.min(2, output.length);

      // Grain window: ~20 ms tight/glassy to ~90 ms smooth/choral (scaled by sample rate).
      const windowSamples = Math.max(64, Math.min(cap - 8, sr * (0.020 + smoothness * 0.070)));
      const dPhi = (1 - ratio) / windowSamples;

      // Formant-colour stage: three resonant bandpass formants (F1/F2/F3).
      // This is a compact formant-colour network, not a full LPC vocoder. With Formant Lock on,
      // the centers stay anchored near natural vocal frequencies; off, they follow the shift.
      const formantScale = Math.pow(2, (formant + (formantLock ? 0 : totalSemis)) / 12);
      const baseFreqs = [620, 1350, 2650];
      const weights = [0.62, 0.34, 0.2];
      const q = [3.2, 4.0, 4.6];
      const svfA1 = [0, 0, 0];
      const svfA2 = [0, 0, 0];
      const svfA3 = [0, 0, 0];
      const svfK = [0, 0, 0];
      for (let b = 0; b < 3; b++) {
        const freq = Math.max(60, Math.min(sr * 0.42, baseFreqs[b] * formantScale));
        const g = Math.tan((Math.PI * freq) / sr);
        const k = 1 / q[b];
        const a1 = 1 / (1 + g * (g + k));
        svfK[b] = k;
        svfA1[b] = a1;
        svfA2[b] = g * a1;
        svfA3[b] = g * g * a1;
      }
      const colourMix = formantLock || Math.abs(formant) > 0.01 ? 0.42 : 0.22;
      const colourGain = 1.7;
      // De-harsher: gentle one-pole low-pass on the wet path when shifting upward.
      const deHarshMix = ratio > 1.0001 ? Math.min(0.55, (ratio - 1) * 0.7) : 0;
      const lpCutoff = ratio > 1.0001
        ? Math.max(1200, Math.min(sr * 0.43, 9000 / Math.pow(ratio, 0.85)))
        : sr * 0.43;
      const lpCoef = 1 - Math.exp((-TAU * lpCutoff) / sr);

      let peak = 0;
      for (let c = 0; c < outChannels; c++) {
        const out = output[c];
        const src = hasInput ? input[Math.min(c, input.length - 1)] : null;
        const ring = this._ring[c];
        const svf = this._svf[c];
        let write = this._write[c];
        let phi = this._phi[c];
        let lp = this._lpState[c];
        let sumSq = 0;
        for (let n = startSample; n < endSample; n++) {
          const dry = src ? src[n] : 0;
          if (!Number.isFinite(dry)) {
            out[n] = 0;
            continue;
          }
          ring[write] = dry;

          // Tap A: delay phi * W. Tap B: delay (phi + 0.5 mod 1) * W.
          phi += dPhi;
          phi -= Math.floor(phi);
          const phiB = phi >= 0.5 ? phi - 0.5 : phi + 0.5;
          const gA = 0.5 - 0.5 * Math.cos(TAU * phi);
          const gB = 1 - gA;

          let posA = write - phi * windowSamples;
          const posB = write - phiB * windowSamples;
          let i0 = Math.floor(posA);
          let frac = posA - i0;
          const sA = ring[i0 & mask] * (1 - frac) + ring[(i0 + 1) & mask] * frac;
          let j0 = Math.floor(posB);
          frac = posB - j0;
          const sB = ring[j0 & mask] * (1 - frac) + ring[(j0 + 1) & mask] * frac;
          const shifted = sA * gA + sB * gB;

          // De-harsher smoothing on the shifted signal.
          lp += (shifted - lp) * lpCoef;
          let wetSignal = shifted * (1 - deHarshMix) + lp * deHarshMix;

          // Formant-colour resonators.
          let coloured = 0;
          for (let b = 0; b < 3; b++) {
            const o = b * 4;
            const ic1 = svf[o];
            const ic2 = svf[o + 1];
            const v3 = shifted - ic2;
            const v1 = svfA1[b] * ic1 + svfA2[b] * v3;
            const v2 = ic2 + svfA2[b] * ic1 + svfA3[b] * v3;
            svf[o] = 2 * v1 - ic1;
            svf[o + 1] = 2 * v2 - ic2;
            coloured += v1 * svfK[b] * weights[b];
          }
          wetSignal = wetSignal * (1 - colourMix) + coloured * colourGain * colourMix;

          let y = dry * (1 - mix) + wetSignal * mix;
          if (!Number.isFinite(y)) y = 0;
          if (y > 1.6) y = 1.6;
          else if (y < -1.6) y = -1.6;
          out[n] = y;
          if (Math.abs(y) > peak) peak = Math.abs(y);
          sumSq += y * y;

          write = (write + 1) & mask;
        }
        this._write[c] = write;
        this._phi[c] = phi;
        this._lpState[c] = lp;
        if (c === 0) this._lastRms = Math.sqrt(sumSq / Math.max(1, endSample - startSample));
      }

      // Unused channel gets silence.
      if (outChannels < output.length) {
        const extra = output[outChannels];
        for (let n = startSample; n < endSample; n++) extra[n] = 0;
      }

      const rms = this._lastRms || 0;
      this._env += (rms > this._env ? 0.4 : 0.08) * (rms - this._env);
      this._meter.ratio = ratio;
      this._meter.semis = totalSemis;
      this._meter.active = peak > 0.0008 || this._env > 0.0008 ? 1 : 0;
      this._meter.lat = (windowSamples / sr) * 1000;

      this._blocks++;
      if (this._blocks >= 8) {
        this._blocks = 0;
        try {
          this.port.postMessage({
            __ppMeter: {
              ratio: this._meter.ratio,
              semis: this._meter.semis,
              active: this._meter.active,
              lat: this._meter.lat,
            },
          });
        } catch (err) {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdClearShiftProcessor) {
    ModuleScope.PocketProdClearShiftProcessor = PocketProdClearShiftProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdClearShiftProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdClearShiftProcessor;
};

