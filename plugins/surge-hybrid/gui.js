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
function createButtonRow(labels, initialIndex, options = {}) {
  ensureGuiStyles("pp-wgk-base", BASE_CSS);
  const accent = options.accent || "#22d3ee";
  const row = document.createElement("div");
  row.className = `pp-wgk-btns pp-wgk-btns--${options.variant || "segment"}`;
  row.style.setProperty("--wgk-accent", accent);
  const columns = Math.max(1, options.columns || labels.length || 1);
  row.style.setProperty("--wgk-btn-cols", String(columns));
  if (options.ariaLabel) row.setAttribute("role", "group");
  if (options.ariaLabel) row.setAttribute("aria-label", options.ariaLabel);
  const buttons = [];
  let index = clamp(Math.round(initialIndex), 0, Math.max(0, labels.length - 1));
  const paint = () => {
    buttons.forEach((btn, i) => {
      const on = i === index;
      btn.setAttribute("aria-pressed", String(on));
      btn.style.borderColor = on ? accent : "";
      btn.style.background = on ? options.variant === "push" ? "" : `color-mix(in srgb, ${accent} 24%, rgba(12,16,22,0.78))` : "";
      btn.style.color = on ? options.variant === "push" ? "" : "#ffffff" : "";
      btn.style.boxShadow = on && options.variant !== "push" ? `0 0 12px color-mix(in srgb, ${accent} 36%, transparent), inset 0 1px 0 rgba(255,255,255,0.22)` : "";
    });
  };
  labels.forEach((label, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pp-wgk-btn";
    btn.title = label;
    btn.setAttribute("aria-label", label);
    const span = centeredText(label);
    span.style.display = "block";
    span.style.overflow = "hidden";
    span.style.textOverflow = "ellipsis";
    span.style.whiteSpace = "nowrap";
    btn.appendChild(span);
    btn.addEventListener("click", () => {
      if (index === i) return;
      index = i;
      paint();
      if (options.onChange) options.onChange(index);
    });
    buttons.push(btn);
    row.appendChild(btn);
  });
  paint();
  return {
    el: row,
    getIndex: () => index,
    setIndex: (next) => {
      index = clamp(Math.round(next), 0, Math.max(0, labels.length - 1));
      paint();
    }
  };
}

