/**
 * time-melt - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getTimeMeltProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const PI = Math.PI;
  const WINDOW_BEATS = [0.25, 0.5, 1, 2, 4, 8]; // 1/16, 1/8, 1/4, 1/2, 1 bar, 2 bars
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

  class PocketProdTimeMeltProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        window: new WamParameterInfo('window', {
          type: 'choice',
          label: 'Loop Window',
          defaultValue: 3,
          minValue: 0,
          maxValue: 5,
          choices: ['1/16', '1/8', '1/4', '1/2', '1 Bar', '2 Bars'],
        }),
        tempo: new WamParameterInfo('tempo', { type: 'float', label: 'Tempo (Sync)', defaultValue: 120, minValue: 70, maxValue: 180, exponent: 0.4, units: 'BPM' }),
        smooth: new WamParameterInfo('smooth', { type: 'float', label: 'Smooth / Fade', defaultValue: 0.45, minValue: 0, maxValue: 1, units: '' }),
        band: new WamParameterInfo('band', {
          type: 'choice',
          label: 'Band Split',
          defaultValue: 0,
          minValue: 0,
          maxValue: 1,
          choices: ['Low', 'High'],
        }),
        mix: new WamParameterInfo('mix', { type: 'float', label: 'Mix', defaultValue: 1, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      // 2 bars at the slowest tempo plus the 2x grain read lag.
      const size = Math.ceil(sr * 14.2) + 32;
      this._size = size;
      this._ringL = new Float32Array(size);
      this._ringR = new Float32Array(size);
      this._write = 0;
      this._phase = 0;
      this._L = Math.max(64, sr * 2 * (60 / 120)); // default: 1/2 note at 120 BPM
      this._ic1L = 0;
      this._ic2L = 0;
      this._ic1R = 0;
      this._ic2R = 0;
      this._blocks = 0;
      this._meter = { phase: 0, windowSec: 1, band: 0, mix: 1 };
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = this._sr || worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const tempo = clampNum(at('tempo'), 70, 180);
      const windowIdx = clampNum(Math.round(at('window')), 0, WINDOW_BEATS.length - 1);
      const beats = WINDOW_BEATS[windowIdx];
      const bandLow = Math.round(at('band')) < 1;
      const smoothBlock = clampNum(at('smooth'), 0, 1);

      const targetL = Math.max(64, sr * (60 / tempo) * beats);
      // Smooth the loop length change over about 120 ms to avoid read jumps.
      const blockLen = Math.max(1, endSample - startSample);
      const smoothCoef = 1 - Math.exp(-blockLen / (0.12 * sr));
      let L = this._L;
      if (!Number.isFinite(L) || L < 64) L = targetL;
      L += (targetL - L) * smoothCoef;

      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const channels = Math.min(2, output.length);
      const outL = output[0];
      const outR = channels > 1 ? output[1] : null;

      const ringL = this._ringL;
      const ringR = this._ringR;
      const size = this._size;
      let write = this._write;
      let phase = this._phase;

      // 2-pole TPT low-pass crossover at 700 Hz for the Low/High band split.
      const splitHz = 700;
      const g = Math.tan((PI * splitHz) / sr);
      const k = 1.4142;
      const a1 = 1 / (1 + g * (g + k));
      const a2 = g * a1;
      const a3 = g * a2;
      let ic1L = this._ic1L;
      let ic2L = this._ic2L;
      let ic1R = this._ic1R;
      let ic2R = this._ic2R;

      const readRing = (buf, pos) => {
        let q = pos % size;
        if (q < 0) q += size;
        const i0 = q | 0;
        const fr = q - i0;
        const i1 = i0 + 1 >= size ? 0 : i0 + 1;
        const s0 = buf[i0];
        const s1 = buf[i1];
        return s0 + (s1 - s0) * fr;
      };

      for (let n = startSample; n < endSample; n++) {
        const rawL = hasInput ? input[0][n] : 0;
        const rawR = hasInput && inCh > 1 ? input[1][n] : rawL;
        const dryL = Number.isFinite(rawL) ? rawL : 0;
        const dryR = Number.isFinite(rawR) ? rawR : 0;

        // Split the input with a complementary 2-pole low-pass / high-pass pair.
        let v3 = dryL - ic2L;
        let v1 = a1 * ic1L + a2 * v3;
        let v2 = ic2L + a2 * ic1L + a3 * v3;
        ic1L = 2 * v1 - ic1L;
        ic2L = 2 * v2 - ic2L;
        const lowL = v2;
        const highL = dryL - lowL;

        v3 = dryR - ic2R;
        v1 = a1 * ic1R + a2 * v3;
        v2 = ic2R + a2 * ic1R + a3 * v3;
        ic1R = 2 * v1 - ic1R;
        ic2R = 2 * v2 - ic2R;
        const lowR = v2;
        const highR = dryR - lowR;

        // Only the selected band enters the half-speed loop buffer.
        const selL = bandLow ? lowL : highL;
        const selR = bandLow ? lowR : highR;
        ringL[write] = selL;
        ringR[write] = selR;
        write++;
        if (write >= size) write = 0;

        // Two overlapping loop grains read the ring at 0.5 samples per output sample.
        const elapsed = phase * L;
        const posCur = write - 1 - L - 0.5 * elapsed;
        const posPrev = write - 1 - 1.5 * L - 0.5 * elapsed;
        const curL = readRing(ringL, posCur);
        const curR = readRing(ringR, posCur);
        const prevL = readRing(ringL, posPrev);
        const prevR = readRing(ringR, posPrev);

        const smooth = clampNum(p.smooth ? p.smooth.values[n] : smoothBlock, 0, 1);
        const mix = clampNum(p.mix ? p.mix.values[n] : at('mix'), 0, 1);
        const wNew = (1 - smooth) * phase + smooth * Math.sin(phase * PI * 0.5);
        const wPrev = (1 - smooth) * (1 - phase) + smooth * Math.cos(phase * PI * 0.5);

        const wetSelL = curL * wNew + prevL * wPrev;
        const wetSelR = curR * wNew + prevR * wPrev;
        const wetL = wetSelL + (bandLow ? highL : lowL);
        const wetR = wetSelR + (bandLow ? highR : lowR);

        let finalL = dryL * (1 - mix) + wetL * mix;
        let finalR = dryR * (1 - mix) + wetR * mix;
        if (!Number.isFinite(finalL)) finalL = 0;
        if (!Number.isFinite(finalR)) finalR = 0;
        // Soft guard so layered window fades never clip.
        finalL = Math.tanh(finalL * 1.02) / 1.02;
        finalR = Math.tanh(finalR * 1.02) / 1.02;

        outL[n] = finalL;
        if (outR) outR[n] = finalR;

        phase += 1 / L;
        if (phase >= 1) phase -= 1;
        else if (phase < 0) phase = 0;
      }

      this._L = L;
      this._write = write;
      this._phase = phase;
      this._ic1L = ic1L;
      this._ic2L = ic2L;
      this._ic1R = ic1R;
      this._ic2R = ic2R;

      this._meter.phase = phase;
      this._meter.windowSec = L / sr;
      this._meter.band = bandLow ? 0 : 1;
      this._meter.mix = clampNum(p.mix ? p.mix.values[endSample - 1] : at('mix'), 0, 1);

      this._blocks++;
      if (this._blocks >= 5) {
        this._blocks = 0;
        try {
          this.port.postMessage({
            __ppMeter: {
              phase: this._meter.phase,
              windowSec: this._meter.windowSec,
              band: this._meter.band,
              mix: this._meter.mix,
            },
          });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdTimeMeltProcessor) {
    ModuleScope.PocketProdTimeMeltProcessor = PocketProdTimeMeltProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdTimeMeltProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdTimeMeltProcessor;
};

