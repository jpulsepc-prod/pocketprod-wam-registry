/**
 * altervox - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getAltervoxProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const PI = Math.PI;
  const TWO_PI = Math.PI * 2;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const RING = 8192;
  const GRAIN = 1024;
  const MARGIN = GRAIN * 2 + 8;

  const makePeak = (freq, q, gainDb, sr) => {
    const A = Math.pow(10, gainDb / 40);
    const w0 = (2 * PI * freq) / sr;
    const cs = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.max(0.2, q));
    const a0 = 1 + alpha / A;
    return [(1 + alpha * A) / a0, (-2 * cs) / a0, (1 - alpha * A) / a0, (-2 * cs) / a0, (1 - alpha / A) / a0];
  };
  const readRing = (ring, pos) => {
    const i0 = Math.floor(pos);
    const frac = pos - i0;
    const a = ring[((i0 % RING) + RING) % RING];
    const b = ring[(((i0 + 1) % RING) + RING) % RING];
    return a + (b - a) * frac;
  };

  class PocketProdAltervoxProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        pitch: new WamParameterInfo('pitch', { type: 'float', label: 'Pitch', defaultValue: 0, minValue: -12, maxValue: 12, units: 'st' }),
        formant: new WamParameterInfo('formant', { type: 'float', label: 'Formant', defaultValue: 0, minValue: -12, maxValue: 12, units: 'st' }),
        mode: new WamParameterInfo('mode', { type: 'choice', label: 'Mode', defaultValue: 0, minValue: 0, maxValue: 2, choices: ['Free', 'Quantize', 'Robot'] }),
        drive: new WamParameterInfo('drive', { type: 'float', label: 'Drive', defaultValue: 0.25, minValue: 0, maxValue: 1, units: '' }),
        mix: new WamParameterInfo('mix', { type: 'float', label: 'Mix', defaultValue: 1, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      this._ringL = new Float32Array(RING);
      this._ringR = new Float32Array(RING);
      this._writePos = 0;
      this._primed = false;
      this._gAA = 0;
      this._gBA = GRAIN / 2;
      this._gAR = 0;
      this._gBR = 0;
      this._fz1L = new Float32Array(3);
      this._fz2L = new Float32Array(3);
      this._fz1R = new Float32Array(3);
      this._fz2R = new Float32Array(3);
      this._coefs = new Float32Array(15);
      this._meterLevel = 0;
      this._blocks = 0;
      this._time = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const sr = worklet.sampleRate || 48000;
      const mode = Math.max(0, Math.min(2, Math.round(at('mode'))));
      let pitchSt = clampNum(at('pitch'), -12, 12);
      const formantSt = clampNum(at('formant'), -12, 12);
      const drive = clampNum(at('drive'), 0, 1);
      const mix = clampNum(at('mix'), 0, 1);
      const locked = mode === 1 || mode === 2;
      if (locked) pitchSt = Math.round(pitchSt);
      const ratio = Math.pow(2, pitchSt / 12);
      const formantRatio = Math.pow(2, formantSt / 12);
      const co = this._coefs;
      const baseF = [650, 1100, 2600];
      const gains = [4.5, 5.5, 5.0];
      const qs = [2.5, 3.0, 3.2];
      for (let f = 0; f < 3; f++) {
        const freq = clampNum(baseF[f] * formantRatio, 120, 9000);
        const c = makePeak(freq, qs[f], gains[f], sr);
        co[f * 5] = c[0]; co[f * 5 + 1] = c[1]; co[f * 5 + 2] = c[2]; co[f * 5 + 3] = c[3]; co[f * 5 + 4] = c[4];
      }
      const ringL = this._ringL, ringR = this._ringR;
      const hasInput = Boolean(input && input.length > 0);
      const inL = hasInput ? input[0] : null;
      const inR = hasInput && input.length > 1 ? input[1] : inL;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      let writePos = this._writePos;
      let gAA = this._gAA, gBA = this._gBA, gAR = this._gAR, gBR = this._gBR;
      if (!this._primed) {
        gAR = ((writePos - MARGIN) % RING + RING) % RING;
        gBR = gAR;
        this._primed = true;
      }
      const fz1L = this._fz1L, fz2L = this._fz2L, fz1R = this._fz1R, fz2R = this._fz2R;
      const driveGain = 1 + drive * 9;
      const driveNorm = 1 / Math.pow(driveGain, 0.55);
      let time = this._time;
      let maxLevel = 0;

      for (let n = startSample; n < endSample; n++) {
        const rawL = inL ? inL[n] : 0;
        const rawR = inR ? inR[n] : rawL;
        const xl = Number.isFinite(rawL) ? rawL : 0;
        const xr = Number.isFinite(rawR) ? rawR : 0;
        ringL[writePos] = xl;
        ringR[writePos] = xr;
        writePos = (writePos + 1) % RING;
        if (gAA >= GRAIN) {
          gAA = 0;
          gAR = ((writePos - MARGIN) % RING + RING) % RING;
        }
        if (gBA >= GRAIN) {
          gBA = 0;
          gBR = ((writePos - MARGIN) % RING + RING) % RING;
        }
        const wA = 0.5 - 0.5 * Math.cos((TWO_PI * gAA) / GRAIN);
        const wB = 1 - wA;
        const grainL = readRing(ringL, gAR) * wA + readRing(ringL, gBR) * wB;
        const grainR = readRing(ringR, gAR) * wA + readRing(ringR, gBR) * wB;
        gAA += 1; gBA += 1;
        gAR += ratio; gBR += ratio;
        if (gAR >= RING) gAR -= RING;
        if (gBR >= RING) gBR -= RING;

        const dryPos = ((writePos - MARGIN) % RING + RING) % RING;
        const dL = ringL[dryPos];
        const dR = ringR[dryPos];

        // Shifted vocal formant resonators.
        let vl = grainL;
        for (let f = 0; f < 3; f++) {
          const k = f * 5;
          const y = co[k] * vl + fz1L[f];
          fz1L[f] = co[k + 1] * vl - co[k + 3] * y + fz2L[f];
          fz2L[f] = co[k + 2] * vl - co[k + 4] * y;
          vl = y;
        }
        let vr = grainR;
        for (let f = 0; f < 3; f++) {
          const k = f * 5;
          const y = co[k] * vr + fz1R[f];
          fz1R[f] = co[k + 1] * vr - co[k + 3] * y + fz2R[f];
          fz2R[f] = co[k + 2] * vr - co[k + 4] * y;
          vr = y;
        }

        // Tube drive blend.
        let wL = vl;
        let wR = vr;
        if (drive > 0.001) {
          const sL = Math.tanh(vl * driveGain) * driveNorm;
          const sR = Math.tanh(vr * driveGain) * driveNorm;
          wL = vl * (1 - drive) + sL * drive;
          wR = vr * (1 - drive) + sR * drive;
        }
        // Robot pitch-lock adds a metallic ring modulation.
        if (mode === 2) {
          const ringMod = Math.sin(TWO_PI * 58 * time) >= 0 ? 1 : -1;
          const rm = 0.64 + 0.36 * ringMod;
          wL *= rm;
          wR *= rm;
        }
        let yl = dL * (1 - mix) + wL * mix;
        let yr = dR * (1 - mix) + wR * mix;
        if (yl > 1.4) yl = 1.4 + Math.tanh(yl - 1.4) * 0.1;
        else if (yl < -1.4) yl = -1.4 - Math.tanh(-yl - 1.4) * 0.1;
        if (yr > 1.4) yr = 1.4 + Math.tanh(yr - 1.4) * 0.1;
        else if (yr < -1.4) yr = -1.4 - Math.tanh(-yr - 1.4) * 0.1;
        outL[n] = Number.isFinite(yl) ? yl : 0;
        if (outR) outR[n] = Number.isFinite(yr) ? yr : 0;
        const lv = Math.max(Math.abs(yl), Math.abs(yr));
        if (lv > maxLevel) maxLevel = lv;
        time += 1 / sr;
      }

      this._writePos = writePos;
      this._gAA = gAA; this._gBA = gBA; this._gAR = gAR; this._gBR = gBR;
      this._time = time;
      this._meterLevel = this._meterLevel * 0.75 + Math.min(1, maxLevel) * 0.25;
      this._blocks++;
      if (this._blocks >= 5) {
        this._blocks = 0;
        try {
          this.port.postMessage({ __ppMeter: { level: this._meterLevel, pitch: pitchSt, formant: formantSt, mode } });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdAltervoxProcessor) {
    ModuleScope.PocketProdAltervoxProcessor = PocketProdAltervoxProcessor;
    worklet.registerProcessor(moduleId, PocketProdAltervoxProcessor);
  }
  return PocketProdAltervoxProcessor;
};

