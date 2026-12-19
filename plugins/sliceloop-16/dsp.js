/**
 * sliceloop-16 - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getSliceLoop16Processor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const PI = Math.PI;
  const DEFAULT_STEPS = [0, 0, 1, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 3, 0, 4];
  const STEP_CHOICES = ['Normal', 'Reverse', '1/32 Stutter', 'Tape Stop', 'Bandpass Filter'];
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const softLimit = (x) => {
    if (x > 1) return 1 + Math.tanh(x - 1) * 0.15;
    if (x < -1) return -1 - Math.tanh(-x - 1) * 0.15;
    return x;
  };

  class PocketProdSliceLoop16Processor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      const params = {
        tempo: new WamParameterInfo('tempo', { type: 'float', label: 'Tempo (Sync)', defaultValue: 120, minValue: 70, maxValue: 180, exponent: 0.4, units: 'BPM' }),
        mix: new WamParameterInfo('mix', { type: 'float', label: 'Mix', defaultValue: 1, minValue: 0, maxValue: 1, units: '' }),
      };
      for (let i = 0; i < 16; i++) {
        params['s' + i] = new WamParameterInfo('s' + i, { type: 'choice', label: 'Step ' + (i + 1), defaultValue: DEFAULT_STEPS[i], minValue: 0, maxValue: 4, choices: STEP_CHOICES });
      }
      return params;
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      const size = Math.ceil(sr * 1.8) + 64;
      this._size = size;
      this._ringL = new Float32Array(size);
      this._ringR = new Float32Array(size);
      this._write = 0;
      this._stepPos = 0;
      this._stepK = 0;
      this._stepStart = 0;
      this._stopPos = -1;
      this._lastIdx = -1;
      this._lastMode = -1;
      this._ramp = 0;
      this._lastOutL = 0;
      this._lastOutR = 0;
      this._ic1L = 0;
      this._ic2L = 0;
      this._ic1R = 0;
      this._ic2R = 0;
      this._blocks = 0;
      this._meter = { step: 0, phase: 0, mode: 0 };
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = this._sr || worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const tempo = clampNum(at('tempo'), 70, 180);
      const mix = clampNum(at('mix'), 0, 1);
      const stepSamples = Math.max(32, (sr * (60 / tempo)) / 4);
      const stepInc = 1 / stepSamples;
      const sliceSamples = Math.max(16, Math.floor(stepSamples * 0.5));
      const modes = this._modes || (this._modes = new Int8Array(16));
      for (let i = 0; i < 16; i++) {
        const id = 's' + i;
        const v = p[id] ? p[id].values[startSample] : DEFAULT_STEPS[i];
        modes[i] = clampNum(Math.round(Number.isFinite(v) ? v : DEFAULT_STEPS[i]), 0, 4);
      }

      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const dryLeft = hasInput ? input[0] : null;
      const dryRight = hasInput && inCh > 1 ? input[1] : dryLeft;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      const ringL = this._ringL;
      const ringR = this._ringR;
      const ringSize = this._size;
      let write = this._write;
      let stepPos = this._stepPos;
      let stepK = this._stepK;
      let stepStart = this._stepStart;
      let stopPos = this._stopPos;
      let lastIdx = this._lastIdx;
      let lastMode = this._lastMode;
      let ramp = this._ramp;
      let lastOutL = this._lastOutL;
      let lastOutR = this._lastOutR;
      let ic1L = this._ic1L, ic2L = this._ic2L, ic1R = this._ic1R, ic2R = this._ic2R;
      let a1B = 1, a2B = 0, a3B = 0;
      let coefTick = 0;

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

        const floorPos = Math.floor(stepPos);
        const idx = ((floorPos % 16) + 16) % 16;
        const frac = stepPos - floorPos;
        const mode = modes[idx];
        const newStep = idx !== lastIdx;
        if (newStep) {
          lastIdx = idx;
          stepK = 0;
          stepStart = write;
          stopPos = write - 1;
          ramp = 48;
          lastMode = mode;
          if (mode === 4) { ic1L = 0; ic2L = 0; ic1R = 0; ic2R = 0; coefTick = 0; }
        } else if (mode !== lastMode) {
          lastMode = mode;
          stopPos = write - 1;
          ramp = 48;
          if (mode === 4) { ic1L = 0; ic2L = 0; ic1R = 0; ic2R = 0; coefTick = 0; }
        }

        // Record the live input in the slice ring buffer before reading.
        ringL[write] = dryL;
        ringR[write] = dryR;

        let fxL = dryL;
        let fxR = dryR;
        if (mode === 1) {
          const rp = stepStart - 1 - stepK;
          fxL = readRing(ringL, rp);
          fxR = readRing(ringR, rp);
        } else if (mode === 2) {
          const rp = stepStart + (stepK % sliceSamples);
          fxL = readRing(ringL, rp);
          fxR = readRing(ringR, rp);
        } else if (mode === 3) {
          const speed = Math.pow(Math.max(0, 1 - frac), 1.7);
          fxL = readRing(ringL, stopPos);
          fxR = readRing(ringR, stopPos);
          stopPos += speed;
          const fade = 1 - frac * frac * frac;
          fxL *= fade;
          fxR *= fade;
        } else if (mode === 4) {
          if ((coefTick++ & 7) === 0) {
            const freq = clampNum(500 * Math.pow(8.4, frac), 120, Math.min(9000, sr * 0.42));
            const g = Math.tan((PI * freq) / sr);
            const k = 0.45;
            a1B = 1 / (1 + g * (g + k));
            a2B = g * a1B;
            a3B = g * a2B;
          }
          let v3 = dryL - ic2L;
          let v1 = a1B * ic1L + a2B * v3;
          let v2 = ic2L + a2B * ic1L + a3B * v3;
          ic1L = 2 * v1 - ic1L;
          ic2L = 2 * v2 - ic2L;
          fxL = v1 * 1.3;
          v3 = dryR - ic2R;
          v1 = a1B * ic1R + a2B * v3;
          v2 = ic2R + a2B * ic1R + a3B * v3;
          ic1R = 2 * v1 - ic1R;
          ic2R = 2 * v2 - ic2R;
          fxR = v1 * 1.3;
        }

        let finalL = dryL * (1 - mix) + fxL * mix;
        let finalR = dryR * (1 - mix) + fxR * mix;
        if (ramp > 0) {
          const alpha = 1 - ramp / 48;
          finalL = lastOutL + (finalL - lastOutL) * alpha;
          finalR = lastOutR + (finalR - lastOutR) * alpha;
          ramp--;
        }
        if (!Number.isFinite(finalL)) finalL = 0;
        if (!Number.isFinite(finalR)) finalR = 0;
        finalL = softLimit(finalL);
        finalR = softLimit(finalR);
        outL[n] = finalL;
        if (outR) outR[n] = finalR;
        lastOutL = finalL;
        lastOutR = finalR;

        write++;
        if (write >= ringSize) write = 0;
        stepK++;
        stepPos += stepInc;
        if (stepPos >= 16) stepPos -= 16;
      }

      this._write = write;
      this._stepPos = stepPos;
      this._stepK = stepK;
      this._stepStart = stepStart;
      this._stopPos = stopPos;
      this._lastIdx = lastIdx;
      this._lastMode = lastMode;
      this._ramp = ramp;
      this._lastOutL = lastOutL;
      this._lastOutR = lastOutR;
      this._ic1L = ic1L; this._ic2L = ic2L; this._ic1R = ic1R; this._ic2R = ic2R;
      const fpos = Math.floor(stepPos);
      const mStep = ((fpos % 16) + 16) % 16;
      const mPhase = stepPos - fpos;
      this._meter = { step: mStep, phase: mPhase, mode: lastMode };
      this._blocks++;
      if (this._blocks >= 5) {
        this._blocks = 0;
        try {
          this.port.postMessage({ __ppMeter: { step: mStep, phase: mPhase, mode: lastMode } });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdSliceLoop16Processor) {
    ModuleScope.PocketProdSliceLoop16Processor = PocketProdSliceLoop16Processor;
    try {
      worklet.registerProcessor(moduleId, PocketProdSliceLoop16Processor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdSliceLoop16Processor;
};

