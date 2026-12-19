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

// plugins-src/vital-spectral-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("VitalSpectral GUI could not read parameters", err);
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
  const clampNum = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));
  const fmtPct = (v) => `${Math.round(clamp012(v) * 100)}%`;
  const fmtHz = (v) => v >= 1e3 ? `${(v / 1e3).toFixed(2)} kHz` : `${Math.round(v)} Hz`;
  const fmtTime = (v) => `${Math.round(clamp012(v) * 1e3)} ms`;
  const fmtCt = (v) => `${Math.round(clamp012(v) * 50)} ct`;
  const fmtAmt = (v) => `${v >= 0 ? "+" : ""}${Math.round(v * 100)}%`;
  const ACCENT = "#22d3ee";
  const LFO_COLORS = ["#22d3ee", "#fbbf24"];
  const plate = createFaceplate({
    title: "VitalSpectral",
    subtitle: "SPECTRAL WAVETABLE",
    tagline: "Dark-neon spectral synth with animated 2D wavetable, dual filter response and draggable LFO shapes.",
    accent: ACCENT,
    variant: "obsidian",
    screws: true
  });
  const root = plate.root;
  const body = plate.body;
  root.classList.add("pp-vt");
  root.style.background = "radial-gradient(120% 95% at 82% 0%, rgba(34,211,238,0.26), transparent 56%), radial-gradient(95% 70% at 12% 4%, rgba(124,58,237,0.3), transparent 60%), linear-gradient(160deg, #07131c 0%, #060912 52%, #0a1020 100%)";
  root.style.borderColor = "rgba(34,211,238,0.28)";
  root.style.setProperty("--wgk-ink", "#ecfeff");
  root.style.setProperty("--wgk-ink-soft", "#9db9c9");
  root.style.setProperty("--wgk-line", "rgba(34,211,238,0.2)");
  root.style.setProperty("--wgk-inset", "rgba(4,9,17,0.55)");
  root.style.setProperty("--wgk-value-bg", "rgba(4,8,15,0.88)");
  ensureGuiStyles(
    "pp-vt-style",
    `.pp-vt .pp-wgk-title{letter-spacing:0.08em;text-shadow:0 0 16px rgba(34,211,238,0.48);}
.pp-vt .pp-wgk-kicker{color:#a78bfa;}
.pp-vt .pp-wgk-subtitle{color:#fbbf24;text-shadow:0 0 10px rgba(251,191,36,0.32);}
.pp-vt .pp-wgk-tagline{color:#a8c1d2;}
.pp-vt-strip{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:9px;border:1px solid rgba(34,211,238,0.26);background:linear-gradient(90deg, rgba(34,211,238,0.08), rgba(167,139,250,0.08));font-family:"JetBrains Mono",ui-monospace,monospace;}
.pp-vt-strip span:first-child{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9px;font-weight:700;color:#cffafe;letter-spacing:0.02em;}
.pp-vt-strip span:last-child{flex:none;white-space:nowrap;font-size:8px;font-weight:700;color:#fbbf24;letter-spacing:0.06em;}
.pp-vt-canvas{display:block;width:100%;height:auto;border-radius:13px;border:1px solid rgba(34,211,238,0.24);background:#050b13;box-shadow:inset 0 1px 0 rgba(255,255,255,0.07), 0 8px 22px rgba(0,0,0,0.46);}
.pp-vt-lfo-canvas{touch-action:none;cursor:crosshair;}
.pp-vt-tabs .pp-wgk-btn{min-height:38px;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:11px;font-weight:700;letter-spacing:0.14em;background:linear-gradient(180deg, rgba(34,211,238,0.08), rgba(0,0,0,0.24));}
.pp-vt-card{display:flex;flex-direction:column;gap:6px;min-width:0;padding:8px 8px 9px;border-radius:11px;border:1px solid rgba(34,211,238,0.18);background:linear-gradient(180deg, rgba(255,255,255,0.045), rgba(0,0,0,0.2));box-shadow:inset 0 1px 0 rgba(255,255,255,0.06);box-sizing:border-box;}
.pp-vt-cardtitle{display:flex;align-items:center;gap:6px;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8.5px;font-weight:700;letter-spacing:0.11em;text-transform:uppercase;line-height:1.3;min-width:0;}
.pp-vt-cardtitle::before{content:"";flex:none;width:6px;height:6px;border-radius:50%;background:currentColor;box-shadow:0 0 8px currentColor;}
.pp-vt-hint{font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8px;letter-spacing:0.05em;color:#7193a6;line-height:1.45;}
@media (max-width:460px){.pp-vt .pp-vt-oscgrid{grid-template-columns:minmax(0,1fr) !important;}}.pp-vt .pp-vt-oscgrid>*{min-width:0;}
@media (max-width:350px){.pp-vt .pp-wgk-title-wrap{flex-basis:100%;}.pp-vt .pp-wgk-subtitle{text-align:left;}}`
  );
  const knobs = /* @__PURE__ */ new Map();
  const rows = /* @__PURE__ */ new Map();
  const addKnob = (parent, id, opts = {}) => {
    const info = infos.get(id);
    if (!info) return null;
    if (opts.format) info.format = opts.format;
    const knob = createKnob(node, info, initial(id), {
      accent: opts.accent || ACCENT,
      size: opts.size || 56,
      cap: opts.cap || "obsidian",
      label: opts.label,
      format: opts.format
    });
    knobs.set(id, knob);
    parent.appendChild(knob.el);
    return knob;
  };
  const addRow = (parent, id, opts = {}) => {
    const info = infos.get(id);
    if (!info) return null;
    const choices = Array.isArray(info.choices) && info.choices.length ? info.choices : ["Off", "On"];
    const labels = opts.labels || choices;
    const row = createButtonRow(labels, Math.round(initial(id)), {
      accent: opts.accent || ACCENT,
      variant: opts.variant || "pill",
      columns: opts.columns || Math.min(labels.length, 4),
      ariaLabel: opts.label || info.label || id,
      onChange: (index) => {
        send(id, index);
        if (opts.after) opts.after(index);
        refreshStrip();
      }
    });
    rows.set(id, row);
    if (opts.className) row.el.classList.add(opts.className);
    parent.appendChild(row.el);
    return row;
  };
  const valOf = (id) => {
    const knob = knobs.get(id);
    return knob ? knob.getValue() : initial(id);
  };
  const idxOf = (id) => {
    const row = rows.get(id);
    return row ? row.getIndex() : Math.round(initial(id));
  };
  const labelOf = (id, fallback) => {
    const choices = infos.get(id)?.choices;
    return Array.isArray(choices) ? choices[Math.max(0, Math.min(choices.length - 1, idxOf(id)))] || fallback : fallback;
  };
  const strip = document.createElement("div");
  strip.className = "pp-vt-strip";
  const stripMain = document.createElement("span");
  const stripTag = document.createElement("span");
  strip.append(stripMain, stripTag);
  body.appendChild(strip);
  const oscPanel = document.createElement("div");
  oscPanel.style.cssText = "display:flex;flex-direction:column;gap:9px;min-width:0;";
  const fxPanel = document.createElement("div");
  fxPanel.style.cssText = "display:flex;flex-direction:column;gap:9px;min-width:0;display:none;";
  const matPanel = document.createElement("div");
  matPanel.style.cssText = "display:flex;flex-direction:column;gap:9px;min-width:0;display:none;";
  const waveCanvas = document.createElement("canvas");
  waveCanvas.width = 520;
  waveCanvas.height = 224;
  waveCanvas.className = "pp-vt-canvas";
  waveCanvas.setAttribute("aria-label", "VitalSpectral animated 2D wavetable visualizer");
  oscPanel.appendChild(waveCanvas);
  oscPanel.appendChild(createSectionTitle("Wavetable Oscillators"));
  const oscGrid = createGrid(2, { gap: "7px", narrowCols: 1 });
  oscGrid.classList.add("pp-vt-oscgrid");
  const makeOscCard = (n, color) => {
    const card = document.createElement("div");
    card.className = "pp-vt-card";
    const title = document.createElement("div");
    title.className = "pp-vt-cardtitle";
    title.style.color = color;
    title.textContent = `OSC ${n} \xB7 SPECTRAL`;
    card.appendChild(title);
    addRow(card, `osc${n}Warp`, { accent: color, columns: 2, label: `Osc ${n} Warp Mode` });
    const kg = createGrid(3, { gap: "5px 4px", narrowCols: 2 });
    addKnob(kg, `osc${n}Pos`, { accent: color, format: fmtPct, size: 52, label: "Position" });
    addKnob(kg, `osc${n}WarpAmt`, { accent: color, format: fmtPct, size: 52, label: "Warp" });
    addKnob(kg, `osc${n}Level`, { accent: color, format: fmtPct, size: 52, label: "Level" });
    card.appendChild(kg);
    addRow(card, `osc${n}Oct`, { accent: color, columns: 5, variant: "segment", label: `Osc ${n} Octave` });
    oscGrid.appendChild(card);
  };
  makeOscCard(1, "#22d3ee");
  makeOscCard(2, "#a78bfa");
  oscPanel.appendChild(oscGrid);
  const uniCard = document.createElement("div");
  uniCard.className = "pp-vt-card";
  const uniTitle = document.createElement("div");
  uniTitle.className = "pp-vt-cardtitle";
  uniTitle.style.color = "#f472b6";
  uniTitle.textContent = "SPECTRAL UNISON + OUTPUT";
  uniCard.appendChild(uniTitle);
  const uniGrid = createGrid(3, { gap: "6px 4px", narrowCols: 2 });
  addKnob(uniGrid, "uniDetune", { accent: "#f472b6", format: fmtCt, size: 56 });
  addKnob(uniGrid, "uniSpread", { accent: "#f472b6", format: fmtPct, size: 56 });
  addKnob(uniGrid, "master", { accent: "#fef3c7", format: fmtPct, size: 56 });
  uniCard.appendChild(uniGrid);
  oscPanel.appendChild(uniCard);
  const filterCanvas = document.createElement("canvas");
  filterCanvas.width = 520;
  filterCanvas.height = 190;
  filterCanvas.className = "pp-vt-canvas";
  filterCanvas.setAttribute("aria-label", "VitalSpectral dual filter response visualizer");
  fxPanel.appendChild(filterCanvas);
  fxPanel.appendChild(createSectionTitle("Dual Filters"));
  const filtGrid = createGrid(2, { gap: "7px", narrowCols: 1 });
  const makeFilterCard = (n, color) => {
    const card = document.createElement("div");
    card.className = "pp-vt-card";
    const title = document.createElement("div");
    title.className = "pp-vt-cardtitle";
    title.style.color = color;
    title.textContent = `FILTER ${n}`;
    card.appendChild(title);
    addRow(card, `f${n}Type`, { accent: color, columns: 2, label: `Filter ${n} Type` });
    const kg = createGrid(2, { gap: "5px" });
    addKnob(kg, `f${n}Cutoff`, { accent: color, format: fmtHz, size: 56, label: "Cutoff" });
    addKnob(kg, `f${n}Res`, { accent: color, format: fmtPct, size: 56, label: "Res" });
    card.appendChild(kg);
    filtGrid.appendChild(card);
  };
  makeFilterCard(1, "#22d3ee");
  makeFilterCard(2, "#fbbf24");
  fxPanel.appendChild(filtGrid);
  const routeCard = document.createElement("div");
  routeCard.className = "pp-vt-card";
  const routeTitle = document.createElement("div");
  routeTitle.className = "pp-vt-cardtitle";
  routeTitle.style.color = "#e2e8f0";
  routeTitle.textContent = "FILTER ROUTING";
  routeCard.appendChild(routeTitle);
  addRow(routeCard, "filterRoute", { accent: "#e2e8f0", columns: 2 });
  const routeGrid = createGrid(3, { gap: "6px" });
  addKnob(routeGrid, "filterMix", { accent: "#e2e8f0", format: fmtPct, size: 54, label: "Mix" });
  routeCard.appendChild(routeGrid);
  fxPanel.appendChild(routeCard);
  fxPanel.appendChild(createSectionTitle("Envelopes"));
  const envDefs = [
    ["AMP ENVELOPE", "amp", "#22d3ee"],
    ["MOD ENVELOPE 2", "env2", "#a78bfa"],
    ["MOD ENVELOPE 3", "env3", "#fbbf24"]
  ];
  envDefs.forEach(([label, pre, color]) => {
    const card = document.createElement("div");
    card.className = "pp-vt-card";
    const title = document.createElement("div");
    title.className = "pp-vt-cardtitle";
    title.style.color = color;
    title.textContent = label;
    card.appendChild(title);
    const eg = createGrid(4, { gap: "5px 4px", narrowCols: 2 });
    const rows4 = [["Attack", "A", fmtTime], ["Decay", "D", fmtTime], ["Sustain", "S", fmtPct], ["Release", "R", fmtTime]];
    rows4.forEach(([name, suffix, fmt]) => addKnob(eg, `${pre}${suffix}`, { accent: color, format: fmt, size: 50, label: name }));
    card.appendChild(eg);
    fxPanel.appendChild(card);
  });
  const lfoCustom = [null, null];
  let activeLfo = 0;
  const lfoPanels = [];
  const lfoSelector = createButtonRow(["LFO 1", "LFO 2"], 0, {
    accent: "#f472b6",
    variant: "pill",
    columns: 2,
    ariaLabel: "Select LFO to edit",
    onChange: (index) => {
      activeLfo = index;
      lfoPanels.forEach((panel, i) => {
        panel.style.display = i === activeLfo ? "" : "none";
      });
      refreshStrip();
    }
  });
  matPanel.appendChild(lfoSelector.el);
  const lfoCanvas = document.createElement("canvas");
  lfoCanvas.width = 520;
  lfoCanvas.height = 156;
  lfoCanvas.className = "pp-vt-canvas pp-vt-lfo-canvas";
  lfoCanvas.setAttribute("aria-label", "Draggable vital LFO shape editor");
  matPanel.appendChild(lfoCanvas);
  const lfoHint = document.createElement("div");
  lfoHint.className = "pp-vt-hint";
  lfoHint.textContent = "DRAG THE SHAPE POINTS \xB7 RELEASE TO SNAP TO THE NEAREST LFO SHAPE \xB7 SELECT LFO 1 / 2 ABOVE";
  matPanel.appendChild(lfoHint);
  for (let n = 1; n <= 2; n++) {
    const card = document.createElement("div");
    card.className = "pp-vt-card";
    card.style.display = n === 1 ? "" : "none";
    const color = LFO_COLORS[n - 1];
    const title = document.createElement("div");
    title.className = "pp-vt-cardtitle";
    title.style.color = color;
    title.textContent = `LFO ${n} \xB7 TEMPO SYNC`;
    card.appendChild(title);
    addRow(card, `lfo${n}Shape`, { accent: color, columns: 4, label: `LFO ${n} Shape`, after: () => {
      lfoCustom[n - 1] = null;
    } });
    addRow(card, `lfo${n}Rate`, { accent: color, columns: 4, label: `LFO ${n} Rate` });
    lfoPanels.push(card);
    matPanel.appendChild(card);
  }
  const bpmCard = document.createElement("div");
  bpmCard.className = "pp-vt-card";
  const bpmTitle = document.createElement("div");
  bpmTitle.className = "pp-vt-cardtitle";
  bpmTitle.style.color = "#5ce1b9";
  bpmTitle.textContent = "GLOBAL TEMPO / MATRIX";
  bpmCard.appendChild(bpmTitle);
  const bpmGrid = createGrid(2, { gap: "6px" });
  addKnob(bpmGrid, "bpm", { accent: "#5ce1b9", format: (v) => `${Math.round(v)} BPM`, size: 56 });
  bpmCard.appendChild(bpmGrid);
  matPanel.appendChild(bpmCard);
  matPanel.appendChild(createSectionTitle("Modulation Routes"));
  const routeDefs = [1, 2];
  routeDefs.forEach((n) => {
    const card = document.createElement("div");
    card.className = "pp-vt-card";
    const color = n === 1 ? "#22d3ee" : "#a78bfa";
    const title = document.createElement("div");
    title.className = "pp-vt-cardtitle";
    title.style.color = color;
    title.textContent = `ROUTE ${n}`;
    card.appendChild(title);
    addRow(card, `mod${n}Source`, { accent: color, columns: 3, label: `Route ${n} Source` });
    addRow(card, `mod${n}Target`, { accent: color, columns: 4, label: `Route ${n} Target` });
    const kg = createGrid(2, { gap: "6px" });
    addKnob(kg, `mod${n}Amount`, { accent: color, format: fmtAmt, size: 56, label: "Amount" });
    card.appendChild(kg);
    matPanel.appendChild(card);
  });
  const panels = [oscPanel, fxPanel, matPanel];
  body.appendChild(oscPanel);
  body.appendChild(fxPanel);
  body.appendChild(matPanel);
  let activeTab = 0;
  const tabRow = createButtonRow(["OSC", "FX", "MATRIX"], 0, {
    accent: "#22d3ee",
    variant: "segment",
    columns: 3,
    ariaLabel: "VitalSpectral tabs",
    onChange: (index) => setTab(index)
  });
  tabRow.el.classList.add("pp-vt-tabs");
  body.insertBefore(tabRow.el, oscPanel);
  function setTab(index) {
    activeTab = index;
    panels.forEach((panel, i) => {
      panel.style.display = i === activeTab ? "flex" : "none";
    });
    refreshStrip();
  }
  function refreshStrip() {
    const w1 = labelOf("osc1Warp", "Harmonic Stretch");
    const w2 = labelOf("osc2Warp", "Smear");
    const route = labelOf("filterRoute", "Parallel");
    const lfoN = activeLfo + 1;
    const shape = labelOf(`lfo${lfoN}Shape`, "Sine");
    const rate = labelOf(`lfo${lfoN}Rate`, "1/4");
    stripMain.textContent = `OSC1 ${w1.toUpperCase()} ${fmtPct(valOf("osc1WarpAmt"))} \xB7 OSC2 ${w2.toUpperCase()} ${fmtPct(valOf("osc2WarpAmt"))} \xB7 ${route.toUpperCase()}`;
    stripTag.textContent = `LFO ${lfoN} ${shape.toUpperCase()} \xB7 ${rate} \xB7 ${Math.round(valOf("bpm"))} BPM`;
  }
  const onAutomation = (event) => {
    const data = event && event.detail && event.detail.data;
    if (!data || !data.id || !infos.has(data.id)) return;
    const info = infos.get(data.id);
    let value = Number(data.value);
    if (!Number.isFinite(value)) return;
    if (data.normalized) value = info.minValue + value * (info.maxValue - info.minValue);
    if (knobs.has(data.id)) knobs.get(data.id).setFromCode(value);
    if (rows.has(data.id)) {
      rows.get(data.id).setIndex(Math.round(value));
      const m = /^lfo([12])Shape$/.exec(data.id);
      if (m) lfoCustom[Number(m[1]) - 1] = null;
    }
    refreshStrip();
  };
  node.addEventListener("wam-automation", onAutomation);
  const warpSample = (pos, warp, amt, ph) => {
    const p = ph - Math.floor(ph);
    const base = Math.sin(Math.PI * 2 * p) * 0.68 + Math.sin(Math.PI * 2 * p * 2 + pos * 3.2) * 0.2 + Math.sin(Math.PI * 2 * p * 3 + pos * 5.1) * 0.1;
    let s = base;
    if (warp === 1) s = Math.sin(Math.PI * 2 * p + amt * Math.sin(Math.PI * 2 * p * 3 + pos * 2.2) * 1.3);
    else if (warp === 2) s = Math.tanh(base * (1 + amt * 4.2) * (0.65 + pos * 1.1));
    else if (warp === 3) s = Math.sin(Math.PI * 2 * p + Math.sin(Math.PI * 2 * p * 5 + pos * 4) * amt * 2.1);
    else if (warp === 4) s = Math.sin(Math.PI * 2 * p + Math.sin(Math.PI * 2 * p * 2 + Math.sin(Math.PI * 2 * p * 3) * amt * 2) * amt * 2);
    return clampNum(s * 0.92, -1, 1);
  };
  const filterShape = (type, u, cutoffU, res) => {
    const rel = u - cutoffU;
    let mag;
    if (type === 0) mag = 1 / (1 + Math.pow(Math.max(0, rel + 0.62) / 0.24, 5.2));
    else if (type === 1) mag = Math.exp(-Math.pow(rel / 0.16, 2));
    else if (type === 2) mag = 1 - 1 / (1 + Math.pow(Math.max(0, rel + 0.62) / 0.24, 5.2));
    else mag = 1 - 0.86 * Math.exp(-Math.pow(rel / 0.14, 2));
    const peak = Math.exp(-Math.pow(rel / 0.11, 2)) * (0.3 + res * 1.05);
    return clampNum(mag * 0.8 + peak, 0, 1.32);
  };
  const waveCtx = waveCanvas.getContext("2d");
  const filterCtx = filterCanvas.getContext("2d");
  const lfoCtx = lfoCanvas.getContext("2d");
  let alive = true;
  let raf = 0;
  let t = 0;
  let frameNo = 0;
  let meterState = { active: false };
  const drawWaves = () => {
    const ctx = waveCtx;
    if (!ctx) return;
    const w = waveCanvas.width;
    const h = waveCanvas.height;
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#081420");
    bg.addColorStop(0.52, "#050a12");
    bg.addColorStop(1, "#080d1c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(w * 0.42, h * 0.5, 20, w * 0.42, h * 0.5, w * 0.6);
    const pulse = meterState.active ? 0.19 + Math.sin(t * 6) * 0.05 : 0.11;
    glow.addColorStop(0, `rgba(34,211,238,${pulse})`);
    glow.addColorStop(0.55, "rgba(124,58,237,0.1)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    const pos1 = clamp012(valOf("osc1Pos"));
    const pos2 = clamp012(valOf("osc2Pos"));
    const warp1 = idxOf("osc1Warp");
    const warp2 = idxOf("osc2Warp");
    const amt1 = clamp012(valOf("osc1WarpAmt"));
    const amt2 = clamp012(valOf("osc2WarpAmt"));
    const level1 = clamp012(valOf("osc1Level"));
    const level2 = clamp012(valOf("osc2Level"));
    const midY = 108;
    const amp = 56;
    const bars = 34;
    for (let i = 0; i < bars; i++) {
      const u = i / (bars - 1);
      const bump = Math.exp(-Math.pow((u - (0.2 + pos1 * 0.5)) / 0.22, 2));
      const wobble = 0.55 + 0.45 * Math.sin(t * (1.7 + i * 0.11) + i * 0.6 + pos2 * 4);
      const bh = 14 + (bump * 64 + 22 * Math.pow(1 - u, 1.8)) * (0.55 + 0.45 * wobble) * (0.5 + (amt1 + amt2) * 0.35);
      const x = 28 + u * (w - 56);
      const grad = ctx.createLinearGradient(0, midY - bh, 0, midY + bh);
      grad.addColorStop(0, "rgba(34,211,238,0.22)");
      grad.addColorStop(0.5, "rgba(167,139,250,0.12)");
      grad.addColorStop(1, "rgba(251,191,36,0.04)");
      ctx.fillStyle = grad;
      ctx.fillRect(x - 3, midY - bh, 6, bh * 2);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.055)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      const x = w / 8 * i;
      ctx.beginPath();
      ctx.moveTo(x, 30);
      ctx.lineTo(x, h - 24);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath();
    ctx.moveTo(18, midY);
    ctx.lineTo(w - 18, midY);
    ctx.stroke();
    for (let g = 3; g >= 0; g--) {
      const gPos = clamp012(pos1 + (g - 1.5) * 0.09);
      ctx.beginPath();
      for (let i = 0; i <= 100; i++) {
        const u = i / 100;
        const sample = warpSample(gPos, warp1, amt1, u * 2 + t * 0.35);
        const x = 24 + u * (w - 48);
        const y = midY - sample * amp * (0.38 + level1 * 0.36) * (0.8 + g * 0.07);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(34,211,238,${0.13 - g * 0.025})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    const drawTrace = (pos, warp, amt, level, color, phaseBoost, glowColor) => {
      const pts = [];
      for (let i = 0; i <= 150; i++) {
        const u = i / 150;
        const sample = warpSample(pos, warp, amt, u * 2 + t * (0.4 + phaseBoost));
        pts.push({ x: 24 + u * (w - 48), y: midY - sample * amp * (0.45 + level * 0.55) });
      }
      ctx.beginPath();
      pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.lineTo(w - 24, midY);
      ctx.lineTo(24, midY);
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, midY - amp, 0, midY + amp);
      fill.addColorStop(0, `${color}2e`);
      fill.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.save();
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 12;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = "round";
      ctx.beginPath();
      pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.stroke();
      ctx.restore();
    };
    drawTrace(clamp012(pos2 + Math.sin(t * 0.6) * 0.02), warp2, amt2, level2, "#a78bfa", 0.16, "#a78bfa");
    drawTrace(clamp012(pos1 + Math.sin(t * 0.45) * 0.015), warp1, amt1, level1, "#22d3ee", 0.28, "#22d3ee");
    ctx.font = '700 13px "Space Grotesk", system-ui, sans-serif';
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillStyle = "#67e8f9";
    ctx.fillText("VITALSPECTRAL \xB7 2D WAVETABLE", 24, 10);
    ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = "right";
    ctx.fillStyle = "#c4b5fd";
    ctx.fillText(`OSC1 ${labelOf("osc1Warp", "WARP").toUpperCase()} \xB7 OSC2 ${labelOf("osc2Warp", "WARP").toUpperCase()}`, w - 24, 12);
    ctx.textAlign = "left";
    ctx.fillStyle = "#fbbf24";
    ctx.fillText(`UNISON ${Math.round(valOf("uniDetune") * 50)} ct \xB7 SPREAD ${fmtPct(valOf("uniSpread"))} \xB7 MASTER ${fmtPct(valOf("master"))}`, 24, h - 20);
    ctx.textAlign = "right";
    ctx.fillStyle = "#8ee8f5";
    ctx.fillText(meterState.active ? "\u25CF VOICE ACTIVE" : "\u25CB READY \xB7 SPECTRAL", w - 24, h - 20);
  };
  const drawFilters = () => {
    const ctx = filterCtx;
    if (!ctx) return;
    const w = filterCanvas.width;
    const h = filterCanvas.height;
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#07131f");
    bg.addColorStop(0.55, "#050a12");
    bg.addColorStop(1, "#0b0d1d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const plot = { x: 26, y: 34, w: w - 52, h: h - 68 };
    ctx.fillStyle = "rgba(255,255,255,0.022)";
    ctx.fillRect(plot.x, plot.y, plot.w, plot.h);
    ctx.strokeStyle = "rgba(34,211,238,0.12)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const x = plot.x + plot.w * i / 4;
      ctx.beginPath();
      ctx.moveTo(x, plot.y);
      ctx.lineTo(x, plot.y + plot.h);
      ctx.stroke();
    }
    for (let i = 0; i <= 4; i++) {
      const y = plot.y + plot.h * i / 4;
      ctx.beginPath();
      ctx.moveTo(plot.x, y);
      ctx.lineTo(plot.x + plot.w, y);
      ctx.stroke();
    }
    const t1 = idxOf("f1Type");
    const t2 = idxOf("f2Type");
    const c1 = valOf("f1Cutoff");
    const c2 = valOf("f2Cutoff");
    const r1 = clamp012(valOf("f1Res"));
    const r2 = clamp012(valOf("f2Res"));
    const u1 = clamp012(Math.log(Math.max(30, c1) / 30) / Math.log(18e3 / 30));
    const u2 = clamp012(Math.log(Math.max(30, c2) / 30) / Math.log(18e3 / 30));
    const route = idxOf("filterRoute");
    const mix = clamp012(valOf("filterMix"));
    const samples = 120;
    const m1s = [];
    const m2s = [];
    const comb = [];
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const m1 = filterShape(t1, u, u1, r1);
      const m2 = filterShape(t2, u, u2, r2);
      m1s.push(m1);
      m2s.push(m2);
      comb.push(route === 0 ? clampNum(m1 * m2 * 1.15, 0, 1.32) : clampNum(m1 * (1 - mix) + m2 * mix, 0, 1.32));
    }
    const trace = (arr, color, width, glow) => {
      ctx.save();
      ctx.beginPath();
      arr.forEach((v, i) => {
        const x = plot.x + i / samples * plot.w;
        const y = plot.y + plot.h - Math.min(1.25, v) * plot.h * 0.78 - 4;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = "round";
      if (glow) {
        ctx.shadowColor = glow;
        ctx.shadowBlur = 10;
      }
      ctx.stroke();
      ctx.restore();
    };
    trace(m1s, "rgba(34,211,238,0.62)", 1.6, "#22d3ee");
    trace(m2s, "rgba(251,191,36,0.62)", 1.6, "#fbbf24");
    trace(comb, "#f8fafc", 2.2, "#e2e8f0");
    const scanU = (t * 0.16 + 0.05) % 1;
    const scanX = plot.x + scanU * plot.w;
    const scanIdx = Math.min(samples, Math.round(scanU * samples));
    const scanY = plot.y + plot.h - Math.min(1.25, comb[scanIdx]) * plot.h * 0.78 - 4;
    ctx.fillStyle = "rgba(248,250,252,0.055)";
    ctx.fillRect(scanX - 14, plot.y, 28, plot.h);
    ctx.strokeStyle = "rgba(248,250,252,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(scanX, plot.y);
    ctx.lineTo(scanX, plot.y + plot.h);
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = "#f8fafc";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(scanX, scanY, 3.2 + Math.sin(t * 6) * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const marker = (u, color, label) => {
      const x = plot.x + u * plot.w;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, plot.y);
      ctx.lineTo(x, plot.y + plot.h);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, plot.y + 2, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(label, x, plot.y - 2);
    };
    marker(u1, "#22d3ee", "F1");
    marker(u2, "#fbbf24", "F2");
    ctx.font = '700 13px "Space Grotesk", system-ui, sans-serif';
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillStyle = "#e0f2fe";
    ctx.fillText("DUAL FILTER RESPONSE", 24, 9);
    ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = "right";
    ctx.fillStyle = route === 0 ? "#67e8f9" : "#fbbf24";
    ctx.fillText(`${labelOf("filterRoute", "PARALLEL").toUpperCase()} \xB7 MIX ${Math.round(mix * 100)}%`, w - 24, 11);
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(148,197,220,0.75)";
    ctx.fillText("30 Hz", plot.x, h - 22);
    ctx.textAlign = "right";
    ctx.fillText("18 kHz", plot.x + plot.w, h - 22);
  };
  const builtinShape = (shapeIdx, u) => {
    if (shapeIdx === 1) return 4 * Math.abs((u + 0.25) % 1 - 0.5) - 1;
    if (shapeIdx === 2) return 2 * ((u + 0.5) % 1) - 1;
    if (shapeIdx === 3) return u < 0.5 ? 1 : -1;
    return Math.sin(u * Math.PI * 2);
  };
  const lfoPoints = (idx) => {
    if (lfoCustom[idx]) return lfoCustom[idx].slice();
    const shapeIdx = rows.get(`lfo${idx + 1}Shape`)?.getIndex() ?? Math.round(initial(`lfo${idx + 1}Shape`));
    return Array.from({ length: 16 }, (_, k) => builtinShape(shapeIdx, k / 15));
  };
  const drawLfo = () => {
    const ctx = lfoCtx;
    if (!ctx) return;
    const w = lfoCanvas.width;
    const h = lfoCanvas.height;
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#07131f");
    bg.addColorStop(1, "#070b16");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const color = LFO_COLORS[activeLfo];
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      const x = w / 8 * i;
      ctx.beginPath();
      ctx.moveTo(x, 28);
      ctx.lineTo(x, h - 18);
      ctx.stroke();
    }
    for (let i = 1; i < 4; i++) {
      const y = 28 + (h - 46) * i / 4;
      ctx.beginPath();
      ctx.moveTo(16, y);
      ctx.lineTo(w - 16, y);
      ctx.stroke();
    }
    const midY = 28 + (h - 46) * 0.5;
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.beginPath();
    ctx.moveTo(16, midY);
    ctx.lineTo(w - 16, midY);
    ctx.stroke();
    const shape = lfoPoints(activeLfo);
    const amp = (h - 46) * 0.42;
    const pts = shape.map((v, i) => ({
      x: 18 + i / 15 * (w - 36),
      y: midY - clampNum(v, -1, 1) * amp
    }));
    ctx.beginPath();
    pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.lineTo(pts[pts.length - 1].x, midY);
    ctx.lineTo(pts[0].x, midY);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, midY - amp, 0, midY + amp);
    fill.addColorStop(0, `${color}38`);
    fill.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.stroke();
    ctx.restore();
    pts.forEach((p) => {
      ctx.fillStyle = lfoCustom[activeLfo] ? "#fff7ed" : color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
    });
    const playX = 18 + t * 0.22 % 1 * (w - 36);
    const fIdx = (playX - 18) / (w - 36) * 15;
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(15, i0 + 1);
    const playY = pts[i0].y + (pts[i1].y - pts[i0].y) * (fIdx - i0);
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(playX, playY, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 13px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = color;
    ctx.fillText(`LFO ${activeLfo + 1} SHAPE \xB7 DRAG POINTS`, 18, 9);
    ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = "right";
    ctx.fillStyle = "#e0f2fe";
    ctx.fillText(`SHAPE ${String(labelOf(`lfo${activeLfo + 1}Shape`, "SINE")).toUpperCase()} \xB7 RATE ${String(labelOf(`lfo${activeLfo + 1}Rate`, "\u2014"))}`, w - 18, 10);
  };
  let lfoDragId = null;
  const lfoPointFromEvent = (ev) => {
    const rect = lfoCanvas.getBoundingClientRect();
    const u = clamp012((ev.clientX - rect.left) / Math.max(1, rect.width));
    const v = clamp012((ev.clientY - rect.top) / Math.max(1, rect.height));
    return { idx: Math.round(u * 15), val: clampNum(1 - v * 2.15, -1, 1) };
  };
  const lfoWrite = (ev) => {
    const pt = lfoPointFromEvent(ev);
    const current = lfoPoints(activeLfo);
    current[pt.idx] = pt.val;
    lfoCustom[activeLfo] = current;
  };
  const snapLfo = () => {
    const custom = lfoCustom[activeLfo];
    if (!custom) return;
    let best = 0;
    let bestErr = Infinity;
    for (let s = 0; s < 4; s++) {
      let err = 0;
      for (let k = 0; k < 16; k++) {
        const diff = custom[k] - builtinShape(s, k / 15);
        err += diff * diff;
      }
      if (err < bestErr) {
        bestErr = err;
        best = s;
      }
    }
    lfoCustom[activeLfo] = null;
    const shapeRow = rows.get(`lfo${activeLfo + 1}Shape`);
    if (shapeRow) shapeRow.setIndex(best);
    send(`lfo${activeLfo + 1}Shape`, best);
    refreshStrip();
  };
  lfoCanvas.addEventListener("pointerdown", (ev) => {
    lfoDragId = ev.pointerId;
    try {
      lfoCanvas.setPointerCapture(ev.pointerId);
    } catch {
    }
    lfoWrite(ev);
    ev.preventDefault();
  });
  lfoCanvas.addEventListener("pointermove", (ev) => {
    if (lfoDragId !== ev.pointerId) return;
    lfoWrite(ev);
    ev.preventDefault();
  });
  const endLfoDrag = (ev) => {
    if (lfoDragId !== ev.pointerId) return;
    lfoDragId = null;
    snapLfo();
  };
  lfoCanvas.addEventListener("pointerup", endLfoDrag);
  lfoCanvas.addEventListener("pointercancel", endLfoDrag);
  refreshStrip();
  const tick = () => {
    if (!alive) return;
    t += 0.016;
    try {
      const m = typeof node.getMeterState === "function" ? node.getMeterState() : null;
      if (m && typeof m === "object") meterState = m;
    } catch {
    }
    if (activeTab === 0) drawWaves();
    else if (activeTab === 1) drawFilters();
    else drawLfo();
    if (frameNo++ % 12 === 0) refreshStrip();
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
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
