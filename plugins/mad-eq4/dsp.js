/**
 * mad-eq4 - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getMadEq4Processor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = 6.283185307179586;
  const FREQ_DEFAULTS = [60, 180, 500, 1400, 3600, 7500, 12000, 17000];
  const TYPE_DEFAULTS = [1, 0, 0, 2, 0, 0, 0, 0];

  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

  const biquadCoefs = (type, freq, gainDb, q, sr) => {
    const f = clampNum(freq, 20, sr * 0.45);
    const w0 = (TAU * f) / sr;
    const cos = Math.cos(w0);
    const sin = Math.sin(w0);
    const safeQ = Math.max(0.1, q);
    let b0 = 1;
    let b1 = 0;
    let b2 = 0;
    let a0 = 1;
    let a1 = 0;
    let a2 = 0;
    const A = Math.pow(10, gainDb / 40);
    if (type === 1 || type === 2) {
      // Shelves with S = 1.
      const alpha = (sin / 2) * Math.SQRT2;
      const sqrtA = Math.sqrt(A);
      if (type === 1) {
        b0 = A * (A + 1 - (A - 1) * cos + 2 * sqrtA * alpha);
        b1 = 2 * A * (A - 1 - (A + 1) * cos);
        b2 = A * (A + 1 - (A - 1) * cos - 2 * sqrtA * alpha);
        a0 = A + 1 + (A - 1) * cos + 2 * sqrtA * alpha;
        a1 = -2 * (A - 1 + (A + 1) * cos);
        a2 = A + 1 + (A - 1) * cos - 2 * sqrtA * alpha;
      } else {
        b0 = A * (A + 1 + (A - 1) * cos + 2 * sqrtA * alpha);
        b1 = -2 * A * (A - 1 + (A + 1) * cos);
        b2 = A * (A + 1 + (A - 1) * cos - 2 * sqrtA * alpha);
        a0 = A + 1 - (A - 1) * cos + 2 * sqrtA * alpha;
        a1 = 2 * (A - 1 - (A + 1) * cos);
        a2 = A + 1 - (A - 1) * cos - 2 * sqrtA * alpha;
      }
    } else if (type === 3 || type === 4) {
      const qq = clampNum(safeQ * 0.707, 0.3, 6);
      const alpha = sin / (2 * qq);
      if (type === 3) {
        b0 = (1 + cos) / 2;
        b1 = -(1 + cos);
        b2 = b0;
      } else {
        b0 = (1 - cos) / 2;
        b1 = 1 - cos;
        b2 = b0;
      }
      a0 = 1 + alpha;
      a1 = -2 * cos;
      a2 = 1 - alpha;
    } else if (type === 5) {
      const alpha = sin / (2 * safeQ);
      b0 = 1;
      b1 = -2 * cos;
      b2 = 1;
      a0 = 1 + alpha;
      a1 = -2 * cos;
      a2 = 1 - alpha;
    } else {
      // Bell / peaking.
      const alpha = sin / (2 * safeQ);
      b0 = 1 + alpha * A;
      b1 = -2 * cos;
      b2 = 1 - alpha * A;
      a0 = 1 + alpha / A;
      a1 = -2 * cos;
      a2 = 1 - alpha / A;
    }
    const inv = 1 / a0;
    return [b0 * inv, b1 * inv, b2 * inv, a1 * inv, a2 * inv];
  };

  class PocketProdMadEq4Processor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
      this._sr = 48000;
      this._coef = new Float32Array(40);
      this._active = new Uint8Array(8);
      this._type = new Uint8Array(8);
      this._dynMode = new Uint8Array(8);
      this._thresh = new Float32Array(8);
      this._z = new Float32Array(32);
      this._env = new Float32Array(8);
      this._envDb = new Float32Array(8);
      this._grDb = new Float32Array(8);
      this._grTarget = new Float32Array(8);
      this._dynGain = new Float32Array(8);
      this._outGain = 1;
      this._blockCount = 0;
    }

    _generateWamParameterInfo() {
      const params = {
        out: new WamParameterInfo('out', {
          type: 'float',
          label: 'Output',
          defaultValue: 0,
          minValue: 0,
          maxValue: 12,
          units: 'dB',
        }),
      };
      for (let i = 0; i < 8; i++) {
        const p = `b${i}`;
        const n = i + 1;
        params[`${p}Freq`] = new WamParameterInfo(`${p}Freq`, {
          type: 'float',
          label: `Band ${n} Freq`,
          defaultValue: FREQ_DEFAULTS[i],
          minValue: 20,
          maxValue: 20000,
          exponent: 0.4,
          units: 'Hz',
        });
        params[`${p}Gain`] = new WamParameterInfo(`${p}Gain`, {
          type: 'float',
          label: `Band ${n} Gain`,
          defaultValue: 0,
          minValue: -18,
          maxValue: 18,
          units: 'dB',
        });
        params[`${p}Q`] = new WamParameterInfo(`${p}Q`, {
          type: 'float',
          label: `Band ${n} Q`,
          defaultValue: 1,
          minValue: 0.2,
          maxValue: 12,
          units: '',
        });
        params[`${p}Type`] = new WamParameterInfo(`${p}Type`, {
          type: 'choice',
          label: `Band ${n} Type`,
          defaultValue: TYPE_DEFAULTS[i],
          minValue: 0,
          maxValue: 5,
          choices: ['Bell', 'Low Shelf', 'High Shelf', 'Low Cut', 'High Cut', 'Notch'],
        });
        params[`${p}Dyn`] = new WamParameterInfo(`${p}Dyn`, {
          type: 'choice',
          label: `Band ${n} Dynamic`,
          defaultValue: 0,
          minValue: 0,
          maxValue: 2,
          choices: ['Off', 'Comp', 'Expand'],
        });
        params[`${p}Thresh`] = new WamParameterInfo(`${p}Thresh`, {
          type: 'float',
          label: `Band ${n} Threshold`,
          defaultValue: -24,
          minValue: -60,
          maxValue: 0,
          units: 'dB',
        });
        params[`${p}On`] = new WamParameterInfo(`${p}On`, {
          type: 'boolean',
          label: `Band ${n} On`,
          defaultValue: i < 4 ? 1 : 0,
          minValue: 0,
          maxValue: 1,
          discreteStep: 1,
        });
      }
      return params;
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      this._coef = new Float32Array(40);
      this._active = new Uint8Array(8);
      this._type = new Uint8Array(8);
      this._dynMode = new Uint8Array(8);
      this._thresh = new Float32Array(8);
      this._z = new Float32Array(32);
      for (let b = 0; b < 8; b++) {
        this._env[b] = 0;
        this._envDb[b] = -120;
        this._grDb[b] = 0;
        this._grTarget[b] = 0;
        this._dynGain[b] = 1;
      }
      this._outGain = 1;
      this._blockCount = 0;
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = this._sr || worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const v = (id) => p[id].values[startSample];

      const coef = this._coef;
      const active = this._active;
      const types = this._type;
      const dynMode = this._dynMode;
      const thresh = this._thresh;
      const z = this._z;

      for (let b = 0; b < 8; b++) {
        const pre = `b${b}`;
        const on = v(`${pre}On`) >= 0.5;
        active[b] = on ? 1 : 0;
        if (!on) {
          z[b * 4] = 0;
          z[b * 4 + 1] = 0;
          z[b * 4 + 2] = 0;
          z[b * 4 + 3] = 0;
          this._env[b] = 0;
          this._envDb[b] = -120;
          this._grDb[b] = 0;
          this._grTarget[b] = 0;
          this._dynGain[b] = 1;
          dynMode[b] = 0;
          continue;
        }
        const type = clampNum(Math.round(v(`${pre}Type`)), 0, 5);
        types[b] = type;
        const c = biquadCoefs(type, v(`${pre}Freq`), v(`${pre}Gain`), v(`${pre}Q`), sr);
        coef[b * 5] = c[0];
        coef[b * 5 + 1] = c[1];
        coef[b * 5 + 2] = c[2];
        coef[b * 5 + 3] = c[3];
        coef[b * 5 + 4] = c[4];
        dynMode[b] = clampNum(Math.round(v(`${pre}Dyn`)), 0, 2);
        thresh[b] = clampNum(v(`${pre}Thresh`), -60, 0);
        if (dynMode[b] === 0) {
          this._grTarget[b] = 0;
          this._grDb[b] = 0;
          this._dynGain[b] = 1;
          this._envDb[b] = -120;
          this._env[b] = 0;
        }
      }
      this._outGain = Math.pow(10, clampNum(v('out'), 0, 12) / 20);

      const hasInput = Boolean(input && input.length > 0);
      const inChannels = hasInput ? input.length : 0;
      const channels = Math.min(2, output.length);
      const inL = hasInput ? input[0] : null;
      const inR = hasInput && inChannels > 1 ? input[1] : inL;

      const att = 1 - Math.exp(-1 / (0.008 * sr));
      const rel = 1 - Math.exp(-1 / (0.12 * sr));
      const grCoef = 1 - Math.exp(-1 / (0.004 * sr));
      const outGain = this._outGain;
      const env = this._env;
      const envDb = this._envDb;
      const grDb = this._grDb;
      const grTarget = this._grTarget;
      const dynGain = this._dynGain;
      let counter = 0;

      for (let n = startSample; n < endSample; n++) {
        let xL = inL ? inL[n] : 0;
        let xR = inR ? inR[n] : xL;
        if (!Number.isFinite(xL)) xL = 0;
        if (!Number.isFinite(xR)) xR = 0;
        const checkDyn = (counter & 15) === 0;
        counter++;

        for (let b = 0; b < 8; b++) {
          if (!active[b]) continue;
          const co = b * 5;
          const c0 = coef[co];
          const c1 = coef[co + 1];
          const c2 = coef[co + 2];
          const a1 = coef[co + 3];
          const a2 = coef[co + 4];

          const ziL = b * 4;
          let z1 = z[ziL];
          let z2 = z[ziL + 1];
          let yL = c0 * xL + z1;
          z1 = c1 * xL - a1 * yL + z2;
          z2 = c2 * xL - a2 * yL;
          z[ziL] = z1;
          z[ziL + 1] = z2;

          const ziR = ziL + 2;
          z1 = z[ziR];
          z2 = z[ziR + 1];
          let yR = c0 * xR + z1;
          z1 = c1 * xR - a1 * yR + z2;
          z2 = c2 * xR - a2 * yR;
          z[ziR] = z1;
          z[ziR + 1] = z2;

          const mode = dynMode[b];
          if (mode === 0) {
            xL = yL;
            xR = yR;
            continue;
          }
          const absL = yL < 0 ? -yL : yL;
          const absR = yR < 0 ? -yR : yR;
          const peak = absL > absR ? absL : absR;
          const prev = env[b];
          const nextEnv = peak > prev ? prev + (peak - prev) * att : prev + (peak - prev) * rel;
          env[b] = Number.isFinite(nextEnv) ? nextEnv : 0;
          if (checkDyn) {
            const e = env[b];
            const eDb = 20 * Math.log10(e + 1e-9);
            envDb[b] = eDb < -120 ? -120 : eDb;
            const th = thresh[b];
            let target = 0;
            if (mode === 1) {
              if (eDb > th) target = -(eDb - th) * (1 - 1 / 3.5);
            } else if (eDb < th) {
              target = -(th - eDb) * 0.6;
            }
            target = clampNum(target, -18, 0);
            grTarget[b] = target;
          }
          let g = dynGain[b];
          const targetGain = Math.pow(10, grTarget[b] / 20);
          g += (targetGain - g) * grCoef;
          if (!Number.isFinite(g)) g = 1;
          dynGain[b] = g;
          grDb[b] = 20 * Math.log10(g + 1e-9);
          xL = yL * g;
          xR = yR * g;
        }

        let outL = xL * outGain;
        let outR = xR * outGain;
        if (!Number.isFinite(outL)) outL = 0;
        if (!Number.isFinite(outR)) outR = 0;
        outL = outL > 2 ? 2 : outL < -2 ? -2 : outL;
        outR = outR > 2 ? 2 : outR < -2 ? -2 : outR;
        if (channels > 0) output[0][n] = outL;
        if (channels > 1) output[1][n] = outR;
      }

      this._blocks++;
      if (this._blocks >= 6) {
        this._blocks = 0;
        const bands = [];
        for (let b = 0; b < 8; b++) {
          bands.push({
            levelDb: active[b] && dynMode[b] !== 0 ? this._envDb[b] : -120,
            grDb: active[b] && dynMode[b] !== 0 ? clampNum(this._grDb[b], -24, 0) : 0,
          });
        }
        try {
          this.port.postMessage({ __ppMeter: { bands } });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdMadEq4Processor) {
    ModuleScope.PocketProdMadEq4Processor = PocketProdMadEq4Processor;
    try {
      worklet.registerProcessor(moduleId, PocketProdMadEq4Processor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdMadEq4Processor;
};

