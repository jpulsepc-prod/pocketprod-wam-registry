/**
 * resotame - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getResotameProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const PI = Math.PI;
  const TWO_PI = Math.PI * 2;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const FFT_SIZE = 1024;
  const HOP = 256;
  const HALF = FFT_SIZE / 2;

  const fft = (re, im, inverse) => {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        const tr = re[i]; re[i] = re[j]; re[j] = tr;
        const ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (inverse ? TWO_PI : -TWO_PI) / len;
      const wr = Math.cos(ang);
      const wi = Math.sin(ang);
      const half = len >> 1;
      for (let i = 0; i < n; i += len) {
        let cr = 1;
        let ci = 0;
        for (let j = 0; j < half; j++) {
          const a = i + j;
          const b = a + half;
          const ur = re[a], ui = im[a];
          const vr = re[b] * cr - im[b] * ci;
          const vi = re[b] * ci + im[b] * cr;
          re[a] = ur + vr; im[a] = ui + vi;
          re[b] = ur - vr; im[b] = ui - vi;
          const ncr = cr * wr - ci * wi;
          ci = cr * wi + ci * wr;
          cr = ncr;
        }
      }
    }
    if (inverse) {
      for (let i = 0; i < n; i++) {
        re[i] /= n;
        im[i] /= n;
      }
    }
  };

  class PocketProdResotameProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        depth: new WamParameterInfo('depth', { type: 'float', label: 'Depth', defaultValue: 0.65, minValue: 0, maxValue: 1, units: '' }),
        sharpness: new WamParameterInfo('sharpness', { type: 'float', label: 'Sharpness', defaultValue: 0.55, minValue: 0, maxValue: 1, units: '' }),
        selectivity: new WamParameterInfo('selectivity', { type: 'float', label: 'Selectivity', defaultValue: 0.5, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      this._window = new Float32Array(FFT_SIZE);
      for (let i = 0; i < FFT_SIZE; i++) this._window[i] = 0.5 - 0.5 * Math.cos((TWO_PI * i) / FFT_SIZE);
      this._inRingL = new Float32Array(FFT_SIZE);
      this._inRingR = new Float32Array(FFT_SIZE);
      this._outRingL = new Float32Array(FFT_SIZE);
      this._outRingR = new Float32Array(FFT_SIZE);
      this._inW = 0;
      this._outR = 0;
      this._hopPhase = 0;
      this._reL = new Float32Array(FFT_SIZE);
      this._imL = new Float32Array(FFT_SIZE);
      this._reR = new Float32Array(FFT_SIZE);
      this._imR = new Float32Array(FFT_SIZE);
      this._mag = new Float32Array(HALF + 1);
      this._rawGain = new Float32Array(HALF + 1);
      this._smoothGain = new Float32Array(HALF + 1);
      this._gainState = new Float32Array(HALF + 1);
      this._gainState.fill(1);
      this._curve = new Float32Array(32);
      this._k0 = Math.max(2, Math.min(HALF - 2, Math.round((2000 * FFT_SIZE) / sr)));
      this._k1 = Math.max(this._k0 + 2, Math.min(HALF - 1, Math.round((10000 * FFT_SIZE) / sr)));
      this._frames = 0;
      this._blocks = 0;
    }

    _processFrame(depth, sharpness, selectivity) {
      const N = FFT_SIZE;
      const inW = this._inW;
      const outR = this._outR;
      const win = this._window;
      const inL = this._inRingL, inR = this._inRingR;
      const reL = this._reL, imL = this._imL, reR = this._reR, imR = this._imR;
      for (let i = 0; i < N; i++) {
        const idx = (inW + i) % N;
        const w = win[i];
        reL[i] = inL[idx] * w; imL[i] = 0;
        reR[i] = inR[idx] * w; imR[i] = 0;
      }
      fft(reL, imL, false);
      fft(reR, imR, false);
      const mag = this._mag;
      for (let k = 0; k <= HALF; k++) {
        const l2 = reL[k] * reL[k] + imL[k] * imL[k];
        const r2 = reR[k] * reR[k] + imR[k] * imR[k];
        mag[k] = Math.sqrt((l2 + r2) * 0.5);
      }
      const k0 = this._k0;
      const k1 = this._k1;
      const raw = this._rawGain;
      raw.fill(1);
      const depthDb = depth * 18;
      const thr = 1.35 + (1 - selectivity) * 0.9;
      const wd = 6;
      for (let k = k0; k <= k1; k++) {
        let sum = 0;
        let cnt = 0;
        const lo = Math.max(k0, k - wd);
        const hi = Math.min(k1, k + wd);
        for (let j = lo; j <= hi; j++) {
          if (Math.abs(j - k) > 1) {
            sum += mag[j];
            cnt++;
          }
        }
        const base = sum / Math.max(1, cnt);
        const ratio = mag[k] / (base + 1e-7);
        if (ratio > thr) {
          const strength = Math.min(1, ((ratio - thr) / thr) * 1.8);
          const attDb = depthDb * strength;
          raw[k] = Math.pow(10, -attDb / 20);
        }
      }
      // Frequency smoothing: Selectivity narrows the suppression around each peak.
      const sm = this._smoothGain;
      sm.fill(1);
      const rad = Math.round(1 + (1 - selectivity) * 5);
      for (let k = k0; k <= k1; k++) {
        let sum = 0;
        let wt = 0;
        const lo = Math.max(k0, k - rad);
        const hi = Math.min(k1, k + rad);
        for (let j = lo; j <= hi; j++) {
          const w = 1 - Math.abs(j - k) / (rad + 1);
          sum += raw[j] * w;
          wt += w;
        }
        sm[k] = sum / wt;
      }
      // Temporal smoothing: Sharpness sets how fast the suppressor reacts.
      const attC = 0.25 + sharpness * 0.65;
      const relC = 0.05 + sharpness * 0.25;
      const gs = this._gainState;
      let maxAtt = 0;
      for (let k = 0; k <= HALF; k++) {
        const target = k >= k0 && k <= k1 ? sm[k] : 1;
        const cur = gs[k];
        const next = cur + (target - cur) * (target < cur ? attC : relC);
        gs[k] = next;
        if (next < 0.999) {
          const att = -20 * Math.log10(Math.max(1e-4, next));
          if (att > maxAtt) maxAtt = att;
        }
      }
      // Apply symmetric gain to both channels.
      for (let k = 0; k <= HALF; k++) {
        const g = gs[k];
        reL[k] *= g; imL[k] *= g;
        reR[k] *= g; imR[k] *= g;
        if (k > 0 && k < HALF) {
          const rk = N - k;
          reL[rk] *= g; imL[rk] *= g;
          reR[rk] *= g; imR[rk] *= g;
        }
      }
      fft(reL, imL, true);
      fft(reR, imR, true);
      const outL = this._outRingL, outRr = this._outRingR;
      const norm = 2 / 3;
      for (let i = 0; i < N; i++) {
        const idx = (outR + i) % N;
        const w = win[i] * norm;
        outL[idx] += reL[i] * w;
        outRr[idx] += reR[i] * w;
      }
      // Build live suppression curve (32 bands across 2-10 kHz, positive dB).
      const curve = this._curve;
      for (let b = 0; b < 32; b++) {
        const k = Math.round(k0 + (b / 31) * (k1 - k0));
        curve[b] = -20 * Math.log10(Math.max(1e-4, gs[k]));
      }
      this._frames++;
      if (this._frames >= 3) {
        this._frames = 0;
        try {
          this.port.postMessage({ __ppMeter: { curve: Array.from(curve), reduction: maxAtt } });
        } catch {
          // Port is closed.
        }
      }
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const depth = clampNum(at('depth'), 0, 1);
      const sharpness = clampNum(at('sharpness'), 0, 1);
      const selectivity = clampNum(at('selectivity'), 0, 1);
      const hasInput = Boolean(input && input.length > 0);
      const inL = hasInput ? input[0] : null;
      const inR = hasInput && input.length > 1 ? input[1] : inL;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      const N = FFT_SIZE;
      const inRingL = this._inRingL, inRingR = this._inRingR;
      const outRingL = this._outRingL, outRingR = this._outRingR;
      let inW = this._inW;
      let outRIdx = this._outR;
      let hop = this._hopPhase;

      for (let n = startSample; n < endSample; n++) {
        const rawL = inL ? inL[n] : 0;
        const rawR = inR ? inR[n] : rawL;
        inRingL[inW] = Number.isFinite(rawL) ? rawL : 0;
        inRingR[inW] = Number.isFinite(rawR) ? rawR : 0;
        inW = (inW + 1) % N;
        let yl = outRingL[outRIdx];
        let yr = outRingR[outRIdx];
        outRingL[outRIdx] = 0;
        outRingR[outRIdx] = 0;
        outRIdx = (outRIdx + 1) % N;
        outL[n] = Number.isFinite(yl) ? yl : 0;
        if (outR) outR[n] = Number.isFinite(yr) ? yr : 0;
        hop++;
        if (hop >= HOP) {
          hop = 0;
          this._inW = inW;
          this._outR = outRIdx;
          this._processFrame(depth, sharpness, selectivity);
        }
      }
      this._inW = inW;
      this._outR = outRIdx;
      this._hopPhase = hop;
    }
  }

  if (!ModuleScope.PocketProdResotameProcessor) {
    ModuleScope.PocketProdResotameProcessor = PocketProdResotameProcessor;
    worklet.registerProcessor(moduleId, PocketProdResotameProcessor);
  }
  return PocketProdResotameProcessor;
};

