/**
 * pigment-grain - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getPigmentGrainProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = Math.PI * 2;
  const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const VOICES = 10;
  const MAX_GRAINS = 6;
  const STOCK_NAMES = ['Vox Pad', 'Glass Bell', 'Tape Choir', 'Noise Sweep'];
  const BASIC_NAMES = ['Saw', 'Square', 'Pulse', 'Triangle', 'Sine'];

  const rnd = (seedRef) => {
    let s = seedRef.value;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    seedRef.value = s | 0;
    return (seedRef.value >>> 0) / 4294967296;
  };
  const makeStock = (bank, sr) => {
    const len = Math.floor(sr * 2);
    const data = new Float32Array(len);
    const seed = { value: 0x9e3779b9 ^ (bank * 7919 + 17) };
    let maxAbs = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const x = t / 2;
      let s = 0;
      if (bank === 0) {
        const vib = 1 + 0.004 * Math.sin(TAU * 4.7 * t);
        for (let k = 1; k <= 7; k++) {
          const form = 0.25 + Math.exp(-Math.pow(k - 3 - 2 * Math.sin(TAU * 0.3 * t), 2) / 6);
          s += Math.sin(TAU * 110 * k * vib * t) * form / k;
        }
        s *= 0.45 + 0.35 * Math.sin(Math.PI * Math.min(1, x));
      } else if (bank === 1) {
        const partials = [1, 2.01, 2.98, 4.07, 5.42, 6.81, 8.53];
        for (let k = 0; k < partials.length; k++) {
          s += Math.sin(TAU * 220 * partials[k] * t) * Math.exp(-t * (1.2 + k * 0.85)) / (1 + k * 0.7);
        }
        s *= 0.85;
      } else if (bank === 2) {
        for (let k = 1; k <= 9; k++) {
          const det = 1 + 0.003 * Math.sin(TAU * (0.35 + k * 0.07) * t + k);
          const boom = 0.5 + 0.5 * Math.sin(TAU * 0.22 * t + k * 0.4);
          s += Math.sin(TAU * 98 * k * det * t + Math.sin(TAU * 3 * t)) * boom / (k + 1);
        }
        s += (rnd(seed) - 0.5) * 0.08 * (0.5 + 0.5 * Math.sin(TAU * 0.4 * t));
      } else {
        let lp = 0;
        const sweep = 400 + 6000 * (0.5 + 0.5 * Math.sin(TAU * 0.62 * t - 1.2));
        const c = 1 - Math.exp((-TAU * sweep) / sr);
        for (let j = 0; j < 1; j++) {
          lp += c * (rnd(seed) * 2 - 1 - lp);
          s += lp * 0.8;
        }
        s += Math.sin(TAU * 70 * t) * 0.2;
      }
      const fade = Math.min(1, i / 480) * Math.min(1, (len - 1 - i) / 480);
      s *= fade;
      data[i] = s;
      const a = Math.abs(s);
      if (a > maxAbs) maxAbs = a;
    }
    const norm = maxAbs > 0.001 ? 0.9 / maxAbs : 1;
    for (let i = 0; i < len; i++) data[i] *= norm;
    return data;
  };
  const basicWave = (kind, p, morph) => {
    const saw = 2 * p - 1;
    const sq = p < 0.5 ? 0.85 : -0.85;
    const w = 0.2 + morph * 0.6;
    const pulse = p < w ? 0.9 : -0.6;
    const tri = 1 - 4 * Math.abs(p - 0.5);
    const sine = Math.sin(TAU * p);
    const waves = [saw, sq, pulse, tri, sine];
    const i0 = kind % 5;
    const i1 = (kind + 1) % 5;
    const a = waves[i0];
    const b = waves[i1];
    return (a * (1 - morph) + b * morph) * 0.9;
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

  class PocketProdPigmentGrainProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
      this._noiseSeed = { value: 0x71c3a5 };
      this._custom = null;
      this._stock = [null, null, null, null];
      this.port.addEventListener('message', (event) => {
        const d = event.data;
        if (d && d.ppSample && d.ppSample.data && d.ppSample.data.length > 8) {
          this._custom = {
            data: d.ppSample.data,
            sr: Number.isFinite(d.ppSample.sampleRate) ? d.ppSample.sampleRate : worklet.sampleRate || 48000,
            name: typeof d.ppSample.name === 'string' ? d.ppSample.name.slice(0, 48) : 'Custom',
          };
        }
      });
    }

    _generateWamParameterInfo() {
      return {
        engine: C('engine', 'Engine', 2, ['Wavetable', 'Granular', 'Hybrid']),
        sampleSource: C('sampleSource', 'Sample Source', 0, ['Stock', 'Custom']),
        stockBank: C('stockBank', 'Stock Sample', 0, STOCK_NAMES),
        wtWave: C('wtWave', 'Wavetable Wave', 0, BASIC_NAMES),
        wtPos: P('wtPos', 'Wavetable Position', 0.35, 0, 1),
        wtLevel: P('wtLevel', 'Wavetable Level', 0.58, 0, 1),
        wtDetune: P('wtDetune', 'Wavetable Detune', 8, 0, 40, { units: 'ct' }),
        grainLevel: P('grainLevel', 'Granular Level', 0.72, 0, 1),
        grainSize: P('grainSize', 'Grain Size', 110, 15, 500, { units: 'ms' }),
        density: P('density', 'Grain Density', 16, 2, 48, { units: 'gr/s' }),
        position: P('position', 'Sample Position', 0.2, 0, 1),
        spray: P('spray', 'Position Spray', 0.35, 0, 1),
        grainPitch: P('grainPitch', 'Grain Pitch', 0, -24, 24, { units: 'st', discreteStep: 1 }),
        grainSpread: P('grainSpread', 'Grain Stereo Spread', 0.7, 0, 1),
        subLevel: P('subLevel', 'Sub Level', 0.42, 0, 1),
        subWave: C('subWave', 'Sub Wave', 0, ['Sine', 'Triangle', 'Saw']),
        subOct: C('subOct', 'Sub Octave', 0, ['-1 Oct', '-2 Oct']),
        f1Type: C('f1Type', 'Filter 1 Type', 0, ['Low Pass', 'Band Pass', 'High Pass', 'Notch']),
        f1Cutoff: P('f1Cutoff', 'Filter 1 Cutoff', 2600, 30, 18000, { units: 'Hz', exponent: 0.6 }),
        f1Res: P('f1Res', 'Filter 1 Resonance', 0.25, 0, 1),
        f2Type: C('f2Type', 'Filter 2 Type', 2, ['Low Pass', 'Band Pass', 'High Pass', 'Notch']),
        f2Cutoff: P('f2Cutoff', 'Filter 2 Cutoff', 7000, 30, 18000, { units: 'Hz', exponent: 0.6 }),
        f2Res: P('f2Res', 'Filter 2 Resonance', 0.15, 0, 1),
        filterRoute: C('filterRoute', 'Filter Routing', 1, ['Serial', 'Parallel']),
        filterMix: P('filterMix', 'Parallel Mix', 0.5, 0, 1),
        ampA: P('ampA', 'Amp Attack', 0.01, 0, 1),
        ampD: P('ampD', 'Amp Decay', 0.3, 0, 1),
        ampS: P('ampS', 'Amp Sustain', 0.75, 0, 1),
        ampR: P('ampR', 'Amp Release', 0.35, 0, 1),
        modA: P('modA', 'Filter Env Attack', 0.008, 0, 1),
        modD: P('modD', 'Filter Env Decay', 0.28, 0, 1),
        modS: P('modS', 'Filter Env Sustain', 0.25, 0, 1),
        modR: P('modR', 'Filter Env Release', 0.3, 0, 1),
        envAmt: P('envAmt', 'Filter Env Amount', 0.45, 0, 1),
        master: P('master', 'Master', 0.8, 0, 1),
      };
    }

    _initialize() {
      super._initialize();
      this._sr = worklet.sampleRate || 48000;
      this._voices = [];
      for (let i = 0; i < VOICES; i++) {
        const grains = [];
        for (let g = 0; g < MAX_GRAINS; g++) grains.push({ on: false, pos: 0, inc: 0, age: 0, len: 1, panL: 0.7, panR: 0.7, total: 1 });
        this._voices.push({
          active: false,
          pitch: 60,
          freq: 261.6,
          vel: 0.8,
          gate: false,
          age: 0,
          ph1: 0,
          ph2: 0,
          sub: 0,
          spawn: 0,
          grains,
          grainNext: 0,
          ic1: new Float32Array(4),
          ic2: new Float32Array(4),
          amp: { stage: 0, level: 0 },
          mod: { stage: 0, level: 0 },
        });
      }
      this._age = 0;
      this._seed = { value: 0x2545f491 };
      this._sampleRef = null;
      this._sampleLen = 0;
      this._stockKey = -1;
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
      target.active = true;
      target.pitch = pitch;
      target.freq = 440 * Math.pow(2, (pitch - 69) / 12);
      target.vel = clamp(vel, 0.05, 1);
      target.gate = true;
      target.age = ++this._age;
      target.ph1 = 0;
      target.ph2 = 0;
      target.sub = 0;
      target.spawn = 0;
      target.grainNext = 0;
      for (const g of target.grains) g.on = false;
      target.ic1.fill(0);
      target.ic2.fill(0);
      target.amp.stage = 1;
      target.amp.level = 0;
      target.mod.stage = 1;
      target.mod.level = 0;
    }

    _noteOff(pitch) {
      for (let i = 0; i < VOICES; i++) {
        const v = this._voices[i];
        if (v.active && v.gate && v.pitch === pitch) {
          v.gate = false;
          if (v.amp.stage !== 0) v.amp.stage = 4;
          if (v.mod.stage !== 0) v.mod.stage = 4;
        }
      }
    }

    _allOff() {
      for (let i = 0; i < VOICES; i++) {
        const v = this._voices[i];
        v.active = false;
        v.gate = false;
        v.amp.stage = 0;
        v.amp.level = 0;
        v.mod.stage = 0;
        v.mod.level = 0;
        for (const g of v.grains) g.on = false;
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

    _selectSample(source, bank) {
      if (source === 1 && this._custom && this._custom.data.length > 8) {
        this._sampleRef = this._custom.data;
        this._sampleLen = this._custom.data.length;
        this._sampleRate = this._custom.sr;
        return;
      }
      if (this._stockKey !== bank || !this._stock[bank]) {
        this._stock[bank] = makeStock(bank, this._sr);
        this._stockKey = bank;
      }
      this._sampleRef = this._stock[bank];
      this._sampleLen = this._sampleRef.length;
      this._sampleRate = this._sr;
    }

    _process(startSample, endSample, inputs, outputs) {
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      const sr = this._sr;
      const p = this._parameterInterpolators;
      const at = (id) => (p[id] ? p[id].values[startSample] : 0);
      const mode = clamp(Math.round(at('engine')), 0, 2);
      const source = clamp(Math.round(at('sampleSource')), 0, 1);
      const bank = clamp(Math.round(at('stockBank')), 0, 3);
      this._selectSample(source, bank);
      const sample = this._sampleRef;
      const sampleLen = this._sampleLen;
      const sampleSr = this._sampleRate || sr;
      const wtWave = clamp(Math.round(at('wtWave')), 0, 4);
      const wtPos = clamp(at('wtPos'), 0, 1);
      const wtLevel = clamp(at('wtLevel'), 0, 1) * (mode === 1 ? 0.08 : 1);
      const wtDetune = clamp(at('wtDetune'), 0, 40);
      const grainLevel = clamp(at('grainLevel'), 0, 1) * (mode === 0 ? 0.0001 : 1.2);
      const grainSizeMs = clamp(at('grainSize'), 15, 500);
      const density = clamp(at('density'), 2, 48);
      const posBase = clamp(at('position'), 0, 1);
      const spray = clamp(at('spray'), 0, 1);
      const grainPitch = clamp(at('grainPitch'), -24, 24);
      const grainSpread = clamp(at('grainSpread'), 0, 1);
      const subLevel = clamp(at('subLevel'), 0, 1);
      const subWave = clamp(Math.round(at('subWave')), 0, 2);
      const subOct = Math.round(at('subOct')) === 0 ? 0.5 : 0.25;
      const f1Type = clamp(Math.round(at('f1Type')), 0, 3);
      const f1CutBase = clamp(at('f1Cutoff'), 30, sr * 0.42);
      const f1Res = clamp(at('f1Res'), 0, 1);
      const f2Type = clamp(Math.round(at('f2Type')), 0, 3);
      const f2CutBase = clamp(at('f2Cutoff'), 30, sr * 0.42);
      const f2Res = clamp(at('f2Res'), 0, 1);
      const parallel = Math.round(at('filterRoute')) === 1;
      const filterMix = clamp(at('filterMix'), 0, 1);
      const ampP = [0.002 + Math.pow(clamp(at('ampA'), 0, 1), 2) * 3, 0.004 + Math.pow(clamp(at('ampD'), 0, 1), 2) * 3, clamp(at('ampS'), 0, 1), 0.005 + Math.pow(clamp(at('ampR'), 0, 1), 2) * 4];
      const modP = [0.002 + Math.pow(clamp(at('modA'), 0, 1), 2) * 3, 0.004 + Math.pow(clamp(at('modD'), 0, 1), 2) * 3, clamp(at('modS'), 0, 1), 0.005 + Math.pow(clamp(at('modR'), 0, 1), 2) * 4];
      const envAmt = clamp(at('envAmt'), 0, 1);
      const master = clamp(at('master'), 0, 1) * 0.65;
      const q1 = 0.35 + f1Res * 12;
      const q2 = 0.35 + f2Res * 12;
      const grainSpawnProb = density / sr;
      const grainLenSamples = Math.max(32, grainSizeMs * 0.001 * sr);
      const grainIncBase = Math.pow(2, (grainPitch + 0) / 12 + 0) * (sampleSr / sr);
      const voices = this._voices;
      const seedRef = this._seed;

      for (let n = startSample; n < endSample; n++) {
        let sumL = 0;
        let sumR = 0;
        for (let vi = 0; vi < VOICES; vi++) {
          const v = voices[vi];
          if (!v.active) continue;
          const ampEnv = envStep(v.amp, ampP[0], ampP[1], ampP[2], ampP[3], sr, v.gate);
          const modEnv = envStep(v.mod, modP[0], modP[1], modP[2], modP[3], sr, v.gate);
          if (v.amp.stage === 0) {
            v.active = false;
            for (const g of v.grains) g.on = false;
            continue;
          }
          let cutMod = modEnv * envAmt * 5;
          const cut1 = clamp(f1CutBase * Math.pow(2, cutMod), 25, sr * 0.44);
          const cut2 = clamp(f2CutBase * Math.pow(2, cutMod), 25, sr * 0.44);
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
          // Wavetable oscillator (two detuned stereo-ish oscillators).
          const f1 = v.freq * Math.pow(2, wtDetune / 1200);
          const f2 = v.freq / Math.pow(2, wtDetune / 1200);
          v.ph1 += f1 / sr;
          if (v.ph1 >= 1) v.ph1 -= Math.floor(v.ph1);
          v.ph2 += f2 / sr;
          if (v.ph2 >= 1) v.ph2 -= Math.floor(v.ph2);
          const wtSample = (basicWave(wtWave, v.ph1, wtPos) + basicWave(wtWave, v.ph2, wtPos) * 0.65) * 0.55 * wtLevel;
          let xL = wtSample * 0.82;
          let xR = wtSample * 0.72;
          // Granular cloud: spawn grains per voice.
          v.spawn += grainSpawnProb * (vi % 2 === 0 ? 1 : 1.0);
          while (v.spawn >= 1) {
            v.spawn -= 1;
            let grain = null;
            for (let g = 0; g < MAX_GRAINS; g++) {
              if (!v.grains[g].on) {
                grain = v.grains[g];
                break;
              }
            }
            if (!grain) {
              grain = v.grains[v.grainNext % MAX_GRAINS];
              v.grainNext++;
            }
            const ratio = Math.pow(2, (v.pitch - 60) / 12 + grainPitch / 12);
            const p0 = clamp((posBase + (rnd(seedRef) - 0.5) * spray * 0.9) * sampleLen, 0, Math.max(0, sampleLen - 2));
            const pan = (rnd(seedRef) * 2 - 1) * grainSpread;
            grain.on = true;
            grain.pos = p0;
            grain.inc = Math.max(0.01, ratio * (sampleSr / sr) * (1 + (rnd(seedRef) - 0.5) * 0.004));
            grain.age = 0;
            grain.len = grainLenSamples * (0.75 + rnd(seedRef) * 0.5);
            grain.total = grain.len;
            grain.panL = Math.cos((pan + 1) * Math.PI * 0.25);
            grain.panR = Math.sin((pan + 1) * Math.PI * 0.25);
          }
          let gL = 0;
          let gR = 0;
          const gn = v.grains.length;
          for (let gi = 0; gi < gn; gi++) {
            const gr = v.grains[gi];
            if (!gr.on) continue;
            const idx = gr.pos | 0;
            if (idx < 0 || idx + 1 >= sampleLen) {
              gr.on = false;
              continue;
            }
            const fr = gr.pos - idx;
            const s0 = sample[idx] + (sample[idx + 1] - sample[idx]) * fr;
            const win = Math.sin(Math.PI * (gr.age / gr.total));
            const s = s0 * win;
            gL += s * gr.panL;
            gR += s * gr.panR;
            gr.pos += gr.inc;
            gr.age += 1;
            if (gr.age >= gr.total) gr.on = false;
          }
          xL += gL * grainLevel * 0.75;
          xR += gR * grainLevel * 0.75;
          // Analog sub oscillator.
          v.sub += (v.freq * subOct) / sr;
          if (v.sub >= 1) v.sub -= Math.floor(v.sub);
          let subS = Math.sin(TAU * v.sub);
          if (subWave === 1) subS = 1 - 4 * Math.abs(v.sub - 0.5);
          else if (subWave === 2) subS = 2 * v.sub - 1;
          xL += subS * subLevel * 0.55;
          xR += subS * subLevel * 0.55;
          // Dual filters per voice (stereo).
          let ic1L = v.ic1[0];
          let ic2L = v.ic1[1];
          let ic1R = v.ic1[2];
          let ic2R = v.ic1[3];
          let v3 = xL - ic2L;
          let y1 = a11 * ic1L + a21 * v3;
          let y2 = ic2L + a21 * ic1L + a31 * v3;
          ic1L = 2 * y1 - ic1L;
          ic2L = 2 * y2 - ic2L;
          const fl1 = f1Type === 0 ? y2 : f1Type === 1 ? y1 : f1Type === 2 ? xL - kQ1 * y1 - y2 : xL - kQ1 * y1;
          v3 = xR - ic2R;
          y1 = a11 * ic1R + a21 * v3;
          y2 = ic2R + a21 * ic1R + a31 * v3;
          ic1R = 2 * y1 - ic1R;
          ic2R = 2 * y2 - ic2R;
          const fr1 = f1Type === 0 ? y2 : f1Type === 1 ? y1 : f1Type === 2 ? xR - kQ1 * y1 - y2 : xR - kQ1 * y1;
          v.ic1[0] = ic1L;
          v.ic1[1] = ic2L;
          v.ic1[2] = ic1R;
          v.ic1[3] = ic2R;
          const x2L = parallel ? xL : fl1;
          const x2R = parallel ? xR : fr1;
          ic1L = v.ic2[0];
          ic2L = v.ic2[1];
          ic1R = v.ic2[2];
          ic2R = v.ic2[3];
          v3 = x2L - ic2L;
          y1 = a12 * ic1L + a22 * v3;
          y2 = ic2L + a22 * ic1L + a32 * v3;
          ic1L = 2 * y1 - ic1L;
          ic2L = 2 * y2 - ic2L;
          const fl2 = f2Type === 0 ? y2 : f2Type === 1 ? y1 : f2Type === 2 ? x2L - kQ2 * y1 - y2 : x2L - kQ2 * y1;
          v3 = x2R - ic2R;
          y1 = a12 * ic1R + a22 * v3;
          y2 = ic2R + a22 * ic1R + a32 * v3;
          ic1R = 2 * y1 - ic1R;
          ic2R = 2 * y2 - ic2R;
          const fr2 = f2Type === 0 ? y2 : f2Type === 1 ? y1 : f2Type === 2 ? x2R - kQ2 * y1 - y2 : x2R - kQ2 * y1;
          v.ic2[0] = ic1L;
          v.ic2[1] = ic2L;
          v.ic2[2] = ic1R;
          v.ic2[3] = ic2R;
          const oL = parallel ? fl1 * (1 - filterMix) + fl2 * filterMix : fl2;
          const oR = parallel ? fr1 * (1 - filterMix) + fr2 * filterMix : fr2;
          const amp = ampEnv * v.vel;
          sumL += oL * amp;
          sumR += oR * amp;
        }
        let yL = Math.tanh(sumL * master * 1.3) * 0.9;
        let yR = Math.tanh(sumR * master * 1.3) * 0.9;
        outL[n] = Number.isFinite(yL) ? yL : 0;
        if (outR) outR[n] = Number.isFinite(yR) ? yR : 0;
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

  if (!ModuleScope.PocketProdPigmentGrainProcessor) {
    ModuleScope.PocketProdPigmentGrainProcessor = PocketProdPigmentGrainProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdPigmentGrainProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdPigmentGrainProcessor;
};

