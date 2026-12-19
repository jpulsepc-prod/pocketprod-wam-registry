/**
 * vital-spectral - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getVitalSpectralProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = Math.PI * 2;
  const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const VOICES = 10;
  const UNI = 5;
  const TABLE = 512;
  const HARM = 20;
  const WARP_NAMES = ['Off', 'Harmonic Stretch', 'Smear', 'Formant Scale', 'Phase Disperse'];
  const LFO_BEATS = [4, 2, 1, 0.5, 0.25, 1 / 3, 1 / 6];

  const baseAmp = (k, pos) => {
    const odd = k % 2 === 1;
    const saw = 1 / k;
    const sq = odd ? 1 / k : 0;
    const tri = odd ? 1 / (k * k) : 0;
    const sine = k === 1 ? 1 : 0;
    if (pos < 0.333) return saw + (sq - saw) * (pos / 0.333);
    if (pos < 0.666) return sq + (tri - sq) * ((pos - 0.333) / 0.333);
    return tri + (sine - tri) * ((pos - 0.666) / 0.334);
  };
  const seedNoise = (k, seed) => {
    const x = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const buildTable = (mode, amt, pos, seed) => {
    const table = new Float32Array(TABLE);
    const scale = Math.pow(2, amt * 1.8);
    const smearDepth = amt * 3.5;
    let maxAbs = 0;
    for (let i = 0; i < TABLE; i++) {
      const x = i / TABLE;
      let s = 0;
      for (let k = 1; k <= HARM; k++) {
        let amp = baseAmp(k, pos);
        let hk = k;
        let ph = 0;
        if (mode === 1) {
          hk = Math.pow(k, 1 + amt * 0.85);
          amp = amp / Math.pow(k, 0.35);
        } else if (mode === 2) {
          hk = k + (seedNoise(k, seed) - 0.5) * smearDepth;
          if (k > 1) amp *= 1 + (seedNoise(k + 7, seed) - 0.5) * amt * 0.9;
          ph = seedNoise(k + 3, seed) * amt * TAU;
        } else if (mode === 3) {
          const f1 = 4 * scale;
          const f2 = 11 * scale;
          const g1 = Math.exp(-((k - f1) * (k - f1)) / 6);
          const g2 = Math.exp(-((k - f2) * (k - f2)) / 12) * 0.7;
          amp *= 0.3 + 1.75 * g1 + 1.15 * g2;
        } else if (mode === 4) {
          ph = k * k * amt * 0.075 + seedNoise(k, seed) * amt * 0.8;
        }
        s += amp * Math.sin(TAU * hk * x + ph);
      }
      table[i] = s;
      const a = Math.abs(s);
      if (a > maxAbs) maxAbs = a;
    }
    const norm = maxAbs > 0.0001 ? 0.92 / maxAbs : 1;
    for (let i = 0; i < TABLE; i++) table[i] *= norm;
    return table;
  };
  const tableRead = (table, phase) => {
    const p = phase - Math.floor(phase);
    const idx = p * TABLE;
    const i0 = idx | 0;
    const fr = idx - i0;
    const a = table[i0 % TABLE];
    const b = table[(i0 + 1) % TABLE];
    return a + (b - a) * fr;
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

  class PocketProdVitalSpectralProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      const modRow = (n, srcDef, tgtDef, amtDef) => {
        const out = {};
        out[`mod${n}Source`] = C(`mod${n}Source`, `Route ${n} Source`, srcDef, ['Off', 'LFO 1', 'LFO 2', 'Env 2', 'Env 3']);
        out[`mod${n}Target`] = C(`mod${n}Target`, `Route ${n} Target`, tgtDef, ['Off', 'Cutoff 1', 'Cutoff 2', 'Pitch', 'WT Pos', 'Warp', 'Volume', 'Pan']);
        out[`mod${n}Amount`] = P(`mod${n}Amount`, `Route ${n} Amount`, amtDef, -1, 1);
        return out;
      };
      return Object.assign(
        {
          bpm: P('bpm', 'Tempo', 120, 60, 180, { units: 'BPM' }),
          osc1Pos: P('osc1Pos', 'Osc 1 Position', 0.35, 0, 1),
          osc1Warp: C('osc1Warp', 'Osc 1 Warp Mode', 1, WARP_NAMES),
          osc1WarpAmt: P('osc1WarpAmt', 'Osc 1 Warp Amount', 0.3, 0, 1),
          osc1Level: P('osc1Level', 'Osc 1 Level', 0.7, 0, 1),
          osc1Oct: C('osc1Oct', 'Osc 1 Octave', 2, ['-2', '-1', '0', '+1', '+2']),
          osc2Pos: P('osc2Pos', 'Osc 2 Position', 0.55, 0, 1),
          osc2Warp: C('osc2Warp', 'Osc 2 Warp Mode', 2, WARP_NAMES),
          osc2WarpAmt: P('osc2WarpAmt', 'Osc 2 Warp Amount', 0.35, 0, 1),
          osc2Level: P('osc2Level', 'Osc 2 Level', 0.55, 0, 1),
          osc2Oct: C('osc2Oct', 'Osc 2 Octave', 1, ['-2', '-1', '0', '+1', '+2']),
          uniDetune: P('uniDetune', 'Unison Detune', 0.3, 0, 1),
          uniSpread: P('uniSpread', 'Unison Spread', 0.7, 0, 1),
          f1Type: C('f1Type', 'Filter 1 Type', 0, ['Low Pass', 'Band Pass', 'High Pass', 'Notch']),
          f1Cutoff: P('f1Cutoff', 'Filter 1 Cutoff', 1800, 30, 18000, { units: 'Hz', exponent: 0.6 }),
          f1Res: P('f1Res', 'Filter 1 Resonance', 0.3, 0, 1),
          f2Type: C('f2Type', 'Filter 2 Type', 2, ['Low Pass', 'Band Pass', 'High Pass', 'Notch']),
          f2Cutoff: P('f2Cutoff', 'Filter 2 Cutoff', 5200, 30, 18000, { units: 'Hz', exponent: 0.6 }),
          f2Res: P('f2Res', 'Filter 2 Resonance', 0.2, 0, 1),
          filterRoute: C('filterRoute', 'Filter Routing', 1, ['Serial', 'Parallel']),
          filterMix: P('filterMix', 'Parallel Mix', 0.5, 0, 1),
          ampA: P('ampA', 'Amp Attack', 0.006, 0, 1),
          ampD: P('ampD', 'Amp Decay', 0.25, 0, 1),
          ampS: P('ampS', 'Amp Sustain', 0.75, 0, 1),
          ampR: P('ampR', 'Amp Release', 0.22, 0, 1),
          env2A: P('env2A', 'Mod Env 2 Attack', 0.005, 0, 1),
          env2D: P('env2D', 'Mod Env 2 Decay', 0.2, 0, 1),
          env2S: P('env2S', 'Mod Env 2 Sustain', 0.4, 0, 1),
          env2R: P('env2R', 'Mod Env 2 Release', 0.25, 0, 1),
          env3A: P('env3A', 'Mod Env 3 Attack', 0.02, 0, 1),
          env3D: P('env3D', 'Mod Env 3 Decay', 0.35, 0, 1),
          env3S: P('env3S', 'Mod Env 3 Sustain', 0.3, 0, 1),
          env3R: P('env3R', 'Mod Env 3 Release', 0.35, 0, 1),
          lfo1Rate: C('lfo1Rate', 'LFO 1 Rate', 2, ['1/1', '1/2', '1/4', '1/8', '1/16', '1/8T', '1/16T']),
          lfo1Shape: C('lfo1Shape', 'LFO 1 Shape', 0, ['Sine', 'Triangle', 'Saw Up', 'Square']),
          lfo2Rate: C('lfo2Rate', 'LFO 2 Rate', 3, ['1/1', '1/2', '1/4', '1/8', '1/16', '1/8T', '1/16T']),
          lfo2Shape: C('lfo2Shape', 'LFO 2 Shape', 1, ['Sine', 'Triangle', 'Saw Up', 'Square']),
          master: P('master', 'Master', 0.8, 0, 1),
        },
        modRow(1, 1, 1, 0.45),
        modRow(2, 2, 5, 0.25),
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
          env: [
            { stage: 0, level: 0 },
            { stage: 0, level: 0 },
            { stage: 0, level: 0 },
          ],
          f1: new Float32Array(4),
          f2: new Float32Array(4),
        });
      }
      this._age = 0;
      this._lfoPhase = new Float32Array(2);
      this._tables = [null, null, null, null];
      this._tableKey = ['', '', '', ''];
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
      target.f1.fill(0);
      target.f2.fill(0);
      for (let e = 0; e < 3; e++) {
        target.env[e].stage = 1;
        target.env[e].level = 0;
      }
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

    _getTable(slot, mode, amt, pos, seed) {
      const qAmt = Math.round(amt * 60) / 60;
      const qPos = Math.round(pos * 60) / 60;
      const key = `${mode}:${qAmt}:${qPos}:${seed}`;
      if (this._tableKey[slot] === key && this._tables[slot]) return this._tables[slot];
      this._tableKey[slot] = key;
      this._tables[slot] = buildTable(mode, qAmt, qPos, seed);
      return this._tables[slot];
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
      const o1Mode = clamp(Math.round(at('osc1Warp')), 0, 4);
      const o2Mode = clamp(Math.round(at('osc2Warp')), 0, 4);
      const o1Pos = clamp(at('osc1Pos'), 0, 1);
      const o2Pos = clamp(at('osc2Pos'), 0, 1);
      const o1WarpAmt = clamp(at('osc1WarpAmt'), 0, 1);
      const o2WarpAmt = clamp(at('osc2WarpAmt'), 0, 1);
      const o1Level = clamp(at('osc1Level'), 0, 1);
      const o2Level = clamp(at('osc2Level'), 0, 1);
      const o1Oct = Math.round(at('osc1Oct')) - 2;
      const o2Oct = Math.round(at('osc2Oct')) - 2;
      const uniDet = clamp(at('uniDetune'), 0, 1);
      const uniSpread = clamp(at('uniSpread'), 0, 1);
      const f1Type = clamp(Math.round(at('f1Type')), 0, 3);
      const f1CutBase = clamp(at('f1Cutoff'), 30, sr * 0.42);
      const f1Res = clamp(at('f1Res'), 0, 1);
      const f2Type = clamp(Math.round(at('f2Type')), 0, 3);
      const f2CutBase = clamp(at('f2Cutoff'), 30, sr * 0.42);
      const f2Res = clamp(at('f2Res'), 0, 1);
      const parallel = Math.round(at('filterRoute')) === 1;
      const filterMix = clamp(at('filterMix'), 0, 1);
      const envP = [
        [clamp(at('ampA'), 0, 1) * 1.5, clamp(at('ampD'), 0, 1) * 1.5, clamp(at('ampS'), 0, 1), clamp(at('ampR'), 0, 1) * 2],
        [clamp(at('env2A'), 0, 1) * 1.5, clamp(at('env2D'), 0, 1) * 1.5, clamp(at('env2S'), 0, 1), clamp(at('env2R'), 0, 1) * 2],
        [clamp(at('env3A'), 0, 1) * 1.5, clamp(at('env3D'), 0, 1) * 1.5, clamp(at('env3S'), 0, 1), clamp(at('env3R'), 0, 1) * 2],
      ];
      const lfoInc = [0, 0];
      const lfoShape = [clamp(Math.round(at('lfo1Shape')), 0, 3), clamp(Math.round(at('lfo2Shape')), 0, 3)];
      for (let k = 0; k < 2; k++) {
        const div = clamp(Math.round(at(`lfo${k + 1}Rate`)), 0, LFO_BEATS.length - 1);
        lfoInc[k] = ((bpm / 60) / LFO_BEATS[div]) / sr;
      }
      const mods = [];
      for (let m = 1; m <= 2; m++) {
        mods.push({
          src: clamp(Math.round(at(`mod${m}Source`)), 0, 4),
          tgt: clamp(Math.round(at(`mod${m}Target`)), 0, 7),
          amt: clamp(at(`mod${m}Amount`), -1, 1),
        });
      }
      const master = clamp(at('master'), 0, 1) * 0.62;
      const invUni = 1 / Math.sqrt(UNI);
      const detune = uniDet * 45;
      const q1 = 0.35 + f1Res * 12;
      const q2 = 0.35 + f2Res * 12;
      const voices = this._voices;
      const lfoPh = this._lfoPhase;
      const shapeLfo = (ph, shape) => {
        const x = ph - Math.floor(ph);
        if (shape === 1) return x < 0.5 ? 4 * x - 1 : 3 - 4 * x;
        if (shape === 2) return 2 * x - 1;
        if (shape === 3) return x < 0.5 ? 1 : -1;
        return Math.sin(TAU * x);
      };

      for (let n = startSample; n < endSample; n++) {
        for (let k = 0; k < 2; k++) {
          lfoPh[k] += lfoInc[k];
          if (lfoPh[k] >= 1) lfoPh[k] -= 1;
        }
        const lfo1 = shapeLfo(lfoPh[0], lfoShape[0]);
        const lfo2 = shapeLfo(lfoPh[1], lfoShape[1]);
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
          const srcVal = [0, lfo1, lfo2, e1, e2];
          const targetMod = [0, 0, 0, 0, 0, 0, 0, 0];
          for (let m = 0; m < 2; m++) {
            const md = mods[m];
            if (md.src === 0 || md.tgt === 0) continue;
            targetMod[md.tgt] += srcVal[md.src] * md.amt;
          }
          const cut1 = clamp(f1CutBase * Math.pow(2, targetMod[1] * 5), 25, sr * 0.44);
          const cut2 = clamp(f2CutBase * Math.pow(2, targetMod[2] * 5), 25, sr * 0.44);
          const g1 = Math.tan(Math.PI * cut1 / sr);
          const kQ1 = 1 / q1;
          const a11 = 1 / (1 + g1 * (g1 + kQ1));
          const a21 = g1 * a11;
          const a31 = g1 * a21;
          const g2 = Math.tan(Math.PI * cut2 / sr);
          const kQ2 = 1 / q2;
          const a12 = 1 / (1 + g2 * (g2 + kQ2));
          const a22 = g2 * a12;
          const a32 = g2 * a22;
          const pitchSemis = targetMod[3] * 12;
          const freq = v.freq * Math.pow(2, pitchSemis / 12);
          const wtPos1 = ((o1Pos + targetMod[4]) % 1 + 1) % 1;
          const wtPos2 = ((o2Pos + targetMod[4]) % 1 + 1) % 1;
          const wAmt1 = clamp(o1WarpAmt + targetMod[5], 0, 1);
          const wAmt2 = clamp(o2WarpAmt + targetMod[5], 0, 1);
          const tab1 = this._getTable(0, o1Mode, wAmt1, wtPos1, 1);
          const tab2 = this._getTable(1, o2Mode, wAmt2, wtPos2, 2);
          const base1 = freq * Math.pow(2, o1Oct);
          const base2 = freq * Math.pow(2, o2Oct);
          let vL = 0;
          let vR = 0;
          const panMod = targetMod[7];
          for (let u = 0; u < UNI; u++) {
            const spread = UNI > 1 ? (u / (UNI - 1)) * 2 - 1 : 0;
            const pan = clamp(spread * uniSpread * 0.95 + panMod, -1, 1);
            const gl = Math.cos((pan + 1) * Math.PI * 0.25);
            const gr = Math.sin((pan + 1) * Math.PI * 0.25);
            const det = Math.pow(2, (spread * detune) / 1200);
            v.ph1[u] += (base1 * det) / sr;
            if (v.ph1[u] >= 1) v.ph1[u] -= Math.floor(v.ph1[u]);
            v.ph2[u] += (base2 / det) / sr;
            if (v.ph2[u] >= 1) v.ph2[u] -= Math.floor(v.ph2[u]);
            const s = tableRead(tab1, v.ph1[u]) * o1Level + tableRead(tab2, v.ph2[u]) * o2Level * 0.8;
            vL += s * gl;
            vR += s * gr;
          }
          vL *= invUni;
          vR *= invUni;
          // Filter 1 (stereo SVF).
          let x1L = vL;
          let x1R = vR;
          let ic1L = v.f1[0];
          let ic2L = v.f1[1];
          let ic1R = v.f1[2];
          let ic2R = v.f1[3];
          let v3 = x1L - ic2L;
          let y1 = a11 * ic1L + a21 * v3;
          let y2 = ic2L + a21 * ic1L + a31 * v3;
          ic1L = 2 * y1 - ic1L;
          ic2L = 2 * y2 - ic2L;
          const f1L = f1Type === 0 ? y2 : f1Type === 1 ? y1 : f1Type === 2 ? x1L - kQ1 * y1 - y2 : x1L - kQ1 * y1;
          v3 = x1R - ic2R;
          y1 = a11 * ic1R + a21 * v3;
          y2 = ic2R + a21 * ic1R + a31 * v3;
          ic1R = 2 * y1 - ic1R;
          ic2R = 2 * y2 - ic2R;
          const f1R = f1Type === 0 ? y2 : f1Type === 1 ? y1 : f1Type === 2 ? x1R - kQ1 * y1 - y2 : x1R - kQ1 * y1;
          v.f1[0] = ic1L;
          v.f1[1] = ic2L;
          v.f1[2] = ic1R;
          v.f1[3] = ic2R;
          // Filter 2, fed by series signal or raw signal in parallel.
          const x2L = parallel ? vL : f1L;
          const x2R = parallel ? vR : f1R;
          ic1L = v.f2[0];
          ic2L = v.f2[1];
          ic1R = v.f2[2];
          ic2R = v.f2[3];
          v3 = x2L - ic2L;
          y1 = a12 * ic1L + a22 * v3;
          y2 = ic2L + a22 * ic1L + a32 * v3;
          ic1L = 2 * y1 - ic1L;
          ic2L = 2 * y2 - ic2L;
          const f2L = f2Type === 0 ? y2 : f2Type === 1 ? y1 : f2Type === 2 ? x2L - kQ2 * y1 - y2 : x2L - kQ2 * y1;
          v3 = x2R - ic2R;
          y1 = a12 * ic1R + a22 * v3;
          y2 = ic2R + a22 * ic1R + a32 * v3;
          ic1R = 2 * y1 - ic1R;
          ic2R = 2 * y2 - ic2R;
          const f2R = f2Type === 0 ? y2 : f2Type === 1 ? y1 : f2Type === 2 ? x2R - kQ2 * y1 - y2 : x2R - kQ2 * y1;
          v.f2[0] = ic1L;
          v.f2[1] = ic2L;
          v.f2[2] = ic1R;
          v.f2[3] = ic2R;
          const outVL = parallel ? f1L * (1 - filterMix) + f2L * filterMix : f2L;
          const outVR = parallel ? f1R * (1 - filterMix) + f2R * filterMix : f2R;
          const amp = e0 * v.vel * Math.max(0.05, 1 - Math.max(0, targetMod[6]) * 0.85);
          sumL += outVL * amp;
          sumR += outVR * amp;
        }
        let yl = Math.tanh(sumL * master * 1.3) * 0.9;
        let yr = Math.tanh(sumR * master * 1.3) * 0.9;
        outL[n] = Number.isFinite(yl) ? yl : 0;
        if (outR) outR[n] = Number.isFinite(yr) ? yr : 0;
      }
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

  if (!ModuleScope.PocketProdVitalSpectralProcessor) {
    ModuleScope.PocketProdVitalSpectralProcessor = PocketProdVitalSpectralProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdVitalSpectralProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdVitalSpectralProcessor;
};

