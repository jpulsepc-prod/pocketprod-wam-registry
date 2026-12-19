/**
 * unison - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getUnisonProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = 6.283185307179586;

  class PocketProdUnisonProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._voices = [];
      this._subPhase = 0;
      this._lfoPhase = 0;
      this._amp = 0;
      this._stage = 'up';
      this._env = 0;
      this._ic = [0, 0, 0, 0];
    }

    _generateWamParameterInfo() {
      return {
        osc: new WamParameterInfo('osc', { type: 'choice', label: 'Wave', defaultValue: 0, minValue: 0, maxValue: 3, choices: ['Saw', 'Square', 'Triangle', 'Sine'] }),
        detune: new WamParameterInfo('detune', { type: 'float', label: 'Detune', defaultValue: 0.35, minValue: 0, maxValue: 1, units: '' }),
        spread: new WamParameterInfo('spread', { type: 'float', label: 'Spread', defaultValue: 0.6, minValue: 0, maxValue: 1, units: '' }),
        sub: new WamParameterInfo('sub', { type: 'float', label: 'Sub', defaultValue: 0.3, minValue: 0, maxValue: 1, units: '' }),
        cutoff: new WamParameterInfo('cutoff', { type: 'float', label: 'Cutoff', defaultValue: 2200, minValue: 80, maxValue: 14000, exponent: 0.5, units: 'Hz' }),
        resonance: new WamParameterInfo('resonance', { type: 'float', label: 'Resonance', defaultValue: 3, minValue: 0.5, maxValue: 16, units: '' }),
        filterMode: new WamParameterInfo('filterMode', { type: 'choice', label: 'Filter', defaultValue: 0, minValue: 0, maxValue: 1, choices: ['Low-pass', 'High-pass'] }),
        attack: new WamParameterInfo('attack', { type: 'float', label: 'Attack', defaultValue: 0.008, minValue: 0.001, maxValue: 2, exponent: 0.4, units: 's' }),
        decay: new WamParameterInfo('decay', { type: 'float', label: 'Decay', defaultValue: 0.25, minValue: 0.005, maxValue: 2, exponent: 0.4, units: 's' }),
        sustain: new WamParameterInfo('sustain', { type: 'float', label: 'Sustain', defaultValue: 0.7, minValue: 0, maxValue: 1, units: '' }),
        release: new WamParameterInfo('release', { type: 'float', label: 'Release', defaultValue: 0.3, minValue: 0.01, maxValue: 3, exponent: 0.4, units: 's' }),
        lfoRate: new WamParameterInfo('lfoRate', { type: 'float', label: 'LFO Rate', defaultValue: 1.1, minValue: 0.05, maxValue: 12, exponent: 0.4, units: 'Hz' }),
        lfoDepth: new WamParameterInfo('lfoDepth', { type: 'float', label: 'LFO Depth', defaultValue: 0.25, minValue: 0, maxValue: 1, units: '' }),
        lfoTarget: new WamParameterInfo('lfoTarget', { type: 'choice', label: 'LFO Target', defaultValue: 0, minValue: 0, maxValue: 2, choices: ['Cutoff', 'Pitch', 'Amp'] }),
        note: new WamParameterInfo('note', { type: 'float', label: 'Root Note', defaultValue: 48, minValue: 36, maxValue: 84, discreteStep: 1, units: '' }),
        mix: new WamParameterInfo('mix', { type: 'float', label: 'Mix', defaultValue: 0.65, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      this._voices = [];
      for (let v = 0; v < 7; v++) {
        this._voices.push({ phA: (v * 0.137) % 1, phB: (v * 0.211 + 0.33) % 1 });
      }
      this._subPhase = 0;
      this._lfoPhase = 0;
      this._amp = 0;
      this._stage = 'up';
      this._env = 0;
      this._ic = [0, 0, 0, 0];
    }

    _wave(type, phase) {
      if (type < 0.5) return 2 * phase - 1;
      if (type < 1.5) return phase < 0.5 ? 0.8 : -0.8;
      if (type < 2.5) return 1 - 4 * Math.abs(phase - 0.5);
      return Math.sin(TAU * phase);
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = worklet.sampleRate;
      const p = this._parameterInterpolators;
      const v = (id) => p[id].values[startSample];
      const oscType = v('osc');
      const detune = v('detune');
      const spread = v('spread');
      const subAmt = v('sub');
      const cutoffBase = v('cutoff');
      const resonance = Math.max(0.1, v('resonance'));
      const highpass = v('filterMode') >= 0.5;
      const attack = v('attack');
      const decay = v('decay');
      const sustain = v('sustain');
      const release = v('release');
      const lfoRate = v('lfoRate');
      const lfoDepth = v('lfoDepth');
      const lfoTarget = v('lfoTarget');
      const note = Math.round(v('note'));
      const mix = v('mix');
      const hasInput = Boolean(input && input.length > 0);
      const baseFreq = 440 * Math.pow(2, (note - 69) / 12);
      const outChannels = Math.min(2, output.length);
      const attackInc = 1 / (attack * sr + 1);
      const decayCoef = 1 - Math.exp(-1 / (decay * sr + 1));
      const releaseCoef = 1 - Math.exp(-1 / (release * sr + 1));
      const envAtk = 1 / (0.004 * sr + 1);
      const envRel = 1 / (0.07 * sr + 1);
      const maxCut = sr * 0.45;
      let ic1L = this._ic[0];
      let ic2L = this._ic[1];
      let ic1R = this._ic[2];
      let ic2R = this._ic[3];

      for (let n = startSample; n < endSample; n++) {
        const xL = hasInput ? input[0][n] : 0;
        const xR = hasInput && input.length > 1 ? input[1][n] : xL;
        const absIn = Math.max(Math.abs(xL), Math.abs(xR));
        this._env += (absIn > this._env ? envAtk : envRel) * (absIn - this._env);
        const gate = this._env > 0.003;
        if (gate) {
          if (this._stage === 'up') {
            this._amp += attackInc * (1 - this._amp);
            if (this._amp > 0.999) {
              this._amp = 1;
              this._stage = 'decay';
            }
          } else {
            this._amp += (sustain - this._amp) * decayCoef;
          }
        } else {
          this._stage = 'up';
          this._amp += (0 - this._amp) * releaseCoef;
          if (this._amp < 0.00005) this._amp = 0;
        }

        this._lfoPhase += lfoRate / sr;
        if (this._lfoPhase >= 1) this._lfoPhase -= 1;
        const lfo = Math.sin(TAU * this._lfoPhase);

        let pitchMod = 1;
        if (lfoTarget >= 1.5) {
          // Amp target handled below.
        } else if (lfoTarget >= 0.5) {
          pitchMod = Math.pow(2, (lfo * lfoDepth) / 12);
        }
        let cutoff = cutoffBase;
        if (lfoTarget < 0.5) cutoff *= Math.pow(2, lfo * lfoDepth * 3);
        cutoff = Math.min(maxCut, Math.max(20, cutoff));
        const g = Math.tan((Math.PI * cutoff) / sr);
        const k = 1 / resonance;
        const a1 = 1 / (1 + g * (g + k));
        const a2 = g * a1;
        const a3 = g * a2;

        let sumL = 0;
        let sumR = 0;
        for (let i = 0; i < 7; i++) {
          const voice = this._voices[i];
          const offset = (i - 3) / 3;
          const cents = offset * detune * 50;
          const fA = baseFreq * pitchMod * Math.pow(2, cents / 1200);
          const fB = baseFreq * pitchMod * Math.pow(2, (-cents * 0.8) / 1200);
          voice.phA += fA / sr;
          if (voice.phA >= 1) voice.phA -= 1;
          voice.phB += fB / sr;
          if (voice.phB >= 1) voice.phB -= 1;
          const s = (this._wave(oscType, voice.phA) + this._wave(oscType, voice.phB)) * 0.5 * 0.18;
          const pan = offset * spread;
          sumL += s * Math.cos(((pan + 1) * Math.PI) / 4);
          sumR += s * Math.sin(((pan + 1) * Math.PI) / 4);
        }
        this._subPhase += (baseFreq * 0.5 * pitchMod) / sr;
        if (this._subPhase >= 1) this._subPhase -= 1;
        const sub = Math.sin(TAU * this._subPhase) * subAmt * 0.5;
        sumL += sub;
        sumR += sub;

        const wetL = sumL * 0.62 + xL * 0.7;
        const wetR = sumR * 0.62 + xR * 0.7;

        // TPT state-variable filter per channel.
        let v3 = wetL - ic2L;
        let v1 = a1 * ic1L + a2 * v3;
        let v2 = ic2L + a2 * ic1L + a3 * v3;
        ic1L = 2 * v1 - ic1L;
        ic2L = 2 * v2 - ic2L;
        const filtL = highpass ? wetL - k * v1 - v2 : v2;

        v3 = wetR - ic2R;
        v1 = a1 * ic1R + a2 * v3;
        v2 = ic2R + a2 * ic1R + a3 * v3;
        ic1R = 2 * v1 - ic1R;
        ic2R = 2 * v2 - ic2R;
        const filtR = highpass ? wetR - k * v1 - v2 : v2;

        const ampEnv = this._amp * (lfoTarget >= 1.5 ? 1 - lfoDepth * 0.5 + lfo * lfoDepth * 0.5 : 1);
        const gain = ampEnv * mix;
        if (outChannels > 0) output[0][n] = xL * (1 - mix) + filtL * gain;
        if (outChannels > 1) output[1][n] = xR * (1 - mix) + filtR * gain;
      }

      this._ic = [ic1L, ic2L, ic1R, ic2R];
    }
  }

  if (!ModuleScope.PocketProdUnisonProcessor) {
    ModuleScope.PocketProdUnisonProcessor = PocketProdUnisonProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdUnisonProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdUnisonProcessor;
};

