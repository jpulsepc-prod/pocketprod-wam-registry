/**
 * fet-76 - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getFet76Processor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const dbToAmp = (db) => Math.pow(10, db / 20);

  class PocketProdFet76Processor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        input: new WamParameterInfo('input', { type: 'float', label: 'Input', defaultValue: 12, minValue: -12, maxValue: 30, units: 'dB' }),
        output: new WamParameterInfo('output', { type: 'float', label: 'Output', defaultValue: 0, minValue: -24, maxValue: 12, units: 'dB' }),
        attack: new WamParameterInfo('attack', { type: 'float', label: 'Attack', defaultValue: 200, minValue: 20, maxValue: 800, units: 'µs' }),
        release: new WamParameterInfo('release', { type: 'float', label: 'Release', defaultValue: 300, minValue: 50, maxValue: 1100, units: 'ms' }),
        ratio: new WamParameterInfo('ratio', { type: 'choice', label: 'Ratio', defaultValue: 0, minValue: 0, maxValue: 4, choices: ['4:1', '8:1', '12:1', '20:1', 'ALL'] }),
      };
    }

    _initialize() {
      super._initialize();
      this._env = 0;
      this._meterGr = 0;
      this._meterLevel = 0;
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const inputDb = clampNum(at('input'), -12, 30);
      const outputDb = clampNum(at('output'), -24, 12);
      const ratioIdx = Math.max(0, Math.min(4, Math.round(at('ratio'))));
      const ratio = [4, 8, 12, 20, 28][ratioIdx];
      const all = ratioIdx === 4;
      const attSec = clampNum(at('attack'), 20, 800) * 1e-6 * (all ? 0.55 : 1);
      const relSec = clampNum(at('release'), 50, 1100) * 1e-3 * (all ? 1.35 : 1);
      const pre = dbToAmp(inputDb);
      const post = dbToAmp(outputDb);
      const thresholdDb = all ? -24 : -20;
      const sr = worklet.sampleRate || 48000;
      const attC = Math.exp(-1 / (Math.max(0.000005, attSec) * sr));
      const relC = Math.exp(-1 / (Math.max(0.01, relSec) * sr));
      const hasInput = Boolean(input && input.length > 0);
      const inL = hasInput ? input[0] : null;
      const inR = hasInput && input.length > 1 ? input[1] : inL;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      let env = this._env;
      let maxGr = 0;
      let maxLevel = 0;

      for (let n = startSample; n < endSample; n++) {
        const rawL = inL ? inL[n] : 0;
        const rawR = inR ? inR[n] : rawL;
        const l = Number.isFinite(rawL) ? rawL : 0;
        const r = Number.isFinite(rawR) ? rawR : 0;
        const d = Math.max(Math.abs(l), Math.abs(r)) * pre;
        env = d > env ? d + (env - d) * attC : d + (env - d) * relC;
        const envDb = 20 * Math.log10(env + 1e-9);
        const over = envDb - thresholdDb;
        const gr = over > 0 ? over * (1 - 1 / ratio) : 0;
        if (gr > maxGr) maxGr = gr;
        const g = dbToAmp(-gr) * pre * post;
        let yl = l * g;
        let yr = r * g;
        if (yl > 1.4) yl = 1.4 + Math.tanh(yl - 1.4) * 0.1;
        else if (yl < -1.4) yl = -1.4 - Math.tanh(-yl - 1.4) * 0.1;
        if (yr > 1.4) yr = 1.4 + Math.tanh(yr - 1.4) * 0.1;
        else if (yr < -1.4) yr = -1.4 - Math.tanh(-yr - 1.4) * 0.1;
        outL[n] = Number.isFinite(yl) ? yl : 0;
        if (outR) outR[n] = Number.isFinite(yr) ? yr : 0;
        const lv = Math.max(Math.abs(yl), Math.abs(yr));
        if (lv > maxLevel) maxLevel = lv;
      }

      this._env = env;
      this._meterGr = this._meterGr * 0.72 + maxGr * 0.28;
      this._meterLevel = this._meterLevel * 0.7 + Math.min(1, maxLevel) * 0.3;
      this._blocks++;
      if (this._blocks >= 5) {
        this._blocks = 0;
        try {
          this.port.postMessage({ __ppMeter: { gr: this._meterGr, level: this._meterLevel } });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdFet76Processor) {
    ModuleScope.PocketProdFet76Processor = PocketProdFet76Processor;
    worklet.registerProcessor(moduleId, PocketProdFet76Processor);
  }
  return PocketProdFet76Processor;
};

