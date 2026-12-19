/**
 * sylenth-analog-4 - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getSylenthAnalogProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = Math.PI * 2;
  const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const VOICES = 10;
  const WAVE_CHOICES = ['Saw', 'Square', 'Pulse', 'Triangle', 'Sine', 'Noise'];
  const ARP_BEATS = [1, 0.5, 0.25, 1 / 3, 1 / 6];

  const oscWave = (kind, ph, noiseFn) => {
    const p = ph - Math.floor(ph);
    if (kind === 0) return 2 * p - 1;
    if (kind === 1) return p < 0.5 ? 0.85 : -0.85;
    if (kind === 2) return p < 0.28 ? 0.9 : -0.55;
    if (kind === 3) return 1 - 4 * Math.abs(p - 0.5);
    if (kind === 4) return Math.sin(TAU * p);
    return noiseFn();
  };
  const envStep = (env, a, d, s, r, sr, gate) => {
    if (env.stage === 0) return 0;
    if (env.stage === 1) {
      env.level += 1 / Math.max(0.001, a) / sr;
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

  const makeLayer = () => ({
    active: false,
    pitch: 60,
    freq: 261.6,
    vel: 0.8,
    gate: false,
    age: 0,
    arpTtl: 0,
    ph: [0, 0, 0, 0],
    ic1: [0, 0],
    ic2: [0, 0],
    amp: [
      { stage: 0, level: 0 },
      { stage: 0, level: 0 },
    ],
    mod: [
      { stage: 0, level: 0 },
      { stage: 0, level: 0 },
    ],
  });

  class PocketProdSylenthAnalogProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
      this._noiseSeed = 0x1234567;
    }

    _noise() {
      let s = this._noiseSeed;
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      this._noiseSeed = s | 0;
      return (this._noiseSeed / 2147483648) * 0.7;
    }

    _generateWamParameterInfo() {
      const layer = (p) => {
        const out = {};
        out[`${p}Osc1Wave`] = C(`${p}Osc1Wave`, 'Osc 1 Wave', 0, WAVE_CHOICES);
        out[`${p}Osc1Level`] = P(`${p}Osc1Level`, 'Osc 1 Level', 0.75, 0, 1);
        out[`${p}Osc1Detune`] = P(`${p}Osc1Detune`, 'Osc 1 Detune', 0, -50, 50, { units: 'ct' });
        out[`${p}Osc1Oct`] = C(`${p}Osc1Oct`, 'Osc 1 Octave', 2, ['-2', '-1', '0', '+1', '+2']);
        out[`${p}Osc2Wave`] = C(`${p}Osc2Wave`, 'Osc 2 Wave', 1, WAVE_CHOICES);
        out[`${p}Osc2Level`] = P(`${p}Osc2Level`, 'Osc 2 Level', 0.55, 0, 1);
        out[`${p}Osc2Detune`] = P(`${p}Osc2Detune`, 'Osc 2 Detune', 7, -50, 50, { units: 'ct' });
        out[`${p}Osc2Oct`] = C(`${p}Osc2Oct`, 'Osc 2 Octave', p === 'a' ? 2 : 3, ['-2', '-1', '0', '+1', '+2']);
        out[`${p}FilterType`] = C(`${p}FilterType`, 'Filter Type', 0, ['Low Pass', 'Band Pass', 'High Pass']);
        out[`${p}Cutoff`] = P(`${p}Cutoff`, 'Cutoff', 2200, 30, 18000, { units: 'Hz', exponent: 0.6 });
        out[`${p}Res`] = P(`${p}Res`, 'Resonance', 0.3, 0, 1);
        out[`${p}AmpA`] = P(`${p}AmpA`, 'Amp Attack', 0.03, 0, 1);
        out[`${p}AmpD`] = P(`${p}AmpD`, 'Amp Decay', 0.3, 0, 1);
        out[`${p}AmpS`] = P(`${p}AmpS`, 'Amp Sustain', 0.75, 0, 1);
        out[`${p}AmpR`] = P(`${p}AmpR`, 'Amp Release', 0.22, 0, 1);
        out[`${p}ModA`] = P(`${p}ModA`, 'Mod Attack', 0.005, 0, 1);
        out[`${p}ModD`] = P(`${p}ModD`, 'Mod Decay', 0.25, 0, 1);
        out[`${p}ModS`] = P(`${p}ModS`, 'Mod Sustain', 0.2, 0, 1);
        out[`${p}ModR`] = P(`${p}ModR`, 'Mod Release', 0.25, 0, 1);
        out[`${p}ModAmt`] = P(`${p}ModAmt`, 'Filter Env Amount', 0.5, 0, 1);
        out[`${p}Level`] = P(`${p}Level`, 'Layer Level', 0.72, 0, 1);
        out[`${p}Pan`] = P(`${p}Pan`, 'Layer Pan', p === 'a' ? -0.15 : 0.15, -1, 1);
        return out;
      };
      const steps = {};
      for (let i = 1; i <= 8; i++) steps[`arpStep${i}`] = P(`arpStep${i}`, `Step ${i}`, 1, 0, 1, { discreteStep: 1 });
      return Object.assign(
        {
          bpm: P('bpm', 'Tempo', 120, 60, 180, { units: 'BPM' }),
          arpOn: C('arpOn', 'Arpeggiator', 0, ['Off', 'On']),
          arpMode: C('arpMode', 'Arp Mode', 2, ['Up', 'Down', 'Up-Down', 'Random']),
          arpRate: C('arpRate', 'Arp Rate', 2, ['1/4', '1/8', '1/16', '1/8T', '1/16T']),
          arpOctaves: C('arpOctaves', 'Arp Octaves', 1, ['1', '2', '3']),
          arpGate: P('arpGate', 'Arp Gate', 0.65, 0.05, 1),
          master: P('master', 'Master', 0.8, 0, 1),
        },
        layer('a'),
        layer('b'),
        steps,
      );
    }

    _initialize() {
      super._initialize();
      this._sr = worklet.sampleRate || 48000;
      this._voices = [];
      for (let i = 0; i < VOICES; i++) this._voices.push(makeLayer());
      this._age = 0;
      this._held = [];
      this._arpPhase = 0;
      this._arpStep = 0;
      this._arpIdx = 0;
      this._arpDir = 1;
      this._arpWasOn = false;
    }

    _heldList() {
      const held = this._held.slice().sort((a, b) => a.pitch - b.pitch);
      return held;
    }

    _arpNotes(octaves) {
      const base = this._heldList();
      const out = [];
      for (let oct = 0; oct < octaves; oct++) for (const h of base) out.push({ pitch: h.pitch + oct * 12, vel: h.vel });
      return out;
    }

    _startVoice(pitch, vel, arpTtl) {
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
      target.arpTtl = arpTtl || 0;
      for (let i = 0; i < 4; i++) target.ph[i] = 0;
      for (let i = 0; i < 2; i++) {
        target.ic1[i] = 0;
        target.ic2[i] = 0;
        target.amp[i].stage = 1;
        target.amp[i].level = 0;
        target.mod[i].stage = 1;
        target.mod[i].level = 0;
      }
    }

    _releaseVoice(v) {
      v.gate = false;
      for (let i = 0; i < 2; i++) {
        if (v.amp[i].stage !== 0) v.amp[i].stage = 4;
        if (v.mod[i].stage !== 0) v.mod[i].stage = 4;
      }
    }

    _noteOn(pitch, vel, arpOn) {
      if (!this._held.some((h) => h.pitch === pitch)) this._held.push({ pitch, vel });
      else {
        const h = this._held.find((x) => x.pitch === pitch);
        if (h) h.vel = vel;
      }
      if (!arpOn) this._startVoice(pitch, vel, 0);
    }

    _noteOff(pitch, arpOn) {
      this._held = this._held.filter((h) => h.pitch !== pitch);
      if (!arpOn) {
        for (let i = 0; i < VOICES; i++) {
          const v = this._voices[i];
          if (v.active && v.gate && v.pitch === pitch && v.arpTtl <= 0) this._releaseVoice(v);
        }
      }
    }

    _allOff() {
      this._held = [];
      for (let i = 0; i < VOICES; i++) {
        const v = this._voices[i];
        v.active = false;
        v.gate = false;
        v.arpTtl = 0;
        for (let l = 0; l < 2; l++) {
          v.amp[l].stage = 0;
          v.amp[l].level = 0;
          v.mod[l].stage = 0;
          v.mod[l].level = 0;
        }
      }
    }

    _onMidi(midiData) {
      const b = midiData && midiData.bytes;
      if (!b || b.length < 2) return;
      const st = b[0] & 0xf0;
      const d1 = b[1] & 0x7f;
      const d2 = b[2] == null ? 0 : b[2] & 0x7f;
      const arpOn = this._parameterState.arpOn && Math.round(this._parameterState.arpOn.value) === 1;
      if (st === 0x90 && d2 > 0) this._noteOn(d1, d2 / 127, arpOn);
      else if (st === 0x80 || (st === 0x90 && d2 === 0)) this._noteOff(d1, arpOn);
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
      const arpOn = Math.round(at('arpOn')) === 1;
      const arpMode = clamp(Math.round(at('arpMode')), 0, 3);
      const arpRate = clamp(Math.round(at('arpRate')), 0, ARP_BEATS.length - 1);
      const arpOctaves = clamp(Math.round(at('arpOctaves')) + 1, 1, 3);
      const arpGate = clamp(at('arpGate'), 0.05, 1);
      const arpTtlMax = Math.max(1, Math.round(((60 / bpm) * ARP_BEATS[arpRate] * arpGate) * sr));
      const stepOn = [];
      for (let i = 1; i <= 8; i++) stepOn.push(Math.round(at(`arpStep${i}`)) !== 0);
      const master = clamp(at('master'), 0, 1) * 0.42;
      const layers = [];
      for (const pre of ['a', 'b']) {
        layers.push({
          wave1: clamp(Math.round(at(`${pre}Osc1Wave`)), 0, 5),
          level1: clamp(at(`${pre}Osc1Level`), 0, 1),
          det1: clamp(at(`${pre}Osc1Detune`), -50, 50),
          oct1: Math.round(at(`${pre}Osc1Oct`)) - 2,
          wave2: clamp(Math.round(at(`${pre}Osc2Wave`)), 0, 5),
          level2: clamp(at(`${pre}Osc2Level`), 0, 1),
          det2: clamp(at(`${pre}Osc2Detune`), -50, 50),
          oct2: Math.round(at(`${pre}Osc2Oct`)) - 2,
          fType: clamp(Math.round(at(`${pre}FilterType`)), 0, 2),
          cutoff: clamp(at(`${pre}Cutoff`), 30, sr * 0.42),
          res: clamp(at(`${pre}Res`), 0, 1),
          ampP: [0.002 + Math.pow(clamp(at(`${pre}AmpA`), 0, 1), 2) * 3, 0.005 + Math.pow(clamp(at(`${pre}AmpD`), 0, 1), 2) * 3, clamp(at(`${pre}AmpS`), 0, 1), 0.005 + Math.pow(clamp(at(`${pre}AmpR`), 0, 1), 2) * 4],
          modP: [0.002 + Math.pow(clamp(at(`${pre}ModA`), 0, 1), 2) * 3, 0.005 + Math.pow(clamp(at(`${pre}ModD`), 0, 1), 2) * 3, clamp(at(`${pre}ModS`), 0, 1), 0.005 + Math.pow(clamp(at(`${pre}ModR`), 0, 1), 2) * 4],
          modAmt: clamp(at(`${pre}ModAmt`), 0, 1),
          level: clamp(at(`${pre}Level`), 0, 1),
          pan: clamp(at(`${pre}Pan`), -1, 1),
        });
      }
      const arpInc = ((bpm / 60) / ARP_BEATS[arpRate]) / sr;
      if (!arpOn && this._arpWasOn) {
        for (const v of this._voices) if (v.active && v.arpTtl > 0 && v.gate) this._releaseVoice(v);
        this._arpPhase = 0;
      }
      this._arpWasOn = arpOn;
      const voices = this._voices;
      let arpPhase = this._arpPhase;
      let arpStep = this._arpStep;
      let arpIdx = this._arpIdx;
      let arpDir = this._arpDir;

      for (let n = startSample; n < endSample; n++) {
        if (arpOn) {
          arpPhase += arpInc;
          if (arpPhase >= 1) {
            arpPhase -= 1;
            const notes = this._arpNotes(arpOctaves);
            if (notes.length > 0 && stepOn[arpStep]) {
              let pick = 0;
              if (arpMode === 0) pick = arpIdx % notes.length;
              else if (arpMode === 1) pick = (notes.length - 1 - (arpIdx % notes.length) + notes.length) % notes.length;
              else if (arpMode === 2) {
                pick = clamp(arpIdx, 0, Math.max(0, notes.length - 1));
              } else pick = Math.floor(Math.random() * notes.length);
              const note = notes[pick % notes.length];
              this._startVoice(note.pitch, note.vel, arpTtlMax);
              if (arpMode === 2) {
                arpIdx += arpDir;
                if (arpIdx >= notes.length - 1) {
                  arpIdx = Math.max(0, notes.length - 1);
                  arpDir = -1;
                } else if (arpIdx <= 0) {
                  arpIdx = 0;
                  arpDir = 1;
                }
              } else {
                arpIdx++;
              }
            }
            arpStep = (arpStep + 1) & 7;
          }
        }
        let sumL = 0;
        let sumR = 0;
        for (let vi = 0; vi < VOICES; vi++) {
          const v = voices[vi];
          if (!v.active) continue;
          if (v.arpTtl > 0) {
            v.arpTtl--;
            if (v.arpTtl <= 0 && v.gate) this._releaseVoice(v);
          }
          let anyActive = false;
          for (let li = 0; li < 2; li++) {
            const L = layers[li];
            const ampEnv = envStep(v.amp[li], L.ampP[0], L.ampP[1], L.ampP[2], L.ampP[3], sr, v.gate);
            const modEnv = envStep(v.mod[li], L.modP[0], L.modP[1], L.modP[2], L.modP[3], sr, v.gate);
            if (v.amp[li].stage !== 0) anyActive = true;
            const cutoff = clamp(L.cutoff * Math.pow(2, modEnv * L.modAmt * 5), 25, sr * 0.44);
            const g = Math.tan(Math.PI * cutoff / sr);
            const kQ = 1 / (0.35 + L.res * 12);
            const a1 = 1 / (1 + g * (g + kQ));
            const a2 = g * a1;
            const a3 = g * a2;
            const f1 = v.freq * Math.pow(2, L.oct1 + L.det1 / 1200);
            const f2 = v.freq * Math.pow(2, L.oct2 + L.det2 / 1200);
            v.ph[li * 2] += f1 / sr;
            if (v.ph[li * 2] >= 1) v.ph[li * 2] -= Math.floor(v.ph[li * 2]);
            v.ph[li * 2 + 1] += f2 / sr;
            if (v.ph[li * 2 + 1] >= 1) v.ph[li * 2 + 1] -= Math.floor(v.ph[li * 2 + 1]);
            const s = oscWave(L.wave1, v.ph[li * 2], () => this._noise()) * L.level1 + oscWave(L.wave2, v.ph[li * 2 + 1], () => this._noise()) * L.level2;
            const x = s * 0.55;
            let ic1 = v.ic1[li];
            let ic2 = v.ic2[li];
            const v3 = x - ic2;
            const y1 = a1 * ic1 + a2 * v3;
            const y2 = ic2 + a2 * ic1 + a3 * v3;
            ic1 = 2 * y1 - ic1;
            ic2 = 2 * y2 - ic2;
            v.ic1[li] = ic1;
            v.ic2[li] = ic2;
            const filtered = L.fType === 0 ? y2 : L.fType === 1 ? y1 : x - kQ * y1 - y2;
            const out = filtered * ampEnv * v.vel * L.level;
            const pan = L.pan;
            const gl = Math.cos((pan + 1) * Math.PI * 0.25) * (pan <= 0 ? 1 : Math.SQRT1_2) * 1.1;
            const gr = Math.sin((pan + 1) * Math.PI * 0.25) * (pan >= 0 ? 1 : Math.SQRT1_2) * 1.1;
            sumL += out * gl;
            sumR += out * gr;
          }
          if (!anyActive) {
            v.active = false;
            v.gate = false;
          }
        }
        let yl = Math.tanh(sumL * master * 1.25) * 0.9;
        let yr = Math.tanh(sumR * master * 1.25) * 0.9;
        outL[n] = Number.isFinite(yl) ? yl : 0;
        if (outR) outR[n] = Number.isFinite(yr) ? yr : 0;
      }
      this._arpPhase = arpPhase;
      this._arpStep = arpStep;
      this._arpIdx = arpIdx;
      this._arpDir = arpDir;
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

  if (!ModuleScope.PocketProdSylenthAnalogProcessor) {
    ModuleScope.PocketProdSylenthAnalogProcessor = PocketProdSylenthAnalogProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdSylenthAnalogProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdSylenthAnalogProcessor;
};

