/**
 * stereoscope-imager - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getStereoScopeImagerProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TWO_PI = Math.PI * 2;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const AP_TIMES = [0.0053, 0.0079, 0.0113, 0.0161];
  const DIFF_HZ = 160;

  class PocketProdStereoScopeImagerProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        width: new WamParameterInfo('width', { type: 'float', label: 'Width', defaultValue: 1, minValue: 0, maxValue: 2, units: '%' }),
        stereoize: new WamParameterInfo('stereoize', { type: 'float', label: 'Stereoize', defaultValue: 0.25, minValue: 0, maxValue: 1 }),
        output: new WamParameterInfo('output', { type: 'float', label: 'Output', defaultValue: 0, minValue: -12, maxValue: 12, units: 'dB' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._apBuffers = [];
      this._apIdx = [];
      for (let i = 0; i < AP_TIMES.length; i++) {
        const len = Math.max(8, Math.round(AP_TIMES[i] * sr));
        this._apBuffers.push(new Float32Array(len));
        this._apIdx.push(0);
      }
      this._apG = 0.52;
      this._hpPrevIn = 0;
      this._hpPrevOut = 0;
      this._hpCoef = Math.exp((-TWO_PI * DIFF_HZ) / sr);
      this._widthSm = 1;
      this._stereoSm = 0.25;
      this._outSm = 1;
      this._corr = 0;
      this._mL = 0;
      this._mR = 0;
      this._mMid = 0;
      this._mSide = 0;
      this._points = [];
      this._blocks = 0;
      this._primed = false;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const widthT = clampNum(at('width'), 0, 2);
      const stereoT = clampNum(at('stereoize'), 0, 1);
      const outDb = clampNum(at('output'), -12, 12);
      const outT = Math.pow(10, outDb / 20);
      const hasInput = Boolean(input && input.length > 0);
      const inL = hasInput ? input[0] : null;
      const inR = hasInput && input.length > 1 ? input[1] : inL;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;

      const apBuffers = this._apBuffers;
      const apIdx = this._apIdx;
      const apG = this._apG;
      const nAp = apBuffers.length;
      const hpCoef = this._hpCoef;
      let hpPrevIn = this._hpPrevIn;
      let hpPrevOut = this._hpPrevOut;
      let widthSm = this._widthSm;
      let stereoSm = this._stereoSm;
      let outSm = this._outSm;
      if (!this._primed) {
        widthSm = widthT;
        stereoSm = stereoT;
        outSm = outT;
        this._primed = true;
      }
      const smC = 0.008;

      let sumLR = 0;
      let sumL2 = 0;
      let sumR2 = 0;
      let sumM2 = 0;
      let sumS2 = 0;
      const blockLen = endSample - startSample;
      const stride = Math.max(1, Math.floor(blockLen / 16));

      for (let n = startSample; n < endSample; n++) {
        const rawL = inL ? inL[n] : 0;
        const rawR = inR ? inR[n] : rawL;
        const l = Number.isFinite(rawL) ? rawL : 0;
        const r = Number.isFinite(rawR) ? rawR : 0;
        widthSm += (widthT - widthSm) * smC;
        stereoSm += (stereoT - stereoSm) * smC;
        outSm += (outT - outSm) * smC;

        const mid = (l + r) * 0.5;
        const side = (l - r) * 0.5;

        // Phase-safe micro-diffuser: decorrelated, high-passed copy of mid
        // added only to the side signal, so the mono sum stays unchanged.
        let apOut = mid;
        for (let a = 0; a < nAp; a++) {
          const buf = apBuffers[a];
          const idx = apIdx[a];
          const delayed = buf[idx];
          const y = -apG * apOut + delayed;
          buf[idx] = apOut + apG * y;
          apIdx[a] = idx + 1 >= buf.length ? 0 : idx + 1;
          apOut = y;
        }
        const diffRaw = apOut - mid;
        const hpOut = hpCoef * (hpPrevOut + diffRaw - hpPrevIn);
        hpPrevIn = diffRaw;
        hpPrevOut = hpOut;
        const sideNew = side * widthSm + stereoSm * 0.44 * hpOut;

        let yl = (mid + sideNew) * outSm;
        let yr = (mid - sideNew) * outSm;
        if (!Number.isFinite(yl)) yl = 0;
        if (!Number.isFinite(yr)) yr = 0;
        outL[n] = yl;
        if (outR) outR[n] = yr;

        sumLR += yl * yr;
        sumL2 += yl * yl;
        sumR2 += yr * yr;
        sumM2 += mid * mid;
        sumS2 += sideNew * sideNew;

        if ((n - startSample) % stride === 0 && this._points.length < 64) {
          this._points.push(clampNum(yl, -2, 2), clampNum(yr, -2, 2));
        }
      }

      this._widthSm = widthSm;
      this._stereoSm = stereoSm;
      this._outSm = outSm;
      this._hpPrevIn = hpPrevIn;
      this._hpPrevOut = hpPrevOut;

      this._blocks++;
      const inv = 1 / Math.max(1, blockLen);
      const rmsL = Math.sqrt(sumL2 * inv);
      const rmsR = Math.sqrt(sumR2 * inv);
      const rmsM = Math.sqrt(sumM2 * inv);
      const rmsS = Math.sqrt(sumS2 * inv);
      this._mL = this._mL * 0.6 + rmsL * 0.4;
      this._mR = this._mR * 0.6 + rmsR * 0.4;
      this._mMid = this._mMid * 0.6 + rmsM * 0.4;
      this._mSide = this._mSide * 0.6 + rmsS * 0.4;
      if (sumL2 > 1e-12 && sumR2 > 1e-12) {
        const corr = clampNum(sumLR / Math.sqrt(sumL2 * sumR2), -1, 1);
        this._corr = this._corr * 0.7 + corr * 0.3;
      } else {
        this._corr *= 0.9;
      }

      if (this._blocks >= 2) {
        this._blocks = 0;
        const points = this._points;
        this._points = [];
        try {
          this.port.postMessage({
            __ppMeter: {
              points,
              corr: clampNum(this._corr, -1, 1),
              mid: this._mMid,
              side: this._mSide,
              l: this._mL,
              r: this._mR,
            },
          });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdStereoScopeImagerProcessor) {
    ModuleScope.PocketProdStereoScopeImagerProcessor = PocketProdStereoScopeImagerProcessor;
    worklet.registerProcessor(moduleId, PocketProdStereoScopeImagerProcessor);
  }
  return PocketProdStereoScopeImagerProcessor;
};

