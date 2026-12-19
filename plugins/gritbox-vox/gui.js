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
function createLedMeter(options = {}) {
  ensureGuiStyles("pp-wgk-base", BASE_CSS);
  const segments = Math.max(2, options.segments || 16);
  const orientation = options.orientation || "vertical";
  const accent = options.accent || "#4ade80";
  const warn = options.warn || "#fbbf24";
  const hot = options.hot || "#fb7185";
  const wrap = document.createElement("div");
  wrap.className = `pp-wgk-ledmeter pp-wgk-ledmeter--${orientation}`;
  const label = document.createElement("div");
  label.className = "pp-wgk-ledmeter-label";
  label.textContent = options.label || "VU";
  const track = document.createElement("div");
  track.className = "pp-wgk-ledmeter-track";
  if (orientation === "vertical") track.style.setProperty("--wgk-led-w", `${options.width || 18}px`);
  else track.style.setProperty("--wgk-led-h", `${options.height || 14}px`);
  const bars = [];
  for (let i = 0; i < segments; i++) {
    const bar = document.createElement("span");
    bar.className = "pp-wgk-led";
    bar.style.background = "rgba(255,255,255,0.07)";
    track.appendChild(bar);
    bars.push(bar);
  }
  wrap.append(label, track);
  const last = { level: -1, peak: -1 };
  const set = (level, peak = 0) => {
    const lv = clamp01(Number.isFinite(level) ? level : 0);
    const pk = clamp01(Number.isFinite(peak) ? peak : 0);
    if (Math.abs(lv - last.level) < 4e-3 && Math.abs(pk - last.peak) < 4e-3) return;
    last.level = lv;
    last.peak = pk;
    const lit = Math.round(lv * segments);
    const peakIdx = pk > 0.01 ? clamp(Math.round(pk * segments) - 1, 0, segments - 1) : -1;
    for (let i = 0; i < segments; i++) {
      const bar = bars[i];
      const t = (i + 0.5) / segments;
      const color = t > 0.86 ? hot : t > 0.66 ? warn : accent;
      const on = i < lit;
      const isPeak = i === peakIdx && i >= lit;
      if (on) {
        bar.style.background = color;
        bar.style.boxShadow = `0 0 6px ${color}`;
        bar.style.opacity = "1";
      } else if (isPeak) {
        bar.style.background = "#fff5f7";
        bar.style.boxShadow = `0 0 6px ${color}`;
        bar.style.opacity = "1";
      } else {
        bar.style.background = "rgba(255,255,255,0.07)";
        bar.style.boxShadow = "none";
        bar.style.opacity = "1";
      }
    }
  };
  set(0, 0);
  return { el: wrap, set };
}

