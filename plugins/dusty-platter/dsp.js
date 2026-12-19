/**
 * dusty-platter - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getDustyPlatterProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = 6.283185307179586;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  // [low cut Hz, high cut Hz, mid presence Hz, mid gain dB]
  const DECADE_EQ = [
    [240, 3200, 900, 3],
    [150, 4300, 900, 2.2],
    [95, 5600, 800, 1.6],
    [68, 7500, 1200, 1.2],
    [48, 9800, 1000, 0.4],
    [36, 12500, 3000, 1.2],
    [28, 15500, 2200, 0.6],
    [20, 19000, 1200, 0],
  ];

  class PocketProdDustyPlatterProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        decade: new WamParameterInfo('decade', {
          type: 'choice',
          label: 'Decade EQ',
          defaultValue: 4,
          minValue: 0,
          maxValue: 7,
          choices: ['1930s', '1940s', '1950s', '1960s', '1970s', '1980s', '1990s', '2000s'],
        }),
        mechanical: new WamParameterInfo('mechanical', { type: 'float', label: 'Mechanical Noise', defaultValue: 0.25, minValue: 0, maxValue: 1, units: '' }),
        wear: new WamParameterInfo('wear', { type: 'float', label: 'Wear', defaultValue: 0.25, minValue: 0, maxValue: 1, units: '' }),
        dust: new WamParameterInfo('dust', { type: 'float', label: 'Dust / Crackle', defaultValue: 0.35, minValue: 0, maxValue: 1, units: '' }),
        warp: new WamParameterInfo('warp', { type: 'float', label: 'Warp Depth', defaultValue: 0.2, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;

      // Warp delay line (~70 ms).
      let size = 1024;
      const need = Math.ceil(sr * 0.07) + 512;
      while (size < need) size <<= 1;
      this._size = size;
      this._mask = size - 1;
      this._ringL = new Float32Array(size);
      this._ringR = new Float32Array(size);
      this._write = 0;
      this._wowPhase = 0;
      this._wow2Phase = 0;

      // 12 biquad states: [channel * 6 + filter * 2 + pole].
      this._eq = new Float64Array(12);
      this._eqDecade = -1;
      this._b0 = [1, 1, 1];
      this._b1 = [0, 0, 0];
      this._b2 = [0, 0, 0];
      this._a1 = [0, 0, 0];
      this._a2 = [0, 0, 0];

      // Mechanical noise, wear and dust state.
      this._rngL = 0x13579bdf;
      this._rngR = 0x2468ace0;
      this._mechLpL = 0;
      this._mechLpR = 0;
      this._humPhase = 0;
      this._hum2Phase = 0;
      this._wearLpL = 0;
      this._wearLpR = 0;
      this._clickEnvL = 0;
      this._clickEnvR = 0;
      this._blocks = 0;
    }

    _updateEq(decade, sr) {
      if (this._eqDecade === decade) return;
      this._eqDecade = decade;
      const prof = DECADE_EQ[decade] || DECADE_EQ[4];
      const maxHz = sr * 0.45;
      const low = clampNum(prof[0], 15, maxHz);
      const high = clampNum(Math.max(low * 1.5, prof[1]), 100, maxHz);
      const mid = clampNum(prof[2], 80, maxHz);
      const gainDb = prof[3];
      const calc = (type) => {
        const w0 = (TAU * (type === 0 ? low : type === 2 ? high : mid)) / sr;
        const cos = Math.cos(w0);
        const sin = Math.sin(w0);
        if (type === 1) {
          const A = Math.pow(10, gainDb / 40);
          const alpha = sin / (2 * 0.9);
          const a0 = 1 + alpha / A;
          return [(1 + alpha * A) / a0, (-2 * cos) / a0, (1 - alpha * A) / a0, (-2 * cos) / a0, (1 - alpha / A) / a0];
        }
        const alpha = sin / (2 * 0.707);
        const a0 = 1 + alpha;
        if (type === 0) return [(1 + cos) / 2 / a0, -(1 + cos) / a0, (1 + cos) / 2 / a0, (-2 * cos) / a0, (1 - alpha) / a0];
        return [(1 - cos) / 2 / a0, (1 - cos) / a0, (1 - cos) / 2 / a0, (-2 * cos) / a0, (1 - alpha) / a0];
      };
      for (let f = 0; f < 3; f++) {
        const c = calc(f);
        this._b0[f] = c[0];
        this._b1[f] = c[1];
        this._b2[f] = c[2];
        this._a1[f] = c[3];
        this._a2[f] = c[4];
      }
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = this._sr || worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const decade = clampNum(Math.round(at('decade')), 0, 7);
      const mechanical = clampNum(at('mechanical'), 0, 1);
      const wear = clampNum(at('wear'), 0, 1);
      const dust = clampNum(at('dust'), 0, 1);
      const warp = clampNum(at('warp'), 0, 1);
      this._updateEq(decade, sr);

      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const channels = Math.min(2, output.length);
      const outL = output[0];
      const outR = channels > 1 ? output[1] : null;

      const warpActive = warp > 0.0005;
      const mechActive = mechanical > 0.0005;
      const wearActive = wear > 0.0005;
      const dustActive = dust > 0.0005;

      const wearPre = 1 + wear * 5;
      const wearBias = wear * 0.12;
      const wearBiasTanh = Math.tanh(wearBias);
      const wearPost = 1 / (0.65 + wear * 4.35);
      const wearFc = clampNum(15000 * Math.pow(0.15, wear), 1800, sr * 0.45);
      const wearCoef = 1 - Math.exp((-TAU * wearFc) / sr);

      let write = this._write;
      let wowPhase = this._wowPhase;
      let wow2Phase = this._wow2Phase;
      const ringL = this._ringL;
      const ringR = this._ringR;
      const size = this._size;
      const mask = this._mask;

      let rngL = this._rngL;
      let rngR = this._rngR;
      let mechLpL = this._mechLpL;
      let mechLpR = this._mechLpR;
      let humPhase = this._humPhase;
      let hum2Phase = this._hum2Phase;
      let wearLpL = this._wearLpL;
      let wearLpR = this._wearLpR;
      let clickEnvL = this._clickEnvL;
      let clickEnvR = this._clickEnvR;
      const eq = this._eq;

      const readRing = (buf, pos) => {
        let q = pos % size;
        if (q < 0) q += size;
        const i0 = q | 0;
        const fr = q - i0;
        const i1 = (i0 + 1) & mask;
        const s0 = buf[i0];
        const s1 = buf[i1];
        return s0 + (s1 - s0) * fr;
      };

      const runEq = (x, base) => {
        let y = x;
        for (let f = 0; f < 3; f++) {
          const off = base + f * 2;
          const z1 = eq[off];
          const z2 = eq[off + 1];
          const out = this._b0[f] * y + z1;
          eq[off] = this._b1[f] * y - this._a1[f] * out + z2;
          eq[off + 1] = this._b2[f] * y - this._a2[f] * out;
          y = out;
        }
        return y;
      };

      for (let n = startSample; n < endSample; n++) {
        const rawL = hasInput ? input[0][n] : 0;
        const rawR = hasInput && inCh > 1 ? input[1][n] : rawL;
        let curL = Number.isFinite(rawL) ? rawL : 0;
        let curR = Number.isFinite(rawR) ? rawR : 0;

        // Warp depth: slow wow and flutter pitch drift. Always capture into the delay ring.
        ringL[write] = curL;
        ringR[write] = curR;
        if (warpActive) {
          wowPhase += 0.55 / sr;
          if (wowPhase >= 1) wowPhase -= 1;
          wow2Phase += 2.8 / sr;
          if (wow2Phase >= 1) wow2Phase -= 1;
          const mod = Math.sin(TAU * wowPhase) + 0.18 * Math.sin(TAU * wow2Phase);
          const delaySamples = Math.max(1, (0.01 + warp * 0.009 * mod) * sr);
          const rp = write - delaySamples;
          curL = readRing(ringL, rp);
          curR = readRing(ringR, rp);
        }
        write = (write + 1) & mask;

        // Decade EQ curve: high-pass, mid presence, low-pass.
        curL = runEq(curL, 0);
        curR = runEq(curR, 6);

        // Wear: worn groove saturation and HF roll-off.
        if (wearActive) {
          const satL = (Math.tanh(curL * wearPre + wearBias) - wearBiasTanh) * wearPost;
          const satR = (Math.tanh(curR * wearPre + wearBias) - wearBiasTanh) * wearPost;
          wearLpL += wearCoef * (satL - wearLpL);
          wearLpR += wearCoef * (satR - wearLpR);
          curL = wearLpL;
          curR = wearLpR;
        }

        // Mechanical noise: motor rumble, 60/120 Hz hum and light surface hiss.
        if (mechActive) {
          rngL = (Math.imul(rngL, 1664525) + 1013904223) >>> 0;
          const nL = rngL / 2147483648 - 1;
          rngR = (Math.imul(rngR, 1664525) + 1013904223) >>> 0;
          const nR = rngR / 2147483648 - 1;
          mechLpL += 0.035 * (nL - mechLpL);
          mechLpR += 0.035 * (nR - mechLpR);
          humPhase += 60 / sr;
          if (humPhase >= 1) humPhase -= 1;
          hum2Phase += 120 / sr;
          if (hum2Phase >= 1) hum2Phase -= 1;
          const hum = Math.sin(TAU * humPhase) * 0.55 + Math.sin(TAU * hum2Phase) * 0.22;
          const hissL = nL - mechLpL * 0.8;
          const hissR = nR - mechLpR * 0.8;
          curL += (mechLpL * 1.3 + hissL * 0.16 + hum * 0.42) * mechanical * 0.34;
          curR += (mechLpR * 1.3 + hissR * 0.16 + hum * 0.42) * mechanical * 0.34;
        }

        // Dust / crackle: sparse random impulses with a short decaying envelope.
        if (dustActive) {
          rngL = (Math.imul(rngL, 1664525) + 1013904223) >>> 0;
          const nL = rngL / 2147483648 - 1;
          rngR = (Math.imul(rngR, 1664525) + 1013904223) >>> 0;
          const nR = rngR / 2147483648 - 1;
          clickEnvL *= 0.94;
          clickEnvR *= 0.94;
          rngL = (Math.imul(rngL, 1664525) + 1013904223) >>> 0;
          if (rngL / 4294967296 < 0.0005 + dust * 0.0024) {
            rngL = (Math.imul(rngL, 1664525) + 1013904223) >>> 0;
            clickEnvL = Math.max(clickEnvL, 0.3 + 0.7 * (rngL / 4294967296));
          }
          rngR = (Math.imul(rngR, 1664525) + 1013904223) >>> 0;
          if (rngR / 4294967296 < 0.0005 + dust * 0.0024) {
            rngR = (Math.imul(rngR, 1664525) + 1013904223) >>> 0;
            clickEnvR = Math.max(clickEnvR, 0.3 + 0.7 * (rngR / 4294967296));
          }
          curL += (nL * clickEnvL * 1.5 + nL * 0.015 * dust) * dust * 0.5;
          curR += (nR * clickEnvR * 1.5 + nR * 0.015 * dust) * dust * 0.5;
        }

        curL = Math.tanh(curL * 1.04) / 1.04;
        curR = Math.tanh(curR * 1.04) / 1.04;
        if (!Number.isFinite(curL)) curL = 0;
        if (!Number.isFinite(curR)) curR = 0;
        outL[n] = curL;
        if (outR) outR[n] = curR;
      }

      this._write = write;
      this._wowPhase = wowPhase;
      this._wow2Phase = wow2Phase;
      this._rngL = rngL;
      this._rngR = rngR;
      this._mechLpL = mechLpL;
      this._mechLpR = mechLpR;
      this._humPhase = humPhase;
      this._hum2Phase = hum2Phase;
      this._wearLpL = wearLpL;
      this._wearLpR = wearLpR;
      this._clickEnvL = clickEnvL;
      this._clickEnvR = clickEnvR;
      this._blocks++;
    }
  }

  if (!ModuleScope.PocketProdDustyPlatterProcessor) {
    ModuleScope.PocketProdDustyPlatterProcessor = PocketProdDustyPlatterProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdDustyPlatterProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdDustyPlatterProcessor;
};

