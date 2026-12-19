/**
 * air-sheen - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getAirSheenProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const PI = Math.PI;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const softLimit = (x) => {
    if (x > 1) return 1 + Math.tanh(x - 1) * 0.15;
    if (x < -1) return -1 - Math.tanh(-x - 1) * 0.15;
    return x;
  };

  class PocketProdAirSheenProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        midAir: new WamParameterInfo('midAir', { type: 'float', label: 'Mid Air', defaultValue: 0.45, minValue: 0, maxValue: 1, units: '' }),
        highAir: new WamParameterInfo('highAir', { type: 'float', label: 'High Air', defaultValue: 0.35, minValue: 0, maxValue: 1, units: '' }),
        trim: new WamParameterInfo('trim', { type: 'float', label: 'Trim', defaultValue: 0, minValue: -12, maxValue: 12, units: 'dB' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      this._sr = sr;
      const mk = (hz, q) => {
        const g = Math.tan((PI * hz) / sr);
        const k = 1 / q;
        const a1 = 1 / (1 + g * (g + k));
        const a2 = g * a1;
        return { a1, a2, a3: g * a2, k };
      };
      const q = 0.7071;
      this._fHpMid = mk(1800, q);
      this._fLpMid = mk(6500, q);
      this._fHpHigh = mk(6500, q);
      this._hpL1 = 0; this._hpL2 = 0; this._lpL1 = 0; this._lpL2 = 0; this._hhL1 = 0; this._hhL2 = 0;
      this._hpR1 = 0; this._hpR2 = 0; this._lpR1 = 0; this._lpR2 = 0; this._hhR1 = 0; this._hhR2 = 0;
      this._prevMidL = 0; this._prevMidR = 0;
      this._prevHighL = 0; this._prevHighR = 0;
      this._meter = { mid: 0, high: 0 };
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const midAir = clampNum(at('midAir'), 0, 1);
      const highAir = clampNum(at('highAir'), 0, 1);
      const trimDb = clampNum(at('trim'), -12, 12);
      const trimGain = Math.pow(10, trimDb / 20);
      const midDrive = 2 + midAir * 9;
      const highDrive = 2 + highAir * 9;
      const midGain = midAir * 0.58;
      const highGain = highAir * 0.58;
      const hasInput = Boolean(input && input.length > 0);
      const inCh = hasInput ? input.length : 0;
      const dryLeft = hasInput ? input[0] : null;
      const dryRight = hasInput && inCh > 1 ? input[1] : dryLeft;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      const cHp = this._fHpMid, cLp = this._fLpMid, cHh = this._fHpHigh;
      let hpL1 = this._hpL1, hpL2 = this._hpL2, lpL1 = this._lpL1, lpL2 = this._lpL2, hhL1 = this._hhL1, hhL2 = this._hhL2;
      let hpR1 = this._hpR1, hpR2 = this._hpR2, lpR1 = this._lpR1, lpR2 = this._lpR2, hhR1 = this._hhR1, hhR2 = this._hhR2;
      let prevMidL = this._prevMidL, prevMidR = this._prevMidR;
      let prevHighL = this._prevHighL, prevHighR = this._prevHighR;
      let midPeak = 0;
      let highPeak = 0;
      const sh = (x) => Math.tanh(x * 1.05);

      for (let n = startSample; n < endSample; n++) {
        const rawL = dryLeft ? dryLeft[n] : 0;
        const rawR = dryRight ? dryRight[n] : rawL;
        const dryL = Number.isFinite(rawL) ? rawL : 0;
        const dryR = Number.isFinite(rawR) ? rawR : 0;

        // Mid band L: highpass 1.8 kHz -> lowpass 6.5 kHz.
        let v3 = dryL - hpL2;
        let v1 = cHp.a1 * hpL1 + cHp.a2 * v3;
        let v2 = hpL2 + cHp.a2 * hpL1 + cHp.a3 * v3;
        hpL1 = 2 * v1 - hpL1; hpL2 = 2 * v2 - hpL2;
        let hpL = dryL - cHp.k * v1 - v2;
        v3 = hpL - lpL2;
        v1 = cLp.a1 * lpL1 + cLp.a2 * v3;
        v2 = lpL2 + cLp.a2 * lpL1 + cLp.a3 * v3;
        lpL1 = 2 * v1 - lpL1; lpL2 = 2 * v2 - lpL2;
        const midL = v2;
        // High band L: highpass 6.5 kHz.
        v3 = dryL - hhL2;
        v1 = cHh.a1 * hhL1 + cHh.a2 * v3;
        v2 = hhL2 + cHh.a2 * hhL1 + cHh.a3 * v3;
        hhL1 = 2 * v1 - hhL1; hhL2 = 2 * v2 - hhL2;
        const highL = dryL - cHh.k * v1 - v2;

        v3 = dryR - hpR2;
        v1 = cHp.a1 * hpR1 + cHp.a2 * v3;
        v2 = hpR2 + cHp.a2 * hpR1 + cHp.a3 * v3;
        hpR1 = 2 * v1 - hpR1; hpR2 = 2 * v2 - hpR2;
        let hpR = dryR - cHp.k * v1 - v2;
        v3 = hpR - lpR2;
        v1 = cLp.a1 * lpR1 + cLp.a2 * v3;
        v2 = lpR2 + cLp.a2 * lpR1 + cLp.a3 * v3;
        lpR1 = 2 * v1 - lpR1; lpR2 = 2 * v2 - lpR2;
        const midR = v2;
        v3 = dryR - hhR2;
        v1 = cHh.a1 * hhR1 + cHh.a2 * v3;
        v2 = hhR2 + cHh.a2 * hhR1 + cHh.a3 * v3;
        hhR1 = 2 * v1 - hhR1; hhR2 = 2 * v2 - hhR2;
        const highR = dryR - cHh.k * v1 - v2;

        midPeak = Math.max(midPeak, Math.abs(midL), Math.abs(midR));
        highPeak = Math.max(highPeak, Math.abs(highL), Math.abs(highR));

        // 2x oversampled harmonic generation for each air band.
        const dMidL = midL * midDrive;
        const dMidR = midR * midDrive;
        const mMidL = sh(0.5 * (prevMidL + dMidL));
        const cMidL = sh(dMidL);
        const mMidR = sh(0.5 * (prevMidR + dMidR));
        const cMidR = sh(dMidR);
        prevMidL = dMidL; prevMidR = dMidR;
        const dHighL = highL * highDrive;
        const dHighR = highR * highDrive;
        const mHighL = sh(0.5 * (prevHighL + dHighL));
        const cHighL = sh(dHighL);
        const mHighR = sh(0.5 * (prevHighR + dHighR));
        const cHighR = sh(dHighR);
        prevHighL = dHighL; prevHighR = dHighR;

        const yL = softLimit((dryL + 0.5 * (mMidL + cMidL) * midGain + 0.5 * (mHighL + cHighL) * highGain) * trimGain);
        const yR = softLimit((dryR + 0.5 * (mMidR + cMidR) * midGain + 0.5 * (mHighR + cHighR) * highGain) * trimGain);
        outL[n] = Number.isFinite(yL) ? yL : 0;
        if (outR) outR[n] = Number.isFinite(yR) ? yR : 0;
      }

      this._hpL1 = hpL1; this._hpL2 = hpL2; this._lpL1 = lpL1; this._lpL2 = lpL2; this._hhL1 = hhL1; this._hhL2 = hhL2;
      this._hpR1 = hpR1; this._hpR2 = hpR2; this._lpR1 = lpR1; this._lpR2 = lpR2; this._hhR1 = hhR1; this._hhR2 = hhR2;
      this._prevMidL = prevMidL; this._prevMidR = prevMidR; this._prevHighL = prevHighL; this._prevHighR = prevHighR;
      this._meter.mid = this._meter.mid * 0.74 + Math.min(1, midPeak * 2.5) * 0.26;
      this._meter.high = this._meter.high * 0.74 + Math.min(1, highPeak * 3.0) * 0.26;
      this._blocks++;
      if (this._blocks >= 5) {
        this._blocks = 0;
        try {
          this.port.postMessage({ __ppMeter: { mid: this._meter.mid, high: this._meter.high } });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdAirSheenProcessor) {
    ModuleScope.PocketProdAirSheenProcessor = PocketProdAirSheenProcessor;
    worklet.registerProcessor(moduleId, PocketProdAirSheenProcessor);
  }
  return PocketProdAirSheenProcessor;
};

