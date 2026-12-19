/**
 * crush-comp - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getCrushCompProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;

  class PocketProdCrushCompProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        splitLow: new WamParameterInfo('splitLow', { type: 'float', label: 'Low Split', defaultValue: 180, minValue: 80, maxValue: 800, exponent: 0.4, units: 'Hz' }),
        splitHigh: new WamParameterInfo('splitHigh', { type: 'float', label: 'High Split', defaultValue: 2800, minValue: 1000, maxValue: 9000, exponent: 0.4, units: 'Hz' }),
        upward: new WamParameterInfo('upward', { type: 'float', label: 'Upward', defaultValue: 0.5, minValue: 0, maxValue: 1, units: '' }),
        downward: new WamParameterInfo('downward', { type: 'float', label: 'Downward', defaultValue: 0.6, minValue: 0, maxValue: 1, units: '' }),
        threshold: new WamParameterInfo('threshold', { type: 'float', label: 'Threshold', defaultValue: -24, minValue: -54, maxValue: 0, units: 'dB' }),
        inputGain: new WamParameterInfo('inputGain', { type: 'float', label: 'Input Gain', defaultValue: 1, minValue: 0.25, maxValue: 4, exponent: 0.5, units: 'x' }),
        outputGain: new WamParameterInfo('outputGain', { type: 'float', label: 'Output Gain', defaultValue: 1, minValue: 0, maxValue: 4, exponent: 0.5, units: 'x' }),
        mix: new WamParameterInfo('mix', { type: 'float', label: 'Mix', defaultValue: 1, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      // Crossover low-pass / high-pass states per channel (2-pole state variable, Q=0.707).
      this._lp = [0, 0, 0, 0, 0, 0, 0, 0];
      this._hp = [0, 0, 0, 0, 0, 0, 0, 0];
      this._env = [0, 0, 0, 0, 0, 0];
      this._gain = [1, 1, 1, 1, 1, 1];
      this._meter = { low: 0, mid: 0, high: 0 };
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = worklet.sampleRate;
      const p = this._parameterInterpolators;
      const v = (id) => p[id].values[startSample];
      const splitLow = Math.min(sr * 0.4, Math.max(40, v('splitLow')));
      const splitHigh = Math.max(splitLow * 1.5, Math.min(sr * 0.42, v('splitHigh')));
      const upward = v('upward');
      const downward = v('downward');
      const threshold = v('threshold');
      const inputGain = v('inputGain');
      const outputGain = v('outputGain');
      const mix = v('mix');
      const hasInput = Boolean(input && input.length > 0);
      const channels = Math.min(2, output.length);

      // Crossover coefficients: simple 2nd-order Butterworth state-variable filters.
      const gLow = Math.tan((Math.PI * splitLow) / sr);
      const k = 1.4142;
      const a1L = 1 / (1 + gLow * (gLow + k));
      const a2L = gLow * a1L;
      const a3L = gLow * a2L;
      const gHigh = Math.tan((Math.PI * splitHigh) / sr);
      const a1H = 1 / (1 + gHigh * (gHigh + k));
      const a2H = gHigh * a1H;
      const a3H = gHigh * a2H;
      const atk = 1 - Math.exp(-1 / (0.004 * sr));
      const rel = 1 - Math.exp(-1 / (0.08 * sr));
      const gainAtk = 1 - Math.exp(-1 / (0.012 * sr));
      const gainRel = 1 - Math.exp(-1 / (0.12 * sr));
      const ratioDown = 1 + downward * 11;
      const slope = 1 - 1 / ratioDown;
      const upSlope = upward * 0.7;

      for (let c = 0; c < channels; c++) {
        const out = output[c];
        const src = hasInput ? input[Math.min(c, input.length - 1)] : null;
        let lp1 = this._lp[c * 2];
        let lp2 = this._lp[c * 2 + 1];
        let hp1 = this._hp[c * 2];
        let hp2 = this._hp[c * 2 + 1];
        let envL = this._env[c * 3];
        let envM = this._env[c * 3 + 1];
        let envH = this._env[c * 3 + 2];
        let gL = this._gain[c * 3];
        let gM = this._gain[c * 3 + 1];
        let gH = this._gain[c * 3 + 2];
        for (let n = startSample; n < endSample; n++) {
          const dry = (src ? src[n] : 0) * inputGain;

          // Low band: low-pass.
          let v3 = dry - lp2;
          let v1 = a1L * lp1 + a2L * v3;
          let v2 = lp2 + a2L * lp1 + a3L * v3;
          lp1 = 2 * v1 - lp1;
          lp2 = 2 * v2 - lp2;
          const low = v2;

          // High band: high-pass.
          v3 = dry - hp2;
          v1 = a1H * hp1 + a2H * v3;
          v2 = hp2 + a2H * hp1 + a3H * v3;
          hp1 = 2 * v1 - hp1;
          hp2 = 2 * v2 - hp2;
          const high = dry - k * v1 - v2;
          const mid = dry - low - high;

          // Envelope followers per band.
          envL += (Math.abs(low) > envL ? atk : rel) * (Math.abs(low) - envL);
          envM += (Math.abs(mid) > envM ? atk : rel) * (Math.abs(mid) - envM);
          envH += (Math.abs(high) > envH ? atk : rel) * (Math.abs(high) - envH);

          const targetDb = (env) => {
            if (env < 1e-7) return 0;
            const envDb = 20 * Math.log10(env);
            if (envDb > threshold) return -(envDb - threshold) * slope;
            if (downward > 0 || upward > 0) {
              // OTT-style upward compression lifts quiet detail below the threshold.
              const clamped = Math.max(threshold - 36, envDb);
              return (threshold - clamped) * upSlope;
            }
            return 0;
          };
          const tL = Math.max(-36, Math.min(18, targetDb(envL)));
          const tM = Math.max(-36, Math.min(18, targetDb(envM)));
          const tH = Math.max(-36, Math.min(18, targetDb(envH)));
          const cL = tL < gL ? gainAtk : gainRel;
          const cM = tM < gM ? gainAtk : gainRel;
          const cH = tH < gH ? gainAtk : gainRel;
          gL += (tL - gL) * cL;
          gM += (tM - gM) * cM;
          gH += (tH - gH) * cH;
          const linL = Math.pow(10, gL / 20);
          const linM = Math.pow(10, gM / 20);
          const linH = Math.pow(10, gH / 20);
          const wet = (low * linL + mid * linM + high * linH) * outputGain;
          out[n] = dry / inputGain * (1 - mix) + wet * mix;
        }
        this._lp[c * 2] = lp1;
        this._lp[c * 2 + 1] = lp2;
        this._hp[c * 2] = hp1;
        this._hp[c * 2 + 1] = hp2;
        this._env[c * 3] = envL;
        this._env[c * 3 + 1] = envM;
        this._env[c * 3 + 2] = envH;
        this._gain[c * 3] = gL;
        this._gain[c * 3 + 1] = gM;
        this._gain[c * 3 + 2] = gH;
        if (c === 0) {
          this._meter.low += (gL - this._meter.low) * 0.25;
          this._meter.mid += (gM - this._meter.mid) * 0.25;
          this._meter.high += (gH - this._meter.high) * 0.25;
        }
      }

      this._blocks++;
      if (this._blocks >= 8) {
        this._blocks = 0;
        try {
          this.port.postMessage({
            __ppMeter: {
              low: this._meter.low,
              mid: this._meter.mid,
              high: this._meter.high,
            },
          });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdCrushCompProcessor) {
    ModuleScope.PocketProdCrushCompProcessor = PocketProdCrushCompProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdCrushCompProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdCrushCompProcessor;
};

