/**
 * retro-colorist - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getRetroColoristProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = 6.283185307179586;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

  class PocketProdRetroColoristProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        magnitude: new WamParameterInfo('magnitude', { type: 'float', label: 'Magnitude', defaultValue: 0.65, minValue: 0, maxValue: 1, units: '' }),
        noiseOn: new WamParameterInfo('noiseOn', { type: 'boolean', label: 'Noise On', defaultValue: 1, minValue: 0, maxValue: 1, discreteStep: 1 }),
        noise: new WamParameterInfo('noise', { type: 'float', label: 'Noise Amount', defaultValue: 0.35, minValue: 0, maxValue: 1, units: '' }),
        noiseType: new WamParameterInfo('noiseType', {
          type: 'choice',
          label: 'Noise Type',
          defaultValue: 0,
          minValue: 0,
          maxValue: 1,
          choices: ['Vinyl', 'Tape'],
        }),
        wobbleOn: new WamParameterInfo('wobbleOn', { type: 'boolean', label: 'Wobble On', defaultValue: 1, minValue: 0, maxValue: 1, discreteStep: 1 }),
        wobble: new WamParameterInfo('wobble', { type: 'float', label: 'Wobble Amount', defaultValue: 0.25, minValue: 0, maxValue: 1, units: '' }),
        distortOn: new WamParameterInfo('distortOn', { type: 'boolean', label: 'Distort On', defaultValue: 1, minValue: 0, maxValue: 1, discreteStep: 1 }),
        distort: new WamParameterInfo('distort', { type: 'float', label: 'Distort Amount', defaultValue: 0.3, minValue: 0, maxValue: 1, units: '' }),
        digitalOn: new WamParameterInfo('digitalOn', { type: 'boolean', label: 'Digital On', defaultValue: 0, minValue: 0, maxValue: 1, discreteStep: 1 }),
        digital: new WamParameterInfo('digital', { type: 'float', label: 'Digital Amount', defaultValue: 0.2, minValue: 0, maxValue: 1, units: '' }),
        spaceOn: new WamParameterInfo('spaceOn', { type: 'boolean', label: 'Space On', defaultValue: 1, minValue: 0, maxValue: 1, discreteStep: 1 }),
        space: new WamParameterInfo('space', { type: 'float', label: 'Space Amount', defaultValue: 0.3, minValue: 0, maxValue: 1, units: '' }),
        spaceType: new WamParameterInfo('spaceType', {
          type: 'choice',
          label: 'Space Type',
          defaultValue: 0,
          minValue: 0,
          maxValue: 1,
          choices: ['Spring', 'Plate'],
        }),
        magneticOn: new WamParameterInfo('magneticOn', { type: 'boolean', label: 'Magnetic On', defaultValue: 1, minValue: 0, maxValue: 1, discreteStep: 1 }),
        magnetic: new WamParameterInfo('magnetic', { type: 'float', label: 'Magnetic Amount', defaultValue: 0.3, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;

      // Wobble delay line (~60 ms).
      let wsize = 1024;
      const wneed = Math.ceil(sr * 0.06) + 512;
      while (wsize < wneed) wsize <<= 1;
      this._wSize = wsize;
      this._wMask = wsize - 1;
      this._wL = new Float32Array(wsize);
      this._wR = new Float32Array(wsize);
      this._wWrite = 0;
      this._wowPhase = 0;
      this._wow2Phase = 0;

      // Reverb combs / allpasses, scaled from 44.1 kHz Freeverb tunings.
      const scale = sr / 44100;
      const sc = (v) => Math.max(8, Math.round(v * scale));
      const rightOff = sc(23);
      this._plateCombL = [1116, 1188, 1277, 1356].map(sc);
      this._springCombL = [937, 1013, 1117, 1231].map(sc);
      this._plateCombR = this._plateCombL.map((v) => v + rightOff);
      this._springCombR = this._springCombL.map((v) => v + rightOff);
      this._plateApL = [556, 441].map(sc);
      this._springApL = [389, 311].map(sc);
      this._plateApR = this._plateApL.map((v) => v + rightOff);
      this._springApR = this._springApL.map((v) => v + rightOff);
      const combCapL = this._plateCombL.map((v, i) => Math.max(v, this._springCombL[i]) + 2);
      const combCapR = this._plateCombR.map((v, i) => Math.max(v, this._springCombR[i]) + 2);
      this._combL = combCapL.map((n) => new Float32Array(n + rightOff));
      this._combR = combCapR.map((n) => new Float32Array(n + rightOff));
      this._combIdxL = [0, 0, 0, 0];
      this._combIdxR = [0, 0, 0, 0];
      this._combFiltL = [0, 0, 0, 0];
      this._combFiltR = [0, 0, 0, 0];
      this._apL = this._plateApL.map((v, i) => new Float32Array(Math.max(v + rightOff, this._springApL[i] + rightOff) + 2));
      this._apR = this._plateApR.map((v, i) => new Float32Array(Math.max(v + rightOff, this._springApR[i] + rightOff) + 2));
      this._apIdxL = [0, 0];
      this._apIdxR = [0, 0];

      // Noise, distortion, digital and magnetic state.
      this._rngL = 0x1234567;
      this._rngR = 0x89abcdef;
      this._noiseLpL = 0;
      this._noiseLpR = 0;
      this._clickEnvL = 0;
      this._clickEnvR = 0;
      this._distLpL = 0;
      this._distLpR = 0;
      this._holdCountL = 0;
      this._holdCountR = 0;
      this._holdValL = 0;
      this._holdValR = 0;
      this._magLpL = 0;
      this._magLpR = 0;
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = this._sr || worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const magnitude = clampNum(at('magnitude'), 0, 1);

      const noiseOn = at('noiseOn') >= 0.5;
      const noiseDrive = clampNum(at('noise'), 0, 1) * magnitude;
      const noiseType = Math.round(at('noiseType')) >= 1 ? 1 : 0;
      const wobbleOn = at('wobbleOn') >= 0.5;
      const wobbleDrive = clampNum(at('wobble'), 0, 1) * magnitude;
      const distortOn = at('distortOn') >= 0.5;
      const distortDrive = clampNum(at('distort'), 0, 1) * magnitude;
      const digitalOn = at('digitalOn') >= 0.5;
      const digitalDrive = clampNum(at('digital'), 0, 1) * magnitude;
      const spaceOn = at('spaceOn') >= 0.5;
      const spaceDrive = clampNum(at('space'), 0, 1) * magnitude;
      const spaceType = Math.round(at('spaceType')) >= 1 ? 1 : 0;
      const magneticOn = at('magneticOn') >= 0.5;
      const magneticDrive = clampNum(at('magnetic'), 0, 1) * magnitude;

      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const channels = Math.min(2, output.length);
      const outL = output[0];
      const outR = channels > 1 ? output[1] : null;

      const noiseActive = noiseOn && noiseDrive > 0.0005;
      const wobbleActive = wobbleOn && wobbleDrive > 0.0005;
      const distortActive = distortOn && distortDrive > 0.0005;
      const digitalActive = digitalOn && digitalDrive > 0.0005;
      const spaceActive = spaceOn && spaceDrive > 0.0005;
      const magneticActive = magneticOn && magneticDrive > 0.0005;

      const distPre = 1 + distortDrive * 14;
      const distBias = distortDrive * 0.14;
      const distBiasTanh = Math.tanh(distBias);
      const distPost = 1 / (1 + distortDrive * 2.8);

      const holdFactor = Math.max(1, Math.round(1 + digitalDrive * 28));
      const bits = Math.max(3, Math.round(16 - digitalDrive * 12));
      const quantStep = 2 / Math.pow(2, bits);
      const invStep = 1 / quantStep;

      const magFc = clampNum(14000 * Math.pow(0.075, magneticDrive), 500, sr * 0.45);
      const magCoef = 1 - Math.exp((-TAU * magFc) / sr);
      const magGain = 1 - magneticDrive * 0.55;

      let wWrite = this._wWrite;
      let wowPhase = this._wowPhase;
      let wow2Phase = this._wow2Phase;
      const wL = this._wL;
      const wR = this._wR;
      const wSize = this._wSize;
      const wMask = this._wMask;

      let rngL = this._rngL;
      let rngR = this._rngR;
      let noiseLpL = this._noiseLpL;
      let noiseLpR = this._noiseLpR;
      let clickEnvL = this._clickEnvL;
      let clickEnvR = this._clickEnvR;

      let distLpL = this._distLpL;
      let distLpR = this._distLpR;
      let holdCountL = digitalActive ? this._holdCountL : 0;
      let holdCountR = digitalActive ? this._holdCountR : 0;
      let holdValL = this._holdValL;
      let holdValR = this._holdValR;
      let magLpL = this._magLpL;
      let magLpR = this._magLpR;

      const combL = this._combL;
      const combR = this._combR;
      const combIdxL = this._combIdxL.slice();
      const combIdxR = this._combIdxR.slice();
      const combFiltL = this._combFiltL.slice();
      const combFiltR = this._combFiltR.slice();
      const apL = this._apL;
      const apR = this._apR;
      const apIdxL = this._apIdxL.slice();
      const apIdxR = this._apIdxR.slice();
      const combLenL = spaceType === 0 ? this._springCombL : this._plateCombL;
      const combLenR = spaceType === 0 ? this._springCombR : this._plateCombR;
      const apLenL = spaceType === 0 ? this._springApL : this._plateApL;
      const apLenR = spaceType === 0 ? this._springApR : this._plateApR;
      const revFb = clampNum((spaceType === 0 ? 0.74 : 0.8) + spaceDrive * 0.08, 0, 0.92);
      const revDamp = spaceType === 0 ? 0.26 : 0.38;
      const revWetGain = spaceDrive * 2.5;

      const readWobble = (buf, pos) => {
        let q = pos % wSize;
        if (q < 0) q += wSize;
        const i0 = q | 0;
        const fr = q - i0;
        const i1 = (i0 + 1) & wMask;
        const s0 = buf[i0];
        const s1 = buf[i1];
        return s0 + (s1 - s0) * fr;
      };

      for (let n = startSample; n < endSample; n++) {
        const rawL = hasInput ? input[0][n] : 0;
        const rawR = hasInput && inCh > 1 ? input[1][n] : rawL;
        let curL = Number.isFinite(rawL) ? rawL : 0;
        let curR = Number.isFinite(rawR) ? rawR : 0;

        // 1) Noise: vinyl crackle/hiss or tape hiss.
        if (noiseActive) {
          rngL = (Math.imul(rngL, 1664525) + 1013904223) >>> 0;
          const nL = rngL / 2147483648 - 1;
          rngR = (Math.imul(rngR, 1664525) + 1013904223) >>> 0;
          const nR = rngR / 2147483648 - 1;
          if (noiseType === 0) {
            noiseLpL += 0.35 * (nL - noiseLpL);
            noiseLpR += 0.35 * (nR - noiseLpR);
            clickEnvL *= 0.955;
            clickEnvR *= 0.955;
            rngL = (Math.imul(rngL, 1664525) + 1013904223) >>> 0;
            if (rngL / 4294967296 < 0.0007 + noiseDrive * 0.0016) {
              rngL = (Math.imul(rngL, 1664525) + 1013904223) >>> 0;
              clickEnvL = Math.max(clickEnvL, 0.35 + 0.65 * (rngL / 4294967296));
            }
            rngR = (Math.imul(rngR, 1664525) + 1013904223) >>> 0;
            if (rngR / 4294967296 < 0.0007 + noiseDrive * 0.0016) {
              rngR = (Math.imul(rngR, 1664525) + 1013904223) >>> 0;
              clickEnvR = Math.max(clickEnvR, 0.35 + 0.65 * (rngR / 4294967296));
            }
            const hissL = (nL - noiseLpL) * 0.55 + noiseLpL * 0.22;
            const hissR = (nR - noiseLpR) * 0.55 + noiseLpR * 0.22;
            curL += (hissL + clickEnvL * nL * 1.2) * noiseDrive * 0.32;
            curR += (hissR + clickEnvR * nR * 1.2) * noiseDrive * 0.32;
          } else {
            noiseLpL += 0.14 * (nL - noiseLpL);
            noiseLpR += 0.14 * (nR - noiseLpR);
            curL += noiseLpL * noiseDrive * 0.55;
            curR += noiseLpR * noiseDrive * 0.55;
          }
        }

        // 2) Wobble: modulated delay line for pitch drift.
        wL[wWrite] = curL;
        wR[wWrite] = curR;
        if (wobbleActive) {
          wowPhase += 0.72 / sr;
          if (wowPhase >= 1) wowPhase -= 1;
          wow2Phase += 5.1 / sr;
          if (wow2Phase >= 1) wow2Phase -= 1;
          const mod = Math.sin(TAU * wowPhase) + 0.22 * Math.sin(TAU * wow2Phase);
          const delaySamples = Math.max(1, (0.007 + wobbleDrive * 0.006 * mod) * sr);
          const rp = wWrite - delaySamples;
          curL = readWobble(wL, rp);
          curR = readWobble(wR, rp);
        }
        wWrite = (wWrite + 1) & wMask;

        // 3) Distort: asymmetric tube saturation with a soft roll-off.
        if (distortActive) {
          let satL = (Math.tanh(curL * distPre + distBias) - distBiasTanh) * distPost;
          let satR = (Math.tanh(curR * distPre + distBias) - distBiasTanh) * distPost;
          distLpL += 0.55 * (satL - distLpL);
          distLpR += 0.55 * (satR - distLpR);
          curL = distLpL;
          curR = distLpR;
        }

        // 4) Digital: sample-rate hold and bit-depth reduction.
        if (digitalActive) {
          if (holdCountL <= 0) {
            holdValL = Math.round(curL * invStep) * quantStep;
            holdCountL = holdFactor;
          }
          holdCountL--;
          if (holdCountR <= 0) {
            holdValR = Math.round(curR * invStep) * quantStep;
            holdCountR = holdFactor;
          }
          holdCountR--;
          curL = holdValL;
          curR = holdValR;
        }

        // 5) Space: stereo spring / plate reverb.
        if (spaceActive) {
          let sumL = 0;
          let sumR = 0;
          for (let i = 0; i < 4; i++) {
            const lenL = combLenL[i];
            let idxL = combIdxL[i];
            if (idxL >= lenL) idxL = 0;
            const bufL = combL[i];
            const outL = bufL[idxL];
            const filtL = outL * (1 - revDamp) + combFiltL[i] * revDamp;
            combFiltL[i] = Number.isFinite(filtL) ? filtL : 0;
            bufL[idxL] = curL * 0.025 + combFiltL[i] * revFb;
            idxL++;
            if (idxL >= lenL) idxL = 0;
            combIdxL[i] = idxL;
            sumL += outL;

            const lenR = combLenR[i];
            let idxR = combIdxR[i];
            if (idxR >= lenR) idxR = 0;
            const bufR = combR[i];
            const outR = bufR[idxR];
            const filtR = outR * (1 - revDamp) + combFiltR[i] * revDamp;
            combFiltR[i] = Number.isFinite(filtR) ? filtR : 0;
            bufR[idxR] = curR * 0.025 + combFiltR[i] * revFb;
            idxR++;
            if (idxR >= lenR) idxR = 0;
            combIdxR[i] = idxR;
            sumR += outR;
          }
          let revL = sumL * 0.25;
          let revR = sumR * 0.25;
          for (let i = 0; i < 2; i++) {
            const lenL = apLenL[i];
            let idxL = apIdxL[i];
            if (idxL >= lenL) idxL = 0;
            const bufL = apL[i];
            const bufOutL = bufL[idxL];
            const apOutL = -revL + bufOutL;
            bufL[idxL] = revL + bufOutL * 0.5;
            idxL++;
            if (idxL >= lenL) idxL = 0;
            apIdxL[i] = idxL;
            revL = apOutL;

            const lenR = apLenR[i];
            let idxR = apIdxR[i];
            if (idxR >= lenR) idxR = 0;
            const bufR = apR[i];
            const bufOutR = bufR[idxR];
            const apOutR = -revR + bufOutR;
            bufR[idxR] = revR + bufOutR * 0.5;
            idxR++;
            if (idxR >= lenR) idxR = 0;
            apIdxR[i] = idxR;
            revR = apOutR;
          }
          if (Number.isFinite(revL)) curL += revL * revWetGain;
          if (Number.isFinite(revR)) curR += revR * revWetGain;
        }

        // 6) Magnetic: HF roll-off and volume drop.
        if (magneticActive) {
          magLpL += magCoef * (curL - magLpL);
          magLpR += magCoef * (curR - magLpR);
          curL = magLpL * magGain;
          curR = magLpR * magGain;
        }

        curL = Math.tanh(curL * 1.04) / 1.04;
        curR = Math.tanh(curR * 1.04) / 1.04;
        if (!Number.isFinite(curL)) curL = 0;
        if (!Number.isFinite(curR)) curR = 0;
        outL[n] = curL;
        if (outR) outR[n] = curR;
      }

      this._wWrite = wWrite;
      this._wowPhase = wowPhase;
      this._wow2Phase = wow2Phase;
      this._rngL = rngL;
      this._rngR = rngR;
      this._noiseLpL = noiseLpL;
      this._noiseLpR = noiseLpR;
      this._clickEnvL = clickEnvL;
      this._clickEnvR = clickEnvR;
      this._distLpL = distLpL;
      this._distLpR = distLpR;
      this._holdCountL = holdCountL;
      this._holdCountR = holdCountR;
      this._holdValL = holdValL;
      this._holdValR = holdValR;
      this._magLpL = magLpL;
      this._magLpR = magLpR;
      this._combIdxL = combIdxL;
      this._combIdxR = combIdxR;
      this._combFiltL = combFiltL;
      this._combFiltR = combFiltR;
      this._apIdxL = apIdxL;
      this._apIdxR = apIdxR;
      this._blocks++;
    }
  }

  if (!ModuleScope.PocketProdRetroColoristProcessor) {
    ModuleScope.PocketProdRetroColoristProcessor = PocketProdRetroColoristProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdRetroColoristProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdRetroColoristProcessor;
};

