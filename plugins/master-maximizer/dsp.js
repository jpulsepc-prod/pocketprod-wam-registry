/**
 * master-maximizer - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getMasterMaximizerProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const LOOKAHEAD_SEC = 0.0025;
  const HIST_LEN = 96;
  const TAPS = 12;
  const HALF = 6;
  const TP_SAFETY = 1.035;

  class PocketProdMasterMaximizerProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        threshold: new WamParameterInfo('threshold', { type: 'float', label: 'Threshold', defaultValue: -6, minValue: -24, maxValue: 0, units: 'dB' }),
        ceiling: new WamParameterInfo('ceiling', { type: 'float', label: 'Ceiling', defaultValue: -0.3, minValue: -6, maxValue: 0, units: 'dB' }),
        character: new WamParameterInfo('character', { type: 'choice', label: 'Character', defaultValue: 1, minValue: 0, maxValue: 1, choices: ['Fast', 'Smooth'] }),
        tp: new WamParameterInfo('tp', { type: 'choice', label: 'Peak Mode', defaultValue: 1, minValue: 0, maxValue: 1, choices: ['Sample Peak', 'True Peak'] }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._delay = Math.max(1, Math.round(LOOKAHEAD_SEC * sr));
      const size = this._delay + 8;
      this._size = size;
      this._bufL = new Float32Array(size);
      this._bufR = new Float32Array(size);
      this._write = 0;
      this._env = 1;
      this._preGainSm = 1;
      // 4x true-peak interpolation filter (3 fractional phases, 12-tap Hann-windowed sinc).
      this._tpCoef = [];
      for (let p = 1; p < 4; p++) {
        const frac = p / 4;
        const c = new Float32Array(TAPS);
        let sum = 0;
        for (let k = 0; k < TAPS; k++) {
          const x = k - HALF + 1 - frac;
          const sinc = Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
          const win = 0.5 + 0.5 * Math.cos((Math.PI * x) / HALF);
          c[k] = sinc * win;
          sum += c[k];
        }
        for (let k = 0; k < TAPS; k++) c[k] /= sum || 1;
        this._tpCoef.push(c);
      }
      this._tpHistL = new Float32Array(TAPS);
      this._tpHistR = new Float32Array(TAPS);
      this._tpPos = 0;
      this._hist = new Float32Array(HIST_LEN);
      this._histPos = 0;
      this._meterGr = 0;
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const sr = worklet.sampleRate || 48000;
      const thrDb = clampNum(at('threshold'), -24, 0);
      const ceilDb = clampNum(at('ceiling'), -6, 0);
      const character = Math.round(at('character')) === 0 ? 0 : 1;
      const truePeak = Math.round(at('tp')) === 1;
      const ceilingAmp = Math.pow(10, ceilDb / 20);
      const thrAmp = Math.max(1e-4, Math.pow(10, thrDb / 20));
      const preTarget = ceilingAmp / thrAmp;
      const attackT = character === 0 ? 0.0003 : 0.0015;
      const releaseT = character === 0 ? 0.03 : 0.12;
      const attackC = 1 - Math.exp(-1 / (attackT * sr));
      const releaseC = 1 - Math.exp(-1 / (releaseT * sr));

      const hasInput = Boolean(input && input.length > 0);
      const inL = hasInput ? input[0] : null;
      const inR = hasInput && input.length > 1 ? input[1] : inL;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;

      const bufL = this._bufL;
      const bufR = this._bufR;
      const size = this._size;
      const delay = this._delay;
      let write = this._write;
      let env = this._env;
      let preGainSm = this._preGainSm;
      const tpHistL = this._tpHistL;
      const tpHistR = this._tpHistR;
      const tpCoef = this._tpCoef;
      let tpPos = this._tpPos;
      let blockMaxGr = 0;
      let blockMaxOut = 0;
      const preSmC = 0.004;

      for (let n = startSample; n < endSample; n++) {
        const rawL = inL ? inL[n] : 0;
        const rawR = inR ? inR[n] : rawL;
        const l = Number.isFinite(rawL) ? rawL : 0;
        const r = Number.isFinite(rawR) ? rawR : 0;
        preGainSm += (preTarget - preGainSm) * preSmC;

        tpHistL[tpPos] = l;
        tpHistR[tpPos] = r;
        let peakRaw = Math.max(Math.abs(l), Math.abs(r));
        if (truePeak) {
          // Estimate inter-sample peaks with a 12-tap sinc interpolator at 4x phases.
          for (let ph = 0; ph < 3; ph++) {
            const coef = tpCoef[ph];
            let accL = 0;
            let accR = 0;
            for (let k = 0; k < TAPS; k++) {
              let idx = tpPos + k - HALF;
              if (idx < 0) idx += TAPS;
              else if (idx >= TAPS) idx -= TAPS;
              accL += coef[k] * tpHistL[idx];
              accR += coef[k] * tpHistR[idx];
            }
            const est = Math.max(Math.abs(accL), Math.abs(accR)) * TP_SAFETY;
            if (est > peakRaw) peakRaw = est;
          }
        }
        tpPos++;
        if (tpPos >= TAPS) tpPos = 0;
        const peak = peakRaw * preGainSm;

        const gReq = peak > ceilingAmp ? ceilingAmp / peak : 1;
        if (gReq < env) env += (gReq - env) * attackC;
        else env += (gReq - env) * releaseC;
        env = clampNum(env, 1e-5, 1);

        bufL[write] = l;
        bufR[write] = r;
        let read = write - delay;
        if (read < 0) read += size;
        const dl = bufL[read];
        const dr = bufR[read];
        write++;
        if (write >= size) write = 0;

        const gain = preGainSm * env;
        let yl = dl * gain;
        let yr = dr * gain;
        // Brickwall safety clamp at the exact ceiling.
        if (yl > ceilingAmp) yl = ceilingAmp;
        else if (yl < -ceilingAmp) yl = -ceilingAmp;
        if (yr > ceilingAmp) yr = ceilingAmp;
        else if (yr < -ceilingAmp) yr = -ceilingAmp;
        if (!Number.isFinite(yl)) yl = 0;
        if (!Number.isFinite(yr)) yr = 0;
        outL[n] = yl;
        if (outR) outR[n] = yr;

        const grDb = env < 0.9999 ? -20 * Math.log10(Math.max(1e-5, env)) : 0;
        if (grDb > blockMaxGr) blockMaxGr = grDb;
        const outAbs = Math.max(Math.abs(yl), Math.abs(yr));
        if (outAbs > blockMaxOut) blockMaxOut = outAbs;
      }

      this._write = write;
      this._env = env;
      this._preGainSm = preGainSm;
      this._tpPos = tpPos;

      this._hist[this._histPos] = blockMaxGr;
      this._histPos = this._histPos + 1 >= HIST_LEN ? 0 : this._histPos + 1;
      this._meterGr = this._meterGr * 0.62 + blockMaxGr * 0.38;
      void blockMaxOut;

      this._blocks++;
      if (this._blocks >= 2) {
        this._blocks = 0;
        try {
          this.port.postMessage({ __ppMeter: { gr: this._meterGr, history: Array.from(this._hist) } });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdMasterMaximizerProcessor) {
    ModuleScope.PocketProdMasterMaximizerProcessor = PocketProdMasterMaximizerProcessor;
    worklet.registerProcessor(moduleId, PocketProdMasterMaximizerProcessor);
  }
  return PocketProdMasterMaximizerProcessor;
};

