/**
 * voxfront - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getVoxfrontProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const dbToAmp = (db) => Math.pow(10, db / 20);

  class PocketProdVoxfrontProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        gate: new WamParameterInfo('gate', { type: 'float', label: 'Gate', defaultValue: 0.25, minValue: 0, maxValue: 1, units: '' }),
        comp: new WamParameterInfo('comp', { type: 'float', label: 'Comp', defaultValue: 0.5, minValue: 0, maxValue: 1, units: '' }),
        gain: new WamParameterInfo('gain', { type: 'float', label: 'Gain', defaultValue: 8, minValue: 0, maxValue: 24, units: 'dB' }),
      };
    }

    _initialize() {
      super._initialize();
      this._env = 0;
      this._gateEnv = 0;
      this._gateGain = 1;
      this._meterGr = 0;
      this._meterGate = 0;
      this._meterLevel = 0;
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const gate = clampNum(at('gate'), 0, 1);
      const comp = clampNum(at('comp'), 0, 1);
      const gainDb = clampNum(at('gain'), 0, 24);
      const ceiling = dbToAmp(gainDb);
      const gateThrDb = -62 + gate * 40;
      const ratio = 1 + comp * 9;
      const compThrDb = -24;
      const makeupDb = comp * 10;
      const sr = worklet.sampleRate || 48000;
      const compAttC = Math.exp(-1 / (0.004 * sr));
      const compRelC = Math.exp(-1 / (0.12 * sr));
      const gateAttC = Math.exp(-1 / (0.002 * sr));
      const gateRelC = Math.exp(-1 / (0.15 * sr));
      const gateOpenC = 1 - Math.exp(-1 / (0.04 * sr));
      const gateCloseC = 1 - Math.exp(-1 / (0.003 * sr));
      const hasInput = Boolean(input && input.length > 0);
      const inL = hasInput ? input[0] : null;
      const inR = hasInput && input.length > 1 ? input[1] : inL;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      let env = this._env;
      let gateEnv = this._gateEnv;
      let gateGain = this._gateGain;
      let maxGr = 0;
      let maxGateDb = 0;
      let maxLevel = 0;

      for (let n = startSample; n < endSample; n++) {
        const rawL = inL ? inL[n] : 0;
        const rawR = inR ? inR[n] : rawL;
        const l = Number.isFinite(rawL) ? rawL : 0;
        const r = Number.isFinite(rawR) ? rawR : 0;
        const d = Math.max(Math.abs(l), Math.abs(r));
        env = d > env ? d + (env - d) * compAttC : d + (env - d) * compRelC;
        gateEnv = d > gateEnv ? d + (gateEnv - d) * gateAttC : d + (gateEnv - d) * gateRelC;
        const gateEnvDb = 20 * Math.log10(gateEnv + 1e-9);
        const gateReductionDb = gateEnvDb < gateThrDb ? (gateThrDb - gateEnvDb) * 2.2 : 0;
        const targetGate = dbToAmp(-gateReductionDb);
        gateGain += (targetGate - gateGain) * (targetGate < gateGain ? gateCloseC : gateOpenC);
        if (gateReductionDb > maxGateDb) maxGateDb = gateReductionDb;
        const envDb = 20 * Math.log10(env * gateGain + 1e-9);
        const over = envDb - compThrDb;
        const gr = over > 0 ? over * (1 - 1 / ratio) : 0;
        if (gr > maxGr) maxGr = gr;
        const gain = dbToAmp(-gr + makeupDb) * gateGain;
        let yl = l * gain;
        let yr = r * gain;
        // Soft gain ceiling at the Gain slider level.
        const knee = ceiling * 0.7;
        const span = Math.max(1e-5, ceiling * 0.3);
        const al = Math.abs(yl);
        if (al > knee) yl = (yl < 0 ? -1 : 1) * (knee + span * Math.tanh((al - knee) / span));
        const ar = Math.abs(yr);
        if (ar > knee) yr = (yr < 0 ? -1 : 1) * (knee + span * Math.tanh((ar - knee) / span));
        outL[n] = Number.isFinite(yl) ? yl : 0;
        if (outR) outR[n] = Number.isFinite(yr) ? yr : 0;
        const lv = Math.max(Math.abs(yl), Math.abs(yr));
        if (lv > maxLevel) maxLevel = lv;
      }

      this._env = env;
      this._gateEnv = gateEnv;
      this._gateGain = gateGain;
      this._meterGr = this._meterGr * 0.72 + maxGr * 0.28;
      this._meterGate = this._meterGate * 0.72 + Math.min(30, maxGateDb) * 0.28;
      this._meterLevel = this._meterLevel * 0.7 + Math.min(1, maxLevel) * 0.3;
      this._blocks++;
      if (this._blocks >= 5) {
        this._blocks = 0;
        try {
          this.port.postMessage({ __ppMeter: { gr: this._meterGr, gate: this._meterGate, level: this._meterLevel } });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdVoxfrontProcessor) {
    ModuleScope.PocketProdVoxfrontProcessor = PocketProdVoxfrontProcessor;
    worklet.registerProcessor(moduleId, PocketProdVoxfrontProcessor);
  }
  return PocketProdVoxfrontProcessor;
};

