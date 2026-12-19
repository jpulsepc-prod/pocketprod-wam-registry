/**
 * beatgate-matrix - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getBeatGateMatrixProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = 6.283185307179586;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const DEFAULT_GATES = [1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0];

  const warpCurve = (u, curve, scratch) => {
    const s = clampNum(scratch, 0, 1);
    if (s <= 0.0001) return u;
    if (curve === 0) return Math.pow(u, 1 + 2.2 * s);
    if (curve === 1) return 1 - Math.pow(1 - u, 1 + 2.2 * s);
    if (curve === 2) return clampNum(u + 0.35 * s * Math.sin(TAU * u), 0, 1);
    return clampNum(u + 0.28 * s * Math.sin(TAU * 2 * u), 0, 1);
  };

  class PocketProdBeatGateMatrixProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      const info = {
        tempo: new WamParameterInfo('tempo', { type: 'float', label: 'Tempo (Sync)', defaultValue: 120, minValue: 70, maxValue: 180, exponent: 0.4, units: 'BPM' }),
        reverse: new WamParameterInfo('reverse', { type: 'float', label: 'Reverse Buffer', defaultValue: 0, minValue: 0, maxValue: 1, units: '' }),
        scratch: new WamParameterInfo('scratch', { type: 'float', label: 'Scratch Amount', defaultValue: 0, minValue: 0, maxValue: 1, units: '' }),
        curve: new WamParameterInfo('curve', {
          type: 'choice',
          label: 'Pitch Envelope',
          defaultValue: 0,
          minValue: 0,
          maxValue: 3,
          choices: ['Ramp', 'Swell', 'Bounce', 'Turntable'],
        }),
      };
      for (let i = 0; i < 16; i++) {
        info[`g${i}`] = new WamParameterInfo(`g${i}`, {
          type: 'boolean',
          label: `Step ${i + 1}`,
          defaultValue: DEFAULT_GATES[i],
          minValue: 0,
          maxValue: 1,
          discreteStep: 1,
        });
      }
      return info;
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      let size = 1024;
      const need = Math.ceil(sr * 0.55) + 4096;
      while (size < need) size <<= 1;
      this._size = size;
      this._mask = size - 1;
      this._ringL = new Float32Array(size);
      this._ringR = new Float32Array(size);
      this._write = 0;
      this._step = 0;
      this._stepPhase = 0;
      this._stepSamples = Math.max(64, (sr * (60 / 120)) / 4);
      this._srcStart = -this._stepSamples;
      this._srcEnd = 0;
      this._gateEnv = 0;
      this._blocks = 0;
      this._meter = { step: 0, phase: 0, gateEnv: 0, reverse: 0, scratch: 0, curve: 0 };
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = this._sr || worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const tempo = clampNum(at('tempo'), 70, 180);
      const reverse = clampNum(at('reverse'), 0, 1);
      const scratch = clampNum(at('scratch'), 0, 1);
      const curve = clampNum(Math.round(at('curve')), 0, 3);
      const gates = this._gates || (this._gates = new Uint8Array(16));
      for (let i = 0; i < 16; i++) {
        const info = p[`g${i}`];
        gates[i] = info && info.values[startSample] >= 0.5 ? 1 : 0;
      }

      const stepSamples = Math.max(64, (sr * (60 / tempo)) / 4); // 1/16 note per step
      const stepInc = 1 / stepSamples;
      const fxAmt = clampNum(Math.max(reverse, scratch), 0, 1);
      const attackCoef = 1 - Math.exp(-1 / (0.004 * sr));
      const releaseCoef = 1 - Math.exp(-1 / (0.012 * sr));

      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const channels = Math.min(2, output.length);
      const outL = output[0];
      const outR = channels > 1 ? output[1] : null;
      const ringL = this._ringL;
      const ringR = this._ringR;
      const size = this._size;
      const mask = this._mask;
      let write = this._write;
      let step = this._step;
      let stepPhase = this._stepPhase;
      let srcStart = this._srcStart;
      let srcEnd = this._srcEnd;
      let gateEnv = this._gateEnv;

      const readRing = (buf, pos) => {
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
        const dryL = Number.isFinite(rawL) ? rawL : 0;
        const dryR = Number.isFinite(rawR) ? rawR : 0;

        // Write the input into the circular buffer before reading the captured step.
        ringL[write] = dryL;
        ringR[write] = dryR;

        const u = stepPhase < 0 ? 0 : stepPhase >= 1 ? 0.999999 : stepPhase;
        const w = warpCurve(u, curve, scratch);
        const forwardPos = srcStart + w * stepSamples;
        const reversePos = srcEnd - 1 - w * stepSamples;
        const fxPos = forwardPos + (reversePos - forwardPos) * reverse;
        const wetL = readRing(ringL, fxPos);
        const wetR = readRing(ringR, fxPos);

        let outLv = dryL * (1 - fxAmt) + wetL * fxAmt;
        let outRv = dryR * (1 - fxAmt) + wetR * fxAmt;

        const targetGate = gates[step] ? 1 : 0;
        gateEnv += (targetGate - gateEnv) * (targetGate > gateEnv ? attackCoef : releaseCoef);
        if (gateEnv < 0.0001 && targetGate === 0) gateEnv = 0;
        if (gateEnv > 0.9999 && targetGate === 1) gateEnv = 1;

        outLv *= gateEnv;
        outRv *= gateEnv;
        if (!Number.isFinite(outLv)) outLv = 0;
        if (!Number.isFinite(outRv)) outRv = 0;
        // Mild safety saturation.
        outLv = Math.tanh(outLv * 1.02) / 1.02;
        outRv = Math.tanh(outRv * 1.02) / 1.02;

        outL[n] = outLv;
        if (outR) outR[n] = outRv;

        write = (write + 1) & mask;

        stepPhase += stepInc;
        if (stepPhase >= 1) {
          stepPhase -= 1;
          step = (step + 1) & 15;
          // Capture the last step window for the next step's reverse / scratch playback.
          srcEnd = write;
          srcStart = write - stepSamples;
        }
      }

      this._write = write;
      this._step = step;
      this._stepPhase = stepPhase;
      this._srcStart = srcStart;
      this._srcEnd = srcEnd;
      this._stepSamples = stepSamples;
      this._gateEnv = gateEnv;

      this._meter.step = step;
      this._meter.phase = stepPhase;
      this._meter.gateEnv = gateEnv;
      this._meter.reverse = reverse;
      this._meter.scratch = scratch;
      this._meter.curve = curve;

      this._blocks++;
      if (this._blocks >= 4) {
        this._blocks = 0;
        try {
          this.port.postMessage({
            __ppMeter: {
              step: this._meter.step,
              phase: this._meter.phase,
              gateEnv: this._meter.gateEnv,
              reverse: this._meter.reverse,
              scratch: this._meter.scratch,
              curve: this._meter.curve,
            },
          });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdBeatGateMatrixProcessor) {
    ModuleScope.PocketProdBeatGateMatrixProcessor = PocketProdBeatGateMatrixProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdBeatGateMatrixProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdBeatGateMatrixProcessor;
};

