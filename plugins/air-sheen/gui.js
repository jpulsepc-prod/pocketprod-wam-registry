// plugins-src/studio-gui.js
var clamp01 = (value) => Math.max(0, Math.min(1, value));
var normExp = (x, e) => e === 0 ? x : Math.pow(x, Math.pow(1.5, -e));
var denormExp = (x, e) => e === 0 ? x : Math.pow(x, Math.pow(1.5, e));
function normalizeParam(info, value) {
  if (!Number.isFinite(value)) return 0;
  const exponent = Number.isFinite(info.exponent) ? info.exponent : 0;
  if (info.minValue === 0 && info.maxValue === 1) return clamp01(normExp(value, exponent));
  const scaled = (value - info.minValue) / (info.maxValue - info.minValue);
  return clamp01(normExp(Number.isFinite(scaled) ? scaled : 0, exponent));
}
function denormalizeParam(info, normalized) {
  const n = clamp01(normalized);
  const exponent = Number.isFinite(info.exponent) ? info.exponent : 0;
  const raw = info.minValue === 0 && info.maxValue === 1 ? denormExp(n, exponent) : denormExp(n, exponent) * (info.maxValue - info.minValue) + info.minValue;
  const step = Number.isFinite(info.discreteStep) && info.discreteStep > 0 ? info.discreteStep : 0;
  let value = raw;
  if (step > 0) {
    value = info.minValue + Math.round((raw - info.minValue) / step) * step;
  }
  return Math.min(info.maxValue, Math.max(info.minValue, value));
}
function formatParam(info, value) {
  if (typeof info.format === "function") return info.format(value);
  if (info.type === "boolean") return value >= 0.5 ? "On" : "Off";
  if (Array.isArray(info.choices) && info.choices.length > 0) {
    return info.choices[Math.round(value - info.minValue)] ?? String(Math.round(value));
  }
  const range = info.maxValue - info.minValue;
  const absValue = Math.abs(value);
  let decimals = 2;
  if (range >= 500) decimals = 0;
  else if (range >= 20 || absValue >= 100) decimals = 1;
  else if (range >= 1) decimals = 2;
  else decimals = 3;
  let text = value.toFixed(decimals);
  if (text.includes(".")) text = text.replace(/0+$/, "").replace(/\.$/, "");
  return info.units ? `${text} ${info.units}` : text;
}
function studioPanel(title, accent, tagline) {
  const root = document.createElement("div");
  root.className = "pp-studio-gui";
  root.style.cssText = [
    "display:flex",
    "flex-direction:column",
    "gap:8px",
    "width:100%",
    "min-width:0",
    "padding:10px 11px 11px",
    "border-radius:11px",
    "border:1px solid rgba(255,255,255,0.09)",
    "background:linear-gradient(180deg, rgba(33,42,58,0.96), rgba(17,23,33,0.98))",
    "box-shadow:inset 0 1px 0 rgba(255,255,255,0.06), 0 6px 16px rgba(0,0,0,0.28)",
    "color:#f2ede2",
    'font-family:"Space Grotesk","Segoe UI",system-ui,sans-serif',
    "box-sizing:border-box"
  ].join(";");
  const header = document.createElement("div");
  header.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 10px;min-width:0;";
  const titleWrap = document.createElement("span");
  titleWrap.style.cssText = `display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${accent};white-space:nowrap;`;
  const dot = document.createElement("span");
  dot.style.cssText = `width:6px;height:6px;border-radius:50%;background:${accent};box-shadow:0 0 8px ${accent};flex:none;`;
  titleWrap.append(dot, document.createTextNode(title));
  const brand = document.createElement("span");
  brand.style.cssText = "flex:none;font-size:8.5px;letter-spacing:0.12em;text-transform:uppercase;color:#7e8aa0;white-space:nowrap;";
  brand.textContent = "PocketProd \xB7 WAM 2.0";
  header.append(titleWrap, brand);
  root.appendChild(header);
  if (tagline) {
    const line = document.createElement("div");
    line.style.cssText = "margin-top:-3px;font-size:9.5px;line-height:1.3;color:#8d98ab;";
    line.textContent = tagline;
    root.appendChild(line);
  }
  return root;
}
function sectionLabel(text, accent) {
  const el = document.createElement("div");
  el.style.cssText = `display:flex;align-items:center;gap:6px;margin-top:2px;font-size:9px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${accent};`;
  el.textContent = text;
  return el;
}
function sliderRow(node, info, initial, accent, options = {}) {
  const row = document.createElement("div");
  row.style.cssText = `display:flex;flex-direction:column;gap:3px;min-width:0;${options.grow ? "flex:1 1 0;" : ""}`;
  const top = document.createElement("div");
  top.style.cssText = "display:flex;align-items:baseline;justify-content:space-between;gap:6px;min-width:0;";
  const label = document.createElement("label");
  label.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10.5px;font-weight:600;color:#f2ede2;";
  label.textContent = info.label || info.id;
  const valueEl = document.createElement("span");
  valueEl.style.cssText = 'flex:none;white-space:nowrap;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:9px;color:#aab4c5;';
  valueEl.textContent = formatParam(info, initial);
  top.append(label, valueEl);
  const input = document.createElement("input");
  input.type = "range";
  input.min = "0";
  input.max = "1";
  const step = Number.isFinite(info.discreteStep) && info.discreteStep > 0 && info.maxValue > info.minValue ? Math.max(1e-3, Math.min(0.25, info.discreteStep / (info.maxValue - info.minValue))) : 1e-3;
  input.step = String(step);
  input.value = String(normalizeParam(info, initial));
  input.setAttribute("aria-label", info.label || info.id);
  input.style.cssText = `width:100%;min-width:0;height:26px;margin:0;accent-color:${accent};cursor:pointer;touch-action:pan-y;`;
  const entry = { info, input, valueEl, value: initial };
  input.addEventListener("input", () => {
    const value = denormalizeParam(info, parseFloat(input.value) || 0);
    entry.value = value;
    valueEl.textContent = formatParam(info, value);
    const payload = { [info.id]: { id: info.id, value, normalized: false } };
    Promise.resolve(node.setParameterValues(payload)).catch(() => void 0);
  });
  row.append(top, input);
  return {
    el: row,
    entry,
    setValue(value) {
      if (!Number.isFinite(value)) return;
      entry.value = value;
      if (document.activeElement !== input) input.value = String(normalizeParam(info, value));
      valueEl.textContent = formatParam(info, value);
    }
  };
}

