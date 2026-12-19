/**
 * 808-diablo - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const get808DiabloProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const PI = Math.PI;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const softLimit = (x) => {
    if (x > 1) return 1 + Math.tanh(x - 1) * 0.15;
    if (x < -1) return -1 - Math.tanh(-x - 1) * 0.15;
    return x;
  };

  class PocketProd808DiabloProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        punch: new WamParameterInfo('punch', { type: 'float', label: 'Punch (Attack)', defaultValue: 5, minValue: -6, maxValue: 15, units: 'dB' }),
        sustain: new WamParameterInfo('sustain', { type: 'float', label: 'Sustain (Body)', defaultValue: 2, minValue: -12, maxValue: 12, units: 'dB' }),
        clipMode: new WamParameterInfo('clipMode', { type: 'choice', label: '808 Clipper', defaultValue: 0, minValue: 0, maxValue: 1, choices: ['Soft', 'Hard'] }),
        sub: new WamParameterInfo('sub', { type: 'float', label: 'Sub Boost', defaultValue: 0.25, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      this._envFast = 0;
      this._envSlow = 0;
      this._prevL = 0;
      this._prevR = 0;
      this._subLpL = 0;
      this._subLpR = 0;
      this._meter = { fast: 0, slow: 0, transient: 0 };
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = this._sr || worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const punch = clampNum(at('punch'), -6, 15);
      const sustain = clampNum(at('sustain'), -12, 12);
      const hard = Math.round(at('clipMode')) >= 1;
      const sub = clampNum(at('sub'), 0, 1);
      const atkFast = 1 - Math.exp(-1 / (0.0005 * sr));
      const relFast = 1 - Math.exp(-1 / (0.026 * sr));
      const atkSlow = 1 - Math.exp(-1 / (0.007 * sr));
      const relSlow = 1 - Math.exp(-1 / (0.14 * sr));
      const subCoef = 1 - Math.exp((-2 * PI * 95) / sr);
      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const dryLeft = hasInput ? input[0] : null;
      const dryRight = hasInput && inCh > 1 ? input[1] : dryLeft;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      let envFast = this._envFast;
      let envSlow = this._envSlow;
      let prevL = this._prevL;
      let prevR = this._prevR;
      let subLpL = this._subLpL;
      let subLpR = this._subLpR;
      let lastTransient = 0;
      let x = 0;
      const drive = 1.9;

      for (let n = startSample; n < endSample; n++) {
        const rawL = dryLeft ? dryLeft[n] : 0;
        const rawR = dryRight ? dryRight[n] : rawL;
        const dryL = Number.isFinite(rawL) ? rawL : 0;
        const dryR = Number.isFinite(rawR) ? rawR : 0;
        const peak = Math.max(Math.abs(dryL), Math.abs(dryR));
        envFast += (peak - envFast) * (peak > envFast ? atkFast : relFast);
        envSlow += (peak - envSlow) * (peak > envSlow ? atkSlow : relSlow);
        const transient = clampNum((envFast - envSlow) / (envFast + 0.05), 0, 1);
        const body = clampNum(envSlow / (envSlow + 0.1), 0, 1);
        lastTransient = transient;
        const gain = Math.pow(10, (punch * transient + sustain * body) / 20);
        const drivenL = dryL * gain;
        const drivenR = dryR * gain;

        // 2x oversampled Soft / Hard 808 clipping.
        const midL = 0.5 * (prevL + drivenL);
        const midR = 0.5 * (prevR + drivenR);
        let mL, cL, mR, cR;
        if (hard) {
          x = midL * drive; mL = x > 1 ? 1 : x < -1 ? -1 : x;
          x = drivenL * drive; cL = x > 1 ? 1 : x < -1 ? -1 : x;
          x = midR * drive; mR = x > 1 ? 1 : x < -1 ? -1 : x;
          x = drivenR * drive; cR = x > 1 ? 1 : x < -1 ? -1 : x;
        } else {
          mL = Math.tanh(midL * drive);
          cL = Math.tanh(drivenL * drive);
          mR = Math.tanh(midR * drive);
          cR = Math.tanh(drivenR * drive);
        }
        prevL = drivenL;
        prevR = drivenR;
        const clippedL = 0.5 * (mL + cL);
        const clippedR = 0.5 * (mR + cR);

        subLpL += subCoef * (clippedL - subLpL);
        subLpR += subCoef * (clippedR - subLpR);
        const yL = softLimit(clippedL + sub * 0.95 * subLpL);
        const yR = softLimit(clippedR + sub * 0.95 * subLpR);
        outL[n] = Number.isFinite(yL) ? yL : 0;
        if (outR) outR[n] = Number.isFinite(yR) ? yR : 0;
      }

      this._envFast = envFast;
      this._envSlow = envSlow;
      this._prevL = prevL;
      this._prevR = prevR;
      this._subLpL = subLpL;
      this._subLpR = subLpR;
      this._meter.fast = envFast;
      this._meter.slow = envSlow;
      this._meter.transient = lastTransient;
      this._blocks++;
      if (this._blocks >= 5) {
        this._blocks = 0;
        try {
          this.port.postMessage({ __ppMeter: { fast: envFast, slow: envSlow, transient: lastTransient } });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProd808DiabloProcessor) {
    ModuleScope.PocketProd808DiabloProcessor = PocketProd808DiabloProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProd808DiabloProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProd808DiabloProcessor;
};

