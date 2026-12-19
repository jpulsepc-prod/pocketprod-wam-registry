// src/audio/wamGuiKit.ts
var clamp01 = (value) => Math.max(0, Math.min(1, value));
var clamp = (value, lo, hi) => value < lo ? lo : value > hi ? hi : value;
function ensureGuiStyles(id, css) {
  if (typeof document === "undefined") return null;
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement("style");
    el.id = id;
    el.textContent = css;
    (document.head || document.documentElement).appendChild(el);
  }
  return el;
}
function normalizeParam(info, value) {
  if (!Number.isFinite(value)) return 0;
  const exponent = Number.isFinite(info.exponent) ? Number(info.exponent) : 0;
  const min = Number.isFinite(info.minValue) ? Number(info.minValue) : 0;
  const max = Number.isFinite(info.maxValue) ? Number(info.maxValue) : 1;
  const normExp = (x) => exponent === 0 ? x : Math.pow(x, Math.pow(1.5, -exponent));
  if (min === 0 && max === 1) return clamp01(normExp(value));
  const scaled = (value - min) / (max - min || 1);
  return clamp01(normExp(Number.isFinite(scaled) ? scaled : 0));
}
function denormalizeParam(info, normalized) {
  const n = clamp01(normalized);
  const exponent = Number.isFinite(info.exponent) ? Number(info.exponent) : 0;
  const min = Number.isFinite(info.minValue) ? Number(info.minValue) : 0;
  const max = Number.isFinite(info.maxValue) ? Number(info.maxValue) : 1;
  const denormExp = (x) => exponent === 0 ? x : Math.pow(x, Math.pow(1.5, exponent));
  const raw = min === 0 && max === 1 ? denormExp(n) : denormExp(n) * (max - min) + min;
  const step = Number.isFinite(info.discreteStep) && Number(info.discreteStep) > 0 ? Number(info.discreteStep) : 0;
  let value = raw;
  if (step > 0) value = min + Math.round((raw - min) / step) * step;
  return clamp(value, min, max);
}
function formatParam(info, value) {
  if (typeof info.format === "function") return info.format(value);
  if (info.type === "boolean") return value >= 0.5 ? "On" : "Off";
  if (Array.isArray(info.choices) && info.choices.length > 0) {
    const min2 = Number.isFinite(info.minValue) ? Number(info.minValue) : 0;
    return info.choices[Math.round(value - min2)] ?? String(Math.round(value));
  }
  const min = Number.isFinite(info.minValue) ? Number(info.minValue) : 0;
  const max = Number.isFinite(info.maxValue) ? Number(info.maxValue) : 1;
  const range = max - min;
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
function sendParameter(node, id, value) {
  if (!node || typeof node.setParameterValues !== "function" || !id) return;
  Promise.resolve(node.setParameterValues({ [id]: { id, value, normalized: false } })).catch(() => void 0);
}
function centeredText(text) {
  const el = document.createElement("span");
  el.textContent = text;
  return el;
}
var BASE_CSS = `
.pp-wgk {
  --wgk-ink: #e8eef7;
  --wgk-ink-soft: #8c98ab;
  --wgk-line: rgba(255, 255, 255, 0.09);
  --wgk-inset: rgba(2, 5, 9, 0.38);
  --wgk-value-bg: rgba(0, 0, 0, 0.36);
  --wgk-accent: #22d3ee;
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  padding: 15px 13px 13px;
  border-radius: 16px;
  border: 1px solid var(--wgk-line);
  color: var(--wgk-ink);
  font-family: "Space Grotesk", "Segoe UI", system-ui, sans-serif;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), inset 0 -1px 0 rgba(0, 0, 0, 0.45), 0 10px 24px rgba(0, 0, 0, 0.4);
  overflow: hidden;
  box-sizing: border-box;
}
.pp-wgk *, .pp-wgk *::before, .pp-wgk *::after { box-sizing: border-box; }
.pp-wgk::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: linear-gradient(118deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.035) 16%, transparent 34%, rgba(255,255,255,0.025) 68%, transparent 82%);
  opacity: 0.7;
}
.pp-wgk--obsidian {
  background:
    repeating-linear-gradient(90deg, rgba(255,255,255,0.014) 0 1px, rgba(0,0,0,0.06) 1px 2px, transparent 2px 4px),
    radial-gradient(120% 90% at 18% 0%, rgba(52, 78, 98, 0.24), transparent 55%),
    linear-gradient(155deg, #161b22 0%, #080a0e 46%, #10141b 78%, #06080b 100%);
  --wgk-line: rgba(255,255,255,0.09);
}
.pp-wgk--black {
  background:
    repeating-linear-gradient(0deg, rgba(255,255,255,0.012) 0 1px, rgba(0,0,0,0.07) 1px 3px),
    radial-gradient(130% 90% at 20% 0%, rgba(88, 96, 110, 0.16), transparent 50%),
    linear-gradient(160deg, #17191d 0%, #090a0c 52%, #101216 100%);
  --wgk-line: rgba(255,255,255,0.08);
}
.pp-wgk--aluminum {
  background:
    repeating-linear-gradient(90deg, rgba(255,255,255,0.24) 0 1px, rgba(0,0,0,0.045) 1px 2px, rgba(255,255,255,0.08) 2px 3px),
    repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0 1px, rgba(0,0,0,0.025) 1px 3px),
    linear-gradient(180deg, #f0ede4 0%, #d6d2c6 27%, #bdb8aa 54%, #9f9a8c 81%, #8c887c 100%);
  --wgk-ink: #24231f;
  --wgk-ink-soft: #4f4a40;
  --wgk-line: rgba(40, 36, 28, 0.35);
  --wgk-inset: rgba(40, 36, 28, 0.16);
  --wgk-value-bg: rgba(28, 25, 20, 0.86);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.85), inset 0 -2px 4px rgba(0,0,0,0.3), 0 10px 24px rgba(0,0,0,0.4);
}
.pp-wgk--silver {
  background:
    repeating-linear-gradient(90deg, rgba(255,255,255,0.26) 0 1px, rgba(0,0,0,0.05) 1px 2px, rgba(255,255,255,0.09) 2px 4px),
    linear-gradient(180deg, #eceff3 0%, #cdd2da 30%, #aeb5c0 61%, #8d95a2 86%, #7b8390 100%);
  --wgk-ink: #0f1c33;
  --wgk-ink-soft: #3d4d68;
  --wgk-line: rgba(12, 25, 48, 0.28);
  --wgk-inset: rgba(8, 20, 42, 0.14);
  --wgk-value-bg: rgba(9, 19, 39, 0.88);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.9), inset 0 -2px 4px rgba(0,0,0,0.32), 0 10px 24px rgba(0,0,0,0.42);
}
.pp-wgk--slate {
  background:
    repeating-linear-gradient(90deg, rgba(255,255,255,0.02) 0 1px, rgba(0,0,0,0.05) 1px 3px),
    linear-gradient(180deg, #2b333e 0%, #1a2029 40%, #10151c 100%);
  --wgk-line: rgba(255,255,255,0.09);
}
.pp-wgk--purple {
  background:
    radial-gradient(120% 100% at 15% 0%, rgba(124, 58, 237, 0.26), transparent 54%),
    radial-gradient(100% 85% at 92% 10%, rgba(34, 211, 238, 0.14), transparent 58%),
    linear-gradient(155deg, #211636 0%, #0e0a18 48%, #171126 100%);
  --wgk-line: rgba(196, 181, 253, 0.2);
}
.pp-wgk--glass {
  background:
    radial-gradient(100% 85% at 50% 0%, rgba(76, 29, 149, 0.22), transparent 62%),
    linear-gradient(180deg, rgba(15, 18, 30, 0.7), rgba(4, 6, 12, 0.92));
  --wgk-line: rgba(167, 139, 250, 0.2);
}
.pp-wgk--console {
  background:
    repeating-linear-gradient(90deg, rgba(255,255,255,0.05) 0 1px, rgba(0,0,0,0.05) 1px 2px, transparent 2px 4px),
    linear-gradient(180deg, #34312c 0%, #211f1c 34%, #171614 100%);
  --wgk-line: rgba(255,255,255,0.1);
}
.pp-wgk--borderless {
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  overflow: visible;
}
.pp-wgk--borderless::before { display: none; }
.pp-wgk--borderless .pp-wgk-screw { display: none; }
.pp-wgk-screw {
  position: absolute;
  z-index: 3;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #f1eee6, #8c8a82 52%, #3d3a35);
  box-shadow: inset 0 1px 1px rgba(255,255,255,0.65), 0 1px 2px rgba(0,0,0,0.55);
  pointer-events: none;
  opacity: 0.85;
}
.pp-wgk-screw::after {
  content: "";
  position: absolute;
  left: 1px;
  right: 1px;
  top: 3.4px;
  height: 1.2px;
  background: rgba(25, 24, 22, 0.7);
  transform: rotate(-28deg);
}
.pp-wgk-screw--tl { top: 6px; left: 6px; }
.pp-wgk-screw--tr { top: 6px; right: 6px; }
.pp-wgk-screw--bl { bottom: 6px; left: 6px; }
.pp-wgk-screw--br { bottom: 6px; right: 6px; }
.pp-wgk-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 3px 10px;
  min-width: 0;
}
.pp-wgk-title-wrap { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1 1 130px; }
.pp-wgk-kicker { font-size: 7.5px; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; color: var(--wgk-ink-soft); line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-wgk-title { display: inline-flex; align-items: center; gap: 7px; min-width: 0; font-size: 21px; font-weight: 700; letter-spacing: 0.04em; line-height: 1.1; color: var(--wgk-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pp-wgk-title-dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--wgk-accent); box-shadow: 0 0 10px var(--wgk-accent); }
.pp-wgk-subtitle { flex: 0 1 auto; max-width: 100%; font-size: 8px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: var(--wgk-accent); text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.4; }
.pp-wgk-tagline { margin-top: -3px; font-size: 9px; line-height: 1.35; color: var(--wgk-ink-soft); }
.pp-wgk-body { display: flex; flex-direction: column; gap: 9px; min-width: 0; }
.pp-wgk-section { display: flex; align-items: center; gap: 7px; min-width: 0; font-size: 8px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; color: var(--wgk-ink-soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pp-wgk-section::after { content: ""; flex: 1 1 auto; min-width: 12px; height: 1px; background: linear-gradient(90deg, var(--wgk-line), transparent); }
.pp-wgk-panel { min-width: 0; padding: 8px; border-radius: 11px; border: 1px solid var(--wgk-line); background: var(--wgk-inset); box-shadow: inset 0 1px 0 rgba(255,255,255,0.05); }
.pp-wgk-panel--navy { border-color: rgba(56, 189, 248, 0.3); background: radial-gradient(120% 120% at 20% 0%, #172b4d 0%, #0a162b 54%, #050c19 100%); color: #e2edff; box-shadow: inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -2px 6px rgba(0,0,0,0.55), 0 3px 8px rgba(0,0,0,0.35); }
.pp-wgk-grid { display: grid; grid-template-columns: repeat(var(--wgk-cols, 2), minmax(0, 1fr)); gap: var(--wgk-gap, 8px); align-items: start; min-width: 0; }
@media (max-width: 330px) {
  .pp-wgk-grid[data-narrow="true"] { grid-template-columns: repeat(var(--wgk-narrow, 1), minmax(0, 1fr)); }
}
.pp-wgk-knob { display: flex; flex-direction: column; align-items: center; gap: 3px; width: 100%; min-width: 0; user-select: none; -webkit-user-select: none; }
.pp-wgk-knob-label { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 8.5px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: var(--wgk-ink-soft); line-height: 1.25; }
.pp-wgk-knob-stage { width: 100%; max-width: var(--wgk-knob-size, 72px); aspect-ratio: 1 / 1; border-radius: 50%; touch-action: none; cursor: ns-resize; outline: none; filter: drop-shadow(0 3px 4px rgba(0,0,0,0.35)); }
.pp-wgk-knob-stage:focus-visible { box-shadow: 0 0 0 2px var(--wgk-accent), 0 0 12px var(--wgk-accent); }
.pp-wgk-knob-svg { display: block; width: 100%; height: 100%; overflow: visible; }
.pp-wgk-knob-value { max-width: 100%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 1px 5px; border-radius: 4px; background: var(--wgk-value-bg); color: var(--wgk-accent); font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 8.5px; font-weight: 700; line-height: 1.4; text-align: center; box-shadow: inset 0 1px 2px rgba(0,0,0,0.45); }
.pp-wgk-fader { display: flex; flex-direction: column; align-items: center; gap: 4px; width: 100%; min-width: 0; user-select: none; -webkit-user-select: none; }
.pp-wgk-fader-label { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 8.5px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--wgk-ink-soft); line-height: 1.25; }
.pp-wgk-fader-stage { position: relative; width: 46px; max-width: 100%; height: var(--wgk-fader-h, 160px); border-radius: 12px; border: 1px solid var(--wgk-line); background: linear-gradient(90deg, rgba(0,0,0,0.35), rgba(255,255,255,0.04) 50%, rgba(0,0,0,0.35)); box-shadow: inset 0 2px 6px rgba(0,0,0,0.55); touch-action: none; cursor: ns-resize; outline: none; }
.pp-wgk-fader-stage:focus-visible { box-shadow: 0 0 0 2px var(--wgk-accent), inset 0 2px 6px rgba(0,0,0,0.55); }
.pp-wgk-fader-slot { position: absolute; left: 50%; top: 12px; bottom: 12px; width: 5px; margin-left: -2.5px; border-radius: 3px; background: #06080c; box-shadow: inset 0 1px 3px rgba(0,0,0,0.9), 0 1px 0 rgba(255,255,255,0.08); overflow: hidden; }
.pp-wgk-fader-fill { position: absolute; left: 0; right: 0; bottom: 0; height: 50%; border-radius: 3px; background: linear-gradient(0deg, var(--wgk-accent), color-mix(in srgb, var(--wgk-accent) 38%, #0b1220)); box-shadow: 0 0 10px var(--wgk-accent); opacity: 0.85; }
.pp-wgk-fader-ticks { position: absolute; inset: 10px 4px; pointer-events: none; background: repeating-linear-gradient(0deg, transparent 0 14px, var(--wgk-line) 14px 15px); opacity: 0.55; }
.pp-wgk-fader-thumb { position: absolute; left: 50%; width: 36px; height: 22px; margin-left: -18px; margin-bottom: -11px; bottom: 50%; border-radius: 6px; border: 1px solid rgba(255,255,255,0.28); background: linear-gradient(180deg, #f0f3f7 0%, #a9b1bc 38%, #4d5663 46%, #2a3039 62%, #6a7480 100%); box-shadow: 0 3px 7px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.65); pointer-events: none; }
.pp-wgk-fader-thumb::after { content: ""; position: absolute; left: 7px; right: 7px; top: 10px; height: 2px; border-radius: 1px; background: var(--wgk-accent); box-shadow: 0 0 7px var(--wgk-accent); }
.pp-wgk-fader-value { max-width: 100%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 1px 5px; border-radius: 4px; background: var(--wgk-value-bg); color: var(--wgk-accent); font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 8.5px; font-weight: 700; line-height: 1.4; text-align: center; }
.pp-wgk-switch { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.pp-wgk-switch-label { font-size: 8px; font-weight: 700; letter-spacing: 0.15em; text-transform: uppercase; color: var(--wgk-ink-soft); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-wgk-switch-btn { display: flex; align-items: center; justify-content: space-between; gap: 7px; width: 100%; min-width: 0; min-height: 38px; padding: 5px 8px; border-radius: 9px; border: 1px solid var(--wgk-line); background: linear-gradient(180deg, rgba(255,255,255,0.07), rgba(0,0,0,0.24)); color: var(--wgk-ink); font-family: inherit; cursor: pointer; touch-action: manipulation; box-shadow: inset 0 1px 0 rgba(255,255,255,0.12), 0 2px 4px rgba(0,0,0,0.28); }
.pp-wgk-switch-btn:focus-visible { outline: 2px solid var(--wgk-accent); outline-offset: 2px; }
.pp-wgk-switch-rail { position: relative; flex: none; width: 40px; height: 21px; border-radius: 999px; background: linear-gradient(180deg, #10141b, #262d38); box-shadow: inset 0 2px 4px rgba(0,0,0,0.7), 0 1px 0 rgba(255,255,255,0.12); transition: background 140ms ease, box-shadow 140ms ease; }
.pp-wgk-switch-knob { position: absolute; top: 2px; left: 2px; width: 17px; height: 17px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #ffffff, #b6bdc8 55%, #535c69); box-shadow: 0 2px 4px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.8); transition: transform 140ms ease; }
.pp-wgk-switch-btn[aria-checked="true"] .pp-wgk-switch-knob { transform: translateX(19px); }
.pp-wgk-switch-btn[aria-checked="true"] .pp-wgk-switch-rail { background: color-mix(in srgb, var(--wgk-accent) 55%, #0a1320); box-shadow: inset 0 2px 4px rgba(0,0,0,0.45), 0 0 9px color-mix(in srgb, var(--wgk-accent) 48%, transparent); }
.pp-wgk-switch-text { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: right; font-size: 8.5px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: var(--wgk-ink); }
.pp-wgk-btns { display: grid; grid-template-columns: repeat(var(--wgk-btn-cols, 2), minmax(0, 1fr)); gap: 4px; min-width: 0; }
.pp-wgk-btn { min-width: 0; min-height: 34px; padding: 0 4px; border-radius: 8px; border: 1px solid var(--wgk-line); background: linear-gradient(180deg, rgba(255,255,255,0.07), rgba(0,0,0,0.2)); color: var(--wgk-ink-soft); font-family: inherit; font-size: 9px; font-weight: 700; letter-spacing: 0.04em; cursor: pointer; touch-action: manipulation; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; box-shadow: inset 0 1px 0 rgba(255,255,255,0.09), 0 2px 4px rgba(0,0,0,0.24); }
.pp-wgk-btn:focus-visible { outline: 2px solid var(--wgk-accent); outline-offset: 1px; }
.pp-wgk-btns--pill .pp-wgk-btn { border-radius: 999px; }
.pp-wgk-btns--key .pp-wgk-btn { min-height: 31px; border-radius: 6px; font-family: "JetBrains Mono", ui-monospace, monospace; }
.pp-wgk-btns--push .pp-wgk-btn { min-height: 41px; border-radius: 5px; padding: 0 2px; font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 9.5px; letter-spacing: 0.02em; border-color: rgba(255,255,255,0.16); background: linear-gradient(180deg, #3a3f47 0%, #1c2026 45%, #0d0f12 100%); box-shadow: inset 0 1px 0 rgba(255,255,255,0.22), 0 3px 5px rgba(0,0,0,0.55); }
.pp-wgk-btns--push .pp-wgk-btn[aria-pressed="true"] { background: linear-gradient(180deg, color-mix(in srgb, var(--wgk-accent) 72%, #fff 8%), color-mix(in srgb, var(--wgk-accent) 52%, #000 25%)); border-color: var(--wgk-accent); color: #061018; box-shadow: inset 0 1px 0 rgba(255,255,255,0.55), 0 0 12px color-mix(in srgb, var(--wgk-accent) 55%, transparent); }
.pp-wgk-btns--push .pp-wgk-btn[aria-pressed="true"] span { color: #061018; }
.pp-wgk-ledmeter { display: inline-flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; }
.pp-wgk-ledmeter-label { font-size: 7.5px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--wgk-ink-soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.pp-wgk-ledmeter-track { display: flex; gap: 2px; padding: 3px; border-radius: 5px; border: 1px solid var(--wgk-line); background: rgba(0,0,0,0.46); box-shadow: inset 0 2px 5px rgba(0,0,0,0.7); }
.pp-wgk-ledmeter--vertical .pp-wgk-ledmeter-track { flex-direction: column-reverse; width: var(--wgk-led-w, 18px); }
.pp-wgk-ledmeter--vertical .pp-wgk-led { width: 100%; height: 4px; border-radius: 1px; }
.pp-wgk-ledmeter--horizontal .pp-wgk-ledmeter-track { flex-direction: row; height: var(--wgk-led-h, 14px); }
.pp-wgk-ledmeter--horizontal .pp-wgk-led { flex: 1 1 0; min-width: 2px; height: 100%; border-radius: 1px; }
`;
var CAP_STOPS = {
  obsidian: ["#556174", "#1c232d", "#06090d"],
  black: ["#3a3f47", "#171a1f", "#040506"],
  bakelite: ["#6a4934", "#2c1a10", "#0c0704"],
  aluminum: ["#ffffff", "#cdd2d8", "#767e88"],
  red: ["#ffb0a1", "#b72820", "#490b08"],
  blue: ["#a8ddff", "#2063b6", "#081d3f"],
  green: ["#a5f4b8", "#1e8a49", "#073318"],
  navy: ["#6a82b1", "#152646", "#060c19"],
  cream: ["#fff9ea", "#ddcba8", "#7e6e55"]
};
function polar(cx, cy, radius, deg) {
  const rad = (deg - 90) * Math.PI / 180;
  return { x: cx + Math.cos(rad) * radius, y: cy + Math.sin(rad) * radius };
}
function arcPath(cx, cy, radius, startDeg, endDeg) {
  const start = polar(cx, cy, radius, startDeg);
  const end = polar(cx, cy, radius, endDeg);
  const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${large} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}
function makeKnobSvg(cap, accent, pointerColor, uid) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("class", "pp-wgk-knob-svg");
  svg.setAttribute("aria-hidden", "true");
  const stops = CAP_STOPS[cap] || CAP_STOPS.obsidian;
  const ticks = [];
  for (let i = 0; i <= 12; i++) {
    const deg = -135 + 270 * i / 12;
    const major = i % 2 === 0;
    const p0 = polar(50, 50, major ? 45.5 : 46.2, deg);
    const p1 = polar(50, 50, major ? 49 : 48.2, deg);
    ticks.push(`<line x1="${p0.x.toFixed(2)}" y1="${p0.y.toFixed(2)}" x2="${p1.x.toFixed(2)}" y2="${p1.y.toFixed(2)}" stroke="rgba(160,175,195,${major ? 0.42 : 0.22})" stroke-width="${major ? 1.5 : 1}" stroke-linecap="round"/>`);
  }
  svg.innerHTML = `
    <defs>
      <radialGradient id="wgk-body-${uid}" cx="34%" cy="28%" r="78%">
        <stop offset="0%" stop-color="${stops[0]}"/>
        <stop offset="46%" stop-color="${stops[1]}"/>
        <stop offset="100%" stop-color="${stops[2]}"/>
      </radialGradient>
      <filter id="wgk-glow-${uid}" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="2.3" result="blur"/>
        <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <circle cx="50" cy="50" r="41.5" fill="rgba(0,0,0,0.2)"/>
    <g>${ticks.join("")}</g>
    <path d="${arcPath(50, 50, 41.5, -135, 135)}" fill="none" stroke="rgba(140,155,175,0.24)" stroke-width="4" stroke-linecap="round"/>
    <path class="pp-wgk-knob-arc-glow" d="" fill="none" stroke="${accent}" stroke-width="5.2" stroke-linecap="round" filter="url(#wgk-glow-${uid})" opacity="0.72"/>
    <path class="pp-wgk-knob-arc" d="" fill="none" stroke="${accent}" stroke-width="2.8" stroke-linecap="round"/>
    <circle cx="50" cy="50" r="29" fill="rgba(0,0,0,0.45)"/>
    <circle cx="50" cy="50" r="27.5" fill="url(#wgk-body-${uid})" stroke="rgba(0,0,0,0.6)" stroke-width="1.2"/>
    <circle cx="50" cy="50" r="27.5" fill="none" stroke="rgba(255,255,255,0.24)" stroke-width="0.9"/>
    <circle cx="50" cy="50" r="20.5" fill="none" stroke="rgba(255,255,255,0.13)" stroke-width="0.8"/>
    <g class="pp-wgk-knob-pointer" transform="rotate(-135 50 50)">
      <line x1="50" y1="25.5" x2="50" y2="36.5" stroke="${pointerColor}" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="50" cy="24.2" r="2.2" fill="${accent}"/>
    </g>
  `;
  return svg;
}
function createFaceplate(options) {
  ensureGuiStyles("pp-wgk-base", BASE_CSS);
  const root = document.createElement("div");
  root.className = `pp-wgk pp-wgk--${options.variant || "obsidian"}${options.borderless ? " pp-wgk--borderless" : ""}`;
  if (options.accent) root.style.setProperty("--wgk-accent", options.accent);
  if (options.screws !== false && !options.borderless) {
    for (const corner of ["tl", "tr", "bl", "br"]) {
      const screw = document.createElement("span");
      screw.className = `pp-wgk-screw pp-wgk-screw--${corner}`;
      root.appendChild(screw);
    }
  }
  const header = document.createElement("div");
  header.className = "pp-wgk-head";
  const titleWrap = document.createElement("div");
  titleWrap.className = "pp-wgk-title-wrap";
  if (options.title) {
    const kicker = document.createElement("span");
    kicker.className = "pp-wgk-kicker";
    kicker.textContent = options.brand || "PocketProd \xB7 WAM 2.0";
    titleWrap.appendChild(kicker);
  }
  const titleEl = document.createElement("span");
  titleEl.className = "pp-wgk-title";
  const dot = document.createElement("span");
  dot.className = "pp-wgk-title-dot";
  const titleText = document.createElement("span");
  titleText.textContent = options.title;
  titleText.style.minWidth = "0";
  titleText.style.overflow = "hidden";
  titleText.style.textOverflow = "ellipsis";
  titleEl.append(dot, titleText);
  titleWrap.appendChild(titleEl);
  header.appendChild(titleWrap);
  if (options.subtitle) {
    const subtitle = centeredText(options.subtitle);
    subtitle.className = "pp-wgk-subtitle";
    header.appendChild(subtitle);
  }
  root.appendChild(header);
  let taglineEl = null;
  if (options.tagline) {
    taglineEl = document.createElement("div");
    taglineEl.className = "pp-wgk-tagline";
    taglineEl.textContent = options.tagline;
    root.appendChild(taglineEl);
  }
  const body = document.createElement("div");
  body.className = "pp-wgk-body";
  root.appendChild(body);
  return { root, body, header, titleEl, taglineEl };
}
function createGrid(columns = 2, options = {}) {
  ensureGuiStyles("pp-wgk-base", BASE_CSS);
  const grid = document.createElement("div");
  grid.className = "pp-wgk-grid";
  grid.style.setProperty("--wgk-cols", String(columns));
  if (options.gap) grid.style.setProperty("--wgk-gap", options.gap);
  if (options.narrowCols) {
    grid.dataset.narrow = "true";
    grid.style.setProperty("--wgk-narrow", String(options.narrowCols));
  }
  return grid;
}
function createSectionTitle(text) {
  ensureGuiStyles("pp-wgk-base", BASE_CSS);
  const el = document.createElement("div");
  el.className = "pp-wgk-section";
  el.textContent = text;
  return el;
}
function createPanel(className = "") {
  ensureGuiStyles("pp-wgk-base", BASE_CSS);
  const el = document.createElement("div");
  el.className = `pp-wgk-panel${className ? ` ${className}` : ""}`;
  return el;
}
var knobUid = 0;
function createKnob(node, rawInfo, initialValue, options = {}) {
  ensureGuiStyles("pp-wgk-base", BASE_CSS);
  knobUid += 1;
  const info = {
    ...rawInfo || {},
    id: rawInfo && typeof rawInfo.id === "string" && rawInfo.id || `param-${knobUid}`,
    minValue: Number.isFinite(rawInfo?.minValue) ? rawInfo?.minValue : 0,
    maxValue: Number.isFinite(rawInfo?.maxValue) ? rawInfo?.maxValue : 1,
    defaultValue: Number.isFinite(rawInfo?.defaultValue) ? rawInfo?.defaultValue : 0
  };
  if (options.label) info.label = options.label;
  if (options.format) info.format = options.format;
  const accent = options.accent || "#22d3ee";
  const size = options.size || 70;
  const cap = options.cap || "obsidian";
  const pointerColor = options.pointerColor || (cap === "aluminum" || cap === "cream" ? "#1b2028" : "#f1f5fb");
  const label = info.label || info.id;
  const wrap = document.createElement("div");
  wrap.className = "pp-wgk-knob";
  wrap.style.setProperty("--wgk-knob-size", `${size}px`);
  wrap.style.setProperty("--wgk-accent", accent);
  if (options.showLabel !== false) {
    const labelEl = centeredText(label.toUpperCase());
    labelEl.className = "pp-wgk-knob-label";
    labelEl.title = label;
    wrap.appendChild(labelEl);
  }
  const stage = document.createElement("div");
  stage.className = "pp-wgk-knob-stage";
  stage.tabIndex = 0;
  stage.setAttribute("role", "slider");
  stage.setAttribute("aria-label", label);
  const svg = makeKnobSvg(cap, accent, pointerColor, knobUid);
  stage.appendChild(svg);
  wrap.appendChild(stage);
  let valueEl = null;
  if (options.showValue !== false) {
    valueEl = centeredText("");
    valueEl.className = "pp-wgk-knob-value";
    wrap.appendChild(valueEl);
  }
  const arcEl = svg.querySelector(".pp-wgk-knob-arc");
  const glowEl = svg.querySelector(".pp-wgk-knob-arc-glow");
  const pointerEl = svg.querySelector(".pp-wgk-knob-pointer");
  const min = Number(info.minValue);
  const max = Number(info.maxValue);
  const def = Number(info.defaultValue);
  let value = denormalizeParam(info, normalizeParam(info, Number.isFinite(initialValue) ? initialValue : def));
  const paint = () => {
    const norm = normalizeParam(info, value);
    const angle = -135 + norm * 270;
    if (arcEl && glowEl) {
      if (norm > 4e-3) {
        const d = arcPath(50, 50, 41.5, -135, angle);
        arcEl.setAttribute("d", d);
        glowEl.setAttribute("d", d);
        arcEl.style.opacity = "1";
        glowEl.style.opacity = "0.7";
      } else {
        arcEl.setAttribute("d", "");
        glowEl.setAttribute("d", "");
      }
    }
    if (pointerEl) pointerEl.setAttribute("transform", `rotate(${angle.toFixed(2)} 50 50)`);
    if (valueEl) valueEl.textContent = formatParam(info, value);
    stage.setAttribute("aria-valuemin", String(min));
    stage.setAttribute("aria-valuemax", String(max));
    stage.setAttribute("aria-valuenow", String(value));
    stage.setAttribute("aria-valuetext", formatParam(info, value));
  };
  const setValue = (next, write = false) => {
    if (!Number.isFinite(next)) return;
    const quant = denormalizeParam(info, normalizeParam(info, next));
    if (!write && Math.abs(quant - value) < 1e-12) {
      paint();
      return;
    }
    value = quant;
    paint();
    if (write) {
      if (options.onInput) options.onInput(value);
      else sendParameter(node, info.id, value);
    }
  };
  const changeNorm = (norm, write = false) => setValue(denormalizeParam(info, clamp01(norm)), write);
  let drag = null;
  stage.addEventListener("pointerdown", (event) => {
    if (event.button !== void 0 && event.button !== 0) return;
    drag = { pointerId: event.pointerId, startY: event.clientY, startNorm: normalizeParam(info, value) };
    try {
      stage.setPointerCapture(event.pointerId);
    } catch {
    }
    stage.style.cursor = "grabbing";
    stage.focus({ preventScroll: true });
    event.preventDefault();
  });
  stage.addEventListener("pointermove", (event) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const range = event.shiftKey ? 480 : 150;
    changeNorm(drag.startNorm + (drag.startY - event.clientY) / range, true);
  });
  const endDrag = (event) => {
    if (!drag || event && drag.pointerId !== event.pointerId) return;
    drag = null;
    stage.style.cursor = "ns-resize";
  };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);
  stage.addEventListener("lostpointercapture", endDrag);
  stage.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const norm = normalizeParam(info, value);
      const delta = (event.deltaY < 0 ? 1 : -1) * (event.shiftKey ? 8e-3 : 0.025);
      changeNorm(norm + delta, true);
    },
    { passive: false }
  );
  stage.addEventListener("dblclick", () => setValue(def, true));
  stage.addEventListener("keydown", (event) => {
    let norm = normalizeParam(info, value);
    if (event.key === "ArrowUp" || event.key === "ArrowRight") norm += event.shiftKey ? 0.1 : 0.02;
    else if (event.key === "ArrowDown" || event.key === "ArrowLeft") norm -= event.shiftKey ? 0.1 : 0.02;
    else if (event.key === "PageUp") norm += 0.1;
    else if (event.key === "PageDown") norm -= 0.1;
    else if (event.key === "Home") norm = 0;
    else if (event.key === "End") norm = 1;
    else return;
    event.preventDefault();
    changeNorm(norm, true);
  });
  paint();
  return {
    el: wrap,
    info,
    getValue: () => value,
    setValue,
    setFromCode: (next) => {
      if (!Number.isFinite(next)) return;
      value = denormalizeParam(info, normalizeParam(info, next));
      paint();
    }
  };
}
function createSwitch(label, choices, initialIndex, options = {}) {
  ensureGuiStyles("pp-wgk-base", BASE_CSS);
  const accent = options.accent || "#22d3ee";
  const list = choices.length ? choices : ["Off", "On"];
  let index = clamp(Math.round(initialIndex), 0, list.length - 1);
  const wrap = document.createElement("div");
  wrap.className = "pp-wgk-switch";
  wrap.style.setProperty("--wgk-accent", accent);
  const labelEl = centeredText(label.toUpperCase());
  labelEl.className = "pp-wgk-switch-label";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "pp-wgk-switch-btn";
  btn.setAttribute("role", "switch");
  btn.setAttribute("aria-label", options.ariaLabel || label);
  const rail = document.createElement("span");
  rail.className = "pp-wgk-switch-rail";
  const knob = document.createElement("span");
  knob.className = "pp-wgk-switch-knob";
  rail.appendChild(knob);
  const text = document.createElement("span");
  text.className = "pp-wgk-switch-text";
  btn.append(rail, text);
  wrap.append(labelEl, btn);
  const paint = () => {
    const on = list.length === 2 ? index === 1 : index > 0;
    btn.setAttribute("aria-checked", String(on));
    text.textContent = list[index] || "";
    const next = list.length === 2 ? list[1 - index] : list[(index + 1) % list.length];
    btn.title = next ? `Switch to ${next}` : label;
  };
  btn.addEventListener("click", () => {
    index = list.length === 2 ? 1 - index : (index + 1) % list.length;
    paint();
    if (options.onChange) options.onChange(index);
  });
  paint();
  return {
    el: wrap,
    getIndex: () => index,
    setIndex: (next, fire = false) => {
      const clamped = clamp(Math.round(next), 0, list.length - 1);
      if (clamped === index) {
        paint();
        return;
      }
      index = clamped;
      paint();
      if (fire && options.onChange) options.onChange(index);
    }
  };
}

