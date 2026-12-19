/**
 * multisat-4 - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getMultiSat4Processor = (moduleId) => {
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
  const DEFAULT_DRIVE = [0.42, 0.36, 0.32, 0.3];
  const DEFAULT_STYLE = [0, 0, 0, 0];

  const satShape = (style, x) => {
    if (style === 0) return (Math.tanh(x * 0.92 + 0.08) - Math.tanh(0.08)) * 0.98;
    if (style === 1) {
      const z = x * 1.15 + 0.1;
      return z / (1 + Math.abs(z)) - 0.1 / 1.1;
    }
    if (style === 2) return Math.tanh(x * 1.7 + 0.04);
    return Math.tanh(Math.sin(x * 2.2) * 1.5);
  };

  class PocketProdMultiSat4Processor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      const params = {};
      for (let i = 0; i < 4; i++) {
        params['d' + i] = new WamParameterInfo('d' + i, { type: 'float', label: 'Band ' + (i + 1) + ' Drive', defaultValue: DEFAULT_DRIVE[i], minValue: 0, maxValue: 1, units: '' });
        params['y' + i] = new WamParameterInfo('y' + i, { type: 'float', label: 'Band ' + (i + 1) + ' Dynamics', defaultValue: 0.3, minValue: 0, maxValue: 1, units: '' });
        params['l' + i] = new WamParameterInfo('l' + i, { type: 'float', label: 'Band ' + (i + 1) + ' Level', defaultValue: 0, minValue: -12, maxValue: 12, units: 'dB' });
        params['s' + i] = new WamParameterInfo('s' + i, { type: 'choice', label: 'Band ' + (i + 1) + ' Style', defaultValue: DEFAULT_STYLE[i], minValue: 0, maxValue: 3, choices: ['Warm Tape', 'Clean Tube', 'Crunch', 'Destroy'] });
      }
      return params;
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      this._prevL = new Float64Array(4);
      this._prevR = new Float64Array(4);
      this._env = new Float64Array(4);
      this._drive = new Float64Array(4);
      this._dyn = new Float64Array(4);
      this._lvl = new Float64Array(4);
      this._style = new Int8Array(4);
      const mk = (hz) => {
        const g = Math.tan((PI * hz) / sr);
        const k = 1.4142;
        const a1 = 1 / (1 + g * (g + k));
        const a2 = g * a1;
        return { a1, a2, a3: g * a2 };
      };
      this._c1 = mk(160);
      this._c2 = mk(900);
      this._c3 = mk(4500);
      this._z1L1 = 0; this._z2L1 = 0; this._z1L2 = 0; this._z2L2 = 0; this._z1L3 = 0; this._z2L3 = 0;
      this._z1R1 = 0; this._z2R1 = 0; this._z1R2 = 0; this._z2R2 = 0; this._z1R3 = 0; this._z2R3 = 0;
      this._meter = { e0: 0, e1: 0, e2: 0, e3: 0 };
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = this._sr || worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const drive = this._drive;
      const dyn = this._dyn;
      const lvl = this._lvl;
      const style = this._style;
      for (let i = 0; i < 4; i++) {
        drive[i] = clampNum(at('d' + i), 0, 1);
        dyn[i] = clampNum(at('y' + i), 0, 1);
        lvl[i] = clampNum(at('l' + i), -12, 12);
        style[i] = clampNum(Math.round(at('s' + i)), 0, 3);
      }
      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const dryLeft = hasInput ? input[0] : null;
      const dryRight = hasInput && inCh > 1 ? input[1] : dryLeft;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      const prevL = this._prevL, prevR = this._prevR, env = this._env;
      const c1 = this._c1, c2 = this._c2, c3 = this._c3;
      let z1L1 = this._z1L1, z2L1 = this._z2L1, z1L2 = this._z1L2, z2L2 = this._z2L2, z1L3 = this._z1L3, z2L3 = this._z2L3;
      let z1R1 = this._z1R1, z2R1 = this._z2R1, z1R2 = this._z1R2, z2R2 = this._z2R2, z1R3 = this._z1R3, z2R3 = this._z2R3;
      const envCoef = 1 - Math.exp(-1 / (0.055 * sr));

      for (let n = startSample; n < endSample; n++) {
        const rawL = dryLeft ? dryLeft[n] : 0;
        const rawR = dryRight ? dryRight[n] : rawL;
        const dryL = Number.isFinite(rawL) ? rawL : 0;
        const dryR = Number.isFinite(rawR) ? rawR : 0;

        // Subtractive 4-band split from three TPT lowpass splits.
        let v3 = dryL - z2L1;
        let v1 = c1.a1 * z1L1 + c1.a2 * v3;
        let v2 = z2L1 + c1.a2 * z1L1 + c1.a3 * v3;
        z1L1 = 2 * v1 - z1L1; z2L1 = 2 * v2 - z2L1;
        const b0L = v2;
        let restL = dryL - b0L;
        v3 = restL - z2L2;
        v1 = c2.a1 * z1L2 + c2.a2 * v3;
        v2 = z2L2 + c2.a2 * z1L2 + c2.a3 * v3;
        z1L2 = 2 * v1 - z1L2; z2L2 = 2 * v2 - z2L2;
        const b1L = v2;
        restL -= b1L;
        v3 = restL - z2L3;
        v1 = c3.a1 * z1L3 + c3.a2 * v3;
        v2 = z2L3 + c3.a2 * z1L3 + c3.a3 * v3;
        z1L3 = 2 * v1 - z1L3; z2L3 = 2 * v2 - z2L3;
        const b2L = v2;
        const b3L = restL - b2L;

        v3 = dryR - z2R1;
        v1 = c1.a1 * z1R1 + c1.a2 * v3;
        v2 = z2R1 + c1.a2 * z1R1 + c1.a3 * v3;
        z1R1 = 2 * v1 - z1R1; z2R1 = 2 * v2 - z2R1;
        const b0R = v2;
        let restR = dryR - b0R;
        v3 = restR - z2R2;
        v1 = c2.a1 * z1R2 + c2.a2 * v3;
        v2 = z2R2 + c2.a2 * z1R2 + c2.a3 * v3;
        z1R2 = 2 * v1 - z1R2; z2R2 = 2 * v2 - z2R2;
        const b1R = v2;
        restR -= b1R;
        v3 = restR - z2R3;
        v1 = c3.a1 * z1R3 + c3.a2 * v3;
        v2 = z2R3 + c3.a2 * z1R3 + c3.a3 * v3;
        z1R3 = 2 * v1 - z1R3; z2R3 = 2 * v2 - z2R3;
        const b2R = v2;
        const b3R = restR - b2R;

        let sumL = 0;
        let sumR = 0;
        for (let b = 0; b < 4; b++) {
          const xL = b === 0 ? b0L : b === 1 ? b1L : b === 2 ? b2L : b3L;
          const xR = b === 0 ? b0R : b === 1 ? b1R : b === 2 ? b2R : b3R;
          const peak = Math.max(Math.abs(xL), Math.abs(xR));
          env[b] += (peak - env[b]) * envCoef;
          const d = drive[b];
          const dy = dyn[b];
          const basePre = 1 + d * 9;
          const pre = basePre + dy * 5 * env[b];
          const post = 1 / Math.pow(basePre, 0.45);
          const comp = 1 / (1 + dy * 1.4 * env[b]);
          const level = Math.pow(10, lvl[b] / 20);
          const overall = post * comp * level;
          const drivenL = xL * pre;
          const drivenR = xR * pre;
          const mL = satShape(style[b], 0.5 * (prevL[b] + drivenL));
          const cL = satShape(style[b], drivenL);
          const mR = satShape(style[b], 0.5 * (prevR[b] + drivenR));
          const cR = satShape(style[b], drivenR);
          prevL[b] = drivenL;
          prevR[b] = drivenR;
          sumL += 0.5 * (mL + cL) * overall;
          sumR += 0.5 * (mR + cR) * overall;
        }
        const yL = softLimit(sumL);
        const yR = softLimit(sumR);
        outL[n] = Number.isFinite(yL) ? yL : 0;
        if (outR) outR[n] = Number.isFinite(yR) ? yR : 0;
      }

      this._z1L1 = z1L1; this._z2L1 = z2L1; this._z1L2 = z1L2; this._z2L2 = z2L2; this._z1L3 = z1L3; this._z2L3 = z2L3;
      this._z1R1 = z1R1; this._z2R1 = z2R1; this._z1R2 = z1R2; this._z2R2 = z2R2; this._z1R3 = z1R3; this._z2R3 = z2R3;
      this._meter = { e0: env[0], e1: env[1], e2: env[2], e3: env[3] };
      this._blocks++;
      if (this._blocks >= 5) {
        this._blocks = 0;
        try {
          this.port.postMessage({ __ppMeter: { e0: env[0], e1: env[1], e2: env[2], e3: env[3] } });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdMultiSat4Processor) {
    ModuleScope.PocketProdMultiSat4Processor = PocketProdMultiSat4Processor;
    try {
      worklet.registerProcessor(moduleId, PocketProdMultiSat4Processor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdMultiSat4Processor;
};

