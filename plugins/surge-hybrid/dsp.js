/**
 * surge-hybrid - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getSurgeHybridProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = Math.PI * 2;
  const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const VOICES = 10;
  const ALGOS = ['Classic', 'FM 2', 'FM 3', 'Wavetable'];
  const WAVES = ['Saw', 'Square', 'Pulse', 'Triangle', 'Sine'];
  const LFO_BEATS = [4, 2, 1, 0.5, 0.25, 1 / 3, 1 / 6];

  const basicWave = (kind, p, shape) => {
    if (kind === 0) return 2 * p - 1;
    if (kind === 1) return p < 0.5 ? 0.85 : -0.85;
    if (kind === 2) {
      const w = 0.15 + shape * 0.7;
      return p < w ? 0.9 : -0.6;
    }
    if (kind === 3) return 1 - 4 * Math.abs(p - 0.5);
    return Math.sin(TAU * p);
  };
  const wtMorph = (kind, pos, p) => {
    const a = basicWave(kind, p, pos);
    const b = basicWave((kind + 1) % 5, p, 1 - pos);
    const c = Math.sin(TAU * p * (1 + Math.floor(pos * 4)));
    return (a * (1 - pos) + b * pos * 0.8 + c * 0.25 * pos) * 0.8;
  };
  const sceneSample = (algo, wave, shape, ratio, ph) => {
    const p = ph - Math.floor(ph);
    if (algo === 0) return basicWave(wave, p, shape) * 0.9;
    if (algo === 1) {
      const idx = shape * 7.5;
      return Math.sin(TAU * p + idx * Math.sin(TAU * p * ratio)) * 0.85;
    }
    if (algo === 2) {
      const idx = shape * 6;
      const m1 = Math.sin(TAU * p * ratio * 0.5) * idx * 0.55;
      const m2 = Math.sin(TAU * p * ratio + m1) * idx;
      return Math.sin(TAU * p + m2) * 0.8;
    }
    return wtMorph(wave, shape, p);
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

  class PocketProdSurgeHybridProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      const scene = (pre, algoDef, waveDef) => {
        const out = {};
        out[`${pre}Algo`] = C(`${pre}Algo`, 'Osc Algorithm', algoDef, ALGOS);
        out[`${pre}Wave`] = C(`${pre}Wave`, 'Wave / Source', waveDef, WAVES);
        out[`${pre}Shape`] = P(`${pre}Shape`, 'Shape / FM Index / WT Pos', 0.35, 0, 1);
        out[`${pre}Ratio`] = P(`${pre}Ratio`, 'FM Ratio', 2, 0.25, 8);
        out[`${pre}Level`] = P(`${pre}Level`, 'Scene Level', 0.75, 0, 1);
        out[`${pre}Oct`] = C(`${pre}Oct`, 'Scene Octave', 2, ['-2', '-1', '0', '+1', '+2']);
        out[`${pre}Detune`] = P(`${pre}Detune`, 'Scene Detune', 0, -50, 50, { units: 'ct' });
        out[`${pre}Pan`] = P(`${pre}Pan`, 'Scene Pan', pre === 'a' ? -0.2 : 0.2, -1, 1);
        return out;
      };
      return Object.assign(
        {
          bpm: P('bpm', 'Tempo', 120, 60, 180, { units: 'BPM' }),
          sceneMix: P('sceneMix', 'Scene A / B Blend', 0.5, 0, 1),
          f1Type: C('f1Type', 'Filter 1 Type', 0, ['Low Pass', 'Band Pass', 'High Pass', 'Notch']),
          f1Cutoff: P('f1Cutoff', 'Filter 1 Cutoff', 2400, 30, 18000, { units: 'Hz', exponent: 0.6 }),
          f1Res: P('f1Res', 'Filter 1 Resonance', 0.3, 0, 1),
          f2Type: C('f2Type', 'Filter 2 Type', 2, ['Low Pass', 'Band Pass', 'High Pass', 'Notch']),
          f2Cutoff: P('f2Cutoff', 'Filter 2 Cutoff', 6800, 30, 18000, { units: 'Hz', exponent: 0.6 }),
          f2Res: P('f2Res', 'Filter 2 Resonance', 0.2, 0, 1),
          filterRoute: C('filterRoute', 'Filter Routing', 1, ['Serial', 'Parallel']),
          filterMix: P('filterMix', 'Parallel Mix', 0.45, 0, 1),
          ampA: P('ampA', 'Amp Attack', 0.006, 0, 1),
          ampD: P('ampD', 'Amp Decay', 0.28, 0, 1),
          ampS: P('ampS', 'Amp Sustain', 0.72, 0, 1),
          ampR: P('ampR', 'Amp Release', 0.24, 0, 1),
          modA: P('modA', 'Mod Attack', 0.005, 0, 1),
          modD: P('modD', 'Mod Decay', 0.24, 0, 1),
          modS: P('modS', 'Mod Sustain', 0.3, 0, 1),
          modR: P('modR', 'Mod Release', 0.3, 0, 1),
          modFilterAmt: P('modFilterAmt', 'Filter Env Amount', 0.55, 0, 1),
          lfoRate: C('lfoRate', 'LFO Rate', 3, ['1/1', '1/2', '1/4', '1/8', '1/16', '1/8T', '1/16T']),
          lfoTarget: C('lfoTarget', 'LFO Target', 1, ['Off', 'Cutoff', 'Pitch', 'Shape', 'Volume']),
          lfoDepth: P('lfoDepth', 'LFO Depth', 0.25, 0, 1),
          drive: P('drive', 'Waveshaper Drive', 0.2, 0, 1),
          driveTone: P('driveTone', 'Post Drive Tone', 0.65, 0, 1),
          master: P('master', 'Master', 0.8, 0, 1),
        },
        scene('a', 0, 0),
        scene('b', 2, 1),
      );
    }

    _initialize() {
      super._initialize();
      this._sr = worklet.sampleRate || 48000;
      this._voices = [];
      for (let i = 0; i < VOICES; i++) {
        this._voices.push({
          active: false,
          pitch: 60,
          freq: 261.6,
          vel: 0.8,
          gate: false,
          age: 0,
          phA: 0,
          phB: 0,
          ic1: new Float32Array(4),
          ic2: new Float32Array(4),
          amp: { stage: 0, level: 0 },
          mod: { stage: 0, level: 0 },
        });
      }
      this._age = 0;
      this._lfoPhase = 0;
      this._toneL = 0;
      this._toneR = 0;
      this._drivePh = 0;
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
      target.phA = 0;
      target.phB = 0;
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
      const sceneMix = clamp(at('sceneMix'), 0, 1);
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
      const modFilterAmt = clamp(at('modFilterAmt'), 0, 1);
      const lfoDiv = clamp(Math.round(at('lfoRate')), 0, LFO_BEATS.length - 1);
      const lfoInc = ((bpm / 60) / LFO_BEATS[lfoDiv]) / sr;
      const lfoTarget = clamp(Math.round(at('lfoTarget')), 0, 4);
      const lfoDepth = clamp(at('lfoDepth'), 0, 1);
      const drive = clamp(at('drive'), 0, 1);
      const driveTone = clamp(at('driveTone'), 0, 1);
      const master = clamp(at('master'), 0, 1) * 0.62;
      const scenes = [];
      for (const pre of ['a', 'b']) {
        scenes.push({
          algo: clamp(Math.round(at(`${pre}Algo`)), 0, 3),
          wave: clamp(Math.round(at(`${pre}Wave`)), 0, 4),
          shape: clamp(at(`${pre}Shape`), 0, 1),
          ratio: clamp(at(`${pre}Ratio`), 0.25, 8),
          level: clamp(at(`${pre}Level`), 0, 1),
          oct: Math.round(at(`${pre}Oct`)) - 2,
          det: clamp(at(`${pre}Detune`), -50, 50),
          pan: clamp(at(`${pre}Pan`), -1, 1),
        });
      }
      const gA = scenes[0].level * Math.sqrt(Math.max(0.0001, 1 - sceneMix * 0.75));
      const gB = scenes[1].level * Math.sqrt(Math.max(0.0001, 0.25 + sceneMix * 0.75)) * 0.85;
      const q1 = 0.35 + f1Res * 12;
      const q2 = 0.35 + f2Res * 12;
      const voices = this._voices;
      let lfoPhase = this._lfoPhase;
      let toneL = this._toneL;
      let toneR = this._toneR;
      let drivePh = this._drivePh;
      const toneC = 0.02 + driveTone * driveTone * 0.45;
      const driveGain = 1 + drive * 10;

      for (let n = startSample; n < endSample; n++) {
        lfoPhase += lfoInc;
        if (lfoPhase >= 1) lfoPhase -= 1;
        drivePh += 0.25 / sr;
        if (drivePh >= 1) drivePh -= 1;
        const lfo = Math.sin(TAU * lfoPhase) * lfoDepth;
        let sumL = 0;
        let sumR = 0;
        for (let vi = 0; vi < VOICES; vi++) {
          const v = voices[vi];
          if (!v.active) continue;
          const ampEnv = envStep(v.amp, ampP[0], ampP[1], ampP[2], ampP[3], sr, v.gate);
          const modEnv = envStep(v.mod, modP[0], modP[1], modP[2], modP[3], sr, v.gate);
          if (v.amp.stage === 0) {
            v.active = false;
            continue;
          }
          let cutMod = modEnv * modFilterAmt * 5;
          let pitchMod = 0;
          let shapeMod = 0;
          let volMod = 1;
          if (lfoTarget === 1) cutMod += lfo * 4;
          else if (lfoTarget === 2) pitchMod = lfo * 12;
          else if (lfoTarget === 3) shapeMod = lfo * 0.45;
          else if (lfoTarget === 4) volMod = 1 - Math.max(0, lfo) * 0.8;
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
          const baseFreq = v.freq * Math.pow(2, pitchMod / 12);
          // Scene A.
          const sa = scenes[0];
          const fA = baseFreq * Math.pow(2, sa.oct + sa.det / 1200);
          v.phA += fA / sr;
          if (v.phA >= 1) v.phA -= Math.floor(v.phA);
          const sampleA = sceneSample(sa.algo, sa.wave, clamp(sa.shape + shapeMod, 0, 1), sa.ratio, v.phA) * gA;
          // Scene B.
          const sb = scenes[1];
          const fB = baseFreq * Math.pow(2, sb.oct + sb.det / 1200);
          v.phB += fB / sr;
          if (v.phB >= 1) v.phB -= Math.floor(v.phB);
          const sampleB = sceneSample(sb.algo, sb.wave, clamp(sb.shape - shapeMod, 0, 1), sb.ratio, v.phB) * gB;
          const panA = Math.cos((sa.pan + 1) * Math.PI * 0.25);
          const panAr = Math.sin((sa.pan + 1) * Math.PI * 0.25);
          const panB = Math.cos((sb.pan + 1) * Math.PI * 0.25);
          const panBr = Math.sin((sb.pan + 1) * Math.PI * 0.25);
          let xL = (sampleA * panA + sampleB * panB) * 0.62;
          let xR = (sampleA * panAr + sampleB * panBr) * 0.62;
          // Filter 1 (stereo SVF).
          let ic1L = v.ic1[0];
          let ic2L = v.ic1[1];
          let ic1R = v.ic1[2];
          let ic2R = v.ic1[3];
          let v3 = xL - ic2L;
          let y1 = a11 * ic1L + a21 * v3;
          let y2 = ic2L + a21 * ic1L + a31 * v3;
          ic1L = 2 * y1 - ic1L;
          ic2L = 2 * y2 - ic2L;
          const f1L = f1Type === 0 ? y2 : f1Type === 1 ? y1 : f1Type === 2 ? xL - kQ1 * y1 - y2 : xL - kQ1 * y1;
          v3 = xR - ic2R;
          y1 = a11 * ic1R + a21 * v3;
          y2 = ic2R + a21 * ic1R + a31 * v3;
          ic1R = 2 * y1 - ic1R;
          ic2R = 2 * y2 - ic2R;
          const f1R = f1Type === 0 ? y2 : f1Type === 1 ? y1 : f1Type === 2 ? xR - kQ1 * y1 - y2 : xR - kQ1 * y1;
          v.ic1[0] = ic1L;
          v.ic1[1] = ic2L;
          v.ic1[2] = ic1R;
          v.ic1[3] = ic2R;
          // Filter 2.
          const x2L = parallel ? xL : f1L;
          const x2R = parallel ? xR : f1R;
          ic1L = v.ic2[0];
          ic2L = v.ic2[1];
          ic1R = v.ic2[2];
          ic2R = v.ic2[3];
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
          v.ic2[0] = ic1L;
          v.ic2[1] = ic2L;
          v.ic2[2] = ic1R;
          v.ic2[3] = ic2R;
          const oL = parallel ? f1L * (1 - filterMix) + f2L * filterMix : f2L;
          const oR = parallel ? f1R * (1 - filterMix) + f2R * filterMix : f2R;
          const amp = ampEnv * v.vel * volMod;
          sumL += oL * amp;
          sumR += oR * amp;
        }
        // Waveshaper drive plus tone filter.
        const shL = drive > 0.001 ? Math.tanh(sumL * driveGain) / Math.tanh(driveGain) : sumL;
        const shR = drive > 0.001 ? Math.tanh(sumR * driveGain) / Math.tanh(driveGain) : sumR;
        toneL += toneC * (shL - toneL);
        toneR += toneC * (shR - toneR);
        let yL = toneL * master * 1.3;
        let yR = toneR * master * 1.3;
        yL = Math.tanh(yL * 1.15) * 0.92;
        yR = Math.tanh(yR * 1.15) * 0.92;
        outL[n] = Number.isFinite(yL) ? yL : 0;
        if (outR) outR[n] = Number.isFinite(yR) ? yR : 0;
      }
      this._lfoPhase = lfoPhase;
      this._toneL = toneL;
      this._toneR = toneR;
      this._drivePh = drivePh;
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

  if (!ModuleScope.PocketProdSurgeHybridProcessor) {
    ModuleScope.PocketProdSurgeHybridProcessor = PocketProdSurgeHybridProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdSurgeHybridProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdSurgeHybridProcessor;
};

