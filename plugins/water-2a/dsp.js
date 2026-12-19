/**
 * water-2a - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getWater2AProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = 6.283185307179586;

  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

  class PocketProdWater2AProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        peakReduction: new WamParameterInfo('peakReduction', {
          type: 'float',
          label: 'Peak Reduction',
          defaultValue: 5,
          minValue: 0,
          maxValue: 10,
          units: '',
        }),
        gain: new WamParameterInfo('gain', {
          type: 'float',
          label: 'Gain',
          defaultValue: 6,
          minValue: 0,
          maxValue: 24,
          units: 'dB',
        }),
        mode: new WamParameterInfo('mode', {
          type: 'choice',
          label: 'Compress / Limit',
          defaultValue: 0,
          minValue: 0,
          maxValue: 1,
          choices: ['Compress', 'Limit'],
        }),
        hfEmphasis: new WamParameterInfo('hfEmphasis', {
          type: 'float',
          label: 'HF Emphasis',
          defaultValue: 3,
          minValue: 0,
          maxValue: 10,
          units: '',
        }),
        meterMode: new WamParameterInfo('meterMode', {
          type: 'choice',
          label: 'VU Meter',
          defaultValue: 0,
          minValue: 0,
          maxValue: 1,
          choices: ['GR', 'Output'],
        }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      this._lpCoef = 1 - Math.exp((-TAU * 1200) / sr);
      this._detCoef = 1 - Math.exp(-1 / (0.001 * sr));
      this._dcCoef = Math.exp((-TAU * 22) / sr);

      // Sidechain pre-emphasis low-pass states and rectified detector.
      this._lpL = 0;
      this._lpR = 0;
      this._det = 0;

      // T4 photocell gain reduction state and metering.
      this._grDb = 0;
      this._outPeak = 0;
      this._outRms = 0;
      this._meterMode = 0;

      // Tube stage DC blockers.
      this._dcXL = 0;
      this._dcYL = 0;
      this._dcXR = 0;
      this._dcYR = 0;

      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = this._sr || worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const peakReduction = clampNum(at('peakReduction'), 0, 10);
      const makeupDb = clampNum(at('gain'), 0, 24);
      const limitMode = at('mode') >= 0.5;
      const hf = clampNum(at('hfEmphasis'), 0, 10) / 10;
      const meterMode = at('meterMode') >= 0.5 ? 1 : 0;

      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const outCh = Math.min(2, output.length);
      const blockLen = Math.max(1, endSample - startSample);

      // Compress / Limit threshold, ratio and soft knee.
      const ratio = limitMode ? 12 : 3;
      const knee = limitMode ? 3 : 8;
      const threshold = -10 - peakReduction * 2.4;
      const slopeK = 1 - 1 / ratio;

      // --- Sidechain pass: rectify, HF pre-emphasis, stereo link, 1 ms smoothing ---
      const lpCoef = this._lpCoef;
      const detCoef = this._detCoef;
      let lpL = this._lpL;
      let lpR = this._lpR;
      let det = this._det;
      let scPeak = 0;
      for (let n = startSample; n < endSample; n++) {
        const xL = hasInput ? input[0][n] : 0;
        const xR = hasInput && inCh > 1 ? input[1][n] : xL;
        const rL = Math.abs(xL);
        const rR = Math.abs(xR);
        lpL += lpCoef * (rL - lpL);
        lpR += lpCoef * (rR - lpR);
        let eL = rL + hf * (rL - lpL);
        let eR = rR + hf * (rR - lpR);
        if (eL < 0) eL = 0;
        if (eR < 0) eR = 0;
        const rect = eL > eR ? eL : eR;
        det += detCoef * (rect - det);
        if (det > scPeak) scPeak = det;
      }
      this._lpL = lpL;
      this._lpR = lpR;
      this._det = det;

      // Soft-knee static curve.
      const scDb = 20 * Math.log10(scPeak + 1e-9);
      const over = scDb - threshold;
      let targetGr = 0;
      if (over >= knee / 2) {
        targetGr = -over * slopeK;
      } else if (over > -knee / 2) {
        targetGr = (-slopeK * (over + knee / 2) * (over + knee / 2)) / (2 * knee);
      }
      targetGr = clampNum(targetGr, -30, 0);

      // Program-dependent T4 timing: faster attack and slower release at deeper reduction.
      const curGr = this._grDb;
      const attackDepth = clampNum(-curGr / 12, 0, 1);
      const attackSec = Math.max(0.0015, 0.010 - 0.007 * attackDepth);
      const releaseDepth = clampNum(-curGr / 16, 0, 1);
      const releaseSec = 0.08 + 0.9 * releaseDepth;
      const attackCoef = 1 - Math.exp(-1 / (attackSec * sr));
      const releaseCoef = 1 - Math.exp(-1 / (releaseSec * sr));
      const dcCoef = this._dcCoef;

      // Tube stage constants.
      const preDrive = 1.12;
      const bias = 0.055;
      const biasTanh = Math.tanh(bias);
      const lim = 1.05;

      let grDb = curGr;
      let dcXL = this._dcXL;
      let dcYL = this._dcYL;
      let dcXR = this._dcXR;
      let dcYR = this._dcYR;
      let peak = 0;
      let sumSq = 0;
      const reduce = targetGr < grDb;

      for (let n = startSample; n < endSample; n++) {
        const xL = hasInput ? input[0][n] : 0;
        const xR = hasInput && inCh > 1 ? input[1][n] : xL;

        grDb += (targetGr - grDb) * (reduce ? attackCoef : releaseCoef);
        const gainLin = Math.pow(10, (grDb + makeupDb) / 20);
        const yL = xL * gainLin;
        const yR = xR * gainLin;

        // Warm asymmetric tube saturation.
        const sL = (Math.tanh(yL * preDrive + bias) - biasTanh) / preDrive;
        const sR = (Math.tanh(yR * preDrive + bias) - biasTanh) / preDrive;

        // DC blocker after asymmetric saturation.
        const hL = sL - dcXL + dcCoef * dcYL;
        dcXL = sL;
        dcYL = hL;
        const hR = sR - dcXR + dcCoef * dcYR;
        dcXR = sR;
        dcYR = hR;

        let oL = Math.tanh(hL * lim) / lim;
        let oR = Math.tanh(hR * lim) / lim;
        if (!Number.isFinite(oL)) oL = 0;
        if (!Number.isFinite(oR)) oR = 0;

        if (outCh > 0) output[0][n] = oL;
        if (outCh > 1) output[1][n] = oR;

        const aL = oL < 0 ? -oL : oL;
        const aR = oR < 0 ? -oR : oR;
        const a = aL > aR ? aL : aR;
        if (a > peak) peak = a;
        sumSq += oL * oL + oR * oR;
      }

      this._grDb = clampNum(grDb, -40, 0);
      this._dcXL = dcXL;
      this._dcYL = dcYL;
      this._dcXR = dcXR;
      this._dcYR = dcYR;

      // Meter smoothing:
      const blockRms = Math.sqrt(sumSq / (2 * blockLen));
      const peakCoef = peak > this._outPeak ? 0.4 : 0.05;
      this._outPeak += (peak - this._outPeak) * peakCoef;
      const rmsCoef = 1 - Math.exp(-blockLen / (0.25 * sr));
      this._outRms += (blockRms - this._outRms) * rmsCoef;
      this._meterMode = meterMode;

      this._blocks++;
      if (this._blocks >= 6) {
        this._blocks = 0;
        try {
          this.port.postMessage({
            __ppMeter: {
              grDb: this._grDb,
              outPeak: Math.min(4, this._outPeak),
              outRms: Math.min(4, this._outRms),
              mode: this._meterMode,
            },
          });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdWater2AProcessor) {
    ModuleScope.PocketProdWater2AProcessor = PocketProdWater2AProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdWater2AProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdWater2AProcessor;
};

