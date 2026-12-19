/**
 * knock-clipper - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getKnockClipperProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const dbToAmp = (db) => Math.pow(10, db / 20);

  const clipSample = (x, T, C, knee) => {
    const ax = x < 0 ? -x : x;
    if (ax <= T) return x;
    const H = Math.max(1e-4, C - T);
    const u = (ax - T) / H;
    const scale = 3.2 - knee * 2.4;
    const shaped = T + H * (Math.tanh(u * scale) / Math.tanh(scale));
    const y = shaped > C ? C : shaped;
    return x < 0 ? -y : y;
  };

  class PocketProdKnockClipperProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        threshold: new WamParameterInfo('threshold', { type: 'float', label: 'Threshold', defaultValue: -6, minValue: -24, maxValue: 0, units: 'dB' }),
        knee: new WamParameterInfo('knee', { type: 'float', label: 'Softness / Knee', defaultValue: 0.45, minValue: 0, maxValue: 1, units: '' }),
        drive: new WamParameterInfo('drive', { type: 'float', label: 'Input Drive', defaultValue: 6, minValue: 0, maxValue: 24, exponent: 0.5, units: 'dB' }),
        ceiling: new WamParameterInfo('ceiling', { type: 'float', label: 'Ceiling', defaultValue: 0, minValue: -12, maxValue: 0, units: 'dB' }),
      };
    }

    _initialize() {
      super._initialize();
      this._prevL = 0;
      this._prevR = 0;
      this._meter = { level: 0 };
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const threshold = clampNum(at('threshold'), -24, 0);
      const knee = clampNum(at('knee'), 0, 1);
      const driveDb = clampNum(at('drive'), 0, 24);
      const ceilingDb = clampNum(at('ceiling'), -12, 0);
      const T = dbToAmp(threshold);
      const C = Math.max(T * 1.02, dbToAmp(ceilingDb));
      const pre = dbToAmp(driveDb);
      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const dryLeft = hasInput ? input[0] : null;
      const dryRight = hasInput && inCh > 1 ? input[1] : dryLeft;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      let prevL = this._prevL;
      let prevR = this._prevR;
      let levelPeak = 0;

      for (let n = startSample; n < endSample; n++) {
        const rawL = dryLeft ? dryLeft[n] : 0;
        const rawR = dryRight ? dryRight[n] : rawL;
        const dryL = Number.isFinite(rawL) ? rawL : 0;
        const dryR = Number.isFinite(rawR) ? rawR : 0;
        const inPeak = Math.max(Math.abs(dryL), Math.abs(dryR));
        if (inPeak > levelPeak) levelPeak = inPeak;

        // 2x oversampled waveshaping: linear interpolation, 2 shaper passes, average decimation.
        const dL = dryL * pre;
        const dR = dryR * pre;
        const mL = clipSample(0.5 * (prevL + dL), T, C, knee);
        const cL = clipSample(dL, T, C, knee);
        const mR = clipSample(0.5 * (prevR + dR), T, C, knee);
        const cR = clipSample(dR, T, C, knee);
        prevL = dL;
        prevR = dR;
        const yL = 0.5 * (mL + cL);
        const yR = 0.5 * (mR + cR);
        outL[n] = Number.isFinite(yL) ? yL : 0;
        if (outR) outR[n] = Number.isFinite(yR) ? yR : 0;
      }

      this._prevL = prevL;
      this._prevR = prevR;
      this._meter.level = this._meter.level * 0.72 + Math.min(1, levelPeak) * 0.28;
      this._blocks++;
      if (this._blocks >= 5) {
        this._blocks = 0;
        try {
          this.port.postMessage({ __ppMeter: { level: this._meter.level } });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdKnockClipperProcessor) {
    ModuleScope.PocketProdKnockClipperProcessor = PocketProdKnockClipperProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdKnockClipperProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdKnockClipperProcessor;
};

