/**
 * tape-break - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getTapeBreakProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const TAU = 6.283185307179586;

  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

  // Brake curve: speed factor 1 at p=0 down to 0 at p=1.
  const brake = (p, slope) => {
    if (p <= 0) return 1;
    if (p >= 1) return 0;
    if (slope < 0.02) return 1 - p;
    const k = slope * 6;
    const inv = 1 / (1 - Math.exp(-k));
    return (Math.exp(-k * p) - Math.exp(-k)) * inv;
  };

  class PocketProdTapeBreakProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        trigger: new WamParameterInfo('trigger', { type: 'float', label: 'Stop / Break', defaultValue: 0, minValue: 0, maxValue: 1, units: '' }),
        stopTime: new WamParameterInfo('stopTime', { type: 'float', label: 'Stop Time', defaultValue: 800, minValue: 10, maxValue: 4000, exponent: 0.5, units: 'ms' }),
        startTime: new WamParameterInfo('startTime', { type: 'float', label: 'Spin-Up Time', defaultValue: 600, minValue: 10, maxValue: 4000, exponent: 0.5, units: 'ms' }),
        slope: new WamParameterInfo('slope', { type: 'float', label: 'Curve Slope', defaultValue: 0.55, minValue: 0, maxValue: 1, units: '' }),
        subDrop: new WamParameterInfo('subDrop', { type: 'float', label: 'Sub-Drop', defaultValue: 0.45, minValue: 0, maxValue: 1, units: '' }),
        lofi: new WamParameterInfo('lofi', { type: 'float', label: 'Lo-Fi Filter', defaultValue: 0.4, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      let size = 64;
      const need = Math.ceil(sr * 4.3) + 2048;
      while (size < need) size <<= 1;
      this._size = size;
      this._mask = size - 1;
      this._ringL = new Float32Array(size);
      this._ringR = new Float32Array(size);
      this._write = 0;
      this._readPos = 0;
      this._mode = 0; // 0 play, 1 stopping, 2 spinning up, 3 stopped
      this._speed = 1;
      this._phase = 0;
      this._rampStart = 1;
      this._dryMix = 1;
      this._env = 0;
      this._subPhase = 0;
      this._ic1L = 0;
      this._ic2L = 0;
      this._ic1R = 0;
      this._ic2R = 0;
      this._meter = { speed: 1, mode: 0, trigger: 0, progress: 0 };
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const sr = this._sr || worklet.sampleRate || 48000;
      const p = this._parameterInterpolators;
      const v = (id) => p[id].values[startSample];
      const triggerOn = v('trigger') >= 0.5;
      const stopTimeMs = clampNum(v('stopTime'), 10, 4000);
      const startTimeMs = clampNum(v('startTime'), 10, 4000);
      const slope = clampNum(v('slope'), 0, 1);
      const subDrop = clampNum(v('subDrop'), 0, 1);
      const lofi = clampNum(v('lofi'), 0, 1);

      const hasInput = Boolean(input && input.length > 0);
      const inChannels = hasInput ? input.length : 0;
      const outChannels = Math.min(2, output.length);

      // Block-level trigger state transitions.
      let mode = this._mode;
      let phase = this._phase;
      let rampStart = this._rampStart;
      let readPos = this._readPos;
      let dryMix = this._dryMix;
      let speed = this._speed;
      let env = this._env;
      let subPhase = this._subPhase;
      let ic1L = this._ic1L;
      let ic2L = this._ic2L;
      let ic1R = this._ic1R;
      let ic2R = this._ic2R;
      let write = this._write;

      if (triggerOn && (mode === 0 || mode === 2)) {
        mode = 1;
        phase = 0;
        rampStart = speed;
        readPos = write;
      } else if (!triggerOn && (mode === 1 || mode === 3)) {
        const fromStopped = mode === 3;
        mode = 2;
        phase = 0;
        rampStart = fromStopped ? 0 : speed;
        readPos = write;
      }

      const stopInc = 1 / Math.max(1, (stopTimeMs / 1000) * sr);
      const startInc = 1 / Math.max(1, (startTimeMs / 1000) * sr);
      const dryCoef = 1 - Math.exp(-1 / (0.006 * sr));
      const envAttack = 1 - Math.exp(-1 / (0.005 * sr));
      const envRelease = 1 - Math.exp(-1 / (0.18 * sr));

      // Lo-fi low-pass sweep coefficients for this block (2-pole TPT SVF, Q = 0.8).
      const fc = clampNum(Math.min(sr * 0.45, 18000 * Math.pow(Math.max(speed, 0.005), 0.4 + lofi * 3.0)), 90, sr * 0.45);
      const g = Math.tan((Math.PI * fc) / sr);
      const k = 1.25;
      const a1 = 1 / (1 + g * (g + k));
      const a2 = g * a1;
      const a3 = g * a2;

      const ringL = this._ringL;
      const ringR = this._ringR;
      const size = this._size;
      const mask = this._mask;
      const PI = Math.PI;

      for (let n = startSample; n < endSample; n++) {
        const rawL = hasInput ? input[0][n] : 0;
        const rawR = hasInput && inChannels > 1 ? input[1][n] : rawL;
        const dryL = Number.isFinite(rawL) ? rawL : 0;
        const dryR = Number.isFinite(rawR) ? rawR : 0;

        // Write the input into the ring buffer.
        const w = write;
        ringL[w] = dryL;
        ringR[w] = dryR;
        write = (w + 1) & mask;

        // Advance the ramp state for this sample.
        if (mode === 1) {
          phase += stopInc;
          if (phase >= 1) {
            phase = 1;
            speed = 0;
            mode = 3;
          } else {
            speed = rampStart * brake(phase, slope);
          }
        } else if (mode === 2) {
          phase += startInc;
          if (phase >= 1) {
            phase = 1;
            speed = 1;
            mode = 0;
          } else {
            speed = rampStart + (1 - rampStart) * (1 - brake(1 - phase, slope));
          }
        } else if (mode === 0) {
          speed = 1;
        } else {
          speed = 0;
        }

        const targetDry = mode === 0 ? 1 : 0;
        dryMix += (targetDry - dryMix) * dryCoef;
        if (dryMix > 0.999 && targetDry === 1) dryMix = 1;
        if (dryMix < 0.001 && targetDry === 0) dryMix = 0;

        // Wet ring-buffer varispeed path.
        let outL;
        let outR;
        if (mode === 0 && dryMix >= 0.999) {
          readPos = w;
          outL = dryL;
          outR = dryR;
        } else {
          const i0 = readPos | 0;
          const fr = readPos - i0;
          const i1 = (i0 + 1) & mask;
          const wetFade = speed <= 0.0005 ? 0 : Math.min(1, speed / 0.045);
          const wl = (ringL[i0] + (ringL[i1] - ringL[i0]) * fr) * wetFade;
          const wr = (ringR[i0] + (ringR[i1] - ringR[i0]) * fr) * wetFade;
          outL = dryL * dryMix + wl * (1 - dryMix);
          outR = dryR * dryMix + wr * (1 - dryMix);
          readPos += speed;
          if (readPos >= size) readPos -= size;
          if (!Number.isFinite(readPos)) readPos = w;
        }

        // Lo-fi low-pass sweep (transparent bypass while playing at full speed).
        if (mode === 0 && dryMix >= 0.999 && speed === 1) {
          ic1L = 0;
          ic2L = 0;
          ic1R = 0;
          ic2R = 0;
        } else {
          let v3 = outL - ic2L;
          let v1 = a1 * ic1L + a2 * v3;
          let v2 = ic2L + a2 * ic1L + a3 * v3;
          ic1L = 2 * v1 - ic1L;
          ic2L = 2 * v2 - ic2L;
          outL = v2;

          v3 = outR - ic2R;
          v1 = a1 * ic1R + a2 * v3;
          v2 = ic2R + a2 * ic1R + a3 * v3;
          ic1R = 2 * v1 - ic1R;
          ic2R = 2 * v2 - ic2R;
          outR = v2;
        }

        // Sub-drop sine oscillator that falls as the tape slows.
        const absIn = Math.max(Math.abs(dryL), Math.abs(dryR));
        env += (absIn > env ? envAttack : envRelease) * (absIn - env);
        subPhase += (28 + 46 * speed) / sr;
        if (subPhase >= 1) subPhase -= 1;
        const slow = 1 - speed;
        if (subDrop > 0.0001 && slow > 0.0005) {
          // Fade the sub-drop out as the tape reaches a full stop so STOPPED is silent.
          const subGain = subDrop * slow * Math.min(1, env * 1.8) * Math.min(1, speed * 12) * 0.75;
          if (subGain > 1e-6) {
            const sub = Math.sin(TAU * subPhase) * subGain;
            outL += sub;
            outR += sub;
          }
        }

        // Gentle output soft clip and guard against non-finite values.
        outL = Math.tanh(outL * 1.05) / 1.05;
        outR = Math.tanh(outR * 1.05) / 1.05;
        if (!Number.isFinite(outL)) outL = 0;
        if (!Number.isFinite(outR)) outR = 0;
        if (outChannels > 0) output[0][n] = outL;
        if (outChannels > 1) output[1][n] = outR;
      }

      this._write = write;
      this._readPos = readPos;
      this._mode = mode;
      this._speed = speed;
      this._phase = phase;
      this._rampStart = rampStart;
      this._dryMix = dryMix;
      this._env = env;
      this._subPhase = subPhase;
      this._ic1L = ic1L;
      this._ic2L = ic2L;
      this._ic1R = ic1R;
      this._ic2R = ic2R;

      this._meter.speed = speed;
      this._meter.mode = mode;
      this._meter.trigger = triggerOn ? 1 : 0;
      this._meter.progress = phase;

      this._blocks++;
      if (this._blocks >= 4) {
        this._blocks = 0;
        try {
          this.port.postMessage({
            __ppMeter: {
              speed: this._meter.speed,
              mode: this._meter.mode,
              trigger: this._meter.trigger,
              progress: this._meter.progress,
            },
          });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdTapeBreakProcessor) {
    ModuleScope.PocketProdTapeBreakProcessor = PocketProdTapeBreakProcessor;
    try {
      worklet.registerProcessor(moduleId, PocketProdTapeBreakProcessor);
    } catch (error) {
      console.warn(error);
    }
  }
  return PocketProdTapeBreakProcessor;
};

