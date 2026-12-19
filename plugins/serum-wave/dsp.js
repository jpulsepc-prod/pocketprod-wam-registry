/**
 * serum-wave - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getSerumWaveProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = Math.PI * 2;
  const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const VOICES = 10;
  const UNI = 8;
  const LFO_BEATS = [4, 2, 1, 0.5, 0.25, 1 / 3, 1 / 6];

  const wtSample = (kind, pos, ph) => {
    const p = ph - Math.floor(ph);
    if (kind === 0) {
      const saw = 2 * p - 1;
      const sq = p < 0.5 ? 1 : -1;
      const tri = 1 - 4 * Math.abs(p - 0.5);
      return pos < 0.5 ? saw + (sq - saw) * pos * 2 : sq + (tri - sq) * (pos - 0.5) * 2;
    }
    if (kind === 1) {
      const fold = 1 + pos * 4;
      const base = Math.sin(TAU * p + pos * 3.1);
      const dig = Math.sin(TAU * p * (1 + Math.floor(pos * 3))) * 0.65;
      return Math.tanh((base * 0.6 + dig) * fold * 1.4) * 0.9;
    }
    if (kind === 2) {
      const saw = 2 * p - 1;
      const growl = Math.sin(TAU * p * (1 + pos * 5) + saw * (1 + pos * 2));
      return Math.tanh((saw * 0.65 + growl * 0.65) * (1.2 + pos * 2)) * 0.85;
    }
    const ratio = 1 + pos * 3.5;
    const mod = Math.sin(TAU * p * ratio) * pos * 2.4;
    return Math.sin(TAU * p + mod) * 0.85 + Math.sin(TAU * p * 2) * 0.15;
  };

  const envStep = (env, a, d, s, r, sr, gate) => {
    if (env.stage === 0) return 0;
    if (env.stage === 1) {
      env.level += 1 / Math.max(0.002, a) / sr;
      if (env.level >= 1) {
        env.level = 1;
        env.stage = 2;
      }
    } else if (env.stage === 2) {
      env.level += (s - env.level) * Math.min(1, 1 / Math.max(0.002, d) / sr);
      if (env.level < 0.0005 && s <= 0.001) env.stage = gate ? 3 : 4;
    } else if (env.stage === 3) {
      env.level += (s - env.level) * 0.01;
    } else {
      env.level -= env.level / Math.max(0.004, r) / sr;
      if (env.level <= 0.0003) {
        env.level = 0;
        env.stage = 0;
      }
    }
    return env.level;
  };

  const P = (id, label, def, min, max, extra) =>
    new WamParameterInfo(id, Object.assign({ type: 'float', label, defaultValue: def, minValue: min, maxValue: max }, extra || {}));
  const C = (id, label, def, choices) =>
    new WamParameterInfo(id, { type: 'choice', label, defaultValue: def, minValue: 0, maxValue: choices.length - 1, choices });

  class PocketProdSerumWaveProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      const lfo = (n, rateDef, targetDef, depthDef) => {
        const out = {};
        out[`lfo${n}Rate`] = C(`lfo${n}Rate`, `LFO ${n} Rate`, rateDef, ['1/1', '1/2', '1/4', '1/8', '1/16', '1/8T', '1/16T']);
        out[`lfo${n}Target`] = C(`lfo${n}Target`, `LFO ${n} Target`, targetDef, ['Off', 'Cutoff', 'Pitch', 'WT Pos', 'Volume']);
        out[`lfo${n}Depth`] = P(`lfo${n}Depth`, `LFO ${n} Depth`, depthDef, 0, 1);
        return out;
      };
      return Object.assign(
        {
          bpm: P('bpm', 'Tempo', 120, 60, 180, { units: 'BPM' }),
          osc1Wave: C('osc1Wave', 'Osc 1 Table', 0, ['Basic Shapes', 'Digital', 'Monster', 'FM / Harmonic']),
          osc1Pos: P('osc1Pos', 'Osc 1 Position', 0.2, 0, 1),
          osc1Level: P('osc1Level', 'Osc 1 Level', 0.72, 0, 1),
          osc1Oct: C('osc1Oct', 'Osc 1 Octave', 2, ['-2', '-1', '0', '+1', '+2']),
          osc2Wave: C('osc2Wave', 'Osc 2 Table', 1, ['Basic Shapes', 'Digital', 'Monster', 'FM / Harmonic']),
          osc2Pos: P('osc2Pos', 'Osc 2 Position', 0.35, 0, 1),
          osc2Level: P('osc2Level', 'Osc 2 Level', 0.55, 0, 1),
          osc2Oct: C('osc2Oct', 'Osc 2 Octave', 2, ['-2', '-1', '0', '+1', '+2']),
          uniDetune: P('uniDetune', 'Unison Detune', 0.32, 0, 1),
          uniBlend: P('uniBlend', 'Unison Blend', 0.65, 0, 1),
          subLevel: P('subLevel', 'Sub Level', 0.38, 0, 1),
          subWave: C('subWave', 'Sub Wave', 0, ['Sine', 'Saw', 'Square']),
          subOct: C('subOct', 'Sub Octave', 0, ['-1 Oct', '-2 Oct']),
          filterType: C('filterType', 'Filter Type', 0, ['Low Pass', 'High Pass', 'Band Pass', 'Notch']),
          cutoff: P('cutoff', 'Cutoff', 2200, 30, 18000, { units: 'Hz', exponent: 0.6 }),
          resonance: P('resonance', 'Resonance', 0.28, 0, 1),
          filterDrive: P('filterDrive', 'Filter Drive', 0.15, 0, 1),
          ampA: P('ampA', 'Amp Attack', 0.008, 0, 1),
          ampD: P('ampD', 'Amp Decay', 0.25, 0, 1),
          ampS: P('ampS', 'Amp Sustain', 0.72, 0, 1),
          ampR: P('ampR', 'Amp Release', 0.22, 0, 1),
          env2A: P('env2A', 'Filter Attack', 0.006, 0, 1),
          env2D: P('env2D', 'Filter Decay', 0.22, 0, 1),
          env2S: P('env2S', 'Filter Sustain', 0.25, 0, 1),
          env2R: P('env2R', 'Filter Release', 0.3, 0, 1),
          env2Amt: P('env2Amt', 'Filter Env Amount', 0.55, 0, 1),
          env3A: P('env3A', 'Aux Attack', 0.01, 0, 1),
          env3D: P('env3D', 'Aux Decay', 0.35, 0, 1),
          env3S: P('env3S', 'Aux Sustain', 0.3, 0, 1),
          env3R: P('env3R', 'Aux Release', 0.3, 0, 1),
          env3Amt: P('env3Amt', 'WT Pos Env Amount', 0.35, 0, 1),
          fxHyper: P('fxHyper', 'Hyper / Dimension', 0.32, 0, 1),
          fxDist: P('fxDist', 'Distortion', 0.12, 0, 1),
          fxChorus: P('fxChorus', 'Chorus', 0.26, 0, 1),
          fxReverb: P('fxReverb', 'Reverb', 0.24, 0, 1),
          master: P('master', 'Master', 0.8, 0, 1),
        },
        lfo(1, 2, 1, 0.25),
        lfo(2, 3, 3, 0.15),
        lfo(3, 4, 0, 0.0),
      );
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      this._voices = [];
      for (let i = 0; i < VOICES; i++) {
        this._voices.push({
          active: false,
          pitch: 60,
          freq: 261.6,
          vel: 0.8,
          age: 0,
          gate: false,
          ph1: new Float32Array(UNI),
          ph2: new Float32Array(UNI),
          sub: 0,
          env: [
            { stage: 0, level: 0 },
            { stage: 0, level: 0 },
            { stage: 0, level: 0 },
          ],
          ic: new Float32Array(8),
        });
      }
      this._age = 0;
      this._lfoPhase = new Float32Array(3);
      this._lfoPhase[1] = 0.25;
      this._lfoPhase[2] = 0.5;
      this._fxBufL = new Float32Array(4096);
      this._fxBufR = new Float32Array(4096);
      this._fxW = 0;
      this._fxPh = 0;
      this._rev = [];
      const comb = [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116];
      for (let i = 0; i < 8; i++) this._rev.push({ buf: new Float32Array(Math.max(32, Math.round(comb[i] * sr / 44100))), idx: 0, lp: 0 });
      this._revWetL = 0;
      this._revWetR = 0;
    }

    _noteOn(pitch, vel) {
      let target = null;
      let oldest = null;
      for (let i = 0; i < VOICES; i++) {
        const v = this._voices[i];
        if (!v.active) {
          target = v;
          break;
        }
        if (!oldest || v.age < oldest.age) oldest = v;
      }
      if (!target) target = oldest;
      const f = 440 * Math.pow(2, (pitch - 69) / 12);
      target.active = true;
      target.pitch = pitch;
      target.freq = f;
      target.vel = clamp(vel, 0.05, 1);
      target.gate = true;
      target.age = ++this._age;
      target.ph1.fill(0);
      target.ph2.fill(0);
      target.sub = 0;
      target.ic.fill(0);
      target.env[0].stage = 1;
      target.env[0].level = 0;
      target.env[1].stage = 1;
      target.env[1].level = 0;
      target.env[2].stage = 1;
      target.env[2].level = 0;
    }

    _noteOff(pitch) {
      for (let i = 0; i < VOICES; i++) {
        const v = this._voices[i];
        if (v.active && v.gate && v.pitch === pitch) {
          v.gate = false;
          for (let e = 0; e < 3; e++) if (v.env[e].stage !== 0) v.env[e].stage = 4;
        }
      }
    }

    _allOff() {
      for (let i = 0; i < VOICES; i++) {
        const v = this._voices[i];
        v.gate = false;
        v.active = false;
        for (let e = 0; e < 3; e++) {
          v.env[e].stage = 0;
          v.env[e].level = 0;
        }
      }
    }

    _onMidi(midiData) {
      const b = midiData && midiData.bytes;
      if (!b || b.length < 2) return;
      const st = b[0] & 0xf0;
      const d1 = b[1] & 0x7f;
      const d2 = b[2] == null ? 0 : b[2] & 0x7f;
      if (st === 0x90 && d2 > 0) this._noteOn(d1, d2 / 127);
      else if (st === 0x80 || (st === 0x90 && d2 === 0)) this._noteOff(d1);
      else if (st === 0xb0 && (d1 === 123 || d1 === 120)) this._allOff();
    }

    _process(startSample, endSample, inputs, outputs) {
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      const sr = this._sr;
      const p = this._parameterInterpolators;
      const at = (id) => (p[id] ? p[id].values[startSample] : 0);
      const bpm = clamp(at('bpm'), 60, 180);
      const o1Wave = clamp(Math.round(at('osc1Wave')), 0, 3);
      const o2Wave = clamp(Math.round(at('osc2Wave')), 0, 3);
      const o1PosBase = clamp(at('osc1Pos'), 0, 1);
      const o2PosBase = clamp(at('osc2Pos'), 0, 1);
      const o1Level = clamp(at('osc1Level'), 0, 1);
      const o2Level = clamp(at('osc2Level'), 0, 1);
      const o1Oct = Math.round(at('osc1Oct')) - 2;
      const o2Oct = Math.round(at('osc2Oct')) - 2;
      const uniDet = clamp(at('uniDetune'), 0, 1);
      const uniBlend = clamp(at('uniBlend'), 0, 1);
      const subLevel = clamp(at('subLevel'), 0, 1);
      const subWave = clamp(Math.round(at('subWave')), 0, 2);
      const subOct = Math.round(at('subOct')) === 0 ? 0.5 : 0.25;
      const fType = clamp(Math.round(at('filterType')), 0, 3);
      const cutoff = clamp(at('cutoff'), 30, sr * 0.42);
      const res = clamp(at('resonance'), 0, 1);
      const fDrive = clamp(at('filterDrive'), 0, 1);
      const envP = [
        [clamp(at('ampA'), 0, 1) * 1.5, clamp(at('ampD'), 0, 1) * 1.5, clamp(at('ampS'), 0, 1), clamp(at('ampR'), 0, 1) * 2],
        [clamp(at('env2A'), 0, 1) * 1.5, clamp(at('env2D'), 0, 1) * 1.5, clamp(at('env2S'), 0, 1), clamp(at('env2R'), 0, 1) * 2],
        [clamp(at('env3A'), 0, 1) * 1.5, clamp(at('env3D'), 0, 1) * 1.5, clamp(at('env3S'), 0, 1), clamp(at('env3R'), 0, 1) * 2],
      ];
      const env2Amt = clamp(at('env2Amt'), 0, 1);
      const env3Amt = clamp(at('env3Amt'), 0, 1);
      const lfoRate = [];
      const lfoTarget = [];
      const lfoDepth = [];
      for (let k = 1; k <= 3; k++) {
        const div = clamp(Math.round(at(`lfo${k}Rate`)), 0, LFO_BEATS.length - 1);
        lfoRate.push(((bpm / 60) / LFO_BEATS[div]) / sr);
        lfoTarget.push(clamp(Math.round(at(`lfo${k}Target`)), 0, 4));
        lfoDepth.push(clamp(at(`lfo${k}Depth`), 0, 1));
      }
      const fxHyper = clamp(at('fxHyper'), 0, 1);
      const fxDist = clamp(at('fxDist'), 0, 1);
      const fxChorus = clamp(at('fxChorus'), 0, 1);
      const fxReverb = clamp(at('fxReverb'), 0, 1);
      const master = clamp(at('master'), 0, 1) * 0.38;
      const invUni = 1 / Math.sqrt(UNI);
      const detuneCents = uniDet * 42;
      const q = 0.35 + res * 12;
      const dDrive = 1 + fDrive * 3;
      const voices = this._voices;
      const fxBufL = this._fxBufL;
      const fxBufR = this._fxBufR;
      const rev = this._rev;
      const revLen = rev.length;
      let fxW = this._fxW;
      let fxPh = this._fxPh;
      const lfoPh = this._lfoPhase;

      for (let n = startSample; n < endSample; n++) {
        for (let k = 0; k < 3; k++) {
          lfoPh[k] += lfoRate[k];
          if (lfoPh[k] >= 1) lfoPh[k] -= 1;
        }
        const lfo = [Math.sin(TAU * lfoPh[0]), Math.sin(TAU * lfoPh[1]), Math.sin(TAU * lfoPh[2])];
        let sumL = 0;
        let sumR = 0;
        for (let vi = 0; vi < VOICES; vi++) {
          const v = voices[vi];
          if (!v.active) continue;
          const e0 = envStep(v.env[0], envP[0][0], envP[0][1], envP[0][2], envP[0][3], sr, v.gate);
          const e1 = envStep(v.env[1], envP[1][0], envP[1][1], envP[1][2], envP[1][3], sr, v.gate);
          const e2 = envStep(v.env[2], envP[2][0], envP[2][1], envP[2][2], envP[2][3], sr, v.gate);
          if (v.env[0].stage === 0) {
            v.active = false;
            continue;
          }
          let cutMod = e1 * env2Amt * 5;
          let pitchMod = 0;
          let posMod = e2 * env3Amt * 0.45;
          let volMod = 1;
          for (let k = 0; k < 3; k++) {
            const tgt = lfoTarget[k];
            if (tgt === 0 || lfoDepth[k] <= 0) continue;
            const d = lfo[k] * lfoDepth[k];
            if (tgt === 1) cutMod += d * 4;
            else if (tgt === 2) pitchMod += d * 12;
            else if (tgt === 3) posMod += d * 0.5;
            else volMod *= 1 - Math.max(0, d) * 0.8;
          }
          const fc = clamp(cutoff * Math.pow(2, cutMod), 25, sr * 0.44);
          const g = Math.tan(Math.PI * fc / sr);
          const kQ = 1 / q;
          const a1 = 1 / (1 + g * (g + kQ));
          const a2 = g * a1;
          const a3 = g * a2;
          const fMul = v.freq * Math.pow(2, pitchMod / 12);
          const pos1 = ((o1PosBase + posMod) % 1 + 1) % 1;
          const pos2 = ((o2PosBase + posMod * 0.7) % 1 + 1) % 1;
          const base1 = fMul * Math.pow(2, o1Oct);
          const base2 = fMul * Math.pow(2, o2Oct);
          let vL = 0;
          let vR = 0;
          for (let u = 0; u < UNI; u++) {
            const spread = UNI > 1 ? (u / (UNI - 1)) * 2 - 1 : 0;
            const pan = spread * (0.15 + uniBlend * 0.85);
            const gl = Math.cos((pan + 1) * Math.PI * 0.25);
            const gr = Math.sin((pan + 1) * Math.PI * 0.25);
            const det = Math.pow(2, (spread * detuneCents) / 1200);
            v.ph1[u] += (base1 * det) / sr;
            if (v.ph1[u] >= 1) v.ph1[u] -= Math.floor(v.ph1[u]);
            v.ph2[u] += (base2 / det) / sr;
            if (v.ph2[u] >= 1) v.ph2[u] -= Math.floor(v.ph2[u]);
            const s = wtSample(o1Wave, pos1, v.ph1[u]) * o1Level + wtSample(o2Wave, pos2, v.ph2[u]) * o2Level * 0.8;
            vL += s * gl;
            vR += s * gr;
          }
          vL *= invUni;
          vR *= invUni;
          v.sub += (fMul * subOct) / sr;
          if (v.sub >= 1) v.sub -= Math.floor(v.sub);
          let subS = 0;
          if (subWave === 0) subS = Math.sin(TAU * v.sub);
          else if (subWave === 1) subS = 2 * v.sub - 1;
          else subS = v.sub < 0.5 ? 1 : -1;
          vL += subS * subLevel * 0.9;
          vR += subS * subLevel * 0.9;
          let xL = vL * dDrive;
          let xR = vR * dDrive;
          if (fDrive > 0.001) {
            xL = Math.tanh(xL) / Math.tanh(dDrive);
            xR = Math.tanh(xR) / Math.tanh(dDrive);
          }
          let ic1L = v.ic[0];
          let ic2L = v.ic[1];
          let ic1R = v.ic[2];
          let ic2R = v.ic[3];
          let v3 = xL - ic2L;
          let y1 = a1 * ic1L + a2 * v3;
          let y2 = ic2L + a2 * ic1L + a3 * v3;
          ic1L = 2 * y1 - ic1L;
          ic2L = 2 * y2 - ic2L;
          let fL = fType === 0 ? y2 : fType === 1 ? xL - kQ * y1 - y2 : fType === 2 ? y1 : xL - kQ * y1;
          v3 = xR - ic2R;
          y1 = a1 * ic1R + a2 * v3;
          y2 = ic2R + a2 * ic1R + a3 * v3;
          ic1R = 2 * y1 - ic1R;
          ic2R = 2 * y2 - ic2R;
          let fR = fType === 0 ? y2 : fType === 1 ? xR - kQ * y1 - y2 : fType === 2 ? y1 : xR - kQ * y1;
          v.ic[0] = ic1L;
          v.ic[1] = ic2L;
          v.ic[2] = ic1R;
          v.ic[3] = ic2R;
          const amp = e0 * v.vel * volMod;
          sumL += fL * amp;
          sumR += fR * amp;
        }

        // FX rack: Hyper/Dimension stereo micro-delay + Chorus.
        fxPh += 0.55 / sr;
        if (fxPh >= 1) fxPh -= 1;
        const chorusL = Math.sin(TAU * fxPh) * 0.5 + 0.5;
        const chorusR = Math.sin(TAU * (fxPh + 0.37)) * 0.5 + 0.5;
        const dryL = sumL;
        const dryR = sumR;
        fxBufL[fxW] = dryL;
        fxBufR[fxW] = dryR;
        const readAt = (buf, delay) => {
          let idx = fxW - delay;
          while (idx < 0) idx += 4096;
          const i0 = Math.floor(idx);
          const i1 = (i0 + 1) & 4095;
          const fr = idx - i0;
          return buf[i0 & 4095] * (1 - fr) + buf[i1] * fr;
        };
        const hypDelL = 140 + Math.round(chorusL * 80);
        const hypDelR = 170 + Math.round(chorusR * 80);
        let wetL = sumL * (1 - fxHyper * 0.35) + readAt(fxBufR, hypDelR) * fxHyper * 0.55;
        let wetR = sumR * (1 - fxHyper * 0.35) + readAt(fxBufL, hypDelL) * fxHyper * 0.55;
        const chDelL = Math.round((0.011 + chorusL * 0.008) * sr);
        const chDelR = Math.round((0.014 + chorusR * 0.009) * sr);
        wetL += readAt(fxBufL, chDelL) * fxChorus * 0.45;
        wetR += readAt(fxBufR, chDelR) * fxChorus * 0.45;
        fxW = (fxW + 1) & 4095;
        // Distortion.
        if (fxDist > 0.001) {
          const dr = 1 + fxDist * 14;
          wetL = Math.tanh(wetL * dr) / Math.tanh(dr);
          wetR = Math.tanh(wetR * dr) / Math.tanh(dr);
        }
        // Stereo reverb network.
        let revL = 0;
        let revR = 0;
        const revFb = 0.62 + fxReverb * 0.26;
        for (let c = 0; c < revLen; c++) {
          const line = rev[c];
          const len = line.buf.length;
          const tap = line.buf[line.idx];
          line.lp += 0.35 * (tap - line.lp);
          const input = (c % 2 === 0 ? wetL : wetR) * 0.25 + (c >= 4 ? revR * 0.1 : revL * 0.1);
          line.buf[line.idx] = input + line.lp * revFb;
          line.idx = line.idx + 1 >= len ? 0 : line.idx + 1;
          if (c % 2 === 0) revL += tap;
          else revR += tap;
        }
        revL *= 0.16 * fxReverb;
        revR *= 0.16 * fxReverb;
        wetL += revL;
        wetR += revR;
        let yL = wetL * master;
        let yR = wetR * master;
        yL = Math.tanh(yL * 1.25) * 0.9;
        yR = Math.tanh(yR * 1.25) * 0.9;
        outL[n] = Number.isFinite(yL) ? yL : 0;
        if (outR) outR[n] = Number.isFinite(yR) ? yR : 0;
      }
      this._fxW = fxW;
      this._fxPh = fxPh;
      this._blocks++;
      if (this._blocks >= 8) {
        this._blocks = 0;
        try {
          this.port.postMessage({ __ppMeter: { active: this._voices.some((v) => v.active) } });
        } catch {
          // Port closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdSerumWaveProcessor) {
    ModuleScope.PocketProdSerumWaveProcessor = PocketProdSerumWaveProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdSerumWaveProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdSerumWaveProcessor;
};