// plugins-src/surge-hybrid-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  const ORANGE = "#fb923c";
  const CYAN = "#22d3ee";
  const TAU = Math.PI * 2;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("SurgeHybrid GUI could not read parameters", err);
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
    const info = infos.get(id);
    if (!info) return;
    Promise.resolve(node.setParameterValues({ [id]: { id, value, normalized: false } })).catch(() => void 0);
  };
  const fmtHz = (v) => v >= 1e3 ? `${(v / 1e3).toFixed(2)} kHz` : `${Math.round(v)} Hz`;
  const fmtPct = (v) => `${Math.round(v * 100)}%`;
  const fmtMs = (v) => `${Math.round(v * 1e3)} ms`;
  const fmtCt = (v) => `${v >= 0 ? "+" : ""}${Math.round(v)} ct`;
  const fmtPan = (v) => Math.abs(v) < 0.03 ? "C" : v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`;
  const fmtRatio = (v) => `${v.toFixed(2)}\xD7`;
  const fmtDrive = (v) => `${(v * 24).toFixed(1)} dB`;
  const fmtBpm = (v) => `${Math.round(v)} BPM`;
  const plate = createFaceplate({
    title: "SurgeHybrid",
    subtitle: "DUAL SCENE HYBRID",
    tagline: "Orange and charcoal modular synth with two blendable scenes, classic / FM / wavetable oscillators, dual SVF and waveshaper drive.",
    accent: ORANGE,
    variant: "black",
    screws: true
  });
  const root = plate.root;
  const body = plate.body;
  root.classList.add("pp-sh");
  root.style.background = "repeating-linear-gradient(0deg, rgba(255,255,255,0.022) 0 1px, rgba(0,0,0,0.1) 1px 3px), radial-gradient(120% 80% at 16% 0%, rgba(249,115,22,0.27), transparent 56%), radial-gradient(100% 70% at 92% 6%, rgba(34,211,238,0.14), transparent 58%), linear-gradient(160deg, #261c15 0%, #0d0a08 55%, #18120e 100%)";
  root.style.setProperty("--wgk-line", "rgba(251,146,60,0.18)");
  root.style.setProperty("--wgk-ink-soft", "#b9a999");
  root.style.setProperty("--wgk-inset", "rgba(0,0,0,0.28)");
  root.style.setProperty("--wgk-value-bg", "rgba(0,0,0,0.5)");
  ensureGuiStyles(
    "pp-sh-style",
    `.pp-sh .pp-wgk-tagline{color:#c7b6a6;}
.pp-sh-canvas{display:block;width:100%;height:auto;border-radius:12px;border:1px solid rgba(251,146,60,0.3);background:#080706;box-shadow:inset 0 1px 0 rgba(255,255,255,0.08), 0 8px 18px rgba(0,0,0,0.45);}
.pp-sh-card{display:flex;flex-direction:column;gap:7px;min-width:0;padding:8px;border-radius:11px;border:1px solid rgba(251,146,60,0.26);background:repeating-linear-gradient(0deg, rgba(255,255,255,0.02) 0 1px, rgba(0,0,0,0.1) 1px 3px), linear-gradient(160deg, #2c211a 0%, #14100d 54%, #1d1611 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,0.08), inset 0 -2px 5px rgba(0,0,0,0.45), 0 3px 8px rgba(0,0,0,0.3);}
.pp-sh-card--b{border-color:rgba(34,211,238,0.28);background:repeating-linear-gradient(0deg, rgba(255,255,255,0.02) 0 1px, rgba(0,0,0,0.1) 1px 3px), linear-gradient(160deg, #142127 0%, #0b1114 54%, #121b1f 100%);}
.pp-sh-card-head{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:9px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#fdba74;}
.pp-sh-card--b .pp-sh-card-head{color:#67e8f9;}
.pp-sh-card-head span:first-child{display:inline-flex;align-items:center;gap:5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.pp-sh-card-head span:first-child::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;box-shadow:0 0 8px currentColor;flex:none;}
.pp-sh-card-head span:last-child{flex:none;font-size:7px;font-weight:600;letter-spacing:0.06em;color:#a8a29e;}
.pp-sh-sub{display:flex;align-items:center;gap:5px;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:7.5px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#fdba74;}
.pp-sh-card--b .pp-sh-sub{color:#7dd3fc;}
.pp-sh-sub::after{content:"";flex:1 1 auto;height:1px;background:linear-gradient(90deg, rgba(251,146,60,0.36), transparent);}
.pp-sh-field{display:flex;flex-direction:column;gap:3px;min-width:0;}
.pp-sh-field-label{font-family:"JetBrains Mono",ui-monospace,monospace;font-size:7px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#b8a99a;}
.pp-sh .pp-wgk-btn{min-height:31px;padding:0 1px;border-radius:6px;font-size:8px;letter-spacing:0;border-color:rgba(255,255,255,0.13);background:linear-gradient(180deg, rgba(255,255,255,0.09), rgba(0,0,0,0.28));color:#d6c8bc;}
.pp-sh .pp-wgk-btn[aria-pressed="true"]{color:#fff7ed;}
.pp-sh-card--b .pp-wgk-btn{color:#cbd5e1;}
.pp-sh .pp-wgk-section{color:#fdba74;}
.pp-sh .pp-wgk-section::after{background:linear-gradient(90deg, rgba(251,146,60,0.45), transparent);}
.pp-sh-knob-single{display:flex;justify-content:center;min-width:0;}
@media (max-width:350px){
  .pp-sh .pp-wgk-title-wrap{flex-basis:100%;}
  .pp-sh .pp-wgk-subtitle{text-align:left;}
}`
  );
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 200;
  canvas.className = "pp-sh-canvas";
  canvas.setAttribute("aria-label", "SurgeHybrid dual-scene waveform and filter visualizer");
  body.appendChild(canvas);
  const knobById = /* @__PURE__ */ new Map();
  const rowById = /* @__PURE__ */ new Map();
  const setterById = /* @__PURE__ */ new Map();
  const val = (id, fallback = 0) => {
    const knob = knobById.get(id);
    if (knob) return knob.getValue();
    const v = initial(id);
    return Number.isFinite(v) ? v : fallback;
  };
  const cur = (id) => {
    const row = rowById.get(id);
    return row ? row.getIndex() : Math.round(initial(id));
  };
  const addKnob = (parent, id, opts = {}) => {
    const info = infos.get(id);
    if (!info) return null;
    const accent = opts.accent || ORANGE;
    const knob = createKnob(node, info, initial(id), {
      accent,
      size: opts.size || 48,
      cap: opts.cap || "obsidian",
      label: opts.label || info.label,
      format: opts.format,
      pointerColor: opts.pointerColor,
      onInput: (v) => send(id, v)
    });
    knobById.set(id, knob);
    parent.appendChild(knob.el);
    return knob;
  };
  const addChoice = (parent, id, opts = {}) => {
    const info = infos.get(id);
    if (!info) return null;
    const choices = Array.isArray(info.choices) && info.choices.length ? info.choices : ["Off", "On"];
    const columns = opts.columns || Math.min(4, choices.length);
    const accent = opts.accent || ORANGE;
    const row = createButtonRow(choices, Math.round(initial(id)), {
      accent,
      columns,
      variant: opts.variant || "segment",
      ariaLabel: opts.label || info.label || id,
      onChange: (index) => send(id, index)
    });
    rowById.set(id, row);
    setterById.set(id, (v) => row.setIndex(Math.round(v)));
    const wrap = document.createElement("div");
    wrap.className = "pp-sh-field";
    const lab = document.createElement("span");
    lab.className = "pp-sh-field-label";
    lab.textContent = opts.labelText || info.label || id;
    wrap.append(lab, row.el);
    parent.appendChild(wrap);
    return row;
  };
  const buildScene = (pre, letter, accent, isB) => {
    const card = createPanel(`pp-sh-card${isB ? " pp-sh-card--b" : ""}`);
    const head = document.createElement("div");
    head.className = "pp-sh-card-head";
    const left = document.createElement("span");
    left.textContent = `Scene ${letter}`;
    const right = document.createElement("span");
    right.textContent = isB ? "FM / WT VOICE" : "CLASSIC / FM VOICE";
    head.append(left, right);
    card.appendChild(head);
    addChoice(card, `${pre}Algo`, { labelText: "Algorithm", columns: 4, accent });
    addChoice(card, `${pre}Wave`, { labelText: "Wave / Source", columns: 3, accent });
    addChoice(card, `${pre}Oct`, { labelText: "Octave", columns: 5, accent });
    const grid = createGrid(3, { gap: "8px 4px", narrowCols: 2 });
    addKnob(grid, `${pre}Shape`, { accent, size: 48, label: "Shape / FM / WT", format: fmtPct });
    addKnob(grid, `${pre}Ratio`, { accent, size: 48, label: "FM Ratio", format: fmtRatio });
    addKnob(grid, `${pre}Level`, { accent, size: 48, label: "Level", format: fmtPct });
    addKnob(grid, `${pre}Detune`, { accent, size: 48, label: "Detune", format: fmtCt });
    addKnob(grid, `${pre}Pan`, { accent, size: 48, label: "Pan", format: fmtPan });
    card.appendChild(grid);
    return card;
  };
  body.appendChild(buildScene("a", "A", ORANGE, false));
  body.appendChild(buildScene("b", "B", CYAN, true));
  const filterCard = createPanel("pp-sh-card");
  const filterHead = document.createElement("div");
  filterHead.className = "pp-sh-card-head";
  const filterHeadL = document.createElement("span");
  filterHeadL.textContent = "Dual SVF Filter";
  const filterHeadR = document.createElement("span");
  filterHeadR.textContent = "ROUTABLE";
  filterHead.append(filterHeadL, filterHeadR);
  filterCard.appendChild(filterHead);
  const f1Title = document.createElement("div");
  f1Title.className = "pp-sh-sub";
  f1Title.textContent = "Filter 1 \xB7 Orange Channel";
  filterCard.appendChild(f1Title);
  addChoice(filterCard, "f1Type", { labelText: "Filter 1 Type", columns: 4, accent: ORANGE });
  const f1Grid = createGrid(2, { gap: "7px 6px", narrowCols: 2 });
  addKnob(f1Grid, "f1Cutoff", { accent: ORANGE, size: 50, label: "F1 Cutoff", format: fmtHz });
  addKnob(f1Grid, "f1Res", { accent: ORANGE, size: 50, label: "F1 Resonance", format: fmtPct });
  filterCard.appendChild(f1Grid);
  const f2Title = document.createElement("div");
  f2Title.className = "pp-sh-sub";
  f2Title.textContent = "Filter 2 \xB7 Cyan Channel";
  filterCard.appendChild(f2Title);
  addChoice(filterCard, "f2Type", { labelText: "Filter 2 Type", columns: 4, accent: CYAN });
  const f2Grid = createGrid(2, { gap: "7px 6px", narrowCols: 2 });
  addKnob(f2Grid, "f2Cutoff", { accent: CYAN, size: 50, label: "F2 Cutoff", format: fmtHz });
  addKnob(f2Grid, "f2Res", { accent: CYAN, size: 50, label: "F2 Resonance", format: fmtPct });
  filterCard.appendChild(f2Grid);
  const routeGrid = createGrid(2, { gap: "7px 6px", narrowCols: 2 });
  addChoice(routeGrid, "filterRoute", { labelText: "Routing", columns: 2, accent: "#f8fafc" });
  const mixWrap = document.createElement("div");
  addKnob(mixWrap, "filterMix", { accent: "#f8fafc", size: 50, label: "Parallel Mix", format: fmtPct });
  routeGrid.appendChild(mixWrap);
  filterCard.appendChild(routeGrid);
  body.appendChild(filterCard);
  const modCard = createPanel("pp-sh-card");
  const modHead = document.createElement("div");
  modHead.className = "pp-sh-card-head";
  const modHeadL = document.createElement("span");
  modHeadL.textContent = "Modulation Matrix";
  const modHeadR = document.createElement("span");
  modHeadR.textContent = "LFO \xB7 ADSR";
  modHead.append(modHeadL, modHeadR);
  modCard.appendChild(modHead);
  addChoice(modCard, "lfoRate", { labelText: "LFO Rate", columns: 4, accent: "#fdba74" });
  addChoice(modCard, "lfoTarget", { labelText: "LFO Target", columns: 3, accent: "#fdba74" });
  const lfoGrid = createGrid(2, { gap: "7px 6px", narrowCols: 2 });
  addKnob(lfoGrid, "lfoDepth", { accent: "#fdba74", size: 48, label: "LFO Depth", format: fmtPct });
  addKnob(lfoGrid, "bpm", { accent: "#fdba74", size: 48, label: "Tempo", format: fmtBpm });
  modCard.appendChild(lfoGrid);
  const ampTitle = document.createElement("div");
  ampTitle.className = "pp-sh-sub";
  ampTitle.textContent = "Amp Envelope";
  modCard.appendChild(ampTitle);
  const ampGrid = createGrid(4, { gap: "7px 4px", narrowCols: 2 });
  ["A", "D", "S", "R"].forEach((suffix, idx) => {
    addKnob(ampGrid, `amp${suffix}`, {
      accent: "#fb923c",
      size: 46,
      label: ["Attack", "Decay", "Sustain", "Release"][idx],
      format: idx === 2 ? fmtPct : fmtMs
    });
  });
  modCard.appendChild(ampGrid);
  const envTitle = document.createElement("div");
  envTitle.className = "pp-sh-sub";
  envTitle.textContent = "Mod Envelope & Filter Amount";
  modCard.appendChild(envTitle);
  const envGrid = createGrid(3, { gap: "7px 4px", narrowCols: 2 });
  ["A", "D", "S", "R"].forEach((suffix, idx) => {
    addKnob(envGrid, `mod${suffix}`, {
      accent: "#fbbf24",
      size: 46,
      label: ["Attack", "Decay", "Sustain", "Release"][idx],
      format: idx === 2 ? fmtPct : fmtMs
    });
  });
  addKnob(envGrid, "modFilterAmt", { accent: "#fbbf24", size: 46, label: "Filter Env Amt", format: fmtPct });
  modCard.appendChild(envGrid);
  body.appendChild(modCard);
  const outCard = createPanel("pp-sh-card");
  const outHead = document.createElement("div");
  outHead.className = "pp-sh-card-head";
  const outHeadL = document.createElement("span");
  outHeadL.textContent = "Waveshaper Drive & Output";
  const outHeadR = document.createElement("span");
  outHeadR.textContent = "SATURATION";
  outHead.append(outHeadL, outHeadR);
  outCard.appendChild(outHead);
  const outGrid = createGrid(2, { gap: "8px 6px", narrowCols: 2 });
  addKnob(outGrid, "drive", { accent: ORANGE, size: 54, label: "Drive", format: fmtDrive });
  addKnob(outGrid, "driveTone", { accent: ORANGE, size: 54, label: "Post Drive Tone", format: fmtPct });
  addKnob(outGrid, "sceneMix", { accent: "#f8fafc", size: 54, label: "Scene A / B Blend", format: fmtPct });
  addKnob(outGrid, "master", { accent: "#f8fafc", size: 54, label: "Master", format: fmtPct });
  outCard.appendChild(outGrid);
  body.appendChild(outCard);
  const onAutomation = (event) => {
    const data = event && event.detail && event.detail.data;
    if (!data || !data.id) return;
    const info = infos.get(data.id);
    if (!info) return;
    let value = Number(data.value);
    if (!Number.isFinite(value)) return;
    if (data.normalized) value = info.minValue + value * (info.maxValue - info.minValue);
    const knob = knobById.get(data.id);
    if (knob) knob.setFromCode(value);
    const setter = setterById.get(data.id);
    if (setter) setter(value);
  };
  node.addEventListener("wam-automation", onAutomation);
  const waveAt = (kind, phase) => {
    const p = phase - Math.floor(phase);
    if (kind === 0) return 2 * p - 1;
    if (kind === 1) return p < 0.5 ? 1 : -1;
    if (kind === 2) return p < 0.25 ? 1 : -1;
    if (kind === 3) return 1 - 4 * Math.abs(p - 0.5);
    return Math.sin(p * TAU);
  };
  const sceneSample = (pre, phase) => {
    const algo = cur(`${pre}Algo`);
    const wave = cur(`${pre}Wave`);
    const shape = val(`${pre}Shape`, 0.35);
    const ratio = val(`${pre}Ratio`, 2);
    const det = val(`${pre}Detune`, 0) / 50;
    const ph = phase * (1 + det * 0.025) + (pre === "b" ? 0.19 : 0);
    const base = waveAt(wave, ph);
    if (algo === 0) return base * (0.72 + 0.28 * shape);
    if (algo === 1) {
      return Math.sin(ph * TAU + Math.sin(ph * TAU * ratio) * shape * ratio * 0.9) * 0.9;
    }
    if (algo === 2) {
      const m = Math.sin(ph * TAU + Math.sin(ph * TAU * (ratio + 0.5) * shape * 2.2) * 1.8);
      return Math.tanh(m * (1 + shape * 1.6)) * 0.86;
    }
    const folds = 1 + Math.floor(shape * 3.99);
    const wt = waveAt(wave, ph * folds + shape * 0.3);
    return wt * 0.82 + Math.sin(ph * TAU * 2.01) * 0.18;
  };
  const filterMag = (type, f, cutoff, res) => {
    const r = f / Math.max(20, cutoff);
    if (type === 0) return 1 / Math.sqrt(1 + Math.pow(r, 2.6 + res * 2.2));
    if (type === 1) return Math.exp(-Math.pow(Math.log2(r) * (1.7 + res * 1.3), 2));
    if (type === 2) return r / Math.sqrt(1 + Math.pow(r, 2.4 + res * 1.8));
    return 1 - Math.exp(-Math.pow(Math.log2(r) * (1.8 + res), 2)) * 0.92;
  };
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let alive = true;
  let t = 0;
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#17110d");
      bg.addColorStop(0.52, "#090807");
      bg.addColorStop(1, "#14100e");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(w * 0.24, 12, 4, w * 0.24, 12, w * 0.65);
      glow.addColorStop(0, "rgba(251,146,60,0.16)");
      glow.addColorStop(0.55, "rgba(34,211,238,0.05)");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { active: false };
      const active = Boolean(meter && meter.active);
      const mix = Math.max(0, Math.min(1, val("sceneMix", 0.5)));
      const bpm = val("bpm", 120);
      const rateIdx = cur("lfoRate");
      const rateBeats = [4, 2, 1, 0.5, 0.25, 1 / 3, 1 / 6][Math.max(0, Math.min(6, rateIdx))] || 1;
      const lfoCycles = bpm / 60 * (1 / rateBeats);
      const lfoDepth = val("lfoDepth", 0.25);
      const lfoTarget = cur("lfoTarget");
      const lfoWob = Math.sin(t * lfoCycles * TAU) * lfoDepth;
      const topY = 28;
      const waveH = 110;
      const centerY = topY + waveH * 0.5;
      ctx.strokeStyle = "rgba(255,255,255,0.055)";
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const y = topY + waveH / 4 * i;
        ctx.beginPath();
        ctx.moveTo(12, y + 0.5);
        ctx.lineTo(w - 12, y + 0.5);
        ctx.stroke();
      }
      for (let x = 12; x <= w - 12; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, topY);
        ctx.lineTo(x + 0.5, topY + waveH);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.beginPath();
      ctx.moveTo(12, centerY);
      ctx.lineTo(w - 12, centerY);
      ctx.stroke();
      const drawScene = (pre, color, weight, isB) => {
        const level = val(`${pre}Level`, 0.75);
        const oct = cur(`${pre}Oct`) - 2;
        const pan = val(`${pre}Pan`, isB ? 0.2 : -0.2);
        let amp = waveH * 0.42 * (0.28 + 0.72 * level) * (0.32 + 0.68 * weight);
        if (pre === "a" && lfoTarget === 4) amp *= 1 + lfoWob * 0.5;
        if (pre === "b" && lfoTarget === 4) amp *= 1 - lfoWob * 0.5;
        const phaseShift = lfoTarget === 2 ? lfoWob * 0.8 : 0;
        const freq = 1.8 * Math.pow(2, oct * 0.42) * (pre === "b" ? 1.16 : 1);
        const xPad = 16 + pan * 8;
        const baseCycles = freq * (0.9 + 0.1 * Math.sin(t * 0.35 + (isB ? 1.4 : 0)));
        ctx.save();
        ctx.globalAlpha = 0.28 + 0.72 * weight;
        ctx.strokeStyle = color;
        ctx.lineJoin = "round";
        if (active || weight > 0.6) {
          ctx.shadowColor = color;
          ctx.shadowBlur = 8 + weight * 6;
        }
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let x = 0; x <= 220; x++) {
          const u = x / 220;
          const px = xPad + u * (w - 32 - Math.abs(pan) * 8);
          const phase = u * baseCycles * 2.2 + t * (0.42 + freq * 0.12) + phaseShift;
          const y = centerY - clampSh(sceneSample(pre, phase), -1.2, 1.2) * amp;
          if (x === 0) ctx.moveTo(px, y);
          else ctx.lineTo(px, y);
        }
        ctx.stroke();
        ctx.globalAlpha *= 0.42;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (let x = 0; x <= 170; x++) {
          const u = x / 170;
          const px = xPad + u * (w - 32 - Math.abs(pan) * 8);
          const phase = u * baseCycles * 2.2 + t * (0.42 + freq * 0.12) + phaseShift + 0.045;
          const y = centerY - clampSh(sceneSample(pre, phase), -1.2, 1.2) * amp * 0.82;
          if (x === 0) ctx.moveTo(px, y);
          else ctx.lineTo(px, y);
        }
        ctx.stroke();
        ctx.restore();
      };
      drawScene("a", "#fb923c", 1 - mix, false);
      drawScene("b", "#22d3ee", mix, true);
      const barX = 16;
      const barW = 136;
      const barY = h - 18;
      ctx.fillStyle = "rgba(255,255,255,0.1)";
      ctx.fillRect(barX, barY, barW, 4);
      ctx.fillStyle = "#fb923c";
      ctx.fillRect(barX, barY, barW * (1 - mix), 4);
      ctx.fillStyle = "#22d3ee";
      ctx.fillRect(barX + barW * (1 - mix), barY, barW * mix, 4);
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(barX + barW * (1 - mix), barY - 3);
      ctx.lineTo(barX + barW * (1 - mix), barY + 7);
      ctx.stroke();
      const fsX = 168;
      const fsW = w - fsX - 14;
      const fsY = h - 34;
      const fsH = 25;
      ctx.fillStyle = "rgba(0,0,0,0.32)";
      ctx.fillRect(fsX, fsY, fsW, fsH);
      ctx.strokeStyle = "rgba(255,255,255,0.1)";
      ctx.strokeRect(fsX + 0.5, fsY + 0.5, fsW - 1, fsH - 1);
      const drawFilterCurve = (type, cutoff, res, color) => {
        ctx.beginPath();
        for (let x = 0; x <= fsW; x += 3) {
          const u = x / fsW;
          const f = 30 * Math.pow(600, u);
          const mag = filterMag(type, f, cutoff, res);
          const y = fsY + fsH - 2 - Math.max(0, Math.min(1, mag)) * (fsH - 4);
          if (x === 0) ctx.moveTo(fsX + x, y);
          else ctx.lineTo(fsX + x, y);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      };
      drawFilterCurve(cur("f1Type"), val("f1Cutoff", 2400), val("f1Res", 0.3), "rgba(251,146,60,0.8)");
      drawFilterCurve(cur("f2Type"), val("f2Cutoff", 6800), val("f2Res", 0.2), "rgba(34,211,238,0.75)");
      const cutMark = (cutoff, color) => {
        const u = Math.log(Math.max(30, Math.min(18e3, cutoff)) / 30) / Math.log(600);
        const x = fsX + u * fsW;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, fsY);
        ctx.lineTo(x, fsY + fsH);
        ctx.stroke();
      };
      cutMark(val("f1Cutoff", 2400), "rgba(251,146,60,0.55)");
      cutMark(val("f2Cutoff", 6800), "rgba(34,211,238,0.55)");
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillStyle = "#fdba74";
      ctx.fillText("DUAL SCENE \xB7 LIVE WAVEFORM", 14, 8);
      ctx.textAlign = "right";
      ctx.fillStyle = "#9ddbe8";
      ctx.fillText(`A ${Math.round((1 - mix) * 100)}% / B ${Math.round(mix * 100)}%`, w - 14, 8);
      ctx.font = '700 7.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "bottom";
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(253,186,116,0.8)";
      ctx.fillText(`A \xB7 ${["CLASSIC", "FM 2", "FM 3", "WT"][Math.max(0, Math.min(3, cur("aAlgo")))]}`, 16, h - 2);
      ctx.fillStyle = "rgba(103,232,249,0.75)";
      ctx.textAlign = "right";
      ctx.fillText(`B \xB7 ${["CLASSIC", "FM 2", "FM 3", "WT"][Math.max(0, Math.min(3, cur("bAlgo")))]} \xB7 SVF`, w - 14, h - 2);
    }
    raf = requestAnimationFrame(draw);
  };
  const clampSh = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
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
