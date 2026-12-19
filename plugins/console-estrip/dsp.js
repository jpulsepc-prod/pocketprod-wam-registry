/**
 * console-estrip - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getConsoleEstripProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const PI = Math.PI;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const dbToAmp = (db) => Math.pow(10, db / 20);

  const makePeak = (freq, q, gainDb, sr) => {
    const A = Math.pow(10, gainDb / 40);
    const w0 = (2 * PI * freq) / sr;
    const cs = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.max(0.1, q));
    const a0 = 1 + alpha / A;
    return [(1 + alpha * A) / a0, (-2 * cs) / a0, (1 - alpha * A) / a0, (-2 * cs) / a0, (1 - alpha / A) / a0];
  };
  const makeShelf = (high, freq, gainDb, sr) => {
    const A = Math.pow(10, gainDb / 40);
    const w0 = (2 * PI * freq) / sr;
    const cs = Math.cos(w0);
    const sn = Math.sin(w0);
    const alpha = sn / 2 * Math.SQRT2;
    const sq = 2 * Math.sqrt(A) * alpha;
    let b0, b1, b2, a0, a1, a2;
    if (!high) {
      b0 = A * (A + 1 - (A - 1) * cs + sq);
      b1 = 2 * A * (A - 1 - (A + 1) * cs);
      b2 = A * (A + 1 - (A - 1) * cs - sq);
      a0 = A + 1 + (A - 1) * cs + sq;
      a1 = -2 * (A - 1 + (A + 1) * cs);
      a2 = A + 1 + (A - 1) * cs - sq;
    } else {
      b0 = A * (A + 1 + (A - 1) * cs + sq);
      b1 = -2 * A * (A - 1 + (A + 1) * cs);
      b2 = A * (A + 1 + (A - 1) * cs - sq);
      a0 = A + 1 - (A - 1) * cs + sq;
      a1 = 2 * (A - 1 - (A + 1) * cs);
      a2 = A + 1 - (A - 1) * cs - sq;
    }
    return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
  };
  const makeHP = (freq, sr) => {
    const w0 = (2 * PI * freq) / sr;
    const cs = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.SQRT1_2);
    const a0 = 1 + alpha;
    return [(1 + cs) / 2 / a0, -(1 + cs) / a0, (1 + cs) / 2 / a0, (-2 * cs) / a0, (1 - alpha) / a0];
  };
  const makeLP = (freq, sr) => {
    const w0 = (2 * PI * freq) / sr;
    const cs = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.SQRT1_2);
    const a0 = 1 + alpha;
    return [(1 - cs) / 2 / a0, (1 - cs) / a0, (1 - cs) / 2 / a0, (-2 * cs) / a0, (1 - alpha) / a0];
  };

  class PocketProdConsoleEstripProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        hpf: new WamParameterInfo('hpf', { type: 'float', label: 'HPF', defaultValue: 80, minValue: 20, maxValue: 400, units: 'Hz' }),
        lpf: new WamParameterInfo('lpf', { type: 'float', label: 'LPF', defaultValue: 18000, minValue: 2000, maxValue: 20000, units: 'Hz' }),
        lfF: new WamParameterInfo('lfF', { type: 'float', label: 'LF Freq', defaultValue: 100, minValue: 40, maxValue: 300, units: 'Hz' }),
        lfG: new WamParameterInfo('lfG', { type: 'float', label: 'LF Gain', defaultValue: 0, minValue: -15, maxValue: 15, units: 'dB' }),
        lmF: new WamParameterInfo('lmF', { type: 'float', label: 'LMF Freq', defaultValue: 600, minValue: 150, maxValue: 1500, units: 'Hz' }),
        lmG: new WamParameterInfo('lmG', { type: 'float', label: 'LMF Gain', defaultValue: 0, minValue: -15, maxValue: 15, units: 'dB' }),
        lmQ: new WamParameterInfo('lmQ', { type: 'float', label: 'LMF Q', defaultValue: 1, minValue: 0.3, maxValue: 4, units: '' }),
        hmF: new WamParameterInfo('hmF', { type: 'float', label: 'HMF Freq', defaultValue: 3200, minValue: 1500, maxValue: 8000, units: 'Hz' }),
        hmG: new WamParameterInfo('hmG', { type: 'float', label: 'HMF Gain', defaultValue: 0, minValue: -15, maxValue: 15, units: 'dB' }),
        hmQ: new WamParameterInfo('hmQ', { type: 'float', label: 'HMF Q', defaultValue: 1, minValue: 0.3, maxValue: 4, units: '' }),
        hfF: new WamParameterInfo('hfF', { type: 'float', label: 'HF Freq', defaultValue: 8000, minValue: 3000, maxValue: 16000, units: 'Hz' }),
        hfG: new WamParameterInfo('hfG', { type: 'float', label: 'HF Gain', defaultValue: 0, minValue: -15, maxValue: 15, units: 'dB' }),
        gate: new WamParameterInfo('gate', { type: 'float', label: 'Gate Thr', defaultValue: -55, minValue: -80, maxValue: -20, units: 'dB' }),
        thr: new WamParameterInfo('thr', { type: 'float', label: 'Comp Thr', defaultValue: -18, minValue: -40, maxValue: 0, units: 'dB' }),
        ratio: new WamParameterInfo('ratio', { type: 'float', label: 'Ratio', defaultValue: 4, minValue: 1, maxValue: 10, units: ':1' }),
        makeup: new WamParameterInfo('makeup', { type: 'float', label: 'Makeup', defaultValue: 0, minValue: 0, maxValue: 18, units: 'dB' }),
      };
    }

    _initialize() {
      super._initialize();
      this._env = 0;
      this._gateEnv = 0;
      this._gateGain = 1;
      this._z1L = new Float32Array(6);
      this._z2L = new Float32Array(6);
      this._z1R = new Float32Array(6);
      this._z2R = new Float32Array(6);
      this._coefs = new Float32Array(30);
      this._meterGr = 0;
      this._meterGate = 0;
      this._meterLevel = 0;
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const sr = worklet.sampleRate || 48000;
      const hpf = clampNum(at('hpf'), 20, 400);
      const lpf = clampNum(at('lpf'), 2000, 20000);
      const lfF = clampNum(at('lfF'), 40, 300);
      const lfG = clampNum(at('lfG'), -15, 15);
      const lmF = clampNum(at('lmF'), 150, 1500);
      const lmG = clampNum(at('lmG'), -15, 15);
      const lmQ = clampNum(at('lmQ'), 0.3, 4);
      const hmF = clampNum(at('hmF'), 1500, 8000);
      const hmG = clampNum(at('hmG'), -15, 15);
      const hmQ = clampNum(at('hmQ'), 0.3, 4);
      const hfF = clampNum(at('hfF'), 3000, 16000);
      const hfG = clampNum(at('hfG'), -15, 15);
      const gateThr = clampNum(at('gate'), -80, -20);
      const thr = clampNum(at('thr'), -40, 0);
      const ratio = clampNum(at('ratio'), 1, 10);
      const makeup = dbToAmp(clampNum(at('makeup'), 0, 18));

      const co = this._coefs;
      const stages = [
        makeHP(hpf, sr),
        makeShelf(false, lfF, lfG, sr),
        makePeak(lmF, lmQ, lmG, sr),
        makePeak(hmF, hmQ, hmG, sr),
        makeShelf(true, hfF, hfG, sr),
        makeLP(lpf, sr),
      ];
      for (let s = 0; s < 6; s++) {
        const c = stages[s];
        co[s * 5] = c[0]; co[s * 5 + 1] = c[1]; co[s * 5 + 2] = c[2]; co[s * 5 + 3] = c[3]; co[s * 5 + 4] = c[4];
      }
      const z1L = this._z1L, z2L = this._z2L, z1R = this._z1R, z2R = this._z2R;

      const compAttC = Math.exp(-1 / (0.01 * sr));
      const compRelC = Math.exp(-1 / (0.12 * sr));
      const gateAttC = Math.exp(-1 / (0.002 * sr));
      const gateRelC = Math.exp(-1 / (0.12 * sr));
      const gateOpenC = 1 - Math.exp(-1 / (0.04 * sr));
      const gateCloseC = 1 - Math.exp(-1 / (0.003 * sr));
      const hasInput = Boolean(input && input.length > 0);
      const inL = hasInput ? input[0] : null;
      const inR = hasInput && input.length > 1 ? input[1] : inL;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      let env = this._env;
      let gateEnv = this._gateEnv;
      let gateGain = this._gateGain;
      let maxGr = 0;
      let maxGate = 0;
      let maxLevel = 0;

      for (let n = startSample; n < endSample; n++) {
        const rawL = inL ? inL[n] : 0;
        const rawR = inR ? inR[n] : rawL;
        const l = Number.isFinite(rawL) ? rawL : 0;
        const r = Number.isFinite(rawR) ? rawR : 0;
        const d = Math.max(Math.abs(l), Math.abs(r));
        env = d > env ? d + (env - d) * compAttC : d + (env - d) * compRelC;
        gateEnv = d > gateEnv ? d + (gateEnv - d) * gateAttC : d + (gateEnv - d) * gateRelC;
        const gateEnvDb = 20 * Math.log10(gateEnv + 1e-9);
        const gateRed = gateEnvDb < gateThr ? (gateThr - gateEnvDb) * 2.2 : 0;
        if (gateRed > maxGate) maxGate = gateRed;
        const targetGate = dbToAmp(-gateRed);
        gateGain += (targetGate - gateGain) * (targetGate < gateGain ? gateCloseC : gateOpenC);

        const envDb = 20 * Math.log10(env * gateGain + 1e-9);
        const over = envDb - thr;
        let gr = 0;
        if (over > 3) gr = over * (1 - 1 / ratio);
        else if (over > -3) {
          const x = over + 3;
          gr = (1 - 1 / ratio) * (x * x / 12);
        }
        if (gr > maxGr) maxGr = gr;
        const dynGain = dbToAmp(-gr) * gateGain * makeup;

        // Six-stage filter/EQ chain for L.
        let vl = l;
        for (let s = 0; s < 6; s++) {
          const k = s * 5;
          const y = co[k] * vl + z1L[s];
          z1L[s] = co[k + 1] * vl - co[k + 3] * y + z2L[s];
          z2L[s] = co[k + 2] * vl - co[k + 4] * y;
          vl = y;
        }
        let vr = r;
        for (let s = 0; s < 6; s++) {
          const k = s * 5;
          const y = co[k] * vr + z1R[s];
          z1R[s] = co[k + 1] * vr - co[k + 3] * y + z2R[s];
          z2R[s] = co[k + 2] * vr - co[k + 4] * y;
          vr = y;
        }
        let yl = vl * dynGain;
        let yr = vr * dynGain;
        if (yl > 1.6) yl = 1.6 + Math.tanh(yl - 1.6) * 0.1;
        else if (yl < -1.6) yl = -1.6 - Math.tanh(-yl - 1.6) * 0.1;
        if (yr > 1.6) yr = 1.6 + Math.tanh(yr - 1.6) * 0.1;
        else if (yr < -1.6) yr = -1.6 - Math.tanh(-yr - 1.6) * 0.1;
        outL[n] = Number.isFinite(yl) ? yl : 0;
        if (outR) outR[n] = Number.isFinite(yr) ? yr : 0;
        const lv = Math.max(Math.abs(yl), Math.abs(yr));
        if (lv > maxLevel) maxLevel = lv;
      }

      this._env = env;
      this._gateEnv = gateEnv;
      this._gateGain = gateGain;
      this._meterGr = this._meterGr * 0.72 + maxGr * 0.28;
      this._meterGate = this._meterGate * 0.72 + Math.min(30, maxGate) * 0.28;
      this._meterLevel = this._meterLevel * 0.7 + Math.min(1, maxLevel) * 0.3;
      this._blocks++;
      if (this._blocks >= 5) {
        this._blocks = 0;
        try {
          this.port.postMessage({ __ppMeter: { gr: this._meterGr, gate: this._meterGate, level: this._meterLevel } });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdConsoleEstripProcessor) {
    ModuleScope.PocketProdConsoleEstripProcessor = PocketProdConsoleEstripProcessor;
    worklet.registerProcessor(moduleId, PocketProdConsoleEstripProcessor);
  }
  return PocketProdConsoleEstripProcessor;
};

