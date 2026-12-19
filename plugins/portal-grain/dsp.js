/**
 * portal-grain - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getPortalGrainProcessor = (moduleId) => {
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

  class PocketProdPortalGrainProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        size: new WamParameterInfo('size', { type: 'float', label: 'Grain Size', defaultValue: 90, minValue: 10, maxValue: 350, exponent: 0.5, units: 'ms' }),
        density: new WamParameterInfo('density', { type: 'float', label: 'Density', defaultValue: 22, minValue: 4, maxValue: 64, exponent: 0.5, units: '/s' }),
        pitch: new WamParameterInfo('pitch', { type: 'float', label: 'Pitch Shift', defaultValue: 0, minValue: -12, maxValue: 12, discreteStep: 1, units: 'st' }),
        reverse: new WamParameterInfo('reverse', { type: 'float', label: 'Reverse Mix', defaultValue: 0.5, minValue: 0, maxValue: 1, units: '' }),
        scatter: new WamParameterInfo('scatter', { type: 'float', label: 'Stereo Scatter', defaultValue: 0.8, minValue: 0, maxValue: 1, units: '' }),
        feedback: new WamParameterInfo('feedback', { type: 'float', label: 'Feedback', defaultValue: 0.35, minValue: 0, maxValue: 0.85, units: '' }),
        mix: new WamParameterInfo('mix', { type: 'float', label: 'Dry / Wet Mix', defaultValue: 0.65, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      const size = Math.ceil(sr * 3.2) + 64;
      this._size = size;
      this._ringL = new Float32Array(size);
      this._ringR = new Float32Array(size);
      this._write = 0;
      this._spawnAcc = 0;
      this._rng = 0x9e3779b9;
      this._grains = [];
      for (let i = 0; i < 64; i++) {
        this._grains.push({ active: false, age: 0, len: 1, pos: 0, step: 0, panL: 1, panR: 1, level: 1 });
      }
      this._blocks = 0;
      this._meter = { active: 0, phase: 0, size: 90, density: 22, pitch: 0, reverse: 0.5, scatter: 0.8, mix: 0.65 };
    }

    _nextRandom() {
      let s = this._rng | 0;
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      this._rng = s;
      return (s >>> 0) / 4294967296;
    }

    _readRing(buf, pos) {
      const size = this._size;
      let q = pos % size;
      if (q < 0) q += size;
      const i0 = q | 0;
      const fr = q - i0;
      const i1 = i0 + 1 >= size ? 0 : i0 + 1;
      const s0 = buf[i0];
      const s1 = buf[i1];
      return s0 + (s1 - s0) * fr;
    }

    _spawnGrain(base, sr, sizeSec, ratio, reverseProb, scatter, level) {
      let slot = null;
      const grains = this._grains;
      for (let i = 0; i < grains.length; i++) {
        if (!grains[i].active) {
          slot = grains[i];
          break;
        }
      }
      if (!slot) return;
      const rnd = () => this._nextRandom();
      const outLen = Math.max(32, Math.floor(sizeSec * sr * (0.72 + 0.56 * rnd())));
      const absRatio = Math.abs(ratio);
      const span = Math.min(this._size - 96, outLen * absRatio);
      const jitter = Math.floor(rnd() * sr * 0.04);
      const reverse = rnd() < reverseProb;
      const pan = (rnd() * 2 - 1) * scatter;
      const ang = (pan + 1) * PI * 0.25;
      slot.active = true;
      slot.age = 0;
      slot.len = outLen;
      slot.pos = reverse ? base - jitter : base - span - jitter;
      slot.step = reverse ? -ratio : ratio;
      slot.panL = Math.cos(ang) * 1.15;
      slot.panR = Math.sin(ang) * 1.15;
      slot.level = level;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = this._sr || worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const sizeMs = clampNum(at('size'), 10, 350);
      const sizeSec = sizeMs / 1000;
      const density = clampNum(at('density'), 4, 64);
      const pitch = clampNum(at('pitch'), -12, 12);
      const reverseProb = clampNum(at('reverse'), 0, 1);
      const scatter = clampNum(at('scatter'), 0, 1);
      const feedback = clampNum(at('feedback'), 0, 0.85);
      const mix = clampNum(at('mix'), 0, 1);
      const ratio = Math.pow(2, pitch / 12);
      const overlap = density * sizeSec;
      const grainLevel = 0.72 + 0.24 * Math.min(1, overlap / 1.6);

      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const dryLeft = hasInput ? input[0] : null;
      const dryRight = hasInput && inCh > 1 ? input[1] : dryLeft;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      const ringL = this._ringL;
      const ringR = this._ringR;
      const ringSize = this._size;
      const grains = this._grains;
      let write = this._write;
      let spawnAcc = this._spawnAcc;

      for (let n = startSample; n < endSample; n++) {
        const rawL = dryLeft ? dryLeft[n] : 0;
        const rawR = dryRight ? dryRight[n] : rawL;
        const dryL = Number.isFinite(rawL) ? rawL : 0;
        const dryR = Number.isFinite(rawR) ? rawR : 0;

        spawnAcc += density / sr;
        if (spawnAcc >= 1) {
          spawnAcc -= 1;
          const base = write - 1;
          this._spawnGrain(base, sr, sizeSec, ratio, reverseProb, scatter, grainLevel);
        }

        let wetL = 0;
        let wetR = 0;
        for (let i = 0; i < grains.length; i++) {
          const g = grains[i];
          if (!g.active) continue;
          const env = 0.5 - 0.5 * Math.cos((2 * PI * g.age) / g.len);
          const sL = this._readRing(ringL, g.pos);
          const sR = this._readRing(ringR, g.pos);
          wetL += sL * g.panL * env * g.level;
          wetR += sR * g.panR * env * g.level;
          g.age++;
          g.pos += g.step;
          if (g.age >= g.len) g.active = false;
        }
        wetL = Math.tanh(wetL * 1.05) / 1.05;
        wetR = Math.tanh(wetR * 1.05) / 1.05;

        const fbL = dryL + feedback * wetL;
        const fbR = dryR + feedback * wetR;
        ringL[write] = Number.isFinite(fbL) ? fbL : 0;
        ringR[write] = Number.isFinite(fbR) ? fbR : 0;
        write++;
        if (write >= ringSize) write = 0;

        let finalL = dryL * (1 - mix) + wetL * mix;
        let finalR = dryR * (1 - mix) + wetR * mix;
        if (!Number.isFinite(finalL)) finalL = 0;
        if (!Number.isFinite(finalR)) finalR = 0;
        outL[n] = softLimit(finalL);
        if (outR) outR[n] = softLimit(finalR);
      }

      this._write = write;
      this._spawnAcc = spawnAcc;
      let activeCount = 0;
      for (let i = 0; i < grains.length; i++) {
        if (grains[i].active) activeCount++;
      }
      this._meter = { active: activeCount, phase: write / ringSize, size: sizeMs, density, pitch, reverse: reverseProb, scatter, mix };
      this._blocks++;
      if (this._blocks >= 5) {
        this._blocks = 0;
        try {
          this.port.postMessage({ __ppMeter: { active: activeCount, phase: write / ringSize, size: sizeMs, density, pitch, reverse: reverseProb, scatter, mix } });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdPortalGrainProcessor) {
    ModuleScope.PocketProdPortalGrainProcessor = PocketProdPortalGrainProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdPortalGrainProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdPortalGrainProcessor;
};

