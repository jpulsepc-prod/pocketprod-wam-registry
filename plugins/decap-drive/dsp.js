/**
 * decap-drive - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getDecapDriveProcessor = (moduleId) => {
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

  const styleShape = (style, x) => {
    if (style === 0) return Math.tanh(x * 1.05);
    if (style === 1) return Math.tanh(x * 1.3 + 0.04) - Math.tanh(0.04) + 0.03 * Math.tanh(x * 2.4);
    if (style === 2) return (Math.tanh(x * 1.1) + 0.1 * Math.tanh(x * 2.7)) * 0.92;
    if (style === 3) return (Math.tanh(x * 1.08 + 0.2) - Math.tanh(0.2)) * 0.98;
    return Math.tanh((Math.tanh(x * 1.55) + 0.1 * Math.tanh(x * 3.5)) * 1.08);
  };

  class PocketProdDecapDriveProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        style: new WamParameterInfo('style', { type: 'choice', label: 'Style', defaultValue: 0, minValue: 0, maxValue: 4, choices: ['A', 'E', 'N', 'T', 'P'] }),
        drive: new WamParameterInfo('drive', { type: 'float', label: 'Drive', defaultValue: 0.45, minValue: 0, maxValue: 1, units: '' }),
        punish: new WamParameterInfo('punish', { type: 'choice', label: 'Punish', defaultValue: 0, minValue: 0, maxValue: 1, choices: ['Off', '+20 dB'] }),
        thump: new WamParameterInfo('thump', { type: 'float', label: 'Thump', defaultValue: 0.3, minValue: 0, maxValue: 1, units: '' }),
        tone: new WamParameterInfo('tone', { type: 'float', label: 'Tone', defaultValue: 0, minValue: -1, maxValue: 1, units: '' }),
        mix: new WamParameterInfo('mix', { type: 'float', label: 'Mix', defaultValue: 1, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      this._prevL = 0;
      this._prevR = 0;
      this._th1L = 0; this._th2L = 0; this._th1R = 0; this._th2R = 0;
      this._toneLpL = 0;
      this._toneLpR = 0;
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
      const style = clampNum(Math.round(at('style')), 0, 4);
      const drive = clampNum(at('drive'), 0, 1);
      const punish = Math.round(at('punish')) >= 1;
      const thump = clampNum(at('thump'), 0, 1);
      const tone = clampNum(at('tone'), -1, 1);
      const mix = clampNum(at('mix'), 0, 1);
      let preGain = 1 + drive * 22;
      if (punish) preGain *= 10;
      const postGain = Math.min(1, 1 / Math.pow(preGain, 0.38));
      const toneCoef = 1 - Math.exp((-2 * PI * 1000) / sr);
      const gTh = Math.tan((PI * 110) / sr);
      const kTh = 0.667;
      const thA1 = 1 / (1 + gTh * (gTh + kTh));
      const thA2 = gTh * thA1;
      const thA3 = gTh * thA2;

      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const dryLeft = hasInput ? input[0] : null;
      const dryRight = hasInput && inCh > 1 ? input[1] : dryLeft;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      let prevL = this._prevL;
      let prevR = this._prevR;
      let th1L = this._th1L, th2L = this._th2L, th1R = this._th1R, th2R = this._th2R;
      let toneLpL = this._toneLpL;
      let toneLpR = this._toneLpR;
      let levelPeak = 0;

      for (let n = startSample; n < endSample; n++) {
        const rawL = dryLeft ? dryLeft[n] : 0;
        const rawR = dryRight ? dryRight[n] : rawL;
        const dryL = Number.isFinite(rawL) ? rawL : 0;
        const dryR = Number.isFinite(rawR) ? rawR : 0;
        const pk = Math.max(Math.abs(dryL), Math.abs(dryR));
        if (pk > levelPeak) levelPeak = pk;

        // 2x oversampled style waveshaping.
        const dL = dryL * preGain;
        const dR = dryR * preGain;
        const mL = styleShape(style, 0.5 * (prevL + dL));
        const cL = styleShape(style, dL);
        const mR = styleShape(style, 0.5 * (prevR + dR));
        const cR = styleShape(style, dR);
        prevL = dL;
        prevR = dR;
        let wetL = 0.5 * (mL + cL) * postGain;
        let wetR = 0.5 * (mR + cR) * postGain;

        // Resonant Thump low-shelf.
        let v3 = wetL - th2L;
        let v1 = thA1 * th1L + thA2 * v3;
        let v2 = th2L + thA2 * th1L + thA3 * v3;
        th1L = 2 * v1 - th1L; th2L = 2 * v2 - th2L;
        wetL += thump * 1.15 * v2;
        v3 = wetR - th2R;
        v1 = thA1 * th1R + thA2 * v3;
        v2 = th2R + thA2 * th1R + thA3 * v3;
        th1R = 2 * v1 - th1R; th2R = 2 * v2 - th2R;
        wetR += thump * 1.15 * v2;

        // Dark / bright tilt around 1 kHz.
        toneLpL += toneCoef * (wetL - toneLpL);
        toneLpR += toneCoef * (wetR - toneLpR);
        const hiL = wetL - toneLpL;
        const hiR = wetR - toneLpR;
        wetL = toneLpL * (1 - tone * 0.35) + hiL * (1 + tone * 0.75);
        wetR = toneLpR * (1 - tone * 0.35) + hiR * (1 + tone * 0.75);

        const yL = softLimit(dryL * (1 - mix) + wetL * mix);
        const yR = softLimit(dryR * (1 - mix) + wetR * mix);
        outL[n] = Number.isFinite(yL) ? yL : 0;
        if (outR) outR[n] = Number.isFinite(yR) ? yR : 0;
      }

      this._prevL = prevL;
      this._prevR = prevR;
      this._th1L = th1L; this._th2L = th2L; this._th1R = th1R; this._th2R = th2R;
      this._toneLpL = toneLpL;
      this._toneLpR = toneLpR;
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

  if (!ModuleScope.PocketProdDecapDriveProcessor) {
    ModuleScope.PocketProdDecapDriveProcessor = PocketProdDecapDriveProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdDecapDriveProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdDecapDriveProcessor;
};

