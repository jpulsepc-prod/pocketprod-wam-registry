/**
 * waveshaper-pro - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getWaveShaperProProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const PI = Math.PI;
  const RATE_BEATS = [1, 2, 4, 8];
  const DEFAULT_CURVE = [0.04, 0.04, 0.12, 0.34, 0.62, 0.84, 0.95, 1, 1, 1, 0.98, 0.86, 0.66, 0.42, 0.2, 0.07];
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const softLimit = (x) => {
    if (x > 1) return 1 + Math.tanh(x - 1) * 0.12;
    if (x < -1) return -1 - Math.tanh(-x - 1) * 0.12;
    return x;
  };

  class PocketProdWaveShaperProProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      const params = {
        mode: new WamParameterInfo('mode', { type: 'choice', label: 'Shaper Mode', defaultValue: 0, minValue: 0, maxValue: 3, choices: ['Volume', 'Filter Cutoff', 'Pan', 'Time Stutter'] }),
        rate: new WamParameterInfo('rate', { type: 'choice', label: 'Sync Rate', defaultValue: 2, minValue: 0, maxValue: 3, choices: ['1/4', '1/2', '1 Bar', '2 Bars'] }),
        band: new WamParameterInfo('band', { type: 'choice', label: 'Band Focus', defaultValue: 0, minValue: 0, maxValue: 3, choices: ['All Bands', 'Low', 'Mid', 'High'] }),
        tempo: new WamParameterInfo('tempo', { type: 'float', label: 'Tempo (Sync)', defaultValue: 120, minValue: 70, maxValue: 180, exponent: 0.4, units: 'BPM' }),
        depth: new WamParameterInfo('depth', { type: 'float', label: 'Depth', defaultValue: 0.78, minValue: 0, maxValue: 1, units: '' }),
        mix: new WamParameterInfo('mix', { type: 'float', label: 'Mix', defaultValue: 1, minValue: 0, maxValue: 1, units: '' }),
      };
      for (let i = 0; i < 16; i++) {
        params['p' + i] = new WamParameterInfo('p' + i, { type: 'float', label: 'Curve ' + (i + 1), defaultValue: DEFAULT_CURVE[i], minValue: 0, maxValue: 1 });
      }
      return params;
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      const ringSize = Math.ceil(sr * 3.2) + 32;
      this._ringSize = ringSize;
      this._ringL = new Float32Array(ringSize);
      this._ringR = new Float32Array(ringSize);
      this._write = 0;
      this._phase = 0;
      this._stutActive = false;
      this._stutEnd = 0;
      this._stutPos = 0;
      this._stutLen = Math.max(64, Math.floor(sr * 0.06));
      this._curve = new Float32Array(16);
      this._bandL = new Float32Array(3);
      this._bandR = new Float32Array(3);
      this._sel = new Uint8Array(3);
      this._f1L = new Float64Array(3);
      this._f2L = new Float64Array(3);
      this._f1R = new Float64Array(3);
      this._f2R = new Float64Array(3);
      this._split = { lo1L: 0, lo2L: 0, mid1L: 0, mid2L: 0, lo1R: 0, lo2R: 0, mid1R: 0, mid2R: 0 };
      this._blocks = 0;
      this._meter = { phase: 0, mode: 0, band: 0, gain: 1, cutoff: 14000, pan: 0 };
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = this._sr || worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const mode = clampNum(Math.round(at('mode')), 0, 3);
      const rateIdx = clampNum(Math.round(at('rate')), 0, 3);
      const bandFocus = clampNum(Math.round(at('band')), 0, 3);
      const tempo = clampNum(at('tempo'), 70, 180);
      const depth = clampNum(at('depth'), 0, 1);
      const mix = clampNum(at('mix'), 0, 1);

      const curve = this._curve;
      for (let i = 0; i < 16; i++) {
        const id = 'p' + i;
        const v = p[id] ? p[id].values[startSample] : DEFAULT_CURVE[i];
        curve[i] = clampNum(Number.isFinite(v) ? v : DEFAULT_CURVE[i], 0, 1);
      }

      const cycleSec = Math.max(0.04, (60 / tempo) * RATE_BEATS[rateIdx]);
      const phaseInc = 1 / (cycleSec * sr);
      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      const dryLeft = hasInput ? input[0] : null;
      const dryRight = hasInput && inCh > 1 ? input[1] : dryLeft;

      const wLow = bandFocus === 0 || bandFocus === 1 ? 1 : 0;
      const wMid = bandFocus === 0 || bandFocus === 2 ? 1 : 0;
      const wHigh = bandFocus === 0 || bandFocus === 3 ? 1 : 0;
      const selBand = this._sel;
      selBand[0] = wLow; selBand[1] = wMid; selBand[2] = wHigh;
      const bandL = this._bandL;
      const bandR = this._bandR;

      // Two TPT low-pass split points: 220 Hz (low/rest) and 2.8 kHz (mid/high).
      const mkSplit = (hz) => {
        const g = Math.tan((PI * hz) / sr);
        const k = 1.4142;
        const a1 = 1 / (1 + g * (g + k));
        const a2 = g * a1;
        return { a1, a2, a3: g * a2 };
      };
      const loC = mkSplit(220);
      const midC = mkSplit(2800);
      const sp = this._split;
      let lo1L = sp.lo1L, lo2L = sp.lo2L, mid1L = sp.mid1L, mid2L = sp.mid2L;
      let lo1R = sp.lo1R, lo2R = sp.lo2R, mid1R = sp.mid1R, mid2R = sp.mid2R;
      const f1L = this._f1L, f2L = this._f2L, f1R = this._f1R, f2R = this._f2R;
      const ringL = this._ringL;
      const ringR = this._ringR;
      const ringSize = this._ringSize;
      let write = this._write;
      let phase = this._phase;
      let stutActive = this._stutActive;
      let stutEnd = this._stutEnd;
      let stutPos = this._stutPos;
      let stutLen = this._stutLen;

      // Filter mode coefficients (updated every 8 samples).
      let a1F = 1, a2F = 0, a3F = 0;
      let lastCut = 14000;
      let lastCv = 0;
      let lastPan = 0;
      let lastGain = 1;
      const updateFilter = (cv) => {
        const cut = 14000 * Math.pow(180 / 14000, depth * (1 - cv));
        lastCut = clampNum(cut, 60, Math.min(16000, sr * 0.45));
        const g = Math.tan((PI * lastCut) / sr);
        const k = 1.15;
        a1F = 1 / (1 + g * (g + k));
        a2F = g * a1F;
        a3F = g * a2F;
      };
      updateFilter(0);

      const readRing = (buf, pos) => {
        let q = pos % ringSize;
        if (q < 0) q += ringSize;
        const i0 = q | 0;
        const fr = q - i0;
        const i1 = i0 + 1 >= ringSize ? 0 : i0 + 1;
        const s0 = buf[i0];
        const s1 = buf[i1];
        return s0 + (s1 - s0) * fr;
      };

      for (let n = startSample; n < endSample; n++) {
        const rawL = dryLeft ? dryLeft[n] : 0;
        const rawR = dryRight ? dryRight[n] : rawL;
        const dryL = Number.isFinite(rawL) ? rawL : 0;
        const dryR = Number.isFinite(rawR) ? rawR : 0;

        // 3-band split.
        let v3 = dryL - lo2L;
        let v1 = loC.a1 * lo1L + loC.a2 * v3;
        let v2 = lo2L + loC.a2 * lo1L + loC.a3 * v3;
        lo1L = 2 * v1 - lo1L;
        lo2L = 2 * v2 - lo2L;
        const lowL = v2;
        const restL = dryL - lowL;
        v3 = restL - mid2L;
        v1 = midC.a1 * mid1L + midC.a2 * v3;
        v2 = mid2L + midC.a2 * mid1L + midC.a3 * v3;
        mid1L = 2 * v1 - mid1L;
        mid2L = 2 * v2 - mid2L;
        const midL = v2;
        const highL = restL - midL;

        v3 = dryR - lo2R;
        v1 = loC.a1 * lo1R + loC.a2 * v3;
        v2 = lo2R + loC.a2 * lo1R + loC.a3 * v3;
        lo1R = 2 * v1 - lo1R;
        lo2R = 2 * v2 - lo2R;
        const lowR = v2;
        const restR = dryR - lowR;
        v3 = restR - mid2R;
        v1 = midC.a1 * mid1R + midC.a2 * v3;
        v2 = mid2R + midC.a2 * mid1R + midC.a3 * v3;
        mid1R = 2 * v1 - mid1R;
        mid2R = 2 * v2 - mid2R;
        const midR = v2;
        const highR = restR - midR;

        // Curve lookup (16 points centered in each 1/16 segment, periodic).
        const cx = phase * 16 - 0.5;
        let ci = Math.floor(cx);
        const cf = cx - ci;
        ci = ((ci % 16) + 16) % 16;
        const cj = (ci + 1) & 15;
        const cv = curve[ci] + (curve[cj] - curve[ci]) * cf;
        lastCv = cv;
        lastPan = (cv * 2 - 1) * depth;

        let fxL = 0;
        let fxR = 0;
        if (mode === 0) {
          const g = 1 - depth * (1 - cv);
          lastGain = g;
          fxL = lowL * (wLow ? g : 1) + midL * (wMid ? g : 1) + highL * (wHigh ? g : 1);
          fxR = lowR * (wLow ? g : 1) + midR * (wMid ? g : 1) + highR * (wHigh ? g : 1);
        } else if (mode === 1) {
          if ((n & 7) === 0) updateFilter(cv);
          bandL[0] = lowL; bandL[1] = midL; bandL[2] = highL;
          bandR[0] = lowR; bandR[1] = midR; bandR[2] = highR;
          for (let b = 0; b < 3; b++) {
            if (selBand[b]) {
              let q3 = bandL[b] - f2L[b];
              let q1 = a1F * f1L[b] + a2F * q3;
              let q2 = f2L[b] + a2F * f1L[b] + a3F * q3;
              f1L[b] = 2 * q1 - f1L[b];
              f2L[b] = 2 * q2 - f2L[b];
              fxL += q2;
              q3 = bandR[b] - f2R[b];
              q1 = a1F * f1R[b] + a2F * q3;
              q2 = f2R[b] + a2F * f1R[b] + a3F * q3;
              f1R[b] = 2 * q1 - f1R[b];
              f2R[b] = 2 * q2 - f2R[b];
              fxR += q2;
            } else {
              fxL += bandL[b];
              fxR += bandR[b];
            }
          }
          lastGain = 1;
        } else if (mode === 2) {
          const ang = (lastPan + 1) * PI * 0.25;
          const pL = Math.SQRT2 * Math.cos(ang);
          const pR = Math.SQRT2 * Math.sin(ang);
          const selL = lowL * wLow + midL * wMid + highL * wHigh;
          const unselL = lowL * (1 - wLow) + midL * (1 - wMid) + highL * (1 - wHigh);
          const selR = lowR * wLow + midR * wMid + highR * wHigh;
          const unselR = lowR * (1 - wLow) + midR * (1 - wMid) + highR * (1 - wHigh);
          fxL = selL * pL + unselL;
          fxR = selR * pR + unselR;
          lastGain = 1;
        } else {
          const selL = lowL * wLow + midL * wMid + highL * wHigh;
          const unselL = lowL * (1 - wLow) + midL * (1 - wMid) + highL * (1 - wHigh);
          const selR = lowR * wLow + midR * wMid + highR * wHigh;
          const unselR = lowR * (1 - wLow) + midR * (1 - wMid) + highR * (1 - wHigh);
          ringL[write] = selL;
          ringR[write] = selR;
          const stutterAmt = clampNum((0.5 - cv) * 2, 0, 1);
          let procL = selL;
          let procR = selR;
          if (stutterAmt > 0.001 && depth > 0.001) {
            if (!stutActive) {
              stutActive = true;
              stutEnd = write;
              stutPos = 0;
              stutLen = Math.max(64, Math.floor((sr * (60 / tempo)) / 8));
            }
            const start = stutEnd - stutLen;
            const sl = readRing(ringL, start + stutPos);
            const sr2 = readRing(ringR, start + stutPos);
            const blend = clampNum(stutterAmt * depth, 0, 1);
            procL = selL + (sl - selL) * blend;
            procR = selR + (sr2 - selR) * blend;
            stutPos++;
            if (stutPos >= stutLen) stutPos = 0;
          } else {
            stutActive = false;
          }
          fxL = unselL + procL;
          fxR = unselR + procR;
          lastGain = 1;
        }

        let finalL = dryL * (1 - mix) + fxL * mix;
        let finalR = dryR * (1 - mix) + fxR * mix;
        if (!Number.isFinite(finalL)) finalL = 0;
        if (!Number.isFinite(finalR)) finalR = 0;
        outL[n] = softLimit(finalL);
        if (outR) outR[n] = softLimit(finalR);

        write++;
        if (write >= ringSize) write = 0;
        phase += phaseInc;
        if (phase >= 1) phase -= 1;
      }

      this._split.lo1L = lo1L; this._split.lo2L = lo2L; this._split.mid1L = mid1L; this._split.mid2L = mid2L;
      this._split.lo1R = lo1R; this._split.lo2R = lo2R; this._split.mid1R = mid1R; this._split.mid2R = mid2R;
      this._write = write;
      this._phase = phase;
      this._stutActive = stutActive;
      this._stutEnd = stutEnd;
      this._stutPos = stutPos;
      this._stutLen = stutLen;
      this._meter.phase = phase;
      this._meter.mode = mode;
      this._meter.band = bandFocus;
      this._meter.gain = lastGain;
      this._meter.cutoff = lastCut;
      this._meter.pan = lastPan;

      this._blocks++;
      if (this._blocks >= 5) {
        this._blocks = 0;
        try {
          this.port.postMessage({ __ppMeter: { phase, mode, band: bandFocus, gain: lastGain, cutoff: lastCut, pan: lastPan, cv: lastCv } });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdWaveShaperProProcessor) {
    ModuleScope.PocketProdWaveShaperProProcessor = PocketProdWaveShaperProProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdWaveShaperProProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdWaveShaperProProcessor;
};

