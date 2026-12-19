/**
 * echotape-boy - AudioWorklet DSP processor (WAM 2.0).
 * Serialized into the AudioWorklet scope by ./index.js via addFunctionModule().
 * Keep this function self-contained: it runs on the audio rendering thread.
 */
export const getEchoTapeBoyProcessor = (moduleId) => {
  const worklet = globalThis;
  const ModuleScope = worklet.webAudioModules.getModuleScope(moduleId);
  const { WamProcessor, WamParameterInfo } = ModuleScope;
  const PI = Math.PI;
  const TWO_PI = Math.PI * 2;
  const clampNum = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const DIV_BEATS = [0.25, 0.5, 1 / 3, 1, 1.5, 2, 4];
  const readDelay = (buf, w, delay, size) => {
    let pos = w - delay;
    while (pos < 0) pos += size;
    while (pos >= size) pos -= size;
    const i0 = Math.floor(pos);
    const frac = pos - i0;
    const i1 = i0 + 1 >= size ? 0 : i0 + 1;
    return buf[i0] + (buf[i1] - buf[i0]) * frac;
  };

  class PocketProdEchoTapeBoyProcessor extends WamProcessor {
    constructor(options) {
      super(options);
      this._blocks = 0;
    }

    _generateWamParameterInfo() {
      return {
        bpm: new WamParameterInfo('bpm', { type: 'float', label: 'BPM', defaultValue: 120, minValue: 40, maxValue: 240, units: 'BPM' }),
        division: new WamParameterInfo('division', { type: 'choice', label: 'Division', defaultValue: 3, minValue: 0, maxValue: 6, choices: ['1/16', '1/8', '1/8T', '1/4', '1/4 D', '1/2', '1/1'] }),
        feedback: new WamParameterInfo('feedback', { type: 'float', label: 'Feedback', defaultValue: 0.42, minValue: 0, maxValue: 0.92, units: '' }),
        saturation: new WamParameterInfo('saturation', { type: 'float', label: 'Tape Sat', defaultValue: 0.3, minValue: 0, maxValue: 1, units: '' }),
        wow: new WamParameterInfo('wow', { type: 'float', label: 'Wow', defaultValue: 0.2, minValue: 0, maxValue: 1, units: '' }),
        flutter: new WamParameterInfo('flutter', { type: 'float', label: 'Flutter', defaultValue: 0.15, minValue: 0, maxValue: 1, units: '' }),
        lofi: new WamParameterInfo('lofi', { type: 'choice', label: 'Lo-Fi Filter', defaultValue: 0, minValue: 0, maxValue: 1, choices: ['Hi-Fi', 'Lo-Fi'] }),
        pingpong: new WamParameterInfo('pingpong', { type: 'choice', label: 'Routing', defaultValue: 1, minValue: 0, maxValue: 1, choices: ['Stereo', 'Ping-Pong'] }),
        mix: new WamParameterInfo('mix', { type: 'float', label: 'Mix', defaultValue: 0.35, minValue: 0, maxValue: 1, units: '' }),
      };
    }

    _initialize() {
      super._initialize();
      const sr = worklet.sampleRate || 48000;
      const size = Math.ceil(6.2 * sr) + 16;
      this._size = size;
      this._bufL = new Float32Array(size);
      this._bufR = new Float32Array(size);
      this._writePos = 0;
      this._delaySm = 0;
      this._delayInit = false;
      this._wowPhase = 0;
      this._flutterPhase = 0;
      this._tapeLpL = 0;
      this._tapeLpR = 0;
      this._lofiHpInL = 0; this._lofiHpOutL = 0;
      this._lofiHpInR = 0; this._lofiHpOutR = 0;
      this._lofiLpL = 0; this._lofiLpR = 0;
      this._holdL = 0; this._holdR = 0;
      this._holdCntL = 0; this._holdCntR = 0;
      this._meterLevel = 0;
      this._blocks = 0;
    }

    _process(startSample, endSample, inputs, outputs) {
      const input = inputs[0];
      const output = outputs[0];
      if (!output || output.length === 0) return;
      const p = this._parameterInterpolators;
      const at = (id) => p[id].values[startSample];
      const sr = worklet.sampleRate || 48000;
      const bpm = clampNum(at('bpm'), 40, 240);
      const divIdx = Math.max(0, Math.min(6, Math.round(at('division'))));
      const feedback = clampNum(at('feedback'), 0, 0.92);
      const saturation = clampNum(at('saturation'), 0, 1);
      const wow = clampNum(at('wow'), 0, 1);
      const flutter = clampNum(at('flutter'), 0, 1);
      const lofi = Math.round(at('lofi')) >= 1;
      const pingpong = Math.round(at('pingpong')) >= 1;
      const mix = clampNum(at('mix'), 0, 1);
      const targetDelay = clampNum((60 / bpm) * (DIV_BEATS[divIdx] || 1), 0.008, 6.0) * sr;
      if (!this._delayInit) {
        this._delaySm = targetDelay;
        this._delayInit = true;
      }
      const smoothC = 1 - Math.exp(-1 / (0.04 * sr));
      const wowDepth = wow * 0.0045 * sr;
      const flutterDepth = flutter * 0.0007 * sr;
      const wowRate = 0.55;
      const flutterRate = 7.2;
      const satDrive = 1 + saturation * 6;
      const satNorm = 1 / Math.tanh(satDrive);
      const tapeC = 1 - Math.exp((-TWO_PI * (saturation > 0.01 ? 6500 : 17000)) / sr);
      const lofiHpC = Math.exp((-TWO_PI * 280) / sr);
      const lofiLpC = 1 - Math.exp((-TWO_PI * 3200) / sr);

      const hasInput = Boolean(input && input.length > 0);
      const inL = hasInput ? input[0] : null;
      const inR = hasInput && input.length > 1 ? input[1] : inL;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      const bufL = this._bufL, bufR = this._bufR, size = this._size;
      let writePos = this._writePos;
      let delaySm = this._delaySm;
      let wowPhase = this._wowPhase;
      let flutterPhase = this._flutterPhase;
      let tapeLpL = this._tapeLpL, tapeLpR = this._tapeLpR;
      let lofiHpInL = this._lofiHpInL, lofiHpOutL = this._lofiHpOutL;
      let lofiHpInR = this._lofiHpInR, lofiHpOutR = this._lofiHpOutR;
      let lofiLpL = this._lofiLpL, lofiLpR = this._lofiLpR;
      let holdL = this._holdL, holdR = this._holdR;
      let holdCntL = this._holdCntL, holdCntR = this._holdCntR;
      let maxLevel = 0;

      const processFb = (x) => {
        // Tape saturation blended by amount: clean bypass at 0, soft tape compression above.
        const s = Math.tanh(x * satDrive) * satNorm;
        return x * (1 - saturation) + s * saturation * 0.85;
      };

      for (let n = startSample; n < endSample; n++) {
        const rawL = inL ? inL[n] : 0;
        const rawR = inR ? inR[n] : rawL;
        const l = Number.isFinite(rawL) ? rawL : 0;
        const r = Number.isFinite(rawR) ? rawR : 0;
        delaySm += (targetDelay - delaySm) * smoothC;
        wowPhase += wowRate / sr; if (wowPhase >= 1) wowPhase -= 1;
        flutterPhase += flutterRate / sr; if (flutterPhase >= 1) flutterPhase -= 1;
        const modW = Math.sin(TWO_PI * wowPhase) * wowDepth;
        const modF = Math.sin(TWO_PI * flutterPhase) * flutterDepth;
        const modL = modW + modF;
        const modR = Math.sin(TWO_PI * wowPhase + 0.8) * wowDepth * 0.85 + Math.sin(TWO_PI * flutterPhase + 0.9) * flutterDepth * 0.9;
        const wetL = readDelay(bufL, writePos, delaySm - modL, size);
        const wetR = readDelay(bufR, writePos, delaySm - modR, size);

        // Tape feedback path: saturation, head bump low-pass, optional Lo-Fi band + sample hold.
        let fbL = processFb(wetL);
        let fbR = processFb(wetR);
        tapeLpL += tapeC * (fbL - tapeLpL);
        tapeLpR += tapeC * (fbR - tapeLpR);
        fbL = tapeLpL;
        fbR = tapeLpR;
        if (lofi) {
          const hpL = lofiHpC * (lofiHpOutL + fbL - lofiHpInL);
          lofiHpInL = fbL; lofiHpOutL = hpL;
          lofiLpL += lofiLpC * (hpL - lofiLpL);
          const hpR = lofiHpC * (lofiHpOutR + fbR - lofiHpInR);
          lofiHpInR = fbR; lofiHpOutR = hpR;
          lofiLpR += lofiLpC * (hpR - lofiLpR);
          holdCntL++;
          if (holdCntL >= 4) { holdCntL = 0; holdL = Math.round(lofiLpL * 48) / 48; }
          holdCntR++;
          if (holdCntR >= 4) { holdCntR = 0; holdR = Math.round(lofiLpR * 48) / 48; }
          fbL = holdL;
          fbR = holdR;
        }

        let writeL, writeR;
        if (pingpong) {
          writeL = (l + r) * 0.5 + feedback * fbR;
          writeR = feedback * fbL;
        } else {
          writeL = l + feedback * fbL;
          writeR = r + feedback * fbR;
        }
        bufL[writePos] = writeL;
        bufR[writePos] = writeR;
        writePos = writePos + 1 >= size ? 0 : writePos + 1;

        let yl = l * (1 - mix) + wetL * mix;
        let yr = r * (1 - mix) + wetR * mix;
        if (yl > 1.4) yl = 1.4 + Math.tanh(yl - 1.4) * 0.1;
        else if (yl < -1.4) yl = -1.4 - Math.tanh(-yl - 1.4) * 0.1;
        if (yr > 1.4) yr = 1.4 + Math.tanh(yr - 1.4) * 0.1;
        else if (yr < -1.4) yr = -1.4 - Math.tanh(-yr - 1.4) * 0.1;
        outL[n] = Number.isFinite(yl) ? yl : 0;
        if (outR) outR[n] = Number.isFinite(yr) ? yr : 0;
        const lv = Math.max(Math.abs(yl), Math.abs(yr));
        if (lv > maxLevel) maxLevel = lv;
      }

      this._writePos = writePos;
      this._delaySm = delaySm;
      this._wowPhase = wowPhase;
      this._flutterPhase = flutterPhase;
      this._tapeLpL = tapeLpL; this._tapeLpR = tapeLpR;
      this._lofiHpInL = lofiHpInL; this._lofiHpOutL = lofiHpOutL;
      this._lofiHpInR = lofiHpInR; this._lofiHpOutR = lofiHpOutR;
      this._lofiLpL = lofiLpL; this._lofiLpR = lofiLpR;
      this._holdL = holdL; this._holdR = holdR;
      this._holdCntL = holdCntL; this._holdCntR = holdCntR;
      this._meterLevel = this._meterLevel * 0.76 + Math.min(1, maxLevel) * 0.24;
      this._blocks++;
      if (this._blocks >= 5) {
        this._blocks = 0;
        try {
          this.port.postMessage({ __ppMeter: { level: this._meterLevel, delayMs: (delaySm / sr) * 1000 } });
        } catch {
          // Port is closed.
        }
      }
    }
  }

  if (!ModuleScope.PocketProdEchoTapeBoyProcessor) {
    ModuleScope.PocketProdEchoTapeBoyProcessor = PocketProdEchoTapeBoyProcessor;
    worklet.registerProcessor(moduleId, PocketProdEchoTapeBoyProcessor);
  }
  return PocketProdEchoTapeBoyProcessor;
};

