/**
 * eq4 - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getEq4Processor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;

  const bandIds = ['low', 'lm', 'hm', 'high'];

  class PocketProdEq4Processor extends WamProcessor {
    constructor(options) {
      super(options);
      this._z = [];
    }

    _generateWamParameterInfo() {
      return {
        hpFreq: new WamParameterInfo('hpFreq', { type: 'float', label: 'HP Freq', defaultValue: 30, minValue: 20, maxValue: 1000, exponent: 0.4, units: 'Hz' }),
        lowFreq: new WamParameterInfo('lowFreq', { type: 'float', label: 'Low Freq', defaultValue: 90, minValue: 30, maxValue: 500, exponent: 0.4, units: 'Hz' }),
        lowGain: new WamParameterInfo('lowGain', { type: 'float', label: 'Low Gain', defaultValue: 0, minValue: -18, maxValue: 18, units: 'dB' }),
        lowQ: new WamParameterInfo('lowQ', { type: 'float', label: 'Low Q', defaultValue: 0.9, minValue: 0.2, maxValue: 8, units: '' }),
        lmFreq: new WamParameterInfo('lmFreq', { type: 'float', label: 'Low-Mid Freq', defaultValue: 400, minValue: 150, maxValue: 2500, exponent: 0.4, units: 'Hz' }),
        lmGain: new WamParameterInfo('lmGain', { type: 'float', label: 'Low-Mid Gain', defaultValue: 0, minValue: -18, maxValue: 18, units: 'dB' }),
        lmQ: new WamParameterInfo('lmQ', { type: 'float', label: 'Low-Mid Q', defaultValue: 1.2, minValue: 0.2, maxValue: 8, units: '' }),
        hmFreq: new WamParameterInfo('hmFreq', { type: 'float', label: 'High-Mid Freq', defaultValue: 2200, minValue: 800, maxValue: 8000, exponent: 0.4, units: 'Hz' }),
        hmGain: new WamParameterInfo('hmGain', { type: 'float', label: 'High-Mid Gain', defaultValue: 0, minValue: -18, maxValue: 18, units: 'dB' }),
        hmQ: new WamParameterInfo('hmQ', { type: 'float', label: 'High-Mid Q', defaultValue: 1.2, minValue: 0.2, maxValue: 8, units: '' }),
        highFreq: new WamParameterInfo('highFreq', { type: 'float', label: 'High Freq', defaultValue: 6500, minValue: 2000, maxValue: 18000, exponent: 0.4, units: 'Hz' }),
        highGain: new WamParameterInfo('highGain', { type: 'float', label: 'High Gain', defaultValue: 0, minValue: -18, maxValue: 18, units: 'dB' }),
        highQ: new WamParameterInfo('highQ', { type: 'float', label: 'High Q', defaultValue: 0.9, minValue: 0.2, maxValue: 8, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      // Five biquads (HP + 4 peaking bands) x 2 channels, direct form II transposed.
      this._z = [];
      for (let b = 0; b < 5; b++) this._z.push([0, 0, 0, 0]);
    }

    _coeffs(type, freq, gainDb, q, sr) {
      const f = Math.min(sr * 0.45, Math.max(10, freq));
      const w0 = (2 * Math.PI * f) / sr;
      const cos = Math.cos(w0);
      const sin = Math.sin(w0);
      const safeQ = Math.max(0.1, q);
      const alpha = sin / (2 * safeQ);
      let b0;
      let b1;
      let b2;
      let a0 = 1 + alpha;
      let a1 = -2 * cos;
      let a2 = 1 - alpha;
      if (type === 'hp') {
        b0 = (1 + cos) / 2;
        b1 = -(1 + cos);
        b2 = b0;
      } else {
        const A = Math.pow(10, gainDb / 40);
        b0 = 1 + alpha * A;
        b1 = -2 * cos;
        b2 = 1 - alpha * A;
        a0 = 1 + alpha / A;
      }
      return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = worklet.sampleRate;
      const p = this._parameterInterpolators;
      const at = (arr) => arr.values[startSample];
      const coefs = [
        this._coeffs('hp', at(p.hpFreq), 0, 0.707, sr),
        this._coeffs('peak', at(p.lowFreq), at(p.lowGain), at(p.lowQ), sr),
        this._coeffs('peak', at(p.lmFreq), at(p.lmGain), at(p.lmQ), sr),
        this._coeffs('peak', at(p.hmFreq), at(p.hmGain), at(p.hmQ), sr),
        this._coeffs('peak', at(p.highFreq), at(p.highGain), at(p.highQ), sr),
      ];
      const hasInput = Boolean(input && input.length > 0);
      const channels = Math.min(2, output.length);
      for (let c = 0; c < channels; c++) {
        const out = output[c];
        const src = hasInput ? input[Math.min(c, input.length - 1)] : null;
        const zBase = c * 2;
        for (let n = startSample; n < endSample; n++) {
          let x = src ? src[n] : 0;
          for (let b = 0; b < 5; b++) {
            const coef = coefs[b];
            const z = this._z[b];
            const y = coef[0] * x + z[zBase];
            z[zBase] = coef[1] * x - coef[3] * y + z[zBase + 1];
            z[zBase + 1] = coef[2] * x - coef[4] * y;
            x = y;
          }
          out[n] = x;
        }
      }
    }
  }

  if (!ModuleScope.PocketProdEq4Processor) {
    ModuleScope.PocketProdEq4Processor = PocketProdEq4Processor;
    try {
      worklet.registerProcessor(moduleId, PocketProdEq4Processor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdEq4Processor;
};