// plugins-src/gritbox-vox-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("gritBox Vox GUI could not read parameters", err);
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
  const clamp012 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
  const ACCENT = "#fb923c";
  const plate = createFaceplate({
    title: "gritBox Vox",
    subtitle: "VOCAL COLOUR UNIT",
    tagline: "Underground vocal colour with preamp grit, radio bandpass, crush and slapback.",
    accent: ACCENT,
    variant: "console",
    screws: true
  });
  const root = plate.root;
  const body = plate.body;
  root.classList.add("pp-gbv");
  root.style.background = "radial-gradient(120% 90% at 18% 0%, rgba(251,146,60,0.22), transparent 56%), radial-gradient(90% 75% at 88% 0%, rgba(234,88,12,0.13), transparent 58%), linear-gradient(160deg, #2a1b12 0%, #130d09 52%, #1d120b 100%)";
  root.style.borderColor = "rgba(251,146,60,0.3)";
  root.style.setProperty("--wgk-ink", "#fff5ea");
  root.style.setProperty("--wgk-ink-soft", "#c4a78f");
  root.style.setProperty("--wgk-line", "rgba(251,146,60,0.22)");
  root.style.setProperty("--wgk-inset", "rgba(9,6,4,0.46)");
  root.style.setProperty("--wgk-value-bg", "rgba(10,6,3,0.84)");
  ensureGuiStyles(
    "pp-gbv-style",
    `.pp-gbv::before{display:none !important;}
.pp-gbv .pp-wgk-tagline{color:#d2b39a;}
.pp-gbv-canvas{display:block;width:100%;height:auto;border-radius:13px;border:1px solid rgba(251,146,60,0.34);background:#0e0906;box-shadow:inset 0 1px 0 rgba(255,255,255,0.08), 0 8px 22px rgba(0,0,0,0.46);}
.pp-gbv-chain{display:flex;align-items:center;gap:4px;flex-wrap:wrap;min-width:0;padding:5px 6px;border-radius:9px;border:1px solid rgba(251,146,60,0.2);background:rgba(0,0,0,0.3);}
.pp-gbv-pill{flex:1 1 auto;text-align:center;padding:5px 4px;border-radius:6px;border:1px solid rgba(255,255,255,0.07);background:rgba(255,255,255,0.025);font-family:"JetBrains Mono",ui-monospace,monospace;font-size:7.5px;font-weight:700;letter-spacing:0.06em;color:#8b7361;white-space:nowrap;transition:all 120ms linear;}
.pp-gbv-pill[data-on="true"]{border-color:rgba(251,146,60,0.42);background:rgba(251,146,60,0.1);color:#fdba74;}
.pp-gbv-pill[data-hot="true"]{border-color:#fb923c;background:rgba(251,146,60,0.28);color:#fff7ed;box-shadow:0 0 10px rgba(251,146,60,0.35);}
.pp-gbv-arrow{flex:none;font-size:9px;font-weight:700;color:#6f5745;}
.pp-gbv-meterrow{display:flex;align-items:stretch;gap:7px;min-width:0;}
.pp-gbv-meterpanel{display:flex;flex:1 1 auto;align-items:center;min-width:0;padding:7px 8px !important;border-radius:10px !important;background:linear-gradient(180deg, rgba(9,6,4,0.92), rgba(20,13,9,0.96)) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,0.05) !important;}
.pp-gbv-meterpanel .pp-wgk-ledmeter{width:100%;align-items:stretch;gap:3px;}
.pp-gbv-meterpanel .pp-wgk-ledmeter-track{width:100%;}
.pp-gbv-meterpanel .pp-wgk-ledmeter-label{text-align:left;color:#b89a83;}
.pp-gbv-led{flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;width:62px;min-height:44px;padding:4px 3px;border-radius:10px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.03);color:#a58b75;font-family:inherit;font-size:7px;font-weight:700;letter-spacing:0.08em;cursor:pointer;touch-action:manipulation;}
.pp-gbv-led-dot{width:9px;height:9px;border-radius:50%;background:#4a3a2e;transition:all 120ms linear;}
.pp-gbv-crushrow{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;}
.pp-gbv-crushrow .pp-wgk-switch{flex:none;}
.pp-gbv-hint{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px;text-align:right;}
.pp-gbv-hint b{font-size:8px;font-weight:700;letter-spacing:0.14em;color:#fdba74;}
.pp-gbv-hint span{font-size:8px;line-height:1.3;color:#9e8370;}
@media (max-width:350px){.pp-gbv .pp-wgk-title-wrap{flex-basis:100%;}.pp-gbv .pp-wgk-subtitle{text-align:left;}.pp-gbv-pill{font-size:7px;letter-spacing:0.03em;padding:5px 2px;}}`
  );
  const chain = document.createElement("div");
  chain.className = "pp-gbv-chain";
  const stageEls = {};
  const stageDefs = [
    ["preamp", "PREAMP"],
    ["radio", "RADIO BP"],
    ["crushStage", "CRUSH"],
    ["slap", "SLAPBACK"]
  ];
  stageDefs.forEach(([key, label], index) => {
    if (index > 0) {
      const arrow = document.createElement("span");
      arrow.className = "pp-gbv-arrow";
      arrow.textContent = "\u203A";
      chain.appendChild(arrow);
    }
    const pill = document.createElement("span");
    pill.className = "pp-gbv-pill";
    pill.textContent = label;
    chain.appendChild(pill);
    stageEls[key] = pill;
  });
  body.appendChild(chain);
  const canvas = document.createElement("canvas");
  canvas.width = 540;
  canvas.height = 206;
  canvas.className = "pp-gbv-canvas";
  canvas.setAttribute("aria-label", "gritBox Vox live preamp waveform, bandpass response and crush visualizer");
  body.appendChild(canvas);
  const meterRow = document.createElement("div");
  meterRow.className = "pp-gbv-meterrow";
  const meterPanel = createPanel("pp-gbv-meterpanel");
  const meter = createLedMeter({
    segments: 26,
    orientation: "horizontal",
    height: 12,
    accent: "#4ade80",
    warn: "#fbbf24",
    hot: "#fb7185",
    label: "Output Level"
  });
  meterPanel.appendChild(meter.el);
  const ledBtn = document.createElement("button");
  ledBtn.type = "button";
  ledBtn.className = "pp-gbv-led";
  ledBtn.setAttribute("aria-label", "Toggle crush");
  const ledDot = document.createElement("span");
  ledDot.className = "pp-gbv-led-dot";
  const ledText = document.createElement("span");
  ledText.textContent = "CRUSH OFF";
  ledBtn.append(ledDot, ledText);
  meterRow.append(meterPanel, ledBtn);
  body.appendChild(meterRow);
  let crushOn = initial("crush") >= 0.5;
  const crushSwitch = createSwitch("Crush", ["Off", "On"], crushOn ? 1 : 0, {
    accent: ACCENT,
    ariaLabel: "Crush toggle",
    onChange: (index) => {
      crushOn = index === 1;
      paintCrush();
      send("crush", index);
    }
  });
  const paintCrush = () => {
    crushSwitch.setIndex(crushOn ? 1 : 0, false);
    ledBtn.setAttribute("aria-pressed", String(crushOn));
    ledBtn.style.borderColor = crushOn ? "rgba(251,146,60,0.7)" : "rgba(255,255,255,0.1)";
    ledBtn.style.background = crushOn ? "rgba(251,146,60,0.16)" : "rgba(255,255,255,0.03)";
    ledBtn.style.color = crushOn ? "#fff7ed" : "#a58b75";
    ledDot.style.background = crushOn ? ACCENT : "#4a3a2e";
    ledDot.style.boxShadow = crushOn ? "0 0 9px #fb923c" : "none";
    ledText.textContent = crushOn ? "CRUSH ON" : "CRUSH OFF";
  };
  ledBtn.addEventListener("click", () => {
    crushOn = !crushOn;
    paintCrush();
    send("crush", crushOn ? 1 : 0);
  });
  body.appendChild(createSectionTitle("Vocal Colour"));
  const grid = createGrid(3, { narrowCols: 2, gap: "8px 6px" });
  const knobs = /* @__PURE__ */ new Map();
  const controls = [];
  const addKnob = (id, options) => {
    const info = infos.get(id);
    if (!info) return null;
    const knob = createKnob(node, info, initial(id), options);
    knobs.set(id, knob);
    controls.push(knob);
    grid.appendChild(knob.el);
    return knob;
  };
  addKnob("drive", { accent: "#fb923c", size: 64, cap: "obsidian", label: "Drive", format: (v) => `${Math.round(v * 100)}%` });
  addKnob("tone", { accent: "#fbbf24", size: 64, cap: "obsidian", label: "Tone", format: (v) => v >= 1e3 ? `${(v / 1e3).toFixed(2)} kHz` : `${Math.round(v)} Hz` });
  addKnob("crunch", { accent: "#f97316", size: 64, cap: "obsidian", label: "Crunch", format: (v) => `${Math.round(v * 100)}%` });
  addKnob("slapback", { accent: "#fdba74", size: 64, cap: "obsidian", label: "Slapback", format: (v) => `${Math.round(v * 100)}%` });
  addKnob("mix", { accent: "#f2ede2", size: 64, cap: "cream", label: "Mix", format: (v) => `${Math.round(v * 100)}%` });
  body.appendChild(grid);
  const crushRow = document.createElement("div");
  crushRow.className = "pp-gbv-crushrow";
  const hint = document.createElement("div");
  hint.className = "pp-gbv-hint";
  const hintTitle = document.createElement("b");
  hintTitle.textContent = "PREAMP GRIT \xB7 CRUSH";
  const hintSub = document.createElement("span");
  hintSub.textContent = "Bit-depth stair-step and sample hold";
  hint.append(hintTitle, hintSub);
  crushRow.append(crushSwitch.el, hint);
  body.appendChild(crushRow);
  const onAutomation = (event) => {
    const data = event && event.detail && event.detail.data;
    if (!data || !data.id) return;
    const info = infos.get(data.id);
    if (!info) return;
    let value = Number(data.value);
    if (!Number.isFinite(value)) return;
    if (data.normalized) value = info.minValue + value * (info.maxValue - info.minValue);
    if (data.id === "crush") {
      const next = value >= 0.5;
      if (next !== crushOn) {
        crushOn = next;
        paintCrush();
      }
      return;
    }
    const knob = knobs.get(data.id);
    if (knob) knob.setFromCode(value);
  };
  node.addEventListener("wam-automation", onAutomation);
  const val = (id, fallback = 0) => {
    const knob = knobs.get(id);
    const v = knob ? knob.getValue() : initial(id);
    return Number.isFinite(v) ? v : fallback;
  };
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let alive = true;
  let t = 0;
  let shownLevel = 0;
  let shownClip = 0;
  let lastChainKey = "";
  let lastCrushPaint = crushOn;
  const paintChain = (clip) => {
    const hot = clip > 0.22;
    const key = `${crushOn ? 1 : 0}|${hot ? 1 : 0}`;
    if (key === lastChainKey) return;
    lastChainKey = key;
    const set = (keyName, on, isHot) => {
      const el = stageEls[keyName];
      if (!el) return;
      el.dataset.on = on ? "true" : "false";
      el.dataset.hot = isHot ? "true" : "false";
    };
    set("preamp", true, hot);
    set("radio", true, false);
    set("crushStage", crushOn, crushOn && hot);
    set("slap", true, false);
  };
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    const meterState = typeof node.getMeterState === "function" ? node.getMeterState() : { level: 0, clipped: 0 };
    const targetLevel = clamp012(meterState.level);
    const targetClip = clamp012(meterState.clipped);
    shownLevel += (targetLevel - shownLevel) * (targetLevel > shownLevel ? 0.4 : 0.1);
    shownClip += (targetClip - shownClip) * 0.28;
    if (lastCrushPaint !== crushOn) {
      lastCrushPaint = crushOn;
      paintCrush();
    }
    meter.set(clamp012(shownLevel), clamp012(Math.max(shownLevel, shownClip)));
    paintChain(shownClip);
    if (!ctx) {
      raf = requestAnimationFrame(draw);
      return;
    }
    const w = canvas.width;
    const h = canvas.height;
    const drive = clamp012(val("drive", 0.45));
    const tone = Math.max(200, Math.min(5e3, val("tone", 1200)));
    const crunch = clamp012(val("crunch", 0.35));
    const slap = clamp012(val("slapback", 0.25));
    const mix = clamp012(val("mix", 1));
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#1a100a");
    bg.addColorStop(0.52, "#0e0805");
    bg.addColorStop(1, "#1b1009");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(251,146,60,0.08)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const y = 20 + (h - 54) / 6 * i;
      ctx.beginPath();
      ctx.moveTo(14, y);
      ctx.lineTo(w - 14, y);
      ctx.stroke();
    }
    for (let x = 60; x < w - 20; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 20);
      ctx.lineTo(x, h - 34);
      ctx.stroke();
    }
    const midY = 92;
    const waveAmp = 74;
    const echoDelay = 0.55 + slap * 1.35;
    const coeff = 0.05 + 0.9 * Math.pow(clamp012((tone - 200) / 4800), 0.7);
    const amp = (0.58 + 0.42 * Math.min(1, shownLevel * 1.5)) * mix;
    const inputPts = [];
    const outputPts = [];
    let lp = 0;
    let maxAbs = 0;
    for (let x = 0; x <= w; x += 2) {
      const u = x / w;
      const ph = u * Math.PI * 2 * 3 + t * 1.7;
      const dry = (Math.sin(ph) * 0.62 + Math.sin(ph * 2 + 0.5) * 0.24 + Math.sin(ph * 3.02 + 1.3) * 0.12) * amp;
      const echoPh = ph - echoDelay;
      const echoDry = (Math.sin(echoPh) * 0.62 + Math.sin(echoPh * 2 + 0.5) * 0.24 + Math.sin(echoPh * 3.02 + 1.3) * 0.12) * amp;
      const bias = 0.1 + drive * 0.24;
      let wet = dry * (1 + drive * 2.2) + Math.sin(ph * 2.01 + 0.8) * crunch * 0.18;
      wet = wet >= 0 ? Math.tanh(wet * (1 + drive * 2.4) + bias) - Math.tanh(bias) : Math.tanh(wet * (1 + drive * 1.2) - bias) + Math.tanh(bias) * 0.72;
      const echo = Math.tanh(echoDry * (1 + drive * 2.2) + bias) * (0.34 * slap);
      wet = wet * 0.84 + echo;
      lp += (wet - lp) * coeff;
      wet = lp;
      if (crushOn) wet = Math.round(wet * 7) / 7;
      const yOut = midY - wet * waveAmp;
      const yIn = midY - dry * waveAmp * 0.72;
      inputPts.push([x, yIn]);
      outputPts.push([x, yOut]);
      maxAbs = Math.max(maxAbs, Math.abs(wet));
    }
    const clipped = shownClip > 0.18 || maxAbs > 0.95;
    const ceilTop = midY - waveAmp * 0.78;
    const ceilBottom = midY + waveAmp * 0.78;
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = clipped ? 1.8 : 1.1;
    ctx.strokeStyle = clipped ? "rgba(255,106,72,0.95)" : "rgba(251,146,60,0.44)";
    ctx.shadowColor = "#ef4444";
    ctx.shadowBlur = clipped ? 12 : 4;
    ctx.beginPath();
    ctx.moveTo(14, ceilTop);
    ctx.lineTo(w - 14, ceilTop);
    ctx.moveTo(14, ceilBottom);
    ctx.lineTo(w - 14, ceilBottom);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    inputPts.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    const grad = ctx.createLinearGradient(0, midY - waveAmp, 0, midY + waveAmp);
    grad.addColorStop(0, "#fde68a");
    grad.addColorStop(0.45, "#fb923c");
    grad.addColorStop(1, "#ea580c");
    ctx.save();
    ctx.shadowColor = crushOn ? "rgba(253,186,116,0.95)" : "rgba(251,146,60,0.7)";
    ctx.shadowBlur = crushOn ? 12 : 7;
    ctx.beginPath();
    outputPts.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
    ctx.strokeStyle = grad;
    ctx.lineWidth = crushOn ? 2.6 : 2.2;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
    ctx.lineTo(w, midY);
    ctx.lineTo(0, midY);
    ctx.closePath();
    const fillGrad = ctx.createLinearGradient(0, midY - waveAmp, 0, midY + waveAmp);
    fillGrad.addColorStop(0, "rgba(251,146,60,0.22)");
    fillGrad.addColorStop(1, "rgba(251,146,60,0.02)");
    ctx.fillStyle = fillGrad;
    ctx.fill();
    const bandX = 16;
    const bandW = w - 32;
    const bandTop = 160;
    const bandBottom = h - 12;
    const bandH = bandBottom - bandTop;
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    ctx.fillRect(bandX, bandTop, bandW, bandH);
    ctx.strokeStyle = "rgba(251,146,60,0.16)";
    ctx.strokeRect(bandX + 0.5, bandTop + 0.5, bandW - 1, bandH - 1);
    const toneNorm = Math.log(tone / 200) / Math.log(5e3 / 200);
    const cx = bandX + 10 + toneNorm * (bandW - 20);
    const bellW = bandW * (0.07 + 0.11 * (1 - Math.abs(toneNorm - 0.5) * 0.4));
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const u = i / 120;
      const x = bandX + 6 + u * (bandW - 12);
      const d = (x - cx) / bellW;
      const resp = 0.12 + 0.82 * Math.exp(-d * d * 2.4) * (0.72 + 0.28 * Math.exp(-Math.max(0, d) * 1.4));
      const y = bandBottom - 4 - resp * (bandH - 8);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.lineTo(bandX + bandW - 6, bandBottom - 2);
    ctx.lineTo(bandX + 6, bandBottom - 2);
    ctx.closePath();
    ctx.fillStyle = "rgba(251,191,36,0.12)";
    ctx.fill();
    if (crushOn) {
      const bars = 14;
      for (let i = 0; i < bars; i++) {
        const x = bandX + 10 + i / (bars - 1) * (bandW - 20);
        const hgt = 3 + (i * 5 + Math.floor(t * 5)) % 7 * 2;
        ctx.fillStyle = i % 2 === 0 ? "rgba(253,186,116,0.75)" : "rgba(251,146,60,0.55)";
        ctx.fillRect(x - 1, bandTop + bandH * 0.5 - hgt * 0.5, 2.2, hgt);
      }
    }
    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.arc(cx, bandBottom - 6, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillStyle = "#fdba74";
    ctx.fillText(`PREAMP \xB7 CRUSH ${crushOn ? "ON" : "OFF"} \xB7 SLAP ${Math.round(slap * 100)}%`, 16, 7);
    ctx.textAlign = "right";
    ctx.fillStyle = clipped ? "#fca5a5" : "rgba(253,186,116,0.8)";
    ctx.fillText(clipped ? "\u25CF CLIP" : `MIX ${Math.round(mix * 100)}%`, w - 16, 7);
    ctx.font = '700 8.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textBaseline = "bottom";
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(253,186,116,0.8)";
    ctx.fillText(`DRIVE ${Math.round(drive * 100)}% \xB7 TONE ${tone >= 1e3 ? (tone / 1e3).toFixed(1) + " kHz" : Math.round(tone) + " Hz"} \xB7 CRUNCH ${Math.round(crunch * 100)}%`, 16, h - 3);
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255,245,234,0.55)";
    ctx.fillText(clipped ? "HARD CEILING" : "RADIO BANDPASS", w - 16, h - 3);
    raf = requestAnimationFrame(draw);
  };
  paintCrush();
  paintChain(0);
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
