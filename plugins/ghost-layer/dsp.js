/**
 * ghost-layer - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getGhostLayerProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;

  class PocketProdGhostLayerProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        width: new WamParameterInfo('width', { type: 'float', label: 'Width', defaultValue: 0.7, minValue: 0, maxValue: 1, units: '' }),
        detune: new WamParameterInfo('detune', { type: 'float', label: 'Detune', defaultValue: 12, minValue: 5, maxValue: 25, units: 'ct' }),
        haas: new WamParameterInfo('haas', { type: 'float', label: 'Haas', defaultValue: 18, minValue: 10, maxValue: 35, units: 'ms' }),
        lowCut: new WamParameterInfo('lowCut', { type: 'float', label: 'Low-Cut', defaultValue: 120, minValue: 40, maxValue: 400, exponent: 0.4, units: 'Hz' }),
        mix: new WamParameterInfo('mix', { type: 'float', label: 'Mix', defaultValue: 0.4, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      let size = 1;
      const need = Math.ceil(sr * 0.16) + 2048;
      while (size < need) size <<= 1;
      this._size = size;
      this._mask = size - 1;
      this._buf = new Float32Array(size);
      this._w = 0;
      // Pitch-shifter read phases for voice A (+detune) and voice B (-detune).
      this._phA = 0;
      this._phB = 0.5;
      // 2-pole high-pass state-variable filter states: [ic1L, ic2L, ic1R, ic2R].
      this._hp = [0, 0, 0, 0];
      // First-order all-pass states on the side signal: [x1, y1, x2, y2].
      this._ap = [0, 0, 0, 0];
      // Stereo correlation accumulators and output peak followers.
      this._ll = 0;
      this._rr = 0;
      this._lr = 0;
      this._envL = 0;
      this._envR = 0;
      this._meter = { corr: 0, left: 0, right: 0 };
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const width = Math.max(0, Math.min(1, at('width')));
      const detune = Math.max(0, Math.min(60, at('detune')));
      const haasMs = Math.max(1, Math.min(60, at('haas')));
      const lowCut = Math.max(20, Math.min(2000, at('lowCut')));
      const mix = Math.max(0, Math.min(1, at('mix')));
      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const channels = Math.min(2, output.length);
      const outL = output[0];
      const outR = channels > 1 ? output[1] : null;
      const buf = this._buf;
      const size = this._size;
      const mask = this._mask;

      // Dual-tap delay-line pitch shifter: 22 ms window, taps half a window apart.
      const W = Math.max(256, sr * 0.022);
      const invW = 1 / W;
      const ratioA = Math.pow(2, detune / 1200);
      const ratioB = 1 / ratioA;
      // Reading speed is r, so the delay ramp per sample is (1 - r) / W.
      const advA = (1 - ratioA) * invW;
      const advB = (1 - ratioB) * invW;
      const hA = (haasMs / 1000) * sr;
      const hB = (haasMs * 1.3 / 1000) * sr;
      let phA = this._phA;
      let phB = this._phB;

      // Low-cut: TPT state-variable high-pass (Q = 0.707) on each wet channel.
      const g = Math.tan((Math.PI * lowCut) / sr);
      const k = 1.4142;
      const a1 = 1 / (1 + g * (g + k));
      const a2 = g * a1;
      const a3 = g * a2;
      let ic1L = this._hp[0];
      let ic2L = this._hp[1];
      let ic1R = this._hp[2];
      let ic2R = this._hp[3];

      // Mono-safe all-pass spreader on the side component: two unity-magnitude all-pass
      // filters with different coefficients widen the image while the mono sum stays 2*mid.
      const apCoefA = 0.55;
      const apCoefB = -0.35;
      let ax1 = this._ap[0];
      let ay1 = this._ap[1];
      let ax2 = this._ap[2];
      let ay2 = this._ap[3];

      let w = this._w;
      let ll = this._ll;
      let rr = this._rr;
      let lr = this._lr;
      let envL = this._envL;
      let envR = this._envR;
      const powCoef = 1 - Math.exp(-1 / (0.25 * sr));
      const peakDecay = Math.exp(-1 / (0.15 * sr));

      const readAt = (delay) => {
        let pos = w - delay;
        if (pos < 0) pos += size;
        const i0 = pos | 0;
        const fr = pos - i0;
        const s0 = buf[i0 & mask];
        const s1 = buf[(i0 + 1) & mask];
        return s0 + (s1 - s0) * fr;
      };
      const softLimit = (x) => {
        if (x > 0.95) return 0.95 + Math.tanh((x - 0.95) * 2) * 0.25;
        if (x < -0.95) return -0.95 - Math.tanh((-x - 0.95) * 2) * 0.25;
        return x;
      };
      const PI = Math.PI;

      for (let n = startSample; n < endSample; n++) {
        const rawL = hasInput ? input[0][n] : 0;
        const rawR = hasInput && inCh > 1 ? input[1][n] : rawL;
        const dryL = Number.isFinite(rawL) ? rawL : 0;
        const dryR = Number.isFinite(rawR) ? rawR : 0;
        const mono = (dryL + dryR) * 0.5;
        w = (w + 1) & mask;
        buf[w] = mono;

        // Voice A: shifted up by detune cents, delayed by haas ms.
        const sinA = Math.sin(PI * phA);
        const gainA1 = sinA * sinA;
        const gainA2 = 1 - gainA1;
        let phA2 = phA + 0.5;
        if (phA2 >= 1) phA2 -= 1;
        const voiceA = readAt(hA + phA * W) * gainA1 + readAt(hA + phA2 * W) * gainA2;
        phA += advA;
        if (phA >= 1) phA -= 1;
        else if (phA < 0) phA += 1;

        // Voice B: shifted down by detune cents, delayed by haas * 1.3 ms.
        const sinB = Math.sin(PI * phB);
        const gainB1 = sinB * sinB;
        const gainB2 = 1 - gainB1;
        let phB2 = phB + 0.5;
        if (phB2 >= 1) phB2 -= 1;
        const voiceB = readAt(hB + phB * W) * gainB1 + readAt(hB + phB2 * W) * gainB2;
        phB += advB;
        if (phB >= 1) phB -= 1;
        else if (phB < 0) phB += 1;

        // Voice A leans left, voice B leans right, with a small centred connection layer.
        const wetL0 = mono * 0.3 + voiceA * 0.92 + voiceB * 0.38;
        const wetR0 = mono * 0.3 + voiceA * 0.38 + voiceB * 0.92;

        // Low-cut high-pass, left.
        let v3 = wetL0 - ic2L;
        let v1 = a1 * ic1L + a2 * v3;
        let v2 = ic2L + a2 * ic1L + a3 * v3;
        ic1L = 2 * v1 - ic1L;
        ic2L = 2 * v2 - ic2L;
        const hpL = wetL0 - k * v1 - v2;

        // Low-cut high-pass, right.
        v3 = wetR0 - ic2R;
        v1 = a1 * ic1R + a2 * v3;
        v2 = ic2R + a2 * ic1R + a3 * v3;
        ic1R = 2 * v1 - ic1R;
        ic2R = 2 * v2 - ic2R;
        const hpR = wetR0 - k * v1 - v2;

        // Mid/side widening with all-pass phase spread on the side component.
        const mid = (hpL + hpR) * 0.5;
        const side = (hpL - hpR) * 0.5;
        const y1 = -apCoefA * side + ax1 + apCoefA * ay1;
        ax1 = side;
        ay1 = y1;
        const y2 = -apCoefB * side + ax2 + apCoefB * ay2;
        ax2 = side;
        ay2 = y2;
        const spread = (y1 + y2) * 0.5;
        const wetL = mid + width * spread;
        const wetR = mid - width * spread;

        let finalL = softLimit(dryL * (1 - mix) + wetL * mix);
        let finalR = softLimit(dryR * (1 - mix) + wetR * mix);
        if (!Number.isFinite(finalL)) finalL = 0;
        if (!Number.isFinite(finalR)) finalR = 0;
        outL[n] = finalL;
        if (outR) outR[n] = finalR;

        // Stereo correlation and peak followers for the GUI meters.
        ll += powCoef * (finalL * finalL - ll);
        rr += powCoef * (finalR * finalR - rr);
        lr += powCoef * (finalL * finalR - lr);
        const aL = finalL < 0 ? -finalL : finalL;
        const aR = finalR < 0 ? -finalR : finalR;
        envL = aL > envL * peakDecay ? aL : envL * peakDecay;
        envR = aR > envR * peakDecay ? aR : envR * peakDecay;
      }

      this._w = w;
      this._phA = phA;
      this._phB = phB;
      this._hp = [ic1L, ic2L, ic1R, ic2R];
      this._ap = [ax1, ay1, ax2, ay2];
      this._ll = ll;
      this._rr = rr;
      this._lr = lr;
      this._envL = envL;
      this._envR = envR;

      this._blocks++;
      if (this._blocks >= 8) {
        this._blocks = 0;
        const corrRaw = lr / (Math.sqrt(ll * rr) + 1e-9);
        const corr = Math.max(-1, Math.min(1, Number.isFinite(corrRaw) ? corrRaw : 0));
        this._meter.corr = corr;
        this._meter.left = Math.min(1.25, envL);
        this._meter.right = Math.min(1.25, envR);
        try {
          this.port.postMessage({
            __ppMeter: {
              corr: this._meter.corr,
              left: this._meter.left,
              right: this._meter.right,
            },
          });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdGhostLayerProcessor) {
    ModuleScope.PocketProdGhostLayerProcessor = PocketProdGhostLayerProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdGhostLayerProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdGhostLayerProcessor;
};

