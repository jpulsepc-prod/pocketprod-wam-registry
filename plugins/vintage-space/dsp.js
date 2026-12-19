/**
 * vintage-space - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getVintageSpaceProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const PI = Math.PI;
  const TWO_PI = Math.PI * 2;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const LINES = 8;
  const MODE_LINES = [
    [1931, 2203, 2539, 2843, 3217, 3581, 3911, 4273],
    [1217, 1367, 1523, 1693, 1871, 2053, 2237, 2411],
    [1559, 1747, 1901, 2111, 2333, 2557, 2777, 3011],
    [2939, 3313, 3691, 4079, 4483, 4903, 5347, 5801],
  ];
  const PAT_L = [1, 1, -1, 1, -1, 1, -1, -1];
  const PAT_R = [1, -1, 1, 1, -1, -1, 1, -1];
  const AP_BASE = [113, 197, 337, 557];

  const wht = (a) => {
    for (let h = 1; h < 8; h <<= 1) {
      for (let i = 0; i < 8; i += h << 1) {
        for (let j = 0; j < h; j++) {
          const x = a[i + j];
          const y = a[i + j + h];
          a[i + j] = x + y;
          a[i + j + h] = x - y;
        }
      }
    }
    const n = 0.35355339059327373;
    for (let i = 0; i < 8; i++) a[i] *= n;
  };
  const readLine = (buf, w, delay, size) => {
    let pos = w - delay;
    while (pos < 0) pos += size;
    while (pos >= size) pos -= size;
    const i0 = Math.floor(pos);
    const frac = pos - i0;
    const i1 = i0 + 1 >= size ? 0 : i0 + 1;
    return buf[i0] + (buf[i1] - buf[i0]) * frac;
  };

  class PocketProdVintageSpaceProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        mode: new WamParameterInfo('mode', { type: 'choice', label: 'Mode', defaultValue: 0, minValue: 0, maxValue: 3, choices: ['Concert Hall', 'Plate', 'Chamber', 'Massive Warp'] }),
        color: new WamParameterInfo('color', { type: 'choice', label: 'Color', defaultValue: 1, minValue: 0, maxValue: 2, choices: ['1970s', '1980s', 'Now'] }),
        decay: new WamParameterInfo('decay', { type: 'float', label: 'Decay', defaultValue: 0.62, minValue: 0, maxValue: 1, units: '' }),
        preDelay: new WamParameterInfo('preDelay', { type: 'float', label: 'Pre-Delay', defaultValue: 25, minValue: 0, maxValue: 200, units: 'ms' }),
        modRate: new WamParameterInfo('modRate', { type: 'float', label: 'Mod Rate', defaultValue: 0.35, minValue: 0, maxValue: 1, units: '' }),
        modDepth: new WamParameterInfo('modDepth', { type: 'float', label: 'Mod Depth', defaultValue: 0.3, minValue: 0, maxValue: 1, units: '' }),
        lowCut: new WamParameterInfo('lowCut', { type: 'float', label: 'Low Cut', defaultValue: 120, minValue: 20, maxValue: 1000, units: 'Hz' }),
        highCut: new WamParameterInfo('highCut', { type: 'float', label: 'High Cut', defaultValue: 9000, minValue: 2000, maxValue: 16000, units: 'Hz' }),
        mix: new WamParameterInfo('mix', { type: 'float', label: 'Mix', defaultValue: 0.35, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      const maxLine = Math.ceil(6200 * (sr / 48000)) + 96;
      this._maxLine = maxLine;
      this._bufL = [];
      this._bufR = [];
      for (let i = 0; i < LINES; i++) {
        this._bufL.push(new Float32Array(maxLine));
        this._bufR.push(new Float32Array(maxLine));
      }
      this._lineW = new Int32Array(LINES);
      this._lpL = new Float32Array(LINES);
      this._lpR = new Float32Array(LINES);
      this._modPhase = new Float32Array(LINES);
      for (let i = 0; i < LINES; i++) this._modPhase[i] = (i * 0.137) % 1;
      this._tmpL = new Float32Array(LINES);
      this._tmpR = new Float32Array(LINES);
      this._outL = new Float32Array(LINES);
      this._outR = new Float32Array(LINES);
      this._fbGain = new Float32Array(LINES);
      this._lineLen = new Float32Array(LINES);

      const preSize = Math.ceil(0.25 * sr) + 8;
      this._preSize = preSize;
      this._preL = new Float32Array(preSize);
      this._preR = new Float32Array(preSize);
      this._preW = 0;

      this._apL = [];
      this._apR = [];
      for (let a = 0; a < 4; a++) {
        const len = Math.max(8, Math.round(AP_BASE[a] * (sr / 48000)));
        this._apL.push(new Float32Array(len));
        this._apR.push(new Float32Array(len));
      }
      this._apIdxL = new Int32Array(4);
      this._apIdxR = new Int32Array(4);
      this._hpInL = 0; this._hpOutL = 0; this._hpInR = 0; this._hpOutR = 0;
      this._hcL = 0; this._hcR = 0;
      this._meterLevel = 0;
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const sr = this._sr;
      const mode = Math.max(0, Math.min(3, Math.round(at('mode'))));
      const color = Math.max(0, Math.min(2, Math.round(at('color'))));
      const decay = clampNum(at('decay'), 0, 1);
      const preDelayMs = clampNum(at('preDelay'), 0, 200);
      const modRate = clampNum(at('modRate'), 0, 1);
      const modDepth = clampNum(at('modDepth'), 0, 1);
      const lowCut = clampNum(at('lowCut'), 20, 1000);
      const highCut = clampNum(at('highCut'), 2000, 16000);
      const mix = clampNum(at('mix'), 0, 1);

      const t60 = 0.35 + Math.pow(decay, 1.5) * (mode === 3 ? 14 : mode === 1 ? 5 : mode === 2 ? 6 : 9);
      const base = MODE_LINES[mode];
      const lineLen = this._lineLen;
      for (let i = 0; i < LINES; i++) {
        const len = clampNum(Math.round(base[i] * (sr / 48000)), 8, this._maxLine - 8);
        lineLen[i] = len;
        this._fbGain[i] = Math.min(0.995, Math.pow(10, (-3 * (len / sr)) / Math.max(0.1, t60)));
      }
      const dampHz = color === 0 ? 3200 : color === 1 ? 6200 : 10500;
      const dampC = 1 - Math.exp((-TWO_PI * dampHz) / sr);
      const drive = color === 0 ? 1.45 : color === 1 ? 1.18 : 1.0;
      const lfoInc = (0.05 + modRate * 1.7) / sr;
      const modSamples = modDepth * (mode === 3 ? 48 : 20) * (sr / 48000);
      const preSamples = clampNum(Math.round(preDelayMs * 0.001 * sr), 0, this._preSize - 2);
      const hpC = Math.exp((-TWO_PI * lowCut) / sr);
      const hcC = 1 - Math.exp((-TWO_PI * highCut) / sr);
      const hasInput = Boolean(input && input.length > 0);
      const inL = hasInput ? input[0] : null;
      const inR = hasInput && input.length > 1 ? input[1] : inL;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;

      const preL = this._preL, preR = this._preR, preSize = this._preSize;
      let preW = this._preW;
      const bufL = this._bufL, bufR = this._bufR, lineW = this._lineW;
      const maxLine = this._maxLine;
      const lpL = this._lpL, lpR = this._lpR;
      const modPhase = this._modPhase;
      const tmpL = this._tmpL, tmpR = this._tmpR, outLL = this._outL, outRR = this._outR;
      const fbGain = this._fbGain;
      const apL = this._apL, apR = this._apR, apIdxL = this._apIdxL, apIdxR = this._apIdxR;
      let hpInL = this._hpInL, hpOutL = this._hpOutL, hpInR = this._hpInR, hpOutR = this._hpOutR;
      let hcL = this._hcL, hcR = this._hcR;
      let maxLevel = 0;
      const apG = 0.55;

      for (let n = startSample; n < endSample; n++) {
        const rawL = inL ? inL[n] : 0;
        const rawR = inR ? inR[n] : rawL;
        const dryL = Number.isFinite(rawL) ? rawL : 0;
        const dryR = Number.isFinite(rawR) ? rawR : 0;

        preL[preW] = dryL;
        preR[preW] = dryR;
        let rp = preW - preSamples;
        if (rp < 0) rp += preSize;
        let dl = preL[rp];
        let dr = preR[rp];
        preW++;
        if (preW >= preSize) preW = 0;

        for (let a = 0; a < 4; a++) {
          const bl = apL[a], br = apR[a];
          const il = apIdxL[a], ir = apIdxR[a];
          const ol = -apG * dl + bl[il];
          bl[il] = dl + apG * ol;
          const or = -apG * dr + br[ir];
          br[ir] = dr + apG * or;
          dl = ol;
          dr = or;
          apIdxL[a] = il + 1 >= bl.length ? 0 : il + 1;
          apIdxR[a] = ir + 1 >= br.length ? 0 : ir + 1;
        }

        for (let i = 0; i < LINES; i++) {
          let ph = modPhase[i] + lfoInc;
          if (ph >= 1) ph -= 1;
          modPhase[i] = ph;
          const mod = Math.sin(TWO_PI * ph) * modSamples;
          const d = clampNum(lineLen[i] + mod, 4, maxLine - 4);
          let yl = readLine(bufL[i], lineW[i], d, maxLine);
          let yr = readLine(bufR[i], lineW[i], d, maxLine);
          lpL[i] += dampC * (yl - lpL[i]);
          lpR[i] += dampC * (yr - lpR[i]);
          yl = drive > 1 ? Math.tanh(lpL[i] * drive) / drive : lpL[i];
          yr = drive > 1 ? Math.tanh(lpR[i] * drive) / drive : lpR[i];
          outLL[i] = yl;
          outRR[i] = yr;
          tmpL[i] = yl;
          tmpR[i] = yr;
        }
        wht(tmpL);
        wht(tmpR);
        let sumL = 0;
        let sumR = 0;
        for (let i = 0; i < LINES; i++) {
          sumL += outLL[i];
          sumR += outRR[i];
          const w = lineW[i];
          bufL[i][w] = tmpL[i] * fbGain[i] + PAT_L[i] * dl * 0.42;
          bufR[i][w] = tmpR[i] * fbGain[i] + PAT_R[i] * dr * 0.42;
          lineW[i] = w + 1 >= maxLine ? 0 : w + 1;
        }
        let wetL = sumL * 0.38;
        let wetR = sumR * 0.38;
        hcL += hcC * (wetL - hcL);
        hcR += hcC * (wetR - hcR);
        const hpLout = hpC * (hpOutL + hcL - hpInL);
        const hpRout = hpC * (hpOutR + hcR - hpInR);
        hpInL = hcL; hpInR = hcR;
        hpOutL = hpLout; hpOutR = hpRout;
        let yl = dryL * (1 - mix) + hpLout * mix;
        let yr = dryR * (1 - mix) + hpRout * mix;
        if (yl > 1.5) yl = 1.5 + Math.tanh(yl - 1.5) * 0.1;
        else if (yl < -1.5) yl = -1.5 - Math.tanh(-yl - 1.5) * 0.1;
        if (yr > 1.5) yr = 1.5 + Math.tanh(yr - 1.5) * 0.1;
        else if (yr < -1.5) yr = -1.5 - Math.tanh(-yr - 1.5) * 0.1;
        outL[n] = Number.isFinite(yl) ? yl : 0;
        if (outR) outR[n] = Number.isFinite(yr) ? yr : 0;
        const lv = Math.max(Math.abs(yl), Math.abs(yr));
        if (lv > maxLevel) maxLevel = lv;
      }

      this._preW = preW;
      this._hpInL = hpInL; this._hpOutL = hpOutL; this._hpInR = hpInR; this._hpOutR = hpOutR;
      this._hcL = hcL; this._hcR = hcR;
      this._meterLevel = this._meterLevel * 0.78 + Math.min(1, maxLevel) * 0.22;
      this._blocks++;
      if (this._blocks >= 6) {
        this._blocks = 0;
        try {
          this.port.postMessage({ __ppMeter: { level: this._meterLevel, mode, color } });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdVintageSpaceProcessor) {
    ModuleScope.PocketProdVintageSpaceProcessor = PocketProdVintageSpaceProcessor;
    worklet.registerProcessor(moduleId, PocketProdVintageSpaceProcessor);
  }
  return PocketProdVintageSpaceProcessor;
};