// plugins-src/clearshift-vocal-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("ClearShift GUI could not read parameters", err);
  }
  const infos = /* @__PURE__ */ new Map();
  for (const info of Object.values(infoMap)) {
    if (!info || typeof info !== "object") continue;
    const id = typeof info.id === "string" && info.id ? info.id : "";
    if (id) infos.set(id, { ...info, id });
  }
  const initial = (id) => {
    const value = values[id]?.value;
    return Number.isFinite(value) ? value : infos.get(id)?.defaultValue ?? 0;
  };
  const send = (id, value) => {
    if (!infos.get(id)) return;
    Promise.resolve(node.setParameterValues({ [id]: { id, value, normalized: false } })).catch(() => void 0);
  };
  const sendMany = (payload) => Promise.resolve(node.setParameterValues(payload)).catch(() => void 0);
  const signed = (value, digits = 0) => `${value >= 0 ? "+" : ""}${Number(value).toFixed(digits)}`;
  const fmtPct = (value) => `${Math.round(value * 100)}%`;
  const fmtCt = (value) => `${signed(Math.round(value), 0)} ct`;
  const fmtSt = (value) => `${signed(value, 1)} st`;
  const plate = createFaceplate({
    title: "ClearShift Vocal",
    subtitle: "GRAIN PITCH SHIFTER",
    tagline: "Overlap-add grain shifter. Keep the voice crisp while pitch and formant move.",
    accent: "#5ce1b9",
    variant: "obsidian",
    screws: true
  });
  const root = plate.root;
  const body = plate.body;
  root.classList.add("pp-cs");
  root.style.background = "radial-gradient(120% 90% at 20% 0%, rgba(13,148,136,0.30), transparent 58%), linear-gradient(160deg, #071b1c 0%, #040d0e 52%, #08201f 100%)";
  root.style.borderColor = "rgba(92,225,185,0.24)";
  root.style.setProperty("--wgk-ink", "#eafff9");
  root.style.setProperty("--wgk-ink-soft", "#8cb8ae");
  root.style.setProperty("--wgk-line", "rgba(92,225,185,0.2)");
  root.style.setProperty("--wgk-inset", "rgba(2,12,13,0.42)");
  ensureGuiStyles(
    "pp-cs-style",
    `.pp-cs::before{display:none !important;}
.pp-cs .pp-wgk-title-wrap{flex-basis:100%;}
.pp-cs .pp-wgk-subtitle{text-align:left;color:#5ce1b9;}
.pp-cs .pp-wgk-tagline{color:#8cb8ae;}
.pp-cs-canvas{display:block;width:100%;height:auto;border-radius:12px;border:1px solid rgba(92,225,185,0.22);background:#031012;box-shadow:inset 0 1px 0 rgba(255,255,255,0.06),0 8px 18px rgba(0,0,0,0.4);}
.pp-cs-strip{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:9px;border:1px solid rgba(92,225,185,0.2);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;}
.pp-cs-strip span:first-child{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9px;font-weight:700;color:#eafff9;letter-spacing:0.02em;}
.pp-cs-strip span:last-child{flex:none;white-space:nowrap;font-size:8px;font-weight:700;color:#5ce1b9;letter-spacing:0.06em;}
.pp-cs-stepper{display:grid;grid-template-columns:44px minmax(0,1fr) 44px auto;gap:6px;align-items:stretch;min-width:0;}
.pp-cs-stepbtn{min-height:46px;padding:0;border-radius:10px;border:1px solid rgba(92,225,185,0.32);background:rgba(92,225,185,0.10);color:#b7f5e4;font-family:inherit;font-size:20px;font-weight:700;line-height:1;cursor:pointer;touch-action:manipulation;}
.pp-cs-stepbtn:disabled{opacity:0.35;}
.pp-cs-reset{min-height:46px;min-width:46px;padding:0 10px;border-radius:10px;border:1px solid rgba(255,255,255,0.12);background:rgba(255,255,255,0.04);color:#9fb5b0;font-family:inherit;font-size:10px;font-weight:700;cursor:pointer;touch-action:manipulation;}
.pp-cs-stepdisplay{min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:4px 6px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:rgba(0,0,0,0.28);}
.pp-cs-stepvalue{font-family:"JetBrains Mono",ui-monospace,monospace;font-size:19px;font-weight:700;color:#eafff9;letter-spacing:0.02em;line-height:1.2;white-space:nowrap;}
.pp-cs-stepsub{font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8px;letter-spacing:0.06em;text-transform:uppercase;color:#7fa99e;line-height:1.25;white-space:nowrap;}
.pp-cs-lock{display:flex;align-items:center;justify-content:space-between;gap:9px;padding:8px 9px;}
.pp-cs-lockcopy{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 auto;}
.pp-cs-locktitle{font-size:10px;font-weight:700;color:#eafff9;letter-spacing:0.02em;}
.pp-cs-lockhint{font-size:8.5px;line-height:1.3;color:#7fa99e;}
.pp-cs-lock .pp-wgk-switch{flex:0 0 auto;min-width:96px;max-width:122px;}
@media (max-width:350px){.pp-cs .pp-wgk-title{font-size:20px;letter-spacing:0.03em;}}`
  );
  const state = {
    semitones: Math.max(-12, Math.min(12, Math.round(initial("semitones")))),
    cents: initial("cents"),
    formant: initial("formant"),
    formantLock: initial("formantLock") >= 0.5,
    smoothness: initial("smoothness"),
    mix: initial("mix")
  };
  const strip = document.createElement("div");
  strip.className = "pp-cs-strip";
  const stripMain = document.createElement("span");
  const stripRight = document.createElement("span");
  strip.append(stripMain, stripRight);
  body.appendChild(strip);
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 214;
  canvas.className = "pp-cs-canvas";
  canvas.setAttribute("aria-label", "ClearShift grain window visualizer");
  body.appendChild(canvas);
  const stepper = document.createElement("div");
  stepper.className = "pp-cs-stepper";
  const makeStepBtn = (label, aria) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pp-cs-stepbtn";
    btn.textContent = label;
    btn.setAttribute("aria-label", aria);
    return btn;
  };
  const minusBtn = makeStepBtn("\u2212", "Semitone down");
  const plusBtn = makeStepBtn("+", "Semitone up");
  const stepDisplay = document.createElement("div");
  stepDisplay.className = "pp-cs-stepdisplay";
  const stepValue = document.createElement("span");
  stepValue.className = "pp-cs-stepvalue";
  const stepSub = document.createElement("span");
  stepSub.className = "pp-cs-stepsub";
  stepDisplay.append(stepValue, stepSub);
  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "pp-cs-reset";
  resetBtn.textContent = "Reset";
  resetBtn.setAttribute("aria-label", "Reset pitch to zero");
  stepper.append(minusBtn, stepDisplay, plusBtn, resetBtn);
  body.appendChild(stepper);
  const lockPanel = createPanel("pp-cs-lock");
  const lockCopy = document.createElement("div");
  lockCopy.className = "pp-cs-lockcopy";
  const lockTitle = document.createElement("span");
  lockTitle.className = "pp-cs-locktitle";
  lockTitle.textContent = "Formant Anchor";
  const lockHint = document.createElement("span");
  lockHint.className = "pp-cs-lockhint";
  lockHint.textContent = "Anchor formants so high shifts stay natural.";
  lockCopy.append(lockTitle, lockHint);
  const lockSwitch = createSwitch("Formant Lock", ["Free", "Locked"], state.formantLock ? 1 : 0, {
    accent: "#5ce1b9",
    ariaLabel: "Formant lock",
    onChange: (index) => {
      state.formantLock = index === 1;
      send("formantLock", state.formantLock ? 1 : 0);
      paintReadout();
    }
  });
  lockPanel.append(lockCopy, lockSwitch.el);
  body.appendChild(lockPanel);
  let semiKnob = null;
  let centsKnob = null;
  let lastMain = "";
  let lastRight = "";
  const paintReadout = () => {
    const total = state.semitones + state.cents / 100;
    const main = `SHIFT ${signed(total, 2)} st \xB7 FORMANT ${signed(state.formant, 1)} st`;
    if (main !== lastMain) {
      lastMain = main;
      stripMain.textContent = main;
      stripMain.title = main;
    }
    const right = `${state.formantLock ? "LOCKED" : "FREE"} \xB7 MIX ${Math.round(state.mix * 100)}%`;
    if (right !== lastRight) {
      lastRight = right;
      stripRight.textContent = right;
    }
  };
  const paintStepper = () => {
    const semis = Math.round(state.semitones);
    const cts = Math.round(state.cents);
    stepValue.textContent = `${signed(semis, 0)} st`;
    stepSub.textContent = `SHIFT ${signed(semis + cts / 100, 2)} st`;
    minusBtn.disabled = semis <= -12;
    plusBtn.disabled = semis >= 12;
    minusBtn.style.opacity = minusBtn.disabled ? "0.35" : "1";
    plusBtn.style.opacity = plusBtn.disabled ? "0.35" : "1";
  };
  const setSemitones = (next) => {
    const value = Math.max(-12, Math.min(12, Math.round(next)));
    if (value === Math.round(state.semitones)) return;
    state.semitones = value;
    if (semiKnob) semiKnob.setFromCode(value);
    paintStepper();
    paintReadout();
    send("semitones", value);
  };
  minusBtn.addEventListener("click", () => setSemitones(state.semitones - 1));
  plusBtn.addEventListener("click", () => setSemitones(state.semitones + 1));
  resetBtn.addEventListener("click", () => {
    state.semitones = 0;
    state.cents = 0;
    if (semiKnob) semiKnob.setFromCode(0);
    if (centsKnob) centsKnob.setFromCode(0);
    paintStepper();
    paintReadout();
    sendMany({
      semitones: { id: "semitones", value: 0, normalized: false },
      cents: { id: "cents", value: 0, normalized: false }
    });
  });
  body.appendChild(createSectionTitle("Vocal Shifter"));
  const grid = createGrid(3, { gap: "10px 8px", narrowCols: 2 });
  const knobById = /* @__PURE__ */ new Map();
  const controls = [];
  const handleChange = (id, rawValue) => {
    let value = rawValue;
    if (id === "semitones") value = Math.max(-12, Math.min(12, Math.round(value)));
    if (id === "cents") value = Math.max(-100, Math.min(100, value));
    if (id in state) state[id] = value;
    send(id, value);
    if (id === "semitones" || id === "cents") paintStepper();
    paintReadout();
  };
  const addKnob = (id, accent, format, cap = "obsidian", size = 58, label) => {
    const info = infos.get(id);
    if (!info) return null;
    const knob = createKnob(node, info, initial(id), {
      accent,
      size,
      cap,
      format,
      label,
      onInput: (value) => handleChange(id, value)
    });
    knobById.set(id, knob);
    controls.push(knob);
    grid.appendChild(knob.el);
    return knob;
  };
  semiKnob = addKnob("semitones", "#5ce1b9", (value) => `${signed(Math.round(value), 0)} st`, "obsidian");
  centsKnob = addKnob("cents", "#5ce1b9", fmtCt, "obsidian");
  addKnob("formant", "#8ab4ff", fmtSt, "navy");
  addKnob("smoothness", "#fbbf24", fmtPct, "aluminum", 58, "Smoothness");
  addKnob("mix", "#f2ede2", fmtPct, "bakelite");
  body.appendChild(grid);
  paintStepper();
  paintReadout();
  const onAutomation = (event) => {
    const data = event && event.detail && event.detail.data;
    if (!data || !data.id) return;
    const info = infos.get(data.id);
    if (!info) return;
    let value = Number(data.value);
    if (!Number.isFinite(value)) return;
    if (data.normalized) value = info.minValue + value * (info.maxValue - info.minValue);
    if (data.id === "formantLock") {
      state.formantLock = value >= 0.5;
      lockSwitch.setIndex(state.formantLock ? 1 : 0);
      paintReadout();
      return;
    }
    const knob = knobById.get(data.id);
    if (!knob) return;
    if (data.id === "semitones") value = Math.max(-12, Math.min(12, Math.round(value)));
    knob.setFromCode(value);
    if (data.id in state) state[data.id] = value;
    if (data.id === "semitones" || data.id === "cents") paintStepper();
    paintReadout();
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let alive = true;
  let t = 0;
  let grainScroll = 0;
  const roundRect = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    paintReadout();
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const meter = typeof node.getMeterState === "function" ? node.getMeterState() : {};
      const active = Boolean(meter.active);
      const lat = Number.isFinite(meter.lat) ? meter.lat : 20;
      const total = state.semitones + state.cents / 100;
      const ratio = Number.isFinite(meter.ratio) ? meter.ratio : Math.pow(2, total / 12);
      const shiftPos = Number.isFinite(meter.semis) ? meter.semis : total;
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#061a1c");
      bg.addColorStop(0.55, "#031011");
      bg.addColorStop(1, "#082322");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(w * 0.5, h * 0.36, 8, w * 0.5, h * 0.36, w * 0.64);
      glow.addColorStop(0, `rgba(92,225,185,${0.12 + 0.05 * Math.sin(t * 1.4)})`);
      glow.addColorStop(0.55, "rgba(92,225,185,0.03)");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(92,225,185,0.08)";
      for (let i = 1; i < 5; i++) {
        const y = h / 5 * i;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      for (let x = 48; x < w; x += 96) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      grainScroll = (grainScroll + 0.28 + state.smoothness * 0.55) % 1;
      const spacing = 74;
      const grainW = 128;
      const baseY = 158;
      const offset = grainScroll * spacing * 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      for (let k = -1; k < 9; k++) {
        const cx = k * spacing - offset + 44;
        ctx.beginPath();
        for (let i = 0; i <= 26; i++) {
          const u = i / 26;
          const x = cx - grainW / 2 + u * grainW;
          const win = 0.5 - 0.5 * Math.cos(Math.PI * 2 * u);
          const y = baseY - win * 40;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = "rgba(92,225,185,0.30)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.lineTo(cx + grainW / 2, baseY);
        ctx.lineTo(cx - grainW / 2, baseY);
        ctx.closePath();
        ctx.fillStyle = "rgba(92,225,185,0.045)";
        ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle = "rgba(92,225,185,0.18)";
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      ctx.lineTo(w, baseY);
      ctx.stroke();
      roundRect(100, 37, w - 200, 88, 14);
      ctx.fillStyle = "rgba(3,16,17,0.74)";
      ctx.fill();
      ctx.strokeStyle = "rgba(92,225,185,0.24)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = '700 38px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = active ? "#eafff9" : "#cfe9e2";
      ctx.shadowColor = active ? "rgba(92,225,185,0.55)" : "rgba(92,225,185,0.2)";
      ctx.shadowBlur = 12;
      ctx.fillText(`${signed(total, 2)} st`, w / 2, 73);
      ctx.shadowBlur = 0;
      ctx.font = '600 12px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = "#7fc9b8";
      ctx.fillText(`${signed(Math.round(state.cents), 0)} ct  \xB7  ${ratio.toFixed(3)}\xD7  \xB7  ${Math.round(lat)} ms`, w / 2, 104);
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = active ? "#5ce1b9" : "#4e7a70";
      ctx.fillText(active ? "\u25CF SHIFTING" : "\u25CB READY", 12, 19);
      ctx.textAlign = "right";
      ctx.fillStyle = "#567d74";
      ctx.fillText("GRAIN OLA \xB7 HANN", w - 12, 19);
      const leds = 25;
      const stripW = 170;
      const x0 = w / 2 - stripW / 2;
      const y0 = h - 31;
      const pos = Math.max(-12, Math.min(12, shiftPos));
      for (let i = 0; i < leds; i++) {
        const on = pos >= 0 ? i >= 12 && i <= 12 + Math.round(pos / 12 * 12) : i <= 12 && i >= 12 - Math.round(-pos / 12 * 12);
        const mid = i === 12;
        ctx.fillStyle = mid ? "rgba(255,255,255,0.42)" : on ? pos > 0 ? "#5ce1b9" : "#8ab4ff" : "rgba(255,255,255,0.09)";
        if (on) {
          ctx.shadowColor = pos > 0 ? "#5ce1b9" : "#8ab4ff";
          ctx.shadowBlur = 5;
        }
        ctx.fillRect(x0 + i * 6.8, y0, 4.4, 6);
        ctx.shadowBlur = 0;
      }
      ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = "left";
      ctx.fillStyle = "#567d74";
      ctx.fillText(`L / R \xB7 ${state.formantLock ? "LOCKED" : "FREE"}`, 12, h - 8);
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(183,245,228,0.72)";
      ctx.fillText(`GLIDE ${Math.round(state.smoothness * 100)}% \xB7 MIX ${Math.round(state.mix * 100)}%`, w - 12, h - 8);
      ctx.restore();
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
