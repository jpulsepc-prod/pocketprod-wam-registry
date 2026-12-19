/**
 * vhs-dream - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getVhsDreamProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = 6.283185307179586;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

  class PocketProdVhsDreamProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        drift: new WamParameterInfo('drift', { type: 'float', label: 'Tape Drift', defaultValue: 0.35, minValue: 0, maxValue: 1, units: '' }),
        static: new WamParameterInfo('static', { type: 'float', label: 'Static Noise', defaultValue: 0.25, minValue: 0, maxValue: 1, units: '' }),
        wash: new WamParameterInfo('wash', { type: 'float', label: 'Wash Hall', defaultValue: 0.35, minValue: 0, maxValue: 1, units: '' }),
        magic: new WamParameterInfo('magic', { type: 'float', label: 'Magic Chorus', defaultValue: 0.4, minValue: 0, maxValue: 1, units: '' }),
        heat: new WamParameterInfo('heat', { type: 'float', label: 'Heat', defaultValue: 0.35, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;

      // Drift LFO delay ring (~55 ms).
      let dsize = 1024;
      const dneed = Math.ceil(sr * 0.055) + 512;
      while (dsize < dneed) dsize <<= 1;
      this._dSize = dsize;
      this._dMask = dsize - 1;
      this._driftL = new Float32Array(dsize);
      this._driftR = new Float32Array(dsize);
      this._dWrite = 0;
      this._driftPhase = 0;
      this._flutterPhase = 0;

      // Chorus delay ring (~70 ms).
      let csize = 1024;
      const cneed = Math.ceil(sr * 0.07) + 512;
      while (csize < cneed) csize <<= 1;
      this._cSize = csize;
      this._cMask = csize - 1;
      this._chorusL = new Float32Array(csize);
      this._chorusR = new Float32Array(csize);
      this._cWrite = 0;
      this._chorusPhase = 0;
      this._chorusPhase2 = 0;
      this._chorusLpL = 0;
      this._chorusLpR = 0;

      // Wash hall reverb: long Freeverb-style combs plus allpass diffusion.
      const scale = sr / 44100;
      const sc = (v) => Math.max(8, Math.round(v * scale));
      const rightOff = sc(23);
      this._hallCombL = [1557, 1617, 1491, 1422].map(sc);
      this._hallCombR = this._hallCombL.map((v) => v + rightOff);
      this._hallApL = [556, 441].map(sc);
      this._hallApR = this._hallApL.map((v) => v + rightOff);
      this._hCombL = this._hallCombL.map((v) => new Float32Array(v + 2));
      this._hCombR = this._hallCombR.map((v) => new Float32Array(v + 2));
      this._hCombIdxL = [0, 0, 0, 0];
      this._hCombIdxR = [0, 0, 0, 0];
      this._hCombFiltL = [0, 0, 0, 0];
      this._hCombFiltR = [0, 0, 0, 0];
      this._hApL = this._hallApL.map((v, i) => new Float32Array(Math.max(v, this._hallApR[i]) + 2));
      this._hApR = this._hallApR.map((v) => new Float32Array(v + 2));
      this._hApIdxL = [0, 0];
      this._hApIdxR = [0, 0];

      // Heat, static noise and random state.
      this._heatLpL = 0;
      this._heatLpR = 0;
      this._rngL = 0x0badf00d;
      this._rngR = 0x0c0ffee1;
      this._staticLpL = 0;
      this._staticLpR = 0;
      this._staticPhase = 0;
      this._staticClickL = 0;
      this._staticClickR = 0;
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = this._sr || worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const drift = clampNum(at('drift'), 0, 1);
      const staticAmt = clampNum(at('static'), 0, 1);
      const wash = clampNum(at('wash'), 0, 1);
      const magic = clampNum(at('magic'), 0, 1);
      const heat = clampNum(at('heat'), 0, 1);

      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const channels = Math.min(2, output.length);
      const outL = output[0];
      const outR = channels > 1 ? output[1] : null;

      const driftActive = drift > 0.0005;
      const staticActive = staticAmt > 0.0005;
      const washActive = wash > 0.0005;
      const magicActive = magic > 0.0005;
      const heatActive = heat > 0.0005;

      // Heat: asymmetric tape-style saturation plus gentle roll-off.
      const heatPre = 1 + heat * 8;
      const heatBias = heat * 0.18;
      const heatBiasTanh = Math.tanh(heatBias);
      const heatPost = 1 / (1 + heat * 2.3);
      const heatFc = clampNum(13500 * Math.pow(0.35, heat), 2800, sr * 0.45);
      const heatCoef = 1 - Math.exp((-TAU * heatFc) / sr);

      // Magic: dark stereo chorus low-pass.
      const chorusLpCoef = 1 - Math.exp((-TAU * 4200) / sr);
      const chorusDepth = magic * 0.0058 * sr;
      const chorusBase = 0.0135 * sr;

      // Wash: dark hall reverb constants.
      const hallFb = clampNum(0.84 + wash * 0.07, 0, 0.93);
      const hallDamp = 0.42;
      const hallWetGain = wash * 2.25;

      let dWrite = this._dWrite;
      let driftPhase = this._driftPhase;
      let flutterPhase = this._flutterPhase;
      const dL = this._driftL;
      const dR = this._driftR;
      const dSize = this._dSize;
      const dMask = this._dMask;

      let cWrite = this._cWrite;
      let chorusPhase = this._chorusPhase;
      let chorusPhase2 = this._chorusPhase2;
      let chorusLpL = this._chorusLpL;
      let chorusLpR = this._chorusLpR;
      const cL = this._chorusL;
      const cR = this._chorusR;
      const cSize = this._cSize;
      const cMask = this._cMask;

      let heatLpL = this._heatLpL;
      let heatLpR = this._heatLpR;

      let rngL = this._rngL;
      let rngR = this._rngR;
      let staticLpL = this._staticLpL;
      let staticLpR = this._staticLpR;
      let staticPhase = this._staticPhase;
      let staticClickL = this._staticClickL;
      let staticClickR = this._staticClickR;

      const hCombL = this._hCombL;
      const hCombR = this._hCombR;
      const hCombIdxL = this._hCombIdxL.slice();
      const hCombIdxR = this._hCombIdxR.slice();
      const hCombFiltL = this._hCombFiltL.slice();
      const hCombFiltR = this._hCombFiltR.slice();
      const hApL = this._hApL;
      const hApR = this._hApR;
      const hApIdxL = this._hApIdxL.slice();
      const hApIdxR = this._hApIdxR.slice();
      const hallCombLenL = this._hallCombL;
      const hallCombLenR = this._hallCombR;
      const hallApLenL = this._hallApL;
      const hallApLenR = this._hallApR;

      const readRing = (buf, pos, size, mask) => {
        let q = pos % size;
        if (q < 0) q += size;
        const i0 = q | 0;
        const fr = q - i0;
        const i1 = (i0 + 1) & mask;
        const s0 = buf[i0];
        const s1 = buf[i1];
        return s0 + (s1 - s0) * fr;
      };

      for (let n = startSample; n < endSample; n++) {
        const rawL = hasInput ? input[0][n] : 0;
        const rawR = hasInput && inCh > 1 ? input[1][n] : rawL;
        let curL = Number.isFinite(rawL) ? rawL : 0;
        let curR = Number.isFinite(rawR) ? rawR : 0;

        // 1) Drift LFO: slow wow plus fast flutter in a modulated delay line.
        dL[dWrite] = curL;
        dR[dWrite] = curR;
        if (driftActive) {
          driftPhase += 0.36 / sr;
          if (driftPhase >= 1) driftPhase -= 1;
          flutterPhase += 5.7 / sr;
          if (flutterPhase >= 1) flutterPhase -= 1;
          const mod = Math.sin(TAU * driftPhase) + 0.28 * Math.sin(TAU * flutterPhase);
          const delaySamples = Math.max(1, (0.006 + drift * 0.0065 * mod) * sr);
          const rp = dWrite - delaySamples;
          curL = readRing(dL, rp, dSize, dMask);
          curR = readRing(dR, rp, dSize, dMask);
        }
        dWrite = (dWrite + 1) & dMask;

        // 2) Heat: asymmetric tape saturation.
        if (heatActive) {
          const satL = (Math.tanh(curL * heatPre + heatBias) - heatBiasTanh) * heatPost;
          const satR = (Math.tanh(curR * heatPre + heatBias) - heatBiasTanh) * heatPost;
          heatLpL += heatCoef * (satL - heatLpL);
          heatLpR += heatCoef * (satR - heatLpR);
          curL = heatLpL;
          curR = heatLpR;
        }

        // 3) Magic: dark stereo chorus with two modulated taps per side.
        cL[cWrite] = curL;
        cR[cWrite] = curR;
        if (magicActive) {
          chorusPhase += 0.68 / sr;
          if (chorusPhase >= 1) chorusPhase -= 1;
          chorusPhase2 += 0.93 / sr;
          if (chorusPhase2 >= 1) chorusPhase2 -= 1;
          const d1L = Math.max(1, chorusBase + chorusDepth * Math.sin(TAU * chorusPhase));
          const d2L = Math.max(1, chorusBase * 1.35 + chorusDepth * Math.sin(TAU * chorusPhase2));
          const d1R = Math.max(1, chorusBase + chorusDepth * Math.sin(TAU * chorusPhase + 1.7));
          const d2R = Math.max(1, chorusBase * 1.35 + chorusDepth * Math.sin(TAU * chorusPhase2 + 2.3));
          const wetL = 0.5 * (readRing(cL, cWrite - d1L, cSize, cMask) + readRing(cL, cWrite - d2L, cSize, cMask));
          const wetR = 0.5 * (readRing(cR, cWrite - d1R, cSize, cMask) + readRing(cR, cWrite - d2R, cSize, cMask));
          chorusLpL += chorusLpCoef * (wetL - chorusLpL);
          chorusLpR += chorusLpCoef * (wetR - chorusLpR);
          const blend = magic * 0.68;
          curL = curL * (1 - blend) + chorusLpL * blend * 1.12;
          curR = curR * (1 - blend) + chorusLpR * blend * 1.12;
        }
        cWrite = (cWrite + 1) & cMask;

        // 4) Wash: long, dark hall reverb.
        if (washActive) {
          let sumL = 0;
          let sumR = 0;
          for (let i = 0; i < 4; i++) {
            const lenL = hallCombLenL[i];
            let idxL = hCombIdxL[i];
            if (idxL >= lenL) idxL = 0;
            const bufL = hCombL[i];
            const outL = bufL[idxL];
            const filtL = outL * (1 - hallDamp) + hCombFiltL[i] * hallDamp;
            hCombFiltL[i] = Number.isFinite(filtL) ? filtL : 0;
            bufL[idxL] = curL * 0.024 + hCombFiltL[i] * hallFb;
            idxL++;
            if (idxL >= lenL) idxL = 0;
            hCombIdxL[i] = idxL;
            sumL += outL;

            const lenR = hallCombLenR[i];
            let idxR = hCombIdxR[i];
            if (idxR >= lenR) idxR = 0;
            const bufR = hCombR[i];
            const outR = bufR[idxR];
            const filtR = outR * (1 - hallDamp) + hCombFiltR[i] * hallDamp;
            hCombFiltR[i] = Number.isFinite(filtR) ? filtR : 0;
            bufR[idxR] = curR * 0.024 + hCombFiltR[i] * hallFb;
            idxR++;
            if (idxR >= lenR) idxR = 0;
            hCombIdxR[i] = idxR;
            sumR += outR;
          }
          let revL = sumL * 0.25;
          let revR = sumR * 0.25;
          for (let i = 0; i < 2; i++) {
            const lenL = hallApLenL[i];
            let idxL = hApIdxL[i];
            if (idxL >= lenL) idxL = 0;
            const bufL = hApL[i];
            const bufOutL = bufL[idxL];
            const apOutL = -revL + bufOutL;
            bufL[idxL] = revL + bufOutL * 0.5;
            idxL++;
            if (idxL >= lenL) idxL = 0;
            hApIdxL[i] = idxL;
            revL = apOutL;

            const lenR = hallApLenR[i];
            let idxR = hApIdxR[i];
            if (idxR >= lenR) idxR = 0;
            const bufR = hApR[i];
            const bufOutR = bufR[idxR];
            const apOutR = -revR + bufOutR;
            bufR[idxR] = revR + bufOutR * 0.5;
            idxR++;
            if (idxR >= lenR) idxR = 0;
            hApIdxR[i] = idxR;
            revR = apOutR;
          }
          if (Number.isFinite(revL) && Number.isFinite(revR)) {
            curL = curL * (1 - wash * 0.16) + revL * hallWetGain;
            curR = curR * (1 - wash * 0.16) + revR * hallWetGain;
          }
        }

        // 5) Static: band-limited TV snow with flicker and occasional pops.
        if (staticActive) {
          rngL = (Math.imul(rngL, 1664525) + 1013904223) >>> 0;
          const nL = rngL / 2147483648 - 1;
          rngR = (Math.imul(rngR, 1664525) + 1013904223) >>> 0;
          const nR = rngR / 2147483648 - 1;
          staticLpL += 0.22 * (nL - staticLpL);
          staticLpR += 0.22 * (nR - staticLpR);
          staticPhase += 7.3 / sr;
          if (staticPhase >= 1) staticPhase -= 1;
          const flicker = 0.72 + 0.28 * Math.sin(TAU * staticPhase);
          staticClickL *= 0.9;
          staticClickR *= 0.9;
          rngL = (Math.imul(rngL, 1664525) + 1013904223) >>> 0;
          if (rngL / 4294967296 < 0.00025 + staticAmt * 0.0009) {
            rngL = (Math.imul(rngL, 1664525) + 1013904223) >>> 0;
            staticClickL = Math.max(staticClickL, 0.4 + 0.6 * (rngL / 4294967296));
          }
          rngR = (Math.imul(rngR, 1664525) + 1013904223) >>> 0;
          if (rngR / 4294967296 < 0.00025 + staticAmt * 0.0009) {
            rngR = (Math.imul(rngR, 1664525) + 1013904223) >>> 0;
            staticClickR = Math.max(staticClickR, 0.4 + 0.6 * (rngR / 4294967296));
          }
          const snowL = (nL - staticLpL) * 0.72 + staticLpL * 0.16;
          const snowR = (nR - staticLpR) * 0.72 + staticLpR * 0.16;
          curL += (snowL * flicker + staticClickL * nL * 1.4) * staticAmt * 0.33;
          curR += (snowR * flicker + staticClickR * nR * 1.4) * staticAmt * 0.33;
        }

        curL = Math.tanh(curL * 1.04) / 1.04;
        curR = Math.tanh(curR * 1.04) / 1.04;
        if (!Number.isFinite(curL)) curL = 0;
        if (!Number.isFinite(curR)) curR = 0;
        outL[n] = curL;
        if (outR) outR[n] = curR;
      }

      this._dWrite = dWrite;
      this._driftPhase = driftPhase;
      this._flutterPhase = flutterPhase;
      this._cWrite = cWrite;
      this._chorusPhase = chorusPhase;
      this._chorusPhase2 = chorusPhase2;
      this._chorusLpL = chorusLpL;
      this._chorusLpR = chorusLpR;
      this._heatLpL = heatLpL;
      this._heatLpR = heatLpR;
      this._rngL = rngL;
      this._rngR = rngR;
      this._staticLpL = staticLpL;
      this._staticLpR = staticLpR;
      this._staticPhase = staticPhase;
      this._staticClickL = staticClickL;
      this._staticClickR = staticClickR;
      this._hCombIdxL = hCombIdxL;
      this._hCombIdxR = hCombIdxR;
      this._hCombFiltL = hCombFiltL;
      this._hCombFiltR = hCombFiltR;
      this._hApIdxL = hApIdxL;
      this._hApIdxR = hApIdxR;
      this._blocks++;
    }
  }

  if (!ModuleScope.PocketProdVhsDreamProcessor) {
    ModuleScope.PocketProdVhsDreamProcessor = PocketProdVhsDreamProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdVhsDreamProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdVhsDreamProcessor;
};

