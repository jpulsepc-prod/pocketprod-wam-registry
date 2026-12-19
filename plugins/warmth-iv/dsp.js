/**
 * warmth-iv - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getWarmthIvProcessor = (moduleId) => {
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

  class PocketProdWarmthIvProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        drive: new WamParameterInfo('drive', { type: 'float', label: 'Drive', defaultValue: 0.4, minValue: 0, maxValue: 1, units: '' }),
        asym: new WamParameterInfo('asym', { type: 'float', label: 'Asym Mix', defaultValue: 0.45, minValue: 0, maxValue: 1, units: '' }),
        response: new WamParameterInfo('response', { type: 'float', label: 'Response', defaultValue: 0.5, minValue: 0, maxValue: 1, units: '' }),
        trim: new WamParameterInfo('trim', { type: 'float', label: 'Output Trim', defaultValue: 0, minValue: -12, maxValue: 12, units: 'dB' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      this._prevL = 0;
      this._prevR = 0;
      this._biasLp = 0;
      this._dcL = 0;
      this._dcR = 0;
      this._meter = { level: 0 };
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = this._sr || worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const drive = clampNum(at('drive'), 0, 1);
      const asym = clampNum(at('asym'), 0, 1);
      const response = clampNum(at('response'), 0, 1);
      const trimDb = clampNum(at('trim'), -12, 12);
      const driveGain = 1 + drive * 14;
      const postGain = 0.95 / Math.pow(driveGain, 0.35);
      const trimGain = Math.pow(10, trimDb / 20);
      const biasCoef = 1 - Math.exp((-2 * PI * 260) / sr);
      const dcCoef = 1 - Math.exp((-2 * PI * 20) / sr);
      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const dryLeft = hasInput ? input[0] : null;
      const dryRight = hasInput && inCh > 1 ? input[1] : dryLeft;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      let prevL = this._prevL;
      let prevR = this._prevR;
      let biasLp = this._biasLp;
      let dcL = this._dcL;
      let dcR = this._dcR;
      let levelPeak = 0;

      for (let n = startSample; n < endSample; n++) {
        const rawL = dryLeft ? dryLeft[n] : 0;
        const rawR = dryRight ? dryRight[n] : rawL;
        const dryL = Number.isFinite(rawL) ? rawL : 0;
        const dryR = Number.isFinite(rawR) ? rawR : 0;
        const mid = 0.5 * (dryL + dryR);
        const pk = Math.max(Math.abs(dryL), Math.abs(dryR));
        if (pk > levelPeak) levelPeak = pk;

        // Frequency-dependent harmonic bias from the low-frequency envelope.
        biasLp += biasCoef * (mid - biasLp);
        const bias = clampNum(asym * 0.55 + response * 0.8 * Math.tanh(biasLp * 3), -0.95, 0.95);
        const tb = Math.tanh(bias);
        const shape = (x) => Math.tanh(x + bias) - tb;

        // 2x oversampled asymmetric saturation.
        const dL = dryL * driveGain;
        const dR = dryR * driveGain;
        const mL = shape(0.5 * (prevL + dL));
        const cL = shape(dL);
        const mR = shape(0.5 * (prevR + dR));
        const cR = shape(dR);
        prevL = dL;
        prevR = dR;
        let wetL = 0.5 * (mL + cL);
        let wetR = 0.5 * (mR + cR);

        // 20 Hz DC blocker removes asymmetric offset.
        dcL += dcCoef * (wetL - dcL);
        dcR += dcCoef * (wetR - dcR);
        wetL = (wetL - dcL) * postGain * trimGain;
        wetR = (wetR - dcR) * postGain * trimGain;
        const yL = softLimit(wetL);
        const yR = softLimit(wetR);
        outL[n] = Number.isFinite(yL) ? yL : 0;
        if (outR) outR[n] = Number.isFinite(yR) ? yR : 0;
      }

      this._prevL = prevL;
      this._prevR = prevR;
      this._biasLp = biasLp;
      this._dcL = dcL;
      this._dcR = dcR;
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

  if (!ModuleScope.PocketProdWarmthIvProcessor) {
    ModuleScope.PocketProdWarmthIvProcessor = PocketProdWarmthIvProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdWarmthIvProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdWarmthIvProcessor;
};

