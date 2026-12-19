// plugins-src/water-2a-gui.js
var ACCENT = "#e08a1e";
var ENGRAVE = "#2b2b28";
var ENGRAVE_SOFT = "#4a463d";
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("Water 2A GUI could not read parameters", err);
  }
  const infos = /* @__PURE__ */ new Map();
  for (const info of Object.values(infoMap)) {
    if (!info || typeof info !== "object") continue;
    const id = typeof info.id === "string" && info.id ? info.id : "";
    if (id) infos.set(id, { ...info, id });
  }
  const initial = (id) => {
    const v = values[id]?.value;
    return Number.isFinite(v) ? v : infos.get(id)?.defaultValue ?? 0;
  };
  const send = (id, value) => {
    if (!infos.get(id)) return;
    Promise.resolve(node.setParameterValues({ [id]: { id, value, normalized: false } })).catch(() => void 0);
  };
  const clampN = (x, lo, hi) => x < lo ? lo : x > hi ? hi : x;
  const root = document.createElement("div");
  root.className = "pp-water-2a-gui";
  root.style.cssText = [
    "position:relative",
    "display:flex",
    "flex-direction:column",
    "gap:10px",
    "width:100%",
    "min-width:0",
    "padding:12px 13px 13px",
    "border-radius:12px",
    "border:1px solid rgba(40,38,32,0.55)",
    "background:repeating-linear-gradient(90deg, rgba(255,255,255,0.22) 0 1px, rgba(0,0,0,0.045) 1px 2px, rgba(255,255,255,0.08) 2px 3px), repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0 1px, rgba(0,0,0,0.025) 1px 3px), linear-gradient(180deg, #ece9e0 0%, #d2cec3 28%, #b9b5a8 55%, #9d998c 82%, #8e8b80 100%)",
    "box-shadow:inset 0 1px 0 rgba(255,255,255,0.85), inset 0 -2px 4px rgba(0,0,0,0.28), 0 8px 18px rgba(0,0,0,0.35)",
    "color:#2b2b28",
    'font-family:"Space Grotesk","Segoe UI",system-ui,sans-serif',
    "box-sizing:border-box"
  ].join(";");
  const addScrew = (top, left, right) => {
    const screw = document.createElement("span");
    screw.style.cssText = [
      "position:absolute",
      `top:${top}`,
      left !== void 0 ? `left:${left}` : `right:${right}`,
      "width:8px",
      "height:8px",
      "border-radius:50%",
      "background:radial-gradient(circle at 35% 30%, #f7f4ec, #9c988c 55%, #5d5a51)",
      "box-shadow:inset 0 1px 1px rgba(255,255,255,0.7), 0 1px 1px rgba(0,0,0,0.45)",
      "pointer-events:none"
    ].join(";");
    const slot = document.createElement("span");
    slot.style.cssText = "position:absolute;left:1px;right:1px;top:3.3px;height:1.2px;background:rgba(40,38,32,0.65);transform:rotate(-28deg);";
    screw.appendChild(slot);
    root.appendChild(screw);
  };
  addScrew("6px", "6px");
  addScrew("6px", void 0, "6px");
  addScrew(void 0, "6px");
  root.lastChild.style.bottom = "6px";
  addScrew(void 0, void 0, "6px");
  root.lastChild.style.bottom = "6px";
  const header = document.createElement("div");
  header.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:1px;padding:0 12px;";
  const brand = document.createElement("span");
  brand.textContent = "POCKETPROD  \xB7  PROFESSIONAL AUDIO";
  brand.style.cssText = `font-size:7.5px;font-weight:700;letter-spacing:0.24em;color:${ENGRAVE_SOFT};`;
  const title = document.createElement("span");
  title.textContent = "WATER 2A";
  title.style.cssText = `font-family:Georgia,"Times New Roman",serif;font-size:27px;font-weight:700;letter-spacing:0.1em;line-height:1.05;color:${ENGRAVE};text-shadow:0 1px 0 rgba(255,255,255,0.7), 0 -1px 0 rgba(0,0,0,0.22);`;
  const subtitle = document.createElement("span");
  subtitle.textContent = "OPTICAL TUBE LEVELING AMPLIFIER";
  subtitle.style.cssText = `font-size:8px;font-weight:700;letter-spacing:0.2em;color:${ENGRAVE_SOFT};`;
  header.append(brand, title, subtitle);
  root.appendChild(header);
  const divider = document.createElement("div");
  divider.style.cssText = "height:1px;margin:0 6px;background:linear-gradient(90deg, rgba(0,0,0,0), rgba(0,0,0,0.35) 18%, rgba(255,255,255,0.65) 50%, rgba(0,0,0,0.35) 82%, rgba(0,0,0,0));";
  root.appendChild(divider);
  const meterBezel = document.createElement("div");
  meterBezel.style.cssText = [
    "padding:9px",
    "border-radius:12px",
    "background:linear-gradient(180deg, #35302a, #1d1915 55%, #120f0c)",
    "box-shadow:inset 0 1px 0 rgba(255,255,255,0.16), inset 0 -1px 2px rgba(0,0,0,0.7), 0 3px 8px rgba(0,0,0,0.4)",
    "box-sizing:border-box"
  ].join(";");
  const canvas = document.createElement("canvas");
  const VU_W = 520;
  const VU_H = 210;
  canvas.width = VU_W * 2;
  canvas.height = VU_H * 2;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:7px;border:1px solid rgba(0,0,0,0.8);";
  canvas.setAttribute("aria-label", "Analog VU meter");
  meterBezel.appendChild(canvas);
  root.appendChild(meterBezel);
  const meterRow = document.createElement("div");
  meterRow.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:5px 8px;padding:0 2px;";
  const meterHint = document.createElement("span");
  meterHint.textContent = "VU METER";
  meterHint.style.cssText = `font-size:8px;font-weight:700;letter-spacing:0.18em;color:${ENGRAVE_SOFT};`;
  const meterToggle = document.createElement("div");
  meterToggle.style.cssText = "display:flex;gap:4px;";
  let localMeterMode = initial("meterMode") >= 0.5 ? 1 : 0;
  const meterButtons = ["GR", "OUTPUT"].map((label, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.setAttribute("aria-label", index === 0 ? "Show gain reduction on the VU meter" : "Show output level on the VU meter");
    btn.style.cssText = [
      "min-height:26px",
      "min-width:58px",
      "padding:0 10px",
      "border-radius:6px",
      "border:1px solid rgba(40,36,30,0.55)",
      "background:linear-gradient(180deg, #4a453d, #2a2621)",
      "color:#e6e1d5",
      "font-family:inherit",
      "font-size:8.5px",
      "font-weight:700",
      "letter-spacing:0.12em",
      "cursor:pointer",
      "touch-action:manipulation",
      "box-shadow:inset 0 1px 0 rgba(255,255,255,0.15), 0 1px 2px rgba(0,0,0,0.35)"
    ].join(";");
    btn.addEventListener("click", () => {
      if (localMeterMode === index) return;
      localMeterMode = index;
      paintButtons();
      send("meterMode", index);
    });
    meterToggle.appendChild(btn);
    return btn;
  });
  const paintButtons = () => {
    meterButtons.forEach((btn, index) => {
      const on = index === localMeterMode;
      btn.style.background = on ? "linear-gradient(180deg, #ffd27a, #e08a1e 60%, #b56a10)" : "linear-gradient(180deg, #4a453d, #2a2621)";
      btn.style.color = on ? "#221403" : "#e6e1d5";
      btn.style.borderColor = on ? "rgba(90,50,5,0.8)" : "rgba(40,36,30,0.55)";
      btn.style.boxShadow = on ? "inset 0 1px 0 rgba(255,255,255,0.5), 0 0 10px rgba(255,170,60,0.45)" : "inset 0 1px 0 rgba(255,255,255,0.15), 0 1px 2px rgba(0,0,0,0.35)";
      btn.setAttribute("aria-pressed", String(on));
    });
  };
  meterRow.append(meterHint, meterToggle);
  root.appendChild(meterRow);
  let localMode = initial("mode") >= 0.5 ? 1 : 0;
  const knobRows = /* @__PURE__ */ new Map();
  const createKnob = (id, label, size, fmt) => {
    const info = infos.get(id) || { id, minValue: 0, maxValue: 1, defaultValue: 0, discreteStep: 0 };
    const min = Number.isFinite(info.minValue) ? info.minValue : 0;
    const max = Number.isFinite(info.maxValue) ? info.maxValue : 1;
    const def = Number.isFinite(info.defaultValue) ? info.defaultValue : min;
    const step = Number.isFinite(info.discreteStep) && info.discreteStep > 0 ? info.discreteStep : 0;
    const span = max - min || 1;
    const wrap = document.createElement("div");
    wrap.className = "pp-water-knob";
    wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:1px;min-width:0;";
    const cvs = document.createElement("canvas");
    const DPR = 2;
    cvs.width = size * DPR;
    cvs.height = size * DPR;
    cvs.style.cssText = `display:block;width:${size}px;height:${size}px;cursor:ns-resize;touch-action:none;outline:none;filter:drop-shadow(0 3px 4px rgba(0,0,0,0.35));`;
    cvs.tabIndex = 0;
    cvs.setAttribute("role", "slider");
    cvs.setAttribute("aria-label", label);
    const labelEl = document.createElement("span");
    labelEl.className = "pp-water-knob-label";
    labelEl.textContent = label.toUpperCase();
    labelEl.style.cssText = `margin-top:1px;max-width:100%;overflow:hidden;text-overflow:ellipsis;font-size:8.5px;font-weight:700;letter-spacing:0.13em;color:${ENGRAVE};text-shadow:0 1px 0 rgba(255,255,255,0.6);white-space:nowrap;`;
    const valueEl = document.createElement("span");
    valueEl.className = "pp-water-knob-value";
    valueEl.style.cssText = 'min-width:0;max-width:100%;white-space:nowrap;padding:1px 5px;border-radius:4px;background:rgba(25,22,18,0.82);color:#ffcf7d;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:9.5px;font-weight:700;text-align:center;box-shadow:inset 0 1px 2px rgba(0,0,0,0.6);';
    wrap.append(cvs, labelEl, valueEl);
    const ctx2 = cvs.getContext("2d");
    const quant = (raw) => {
      let v = clampN(raw, min, max);
      if (step > 0) v = min + Math.round((v - min) / step) * step;
      return clampN(v, min, max);
    };
    let value = quant(initial(id));
    const valueText = (v) => fmt ? fmt(v) : v.toFixed(1);
    const paint = () => {
      valueEl.textContent = valueText(value);
      cvs.setAttribute("aria-valuemin", String(min));
      cvs.setAttribute("aria-valuemax", String(max));
      cvs.setAttribute("aria-valuenow", String(value));
      cvs.setAttribute("aria-valuetext", valueText(value));
      if (!ctx2) return;
      const norm = clampN((value - min) / span, 0, 1);
      const cx = size / 2;
      const cy = size / 2;
      const R = size * 0.335;
      const startDeg = -135;
      const sweep = 270;
      const startRad = (startDeg - 90) * Math.PI / 180;
      const endRad = (startDeg + sweep - 90) * Math.PI / 180;
      const valRad = (startDeg + sweep * norm - 90) * Math.PI / 180;
      ctx2.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx2.clearRect(0, 0, size, size);
      for (let i = 0; i <= 20; i++) {
        const deg = startDeg + sweep * i / 20;
        const rad = deg * Math.PI / 180;
        const major = i % 5 === 0;
        const r0 = R + 3.5;
        const r1 = R + (major ? 8.5 : 5.5);
        ctx2.beginPath();
        ctx2.moveTo(cx + Math.sin(rad) * r0, cy - Math.cos(rad) * r0);
        ctx2.lineTo(cx + Math.sin(rad) * r1, cy - Math.cos(rad) * r1);
        ctx2.strokeStyle = major ? "rgba(43,43,40,0.78)" : "rgba(43,43,40,0.42)";
        ctx2.lineWidth = major ? 1.6 : 1;
        ctx2.lineCap = "round";
        ctx2.stroke();
      }
      ctx2.beginPath();
      ctx2.arc(cx, cy, R + 10, startRad, endRad);
      ctx2.strokeStyle = "rgba(43,43,40,0.32)";
      ctx2.lineWidth = 2.4;
      ctx2.lineCap = "round";
      ctx2.stroke();
      if (norm > 2e-3) {
        ctx2.beginPath();
        ctx2.arc(cx, cy, R + 10, startRad, valRad);
        ctx2.strokeStyle = "#b5680c";
        ctx2.lineWidth = 2.6;
        ctx2.lineCap = "round";
        ctx2.stroke();
      }
      ctx2.save();
      ctx2.shadowColor = "rgba(0,0,0,0.45)";
      ctx2.shadowBlur = 5;
      ctx2.shadowOffsetY = 2;
      const body = ctx2.createRadialGradient(cx - R * 0.38, cy - R * 0.42, R * 0.08, cx, cy, R * 1.05);
      body.addColorStop(0, "#fdfbf5");
      body.addColorStop(0.32, "#e1ddd2");
      body.addColorStop(0.68, "#b0aba0");
      body.addColorStop(0.92, "#7c786f");
      body.addColorStop(1, "#615e56");
      ctx2.beginPath();
      ctx2.arc(cx, cy, R, 0, Math.PI * 2);
      ctx2.fillStyle = body;
      ctx2.fill();
      ctx2.restore();
      ctx2.save();
      ctx2.beginPath();
      ctx2.arc(cx, cy, R, 0, Math.PI * 2);
      ctx2.clip();
      ctx2.strokeStyle = "rgba(40,38,34,0.28)";
      ctx2.lineWidth = 1;
      for (let i = 0; i < 44; i++) {
        const a = i / 44 * Math.PI * 2;
        ctx2.beginPath();
        ctx2.moveTo(cx + Math.cos(a) * (R - 5), cy + Math.sin(a) * (R - 5));
        ctx2.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        ctx2.stroke();
      }
      ctx2.restore();
      ctx2.beginPath();
      ctx2.arc(cx, cy, R, 0, Math.PI * 2);
      ctx2.strokeStyle = "rgba(38,35,30,0.72)";
      ctx2.lineWidth = 1.4;
      ctx2.stroke();
      ctx2.beginPath();
      ctx2.arc(cx, cy, R * 0.78, 0, Math.PI * 2);
      ctx2.strokeStyle = "rgba(255,255,255,0.35)";
      ctx2.lineWidth = 1;
      ctx2.stroke();
      const pRad = (startDeg + sweep * norm) * (Math.PI / 180);
      const px0 = cx + Math.sin(pRad) * R * 0.16;
      const py0 = cy - Math.cos(pRad) * R * 0.16;
      const px1 = cx + Math.sin(pRad) * R * 0.84;
      const py1 = cy - Math.cos(pRad) * R * 0.84;
      ctx2.beginPath();
      ctx2.moveTo(px0, py0);
      ctx2.lineTo(px1, py1);
      ctx2.strokeStyle = "#221f1a";
      ctx2.lineWidth = Math.max(3, size * 0.05);
      ctx2.lineCap = "round";
      ctx2.stroke();
      ctx2.beginPath();
      ctx2.arc(px1, py1, Math.max(2, size * 0.032), 0, Math.PI * 2);
      ctx2.fillStyle = ACCENT;
      ctx2.fill();
    };
    const setValue = (next, write) => {
      const q = quant(next);
      if (!write && Math.abs(q - value) < 1e-9) return;
      value = q;
      paint();
      if (write) send(id, value);
    };
    let drag = null;
    cvs.addEventListener("pointerdown", (event) => {
      if (event.button !== void 0 && event.button !== 0) return;
      drag = { id: event.pointerId, y: event.clientY, norm: (value - min) / span };
      try {
        cvs.setPointerCapture(event.pointerId);
      } catch {
      }
      cvs.style.cursor = "grabbing";
      cvs.focus({ preventScroll: true });
      event.preventDefault();
    });
    cvs.addEventListener("pointermove", (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      const nextNorm = clampN(drag.norm - (event.clientY - drag.y) / 150, 0, 1);
      setValue(min + nextNorm * span, true);
    });
    const endDrag = (event) => {
      if (!drag || event && event.pointerId !== void 0 && drag.id !== event.pointerId) return;
      drag = null;
      cvs.style.cursor = "ns-resize";
    };
    cvs.addEventListener("pointerup", endDrag);
    cvs.addEventListener("pointercancel", endDrag);
    cvs.addEventListener("lostpointercapture", endDrag);
    cvs.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        const norm = (value - min) / span;
        const delta = (event.deltaY < 0 ? 1 : -1) * 0.025;
        setValue(min + clampN(norm + delta, 0, 1) * span, true);
      },
      { passive: false }
    );
    cvs.addEventListener("dblclick", () => setValue(def, true));
    cvs.addEventListener("keydown", (event) => {
      let norm = (value - min) / span;
      if (event.key === "ArrowUp" || event.key === "ArrowRight") norm += event.shiftKey ? 0.1 : 0.02;
      else if (event.key === "ArrowDown" || event.key === "ArrowLeft") norm -= event.shiftKey ? 0.1 : 0.02;
      else if (event.key === "Home") norm = 0;
      else if (event.key === "End") norm = 1;
      else return;
      event.preventDefault();
      setValue(min + clampN(norm, 0, 1) * span, true);
    });
    paint();
    return {
      el: wrap,
      getValue: () => value,
      setValue: (v) => setValue(v, false),
      setFromCode(v) {
        const q = quant(v);
        if (Math.abs(q - value) < 1e-9) return;
        value = q;
        paint();
      },
      info
    };
  };
  const knobRow = document.createElement("div");
  knobRow.className = "pp-water-knob-row";
  knobRow.style.cssText = "display:flex;align-items:flex-end;justify-content:space-around;gap:10px;min-width:0;padding:4px 2px 0;";
  const peakKnob = createKnob("peakReduction", "Peak Reduction", 82, (v) => v.toFixed(1));
  const gainKnob = createKnob("gain", "Gain", 82, (v) => `${v.toFixed(1)} dB`);
  const hfKnob = createKnob("hfEmphasis", "HF Emphasis", 60, (v) => v.toFixed(1));
  knobRows.set("peakReduction", peakKnob);
  knobRows.set("hfEmphasis", hfKnob);
  knobRows.set("gain", gainKnob);
  knobRow.append(peakKnob.el, gainKnob.el, hfKnob.el);
  root.appendChild(knobRow);
  const switchRow = document.createElement("div");
  switchRow.className = "pp-water-switch-row";
  switchRow.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 8px;min-width:0;padding-top:2px;";
  const switchLabel = document.createElement("span");
  switchLabel.textContent = "MODE";
  switchLabel.style.cssText = `font-size:8px;font-weight:700;letter-spacing:0.18em;color:${ENGRAVE_SOFT};`;
  const switchGroup = document.createElement("div");
  switchGroup.style.cssText = "display:flex;padding:2px;border-radius:8px;border:1px solid rgba(40,36,30,0.6);background:linear-gradient(180deg, #3d3831, #23201b);box-shadow:inset 0 1px 2px rgba(0,0,0,0.6);";
  const modeButtons = ["COMPRESS", "LIMIT"].map((label, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.setAttribute("aria-label", index === 0 ? "Compress mode" : "Limit mode");
    btn.style.cssText = [
      "min-height:28px",
      "min-width:84px",
      "padding:0 12px",
      "border-radius:6px",
      "border:1px solid transparent",
      "background:transparent",
      "color:#b9b2a4",
      "font-family:inherit",
      "font-size:8.5px",
      "font-weight:700",
      "letter-spacing:0.14em",
      "cursor:pointer",
      "touch-action:manipulation"
    ].join(";");
    btn.addEventListener("click", () => {
      if (localMode === index) return;
      localMode = index;
      paintSwitch();
      send("mode", index);
    });
    switchGroup.appendChild(btn);
    return btn;
  });
  const paintSwitch = () => {
    modeButtons.forEach((btn, index) => {
      const on = index === localMode;
      btn.style.background = on ? "linear-gradient(180deg, #ffd27a, #e08a1e 62%, #b56a10)" : "transparent";
      btn.style.color = on ? "#221403" : "#b9b2a4";
      btn.style.borderColor = on ? "rgba(90,50,5,0.7)" : "transparent";
      btn.style.boxShadow = on ? "0 0 10px rgba(255,170,60,0.45), inset 0 1px 0 rgba(255,255,255,0.5)" : "none";
      btn.setAttribute("aria-pressed", String(on));
    });
  };
  switchGroup.append(...modeButtons);
  const switchNote = document.createElement("span");
  switchNote.textContent = "T4 CELL";
  switchNote.style.cssText = `font-size:8px;font-weight:700;letter-spacing:0.16em;color:${ENGRAVE_SOFT};`;
  switchRow.append(switchLabel, switchGroup, switchNote);
  root.appendChild(switchRow);
  paintButtons();
  paintSwitch();
  const onAutomation = (event) => {
    const data = event && event.detail && event.detail.data;
    if (!data || !data.id) return;
    const info = infos.get(data.id);
    if (!info) return;
    let value = Number(data.value);
    if (!Number.isFinite(value)) return;
    if (data.normalized) value = info.minValue + value * (info.maxValue - info.minValue);
    const knob = knobRows.get(data.id);
    if (knob) {
      knob.setFromCode(value);
      return;
    }
    if (data.id === "mode") {
      const next = value >= 0.5 ? 1 : 0;
      if (next !== localMode) {
        localMode = next;
        paintSwitch();
      }
    } else if (data.id === "meterMode") {
      const next = value >= 0.5 ? 1 : 0;
      if (next !== localMeterMode) {
        localMeterMode = next;
        paintButtons();
      }
    }
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let alive = true;
  let shownNorm = 0;
  let shownPeak = 0;
  const OUT_MIN = -20;
  const OUT_MAX = 3;
  const GR_MAX = 20;
  const PIVOT_X = 260;
  const PIVOT_Y = 197;
  const ARC_R = 168;
  const RANGE_DEG = 46;
  const START_DEG = -RANGE_DEG;
  const grLabels = [0, -2, -4, -6, -10, -14, -20];
  const outLabels = [-20, -10, -7, -5, -3, 0, 3];
  const tickPoint = (norm, radius) => {
    const deg = START_DEG + norm * 2 * RANGE_DEG;
    const rad = deg * Math.PI / 180;
    return [PIVOT_X + Math.sin(rad) * radius, PIVOT_Y - Math.cos(rad) * radius];
  };
  const draw = () => {
    if (!alive) return;
    const state = typeof node.getMeterState === "function" ? node.getMeterState() : { grDb: 0, outPeak: 0, outRms: 0, mode: 0 };
    const grDb = Number.isFinite(state.grDb) ? state.grDb : 0;
    const outRms = Number.isFinite(state.outRms) ? state.outRms : 0;
    const outPeak = Number.isFinite(state.outPeak) ? state.outPeak : 0;
    const mode = localMeterMode;
    let targetNorm = 0;
    if (mode === 0) {
      targetNorm = clampN(-grDb / GR_MAX, 0, 1);
    } else {
      const db = 20 * Math.log10(outRms + 1e-9);
      targetNorm = outRms < 1e-5 ? 0 : clampN((db - OUT_MIN) / (OUT_MAX - OUT_MIN), 0, 1);
    }
    shownNorm += (targetNorm - shownNorm) * 0.22;
    const peakTarget = clampN((outPeak - 0.55) / 0.45, 0, 1);
    shownPeak += (peakTarget > shownPeak ? 0.5 : 0.06) * (peakTarget - shownPeak);
    if (ctx) {
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, VU_W, VU_H);
      let grad = ctx.createRadialGradient(260, 185, 20, 260, 135, 340);
      grad.addColorStop(0, "#ffd88f");
      grad.addColorStop(0.32, "#ffb64a");
      grad.addColorStop(0.68, "#e2821d");
      grad.addColorStop(1, "#7a3d05");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, VU_W, VU_H);
      grad = ctx.createLinearGradient(0, 0, 0, VU_H);
      grad.addColorStop(0, "rgba(58,24,0,0.32)");
      grad.addColorStop(0.18, "rgba(58,24,0,0)");
      grad.addColorStop(0.84, "rgba(58,24,0,0)");
      grad.addColorStop(1, "rgba(45,18,0,0.42)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, VU_W, VU_H);
      const a0 = (START_DEG - 90) * Math.PI / 180;
      const a1 = (RANGE_DEG - 90) * Math.PI / 180;
      ctx.beginPath();
      ctx.arc(PIVOT_X, PIVOT_Y, ARC_R, a0, a1);
      ctx.strokeStyle = "#3a1c05";
      ctx.lineWidth = 2;
      ctx.stroke();
      const normFor = (v) => {
        if (mode === 0) return clampN(-v / GR_MAX, 0, 1);
        return clampN((v - OUT_MIN) / (OUT_MAX - OUT_MIN), 0, 1);
      };
      if (mode === 1) {
        const n0 = normFor(0);
        const b0 = (START_DEG + n0 * 2 * RANGE_DEG - 90) * Math.PI / 180;
        ctx.beginPath();
        ctx.arc(PIVOT_X, PIVOT_Y, ARC_R, b0, a1);
        ctx.strokeStyle = "#b3311a";
        ctx.lineWidth = 5;
        ctx.stroke();
      }
      const majorSet = /* @__PURE__ */ new Set();
      const labels = mode === 0 ? grLabels : outLabels;
      for (const v of labels) majorSet.add(Math.round(normFor(v) * 1e3));
      const tickCount = mode === 0 ? 20 : 23;
      for (let i = 0; i <= tickCount; i++) {
        const n = i / tickCount;
        const isMajor = majorSet.has(Math.round(n * 1e3));
        const [x0, y0] = tickPoint(n, ARC_R);
        const [x1, y1] = tickPoint(n, ARC_R - (isMajor ? 14 : 7));
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.strokeStyle = "#3a1c05";
        ctx.lineWidth = isMajor ? 2 : 1.1;
        ctx.lineCap = "butt";
        ctx.stroke();
      }
      ctx.fillStyle = "#331804";
      ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const v of labels) {
        const [lx, ly] = tickPoint(normFor(v), ARC_R - 31);
        const text = v > 0 ? `+${v}` : String(v);
        ctx.fillText(text, lx, ly);
      }
      ctx.fillStyle = "rgba(58,28,5,0.88)";
      ctx.font = '700 10px "Space Grotesk", system-ui, sans-serif';
      ctx.fillText(mode === 0 ? "GAIN REDUCTION  \xB7  dB" : "OUTPUT LEVEL  \xB7  VU", 260, 118);
      ctx.fillStyle = "rgba(58,28,5,0.62)";
      ctx.font = '700 7.5px "Space Grotesk", system-ui, sans-serif';
      ctx.fillText("WATER 2A  \xB7  T4 OPTICAL CELL", 260, 166);
      const ledX = 486;
      const ledY = 20;
      ctx.beginPath();
      ctx.arc(ledX, ledY, 5, 0, Math.PI * 2);
      if (shownPeak > 0.2) {
        ctx.save();
        ctx.shadowColor = "#ff4b1f";
        ctx.shadowBlur = 14;
        ctx.fillStyle = "#ff3b1f";
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = "#5c2410";
        ctx.fill();
      }
      ctx.strokeStyle = "#3a1c05";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = "rgba(58,28,5,0.7)";
      ctx.font = '700 7px "Space Grotesk", system-ui, sans-serif';
      ctx.textAlign = "right";
      ctx.fillText("PEAK", ledX - 10, ledY + 0.5);
      const deg = START_DEG + shownNorm * 2 * RANGE_DEG;
      const rad = deg * Math.PI / 180;
      const sinR = Math.sin(rad);
      const cosR = Math.cos(rad);
      const tipLen = ARC_R - 8;
      const tailLen = 26;
      const tipX = PIVOT_X + sinR * tipLen;
      const tipY = PIVOT_Y - cosR * tipLen;
      const tailX = PIVOT_X - sinR * tailLen;
      const tailY = PIVOT_Y + cosR * tailLen;
      ctx.save();
      ctx.strokeStyle = "rgba(60,25,0,0.3)";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(tailX + 2, tailY + 2);
      ctx.lineTo(tipX + 2, tipY + 2);
      ctx.stroke();
      ctx.restore();
      const needleGrad = ctx.createLinearGradient(tailX, tailY, tipX, tipY);
      needleGrad.addColorStop(0, "#2c2116");
      needleGrad.addColorStop(0.6, "#1a120b");
      needleGrad.addColorStop(1, "#0c0805");
      ctx.strokeStyle = needleGrad;
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      const capR = 13;
      const cap = ctx.createRadialGradient(PIVOT_X - 4, PIVOT_Y - 4, 1, PIVOT_X, PIVOT_Y, capR);
      cap.addColorStop(0, "#7b756a");
      cap.addColorStop(0.55, "#3b352d");
      cap.addColorStop(1, "#15110d");
      ctx.beginPath();
      ctx.arc(PIVOT_X, PIVOT_Y, capR, 0, Math.PI * 2);
      ctx.fillStyle = cap;
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.65)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(PIVOT_X, PIVOT_Y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = "#c9c2b4";
      ctx.fill();
      const glass = ctx.createLinearGradient(0, 0, VU_W * 0.6, VU_H);
      glass.addColorStop(0, "rgba(255,255,255,0.2)");
      glass.addColorStop(0.32, "rgba(255,255,255,0.04)");
      glass.addColorStop(0.5, "rgba(255,255,255,0)");
      ctx.fillStyle = glass;
      ctx.fillRect(0, 0, VU_W, VU_H);
    }
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  root.disconnectGui = () => {
    alive = false;
    cancelAnimationFrame(raf);
    node.removeEventListener("wam-automation", onAutomation);
  };
  return root;
}
export {
  createGui
};
