/**
 * gritbox-vox - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getGritboxVoxProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;

  const SLAPBACK_SECONDS = 0.095;

  class PocketProdGritboxVoxProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
      this._dcX = [0, 0];
      this._dcY = [0, 0];
      this._ic1 = [0, 0];
      this._ic2 = [0, 0];
      this._holdCount = [0, 0];
      this._holdValue = [0, 0];
      this._delay = [null, null];
      this._delayLen = 0;
      this._writeIdx = 0;
      this._fbLp = [0, 0];
      this._level = 0;
      this._clip = 0;
    }

    _generateWamParameterInfo() {
      return {
        drive: new WamParameterInfo('drive', { type: 'float', label: 'Drive', defaultValue: 0.45, minValue: 0, maxValue: 1, units: '' }),
        tone: new WamParameterInfo('tone', { type: 'float', label: 'Tone / Bandpass', defaultValue: 1200, minValue: 200, maxValue: 5000, exponent: 0.5, units: 'Hz' }),
        crunch: new WamParameterInfo('crunch', { type: 'float', label: 'Crunch', defaultValue: 0.35, minValue: 0, maxValue: 1, units: '' }),
        crush: new WamParameterInfo('crush', { type: 'boolean', label: 'Crush Toggle', defaultValue: 0, minValue: 0, maxValue: 1, discreteStep: 1 }),
        slapback: new WamParameterInfo('slapback', { type: 'float', label: 'Slapback', defaultValue: 0.25, minValue: 0, maxValue: 1, units: '' }),
        mix: new WamParameterInfo('mix', { type: 'float', label: 'Mix', defaultValue: 1, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      this._blocks = 0;
      this._dcX = [0, 0];
      this._dcY = [0, 0];
      this._ic1 = [0, 0];
      this._ic2 = [0, 0];
      this._holdCount = [0, 0];
      this._holdValue = [0, 0];
      this._delayLen = Math.ceil(worklet.sampleRate * (SLAPBACK_SECONDS + 0.03));
      this._delay = [new Float32Array(this._delayLen), new Float32Array(this._delayLen)];
      this._writeIdx = 0;
      this._fbLp = [0, 0];
      this._level = 0;
      this._clip = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = worklet.sampleRate;
      const p = this._parameterInterpolators;
      const v = (id) => p[id].values[startSample];
      const drive = Math.max(0, Math.min(1, v('drive')));
      const tone = Math.max(200, Math.min(5000, v('tone')));
      const crunch = Math.max(0, Math.min(1, v('crunch')));
      const crushOn = v('crush') >= 0.5;
      const slapback = Math.max(0, Math.min(1, v('slapback')));
      const mix = Math.max(0, Math.min(1, v('mix')));

      const hasInput = Boolean(input && input.length > 0);
      const channels = Math.min(2, output.length);

      // Stage 1: asymmetric tube/transistor preamp.
      const preGain = 1 + drive * 18;
      const postGain = 1 / (1 + drive * 4.2);
      const bias = 0.06 + drive * 0.14 + crunch * 0.05;
      const biasOffset = Math.tanh(bias);
      const hardBlend = crunch * 0.45;
      const softBlend = 1 - hardBlend;
      const dcCoef = Math.exp((-2 * Math.PI * 22) / sr);

      // Stage 2: resonant 2-pole state-variable bandpass ("radio").
      const q = 1.15 + drive * 1.1 + crunch * 2.2;
      const k = 1 / q;
      const fc = Math.min(sr * 0.42, Math.max(60, tone));
      const g = Math.tan((Math.PI * fc) / sr);
      const a1 = 1 / (1 + g * (g + k));
      const a2 = g * a1;
      const a3 = g * a2;
      const bpNorm = k;

      // Stage 3: bit-depth and sample-rate crush.
      const bits = Math.max(2, Math.round(16 - crunch * 11));
      const quantStep = 2 / Math.pow(2, bits);
      const invStep = 1 / quantStep;
      const holdFactor = Math.max(1, Math.round(1 + crunch * 24));

      // Stage 4: filtered slapback delay (~95 ms).
      const delayLen = this._delayLen;
      const delaySamples = Math.min(delayLen - 2, Math.max(1, Math.round(sr * SLAPBACK_SECONDS)));
      const fb = 0.2;
      const fbCoef = 1 - Math.exp((-2 * Math.PI * 2800) / sr);
      const echoAmt = slapback * 0.55;
      const bufL = this._delay[0];
      const bufR = this._delay[1];

      let dcXL = this._dcX[0];
      let dcYL = this._dcY[0];
      let dcXR = this._dcX[1];
      let dcYR = this._dcY[1];
      let ic1L = this._ic1[0];
      let ic2L = this._ic2[0];
      let ic1R = this._ic1[1];
      let ic2R = this._ic2[1];
      let holdCountL = this._holdCount[0];
      let holdCountR = this._holdCount[1];
      let holdValueL = this._holdValue[0];
      let holdValueR = this._holdValue[1];
      let fbLpL = this._fbLp[0];
      let fbLpR = this._fbLp[1];
      let writeIdx = this._writeIdx;

      let clipSum = 0;
      let peak = 0;

      for (let n = startSample; n < endSample; n++) {
        const dryL = hasInput ? input[0][n] : 0;
        const dryR = hasInput && input.length > 1 ? input[1][n] : dryL;
        const inL = dryL;
        const inR = dryR;

        // --- Stage 1: preamp saturation ---
        const preL = inL * preGain + bias;
        const preR = inR * preGain + bias;
        const absPre = Math.max(Math.abs(preL), Math.abs(preR));
        if (absPre > 1) clipSum += Math.min(1, absPre - 1);
        let satL;
        let satR;
        if (crunch > 0.0001) {
          const softL = Math.tanh(preL) - biasOffset;
          const softR = Math.tanh(preR) - biasOffset;
          const hardL = Math.max(-1, Math.min(1, preL * 1.6 - 0.08));
          const hardR = Math.max(-1, Math.min(1, preR * 1.6 - 0.08));
          satL = softL * softBlend + hardL * hardBlend;
          satR = softR * softBlend + hardR * hardBlend;
        } else {
          satL = Math.tanh(preL) - biasOffset;
          satR = Math.tanh(preR) - biasOffset;
        }
        satL *= postGain;
        satR *= postGain;
        // DC blocker after asymmetric clipping: y[n] = x[n] - x[n-1] + R * y[n-1].
        const hpL = satL - dcXL + dcCoef * dcYL;
        dcXL = satL;
        dcYL = hpL;
        const hpR = satR - dcXR + dcCoef * dcYR;
        dcXR = satR;
        dcYR = hpR;

        // --- Stage 2: radio bandpass ---
        let v3 = hpL - ic2L;
        let v1 = a1 * ic1L + a2 * v3;
        let v2 = ic2L + a2 * ic1L + a3 * v3;
        ic1L = 2 * v1 - ic1L;
        ic2L = 2 * v2 - ic2L;
        const bpL = v1 * bpNorm;

        v3 = hpR - ic2R;
        v1 = a1 * ic1R + a2 * v3;
        v2 = ic2R + a2 * ic1R + a3 * v3;
        ic1R = 2 * v1 - ic1R;
        ic2R = 2 * v2 - ic2R;
        const bpR = v1 * bpNorm;

        // --- Stage 3: sample-hold + bit crusher (switchable) ---
        let wetL = bpL;
        let wetR = bpR;
        if (crushOn) {
          if (holdCountL <= 0) {
            holdValueL = Math.round(bpL * invStep) * quantStep;
            holdCountL = holdFactor;
          }
          holdCountL--;
          if (holdCountR <= 0) {
            holdValueR = Math.round(bpR * invStep) * quantStep;
            holdCountR = holdFactor;
          }
          holdCountR--;
          wetL = holdValueL;
          wetR = holdValueR;
        }

        // --- Stage 4: filtered slapback delay with slight stereo cross-feed ---
        let readIdx = writeIdx - delaySamples;
        if (readIdx < 0) readIdx += delayLen;
        const rawL = bufL[readIdx];
        const rawR = bufR[readIdx];
        const tapL = rawL * 0.88 + rawR * 0.12;
        const tapR = rawR * 0.88 + rawL * 0.12;
        fbLpL += fbCoef * (tapL - fbLpL);
        fbLpR += fbCoef * (tapR - fbLpR);
        // Guard the feedback path against runaway NaN or huge values.
        if (!Number.isFinite(wetL)) wetL = 0;
        if (!Number.isFinite(wetR)) wetR = 0;
        if (!Number.isFinite(fbLpL)) fbLpL = 0;
        if (!Number.isFinite(fbLpR)) fbLpR = 0;
        bufL[writeIdx] = wetL + Math.max(-2, Math.min(2, fbLpL)) * fb;
        bufR[writeIdx] = wetR + Math.max(-2, Math.min(2, fbLpR)) * fb;
        writeIdx++;
        if (writeIdx >= delayLen) writeIdx = 0;

        const sumL = wetL + tapL * echoAmt;
        const sumR = wetR + tapR * echoAmt;

        // Soft limiter + dry/wet blend.
        const limL = Math.tanh(sumL * 1.15) / 1.15;
        const limR = Math.tanh(sumR * 1.15) / 1.15;
        let outL = dryL * (1 - mix) + limL * mix;
        let outR = dryR * (1 - mix) + limR * mix;
        if (!Number.isFinite(outL)) outL = 0;
        if (!Number.isFinite(outR)) outR = 0;
        const absMax = Math.max(Math.abs(outL), Math.abs(outR));
        if (absMax > peak) peak = absMax;

        if (channels > 0) output[0][n] = outL;
        if (channels > 1) output[1][n] = outR;
      }

      this._dcX[0] = dcXL;
      this._dcY[0] = dcYL;
      this._dcX[1] = dcXR;
      this._dcY[1] = dcYR;
      this._ic1[0] = ic1L;
      this._ic2[0] = ic2L;
      this._ic1[1] = ic1R;
      this._ic2[1] = ic2R;
      this._holdCount[0] = holdCountL;
      this._holdCount[1] = holdCountR;
      this._holdValue[0] = holdValueL;
      this._holdValue[1] = holdValueR;
      this._fbLp[0] = fbLpL;
      this._fbLp[1] = fbLpR;
      this._writeIdx = writeIdx;

      // Meter smoothing (fast attack, slow release) using block-level sums.
      const blockLen = Math.max(1, endSample - startSample);
      const blockPeak = Math.min(1, peak);
      const blockClip = Math.min(1, clipSum / blockLen);
      this._level += (blockPeak > this._level ? 0.4 : 0.08) * (blockPeak - this._level);
      this._clip += (blockClip > this._clip ? 0.35 : 0.06) * (blockClip - this._clip);

      this._blocks++;
      if (this._blocks >= 6) {
        this._blocks = 0;
        try {
          this.port.postMessage({
            __ppMeter: {
              level: this._level,
              clipped: Math.max(this._clip, crushOn ? 0.25 : 0),
            },
          });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdGritboxVoxProcessor) {
    ModuleScope.PocketProdGritboxVoxProcessor = PocketProdGritboxVoxProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdGritboxVoxProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdGritboxVoxProcessor;
};

