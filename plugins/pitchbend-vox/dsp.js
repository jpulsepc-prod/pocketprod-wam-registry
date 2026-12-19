/**
 * pitchbend-vox - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getPitchBendVoxProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const PI = Math.PI;
  const TWO_PI = Math.PI * 2;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const RING = 4096;
  const GRAIN = 256;
  const MARGIN = GRAIN * 3 + 8;

  const lfoValue = (src, phase) => {
    if (src === 1) return Math.sin(TWO_PI * phase);
    if (src === 2) return 1 - 4 * Math.abs(((phase + 0.25) % 1) - 0.5);
    return 0;
  };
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

  class PocketProdPitchBendVoxProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        pitch: new WamParameterInfo('pitch', { type: 'float', label: 'Pitch', defaultValue: 0, minValue: -12, maxValue: 12, units: 'st' }),
        formant: new WamParameterInfo('formant', { type: 'float', label: 'Formant', defaultValue: 0, minValue: -12, maxValue: 12, units: 'st' }),
        mix: new WamParameterInfo('mix', { type: 'float', label: 'Mix', defaultValue: 1, minValue: 0, maxValue: 1, units: '' }),
        m1Src: new WamParameterInfo('m1Src', { type: 'choice', label: 'Mod 1 Source', defaultValue: 1, minValue: 0, maxValue: 3, choices: ['Off', 'LFO Sine', 'LFO Tri', 'Envelope'] }),
        m1Dest: new WamParameterInfo('m1Dest', { type: 'choice', label: 'Mod 1 Dest', defaultValue: 0, minValue: 0, maxValue: 1, choices: ['Pitch', 'Formant'] }),
        m1Amt: new WamParameterInfo('m1Amt', { type: 'float', label: 'Mod 1 Amount', defaultValue: 4, minValue: -12, maxValue: 12, units: 'st' }),
        m1Rate: new WamParameterInfo('m1Rate', { type: 'float', label: 'Mod 1 Rate', defaultValue: 0.4, minValue: 0.05, maxValue: 8, units: 'Hz' }),
        m2Src: new WamParameterInfo('m2Src', { type: 'choice', label: 'Mod 2 Source', defaultValue: 3, minValue: 0, maxValue: 3, choices: ['Off', 'LFO Sine', 'LFO Tri', 'Envelope'] }),
        m2Dest: new WamParameterInfo('m2Dest', { type: 'choice', label: 'Mod 2 Dest', defaultValue: 1, minValue: 0, maxValue: 1, choices: ['Pitch', 'Formant'] }),
        m2Amt: new WamParameterInfo('m2Amt', { type: 'float', label: 'Mod 2 Amount', defaultValue: 3, minValue: -12, maxValue: 12, units: 'st' }),
        m2Rate: new WamParameterInfo('m2Rate', { type: 'float', label: 'Mod 2 Rate', defaultValue: 1.2, minValue: 0.05, maxValue: 8, units: 'Hz' }),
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
      this._env = 0;
      this._phase1 = 0;
      this._phase2 = 0.25;
      this._lastM1 = 0;
      this._lastM2 = 0;
      this._lastPitch = 0;
      this._lastFormant = 0;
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
      const basePitch = clampNum(at('pitch'), -12, 12);
      const baseFormant = clampNum(at('formant'), -12, 12);
      const mix = clampNum(at('mix'), 0, 1);
      const m1Src = Math.max(0, Math.min(3, Math.round(at('m1Src'))));
      const m1Dest = Math.max(0, Math.min(1, Math.round(at('m1Dest'))));
      const m1Amt = clampNum(at('m1Amt'), -12, 12);
      const m1Rate = clampNum(at('m1Rate'), 0.05, 8);
      const m2Src = Math.max(0, Math.min(3, Math.round(at('m2Src'))));
      const m2Dest = Math.max(0, Math.min(1, Math.round(at('m2Dest'))));
      const m2Amt = clampNum(at('m2Amt'), -12, 12);
      const m2Rate = clampNum(at('m2Rate'), 0.05, 8);
      const hasInput = Boolean(input && input.length > 0);
      const inL = hasInput ? input[0] : null;
      const inR = hasInput && input.length > 1 ? input[1] : inL;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      const ringL = this._ringL, ringR = this._ringR;
      const fz1L = this._fz1L, fz2L = this._fz2L, fz1R = this._fz1R, fz2R = this._fz2R;
      const co = this._coefs;
      let writePos = this._writePos;
      let gAA = this._gAA, gBA = this._gBA, gAR = this._gAR, gBR = this._gBR;
      if (!this._primed) {
        gAR = ((writePos - MARGIN) % RING + RING) % RING;
        gBR = gAR;
        this._primed = true;
      }
      let env = this._env;
      let phase1 = this._phase1;
      let phase2 = this._phase2;
      let m1Val = 0, m2Val = 0, pitchTotal = basePitch, formantTotal = baseFormant;
      let maxLevel = 0;

      const updateFormantCoefs = () => {
        const ratio = Math.pow(2, clampNum(formantTotal, -19, 19) / 12);
        const baseF = [650, 1100, 2600];
        const gains = [4.5, 5.5, 5.0];
        const qs = [2.5, 3.0, 3.2];
        for (let f = 0; f < 3; f++) {
          const freq = clampNum(baseF[f] * ratio, 120, 9000);
          const c = makePeak(freq, qs[f], gains[f], sr);
          co[f * 5] = c[0]; co[f * 5 + 1] = c[1]; co[f * 5 + 2] = c[2]; co[f * 5 + 3] = c[3]; co[f * 5 + 4] = c[4];
        }
      };
      updateFormantCoefs();

      for (let n = startSample; n < endSample; n++) {
        const rawL = inL ? inL[n] : 0;
        const rawR = inR ? inR[n] : rawL;
        const xl = Number.isFinite(rawL) ? rawL : 0;
        const xr = Number.isFinite(rawR) ? rawR : 0;
        ringL[writePos] = xl;
        ringR[writePos] = xr;
        writePos = (writePos + 1) % RING;
        const d = Math.max(Math.abs(xl), Math.abs(xr));
        env = d > env ? d + (env - d) * 0.01 : d + (env - d) * 0.0005;
        const envVal = clampNum(env * 3.5, 0, 1);
        phase1 += m1Rate / sr; if (phase1 >= 1) phase1 -= 1;
        phase2 += m2Rate / sr; if (phase2 >= 1) phase2 -= 1;
        m1Val = m1Src === 3 ? envVal : lfoValue(m1Src, phase1);
        m2Val = m2Src === 3 ? envVal : lfoValue(m2Src, phase2);
        pitchTotal = basePitch + (m1Dest === 0 ? m1Val * m1Amt : 0) + (m2Dest === 0 ? m2Val * m2Amt : 0);
        formantTotal = baseFormant + (m1Dest === 1 ? m1Val * m1Amt : 0) + (m2Dest === 1 ? m2Val * m2Amt : 0);
        pitchTotal = clampNum(pitchTotal, -19, 19);
        formantTotal = clampNum(formantTotal, -19, 19);
        if (((n - startSample) & 31) === 0) updateFormantCoefs();
        const ratio = Math.pow(2, pitchTotal / 12);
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
        let yl = dL * (1 - mix) + vl * mix;
        let yr = dR * (1 - mix) + vr * mix;
        if (yl > 1.4) yl = 1.4 + Math.tanh(yl - 1.4) * 0.1;
        else if (yl < -1.4) yl = -1.4 - Math.tanh(-yl - 1.4) * 0.1;
        if (yr > 1.4) yr = 1.4 + Math.tanh(yr - 1.4) * 0.1;
        else if (yr < -1.4) yr = -1.4 - Math.tanh(-yr - 1.4) * 0.1;
        outL[n] = Number.isFinite(yl) ? yl : 0;
        if (outR) outR[n] = Number.isFinite(yr) ? yr : 0;
        const lv = Math.max(Math.abs(yl), Math.abs(yr));
        if (lv > maxLevel) maxLevel = lv;
      }

      this._writePos = writePos;
      this._gAA = gAA; this._gBA = gBA; this._gAR = gAR; this._gBR = gBR;
      this._env = env;
      this._phase1 = phase1;
      this._phase2 = phase2;
      this._lastM1 = m1Val;
      this._lastM2 = m2Val;
      this._lastPitch = pitchTotal;
      this._lastFormant = formantTotal;
      this._meterLevel = this._meterLevel * 0.75 + Math.min(1, maxLevel) * 0.25;
      this._blocks++;
      if (this._blocks >= 5) {
        this._blocks = 0;
        try {
          this.port.postMessage({
            __ppMeter: {
              level: this._meterLevel,
              m1: this._lastM1,
              m2: this._lastM2,
              pitch: this._lastPitch,
              formant: this._lastFormant,
            },
          });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdPitchBendVoxProcessor) {
    ModuleScope.PocketProdPitchBendVoxProcessor = PocketProdPitchBendVoxProcessor;
    worklet.registerProcessor(moduleId, PocketProdPitchBendVoxProcessor);
  }
  return PocketProdPitchBendVoxProcessor;
};