// plugins-src/air-sheen-gui.js
var ACCENT = "#22d3ee";
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("Air Sheen GUI could not read parameters", err);
  }
  const infos = /* @__PURE__ */ new Map();
  for (const info of Object.values(infoMap)) {
    if (!info || typeof info !== "object") continue;
    const id = typeof info.id === "string" && info.id ? info.id : "";
    if (id) infos.set(id, { ...info, id });
  }
  const initial = (id) => {
    const val = values[id]?.value;
    return Number.isFinite(val) ? val : infos.get(id)?.defaultValue ?? 0;
  };
  const send = (id, value) => {
    if (!infos.get(id)) return;
    Promise.resolve(node.setParameterValues({ [id]: { id, value, normalized: false } })).catch(() => void 0);
  };
  const clamp012 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
  const root = studioPanel("Air Sheen", ACCENT, "Dual-band high-frequency harmonic exciter with large Mid Air and High Air knobs.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(14,38,48,0.98), rgba(5,12,16,0.99))";
  root.style.borderColor = "rgba(34,211,238,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(34,211,238,0.22);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#cffafe;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#22d3ee;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 150;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(34,211,238,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(14,58,72,0.72), rgba(4,9,12,0.97));";
  canvas.setAttribute("aria-label", "Air Sheen exciter spectrum visualizer");
  root.appendChild(canvas);
  const knobs = /* @__PURE__ */ new Map();
  const makeKnob = (id, label, sublabel, accent) => {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:5px;flex:1 1 0;min-width:0;";
    const outer = document.createElement("div");
    outer.tabIndex = 0;
    outer.setAttribute("role", "slider");
    outer.setAttribute("aria-label", label);
    outer.setAttribute("aria-valuemin", "0");
    outer.setAttribute("aria-valuemax", "100");
    outer.style.cssText = "position:relative;width:112px;height:112px;max-width:100%;border-radius:50%;touch-action:none;cursor:ns-resize;user-select:none;display:flex;align-items:center;justify-content:center;box-sizing:border-box;outline-offset:3px;";
    const inner = document.createElement("div");
    inner.style.cssText = "width:82px;height:82px;border-radius:50%;background:radial-gradient(120% 120% at 50% 25%, #1b2a33, #0b1117);border:1px solid rgba(255,255,255,0.1);box-shadow:inset 0 2px 8px rgba(0,0,0,0.55), 0 3px 10px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;box-sizing:border-box;";
    const valEl = document.createElement("span");
    valEl.style.cssText = 'font-family:"JetBrains Mono",ui-monospace,monospace;font-size:13px;font-weight:700;color:#ecfeff;';
    inner.appendChild(valEl);
    outer.appendChild(inner);
    const labelEl = document.createElement("span");
    labelEl.textContent = label;
    labelEl.style.cssText = `font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${accent};`;
    const subEl = document.createElement("span");
    subEl.textContent = sublabel;
    subEl.style.cssText = 'font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8.5px;color:#8fa9b8;white-space:nowrap;';
    wrap.append(outer, labelEl, subEl);
    let value = clamp012(initial(id));
    const paint = () => {
      const pct = Math.round(value * 100);
      const angle = value * 270;
      outer.style.background = `conic-gradient(from 225deg, ${accent} 0deg ${angle}deg, rgba(255,255,255,0.11) ${angle}deg 270deg, rgba(255,255,255,0.03) 270deg 360deg)`;
      valEl.textContent = `${pct}%`;
      outer.setAttribute("aria-valuenow", String(pct));
      outer.setAttribute("aria-valuetext", `${pct}%`);
    };
    const apply = (next, writeParam) => {
      value = clamp012(next);
      paint();
      if (writeParam) send(id, value);
      updateReadout();
    };
    let dragging = false;
    let startY = 0;
    let startVal = 0;
    outer.addEventListener("pointerdown", (event) => {
      dragging = true;
      startY = event.clientY;
      startVal = value;
      try {
        outer.setPointerCapture(event.pointerId);
      } catch {
      }
      event.preventDefault();
      outer.focus({ preventScroll: true });
    });
    outer.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const delta = (startY - event.clientY) / 150;
      apply(startVal + delta, true);
      event.preventDefault();
    });
    const endDrag = (event) => {
      if (!dragging) return;
      dragging = false;
      try {
        outer.releasePointerCapture(event.pointerId);
      } catch {
      }
    };
    outer.addEventListener("pointerup", endDrag);
    outer.addEventListener("pointercancel", endDrag);
    outer.addEventListener("keydown", (event) => {
      let delta = 0;
      if (event.key === "ArrowUp" || event.key === "ArrowRight") delta = 0.04;
      else if (event.key === "ArrowDown" || event.key === "ArrowLeft") delta = -0.04;
      else if (event.key === "Home") delta = -value;
      else if (event.key === "End") delta = 1 - value;
      else return;
      event.preventDefault();
      apply(value + delta, true);
    });
    paint();
    knobs.set(id, {
      getValue: () => value,
      setValue: (v) => {
        value = clamp012(v);
        paint();
      },
      el: wrap
    });
    return wrap;
  };
  const knobRow = document.createElement("div");
  knobRow.style.cssText = "display:flex;align-items:flex-start;justify-content:space-around;gap:10px;min-width:0;padding:4px 0 2px;";
  knobRow.append(
    makeKnob("midAir", "Mid Air", "1.8 \u2013 6.5 kHz", "#22d3ee"),
    makeKnob("highAir", "High Air", "above 6.5 kHz", "#a78bfa")
  );
  root.appendChild(sectionLabel("Presence", "#8d98ab"));
  root.appendChild(knobRow);
  if (infos.get("trim")) infos.get("trim").format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} dB`;
  const controls = [];
  const trimRow = infos.get("trim") ? sliderRow(node, infos.get("trim"), initial("trim"), "#f2ede2") : null;
  if (trimRow) {
    controls.push(trimRow);
    root.appendChild(trimRow.el);
  }
  const updateReadout = () => {
    const mid = knobs.get("midAir") ? knobs.get("midAir").getValue() : 0.45;
    const high = knobs.get("highAir") ? knobs.get("highAir").getValue() : 0.35;
    const trim = trimRow && Number.isFinite(trimRow.entry.value) ? trimRow.entry.value : initial("trim");
    readoutMain.textContent = `MID AIR ${Math.round(mid * 100)}% \xB7 HIGH AIR ${Math.round(high * 100)}%`;
    readoutMain.title = "Mid Air and High Air exciter presence";
    readoutRight.textContent = `TRIM ${trim >= 0 ? "+" : ""}${trim.toFixed(1)} dB`;
  };
  updateReadout();
  const onAutomation = (event) => {
    const data = event && event.detail && event.detail.data;
    if (!data || !data.id) return;
    const info = infos.get(data.id);
    if (!info) return;
    let value = Number(data.value);
    if (!Number.isFinite(value)) return;
    if (data.normalized) value = info.minValue + value * (info.maxValue - info.minValue);
    if (knobs.has(data.id)) {
      knobs.get(data.id).setValue(value);
    } else {
      for (const row of controls) {
        if (row.entry.info.id === data.id) row.setValue(value);
      }
    }
    updateReadout();
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let alive = true;
  let t = 0;
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { mid: 0, high: 0 };
    const eMid = Math.max(0, Math.min(1, Number(meter.mid) || 0));
    const eHigh = Math.max(0, Math.min(1, Number(meter.high) || 0));
    const midAir = knobs.get("midAir") ? knobs.get("midAir").getValue() : 0.45;
    const highAir = knobs.get("highAir") ? knobs.get("highAir").getValue() : 0.35;
    const trimDb = trimRow && Number.isFinite(trimRow.entry.value) ? trimRow.entry.value : initial("trim");
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const padL = 18;
      const padR = 18;
      const padT = 24;
      const padB = 24;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const midStart = Math.log(18) / Math.log(200);
      const highStart = Math.log(65) / Math.log(200);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(padL, padT, plotW, plotH);
      const mx0 = padL + midStart * plotW;
      const mx1 = padL + highStart * plotW;
      ctx.fillStyle = "rgba(34,211,238,0.07)";
      ctx.fillRect(mx0, padT, mx1 - mx0, plotH);
      ctx.fillStyle = "rgba(167,139,250,0.08)";
      ctx.fillRect(mx1, padT, padL + plotW - mx1, plotH);
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const x = padL + plotW * i / 4;
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + plotH);
        ctx.stroke();
      }
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = "rgba(34,211,238,0.4)";
      ctx.beginPath();
      ctx.moveTo(mx0, padT);
      ctx.lineTo(mx0, padT + plotH);
      ctx.stroke();
      ctx.strokeStyle = "rgba(167,139,250,0.45)";
      ctx.beginPath();
      ctx.moveTo(mx1, padT);
      ctx.lineTo(mx1, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
      const curveY = (u) => {
        const base = 0.14 + 0.14 * Math.exp(-Math.pow((u - 0.28) / 0.26, 2));
        const midLobe = midAir * 0.62 * Math.exp(-Math.pow((u - 0.67) / 0.13, 2)) * (0.72 + 0.28 * eMid);
        const highLobe = highAir * 0.68 * Math.exp(-Math.pow((u - 0.91) / 0.12, 2)) * (0.72 + 0.28 * eHigh);
        return Math.min(0.96, base + midLobe + highLobe);
      };
      ctx.beginPath();
      ctx.moveTo(padL, padT + plotH);
      for (let i = 0; i <= 140; i++) {
        const u = i / 140;
        ctx.lineTo(padL + u * plotW, padT + plotH - curveY(u) * plotH);
      }
      ctx.lineTo(padL + plotW, padT + plotH);
      ctx.closePath();
      const fill = ctx.createLinearGradient(padL, padT, padL + plotW, padT + plotH);
      fill.addColorStop(0, "rgba(34,211,238,0.22)");
      fill.addColorStop(0.65, "rgba(34,211,238,0.28)");
      fill.addColorStop(1, "rgba(167,139,250,0.32)");
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const u = i / 140;
        const x = padL + u * plotW;
        const y = padT + plotH - curveY(u) * plotH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const stroke = ctx.createLinearGradient(padL, 0, padL + plotW, 0);
      stroke.addColorStop(0, "#67e8f9");
      stroke.addColorStop(0.65, "#22d3ee");
      stroke.addColorStop(1, "#c4b5fd");
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = "round";
      ctx.stroke();
      for (let i = 0; i < 18; i++) {
        const sx = Math.abs(Math.sin(i * 37.17 + 2.3));
        const inHigh = i % 2 === 0;
        const u = inHigh ? highStart + sx * (1 - highStart) : midStart + sx * (highStart - midStart);
        const strength = inHigh ? highAir * (0.4 + 0.6 * eHigh) : midAir * (0.4 + 0.6 * eMid);
        const yy = padT + plotH * (0.2 + 0.62 * Math.abs(Math.sin(i * 9.7 + t * (1.2 + i % 3 * 0.4))));
        ctx.globalAlpha = strength * (0.35 + 0.5 * Math.abs(Math.sin(t * 2 + i)));
        ctx.fillStyle = inHigh ? "#ddd6fe" : "#a5f3fc";
        ctx.beginPath();
        ctx.arc(padL + u * plotW, yy, 1.4 + i % 3 * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.fillStyle = "#67e8f9";
      ctx.textAlign = "left";
      ctx.fillText("AIR SHEEN \xB7 2\xD7 OVERSAMPLED", padL, 6);
      ctx.fillStyle = "#ecfeff";
      ctx.textAlign = "right";
      ctx.fillText(`TRIM ${trimDb >= 0 ? "+" : ""}${trimDb.toFixed(1)} dB`, w - padR, 6);
      ctx.font = '700 8.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "#67e8f9";
      ctx.textAlign = "left";
      ctx.fillText("1.8\u20136.5k", padL, h - 5);
      ctx.fillStyle = "#c4b5fd";
      ctx.textAlign = "right";
      ctx.fillText("6.5k+", w - padR, h - 5);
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
