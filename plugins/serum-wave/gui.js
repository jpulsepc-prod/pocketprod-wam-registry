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
  --wgk-ink: #fbf7ff;
  --wgk-ink-soft: #e0cff7;
  --wgk-line: rgba(255, 255, 255, 0.34);
  --wgk-inset: rgba(24, 8, 52, 0.32);
  --wgk-value-bg: rgba(20, 6, 44, 0.55);
  --wgk-accent: #5ce1e6;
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
.pp-wgk-knob-stage { position: relative; width: 100%; max-width: var(--wgk-knob-size, 72px); aspect-ratio: 1 / 1; border-radius: 50%; touch-action: none; cursor: ns-resize; outline: none; filter: drop-shadow(0 3px 4px rgba(0,0,0,0.35)); --wgk-pulse: 0; --wgk-spring: 0; }
.pp-wgk-knob-stage:focus-visible { box-shadow: 0 0 0 2px var(--wgk-accent), 0 0 12px var(--wgk-accent); }
.pp-wgk-knob-stage.is-hot { filter: drop-shadow(0 3px 4px rgba(0,0,0,0.35)) drop-shadow(0 0 calc(5px + var(--wgk-pulse, 0) * 13px) color-mix(in srgb, var(--wgk-accent) 72%, transparent)); }
.pp-wgk-knob-aura { position: absolute; inset: -9%; z-index: 0; border-radius: 50%; pointer-events: none; background: radial-gradient(circle, color-mix(in srgb, var(--wgk-accent) 72%, transparent) 0%, color-mix(in srgb, var(--wgk-accent) 34%, transparent) 42%, transparent 70%); opacity: calc(0.13 + var(--wgk-pulse, 0) * 0.72); transform: scale(calc(0.9 + var(--wgk-spring, 0) * 0.24)); filter: blur(5px); }
.pp-wgk-knob-svg { position: relative; z-index: 1; display: block; width: 100%; height: 100%; overflow: visible; }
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
.pp-wgk-ledmeter { position: relative; display: inline-flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; }
.pp-wgk-reactive-wrap { position: relative; display: block; width: 100%; min-width: 0; line-height: 0; }
.pp-wgk-reactive-trail { position: absolute !important; inset: 0; width: 100% !important; height: 100% !important; pointer-events: none; mix-blend-mode: screen; background: transparent !important; border: 0 !important; box-shadow: none !important; border-radius: inherit; opacity: calc(0.46 + var(--wgk-peak, 0) * 0.3); }
.pp-wgk--live .pp-wgk-title-dot { animation: pp-wgk-dot-breathe 1.2s ease-in-out infinite; }
@keyframes pp-wgk-dot-breathe { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.35); } }
.pp-wgk-ledmeter-label { font-size: 7.5px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--wgk-ink-soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.pp-wgk-ledmeter-track { display: flex; gap: 2px; padding: 3px; border-radius: 5px; border: 1px solid var(--wgk-line); background: rgba(0,0,0,0.46); box-shadow: inset 0 2px 5px rgba(0,0,0,0.7); }
.pp-wgk-ledmeter--vertical .pp-wgk-ledmeter-track { flex-direction: column-reverse; width: var(--wgk-led-w, 18px); }
.pp-wgk-ledmeter--vertical .pp-wgk-led { width: 100%; height: 4px; border-radius: 1px; }
.pp-wgk-ledmeter--horizontal .pp-wgk-ledmeter-track { flex-direction: row; height: var(--wgk-led-h, 14px); }
.pp-wgk-ledmeter--horizontal .pp-wgk-led { flex: 1 1 0; min-width: 2px; height: 100%; border-radius: 1px; }

/* ---- Purple Frutiger Aero skin: frosted amethyst faceplates ---- */
.pp-wgk.pp-wgk--obsidian:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--black:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--aluminum:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--silver:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--slate:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--glass:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--purple:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--console:not(.pp-wgk--borderless) {
  --wgk-ink: #fbf7ff;
  --wgk-ink-soft: #e0cff7;
  --wgk-line: rgba(255, 255, 255, 0.38);
  --wgk-inset: rgba(24, 8, 52, 0.34);
  --wgk-value-bg: rgba(18, 5, 40, 0.6);
  background:
    radial-gradient(120% 90% at 14% 0%, rgba(92, 225, 230, 0.24), transparent 52%),
    radial-gradient(110% 90% at 92% 8%, rgba(255, 110, 199, 0.22), transparent 54%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.2) 0%, rgba(255, 255, 255, 0.06) 38%, rgba(255, 255, 255, 0.03) 100%),
    linear-gradient(160deg, #5a2aa0 0%, #3b1869 48%, #240f4a 100%) !important;
  border: 1px solid rgba(255, 255, 255, 0.48) !important;
  color: var(--wgk-ink) !important;
  box-shadow:
    0 16px 36px rgba(12, 2, 30, 0.5),
    0 0 26px rgba(199, 125, 255, 0.24),
    inset 0 1px 0 rgba(255, 255, 255, 0.62),
    inset 0 -2px 10px rgba(20, 5, 44, 0.35) !important;
}
.pp-wgk::before {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.3) 0%, rgba(255, 255, 255, 0.08) 24%, transparent 46%),
    radial-gradient(120% 80% at 14% 0%, rgba(92, 225, 230, 0.2), transparent 55%) !important;
  opacity: 1;
}
.pp-wgk-screw {
  background: radial-gradient(circle at 35% 30%, #ffffff, #d9b8ff 52%, #7c3aed);
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.9), 0 0 8px rgba(199, 125, 255, 0.7), 0 1px 2px rgba(14, 3, 34, 0.55);
  opacity: 0.95;
}
.pp-wgk-screw::after { background: rgba(60, 24, 120, 0.65); }
.pp-wgk-kicker { color: #a9f4f7; text-shadow: 0 0 10px rgba(92, 225, 230, 0.6); }
.pp-wgk-title { color: #ffffff; text-shadow: 0 1px 12px rgba(199, 125, 255, 0.65); }
.pp-wgk-title-dot { width: 9px; height: 9px; box-shadow: 0 0 10px var(--wgk-accent), 0 0 22px rgba(199, 125, 255, 0.85); }
.pp-wgk-subtitle { color: #a9f4f7; text-shadow: 0 0 10px rgba(92, 225, 230, 0.55); }
.pp-wgk-tagline { color: #ecdfff; }
.pp-wgk-section { color: #d6c3f5; }
.pp-wgk-section::after { background: linear-gradient(90deg, rgba(92, 225, 230, 0.6), rgba(199, 125, 255, 0.3), transparent); }
.pp-wgk-panel,
.pp-wgk-panel--navy {
  border: 1px solid rgba(255, 255, 255, 0.34);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.04) 60%, rgba(255, 255, 255, 0.02) 100%),
    radial-gradient(120% 110% at 18% 0%, rgba(92, 225, 230, 0.22), transparent 56%),
    rgba(28, 10, 60, 0.5);
  color: #fbf7ff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.45), inset 0 -2px 6px rgba(14, 3, 34, 0.35), 0 4px 10px rgba(14, 3, 34, 0.25);
}
.pp-wgk-knob-label,
.pp-wgk-fader-label,
.pp-wgk-switch-label,
.pp-wgk-ledmeter-label { color: #ecdfff; text-shadow: 0 1px 4px rgba(20, 5, 44, 0.55); }
.pp-wgk-knob-stage { filter: drop-shadow(0 4px 6px rgba(10, 2, 28, 0.5)); }
.pp-wgk-knob-stage.is-hot { filter: drop-shadow(0 4px 6px rgba(10, 2, 28, 0.5)) drop-shadow(0 0 calc(6px + var(--wgk-pulse, 0) * 14px) color-mix(in srgb, var(--wgk-accent) 80%, transparent)); }
.pp-wgk-knob-value,
.pp-wgk-fader-value {
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 999px;
  padding: 1px 7px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.04) 50%, rgba(255, 255, 255, 0.02)), rgba(18, 5, 40, 0.62);
  color: #a9f4f7;
  text-shadow: 0 0 8px rgba(92, 225, 230, 0.65);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.32), 0 2px 6px rgba(10, 2, 28, 0.35);
}
.pp-wgk-fader-stage {
  border: 1px solid rgba(255, 255, 255, 0.36);
  border-radius: 14px;
  background:
    linear-gradient(90deg, rgba(16, 5, 38, 0.72), rgba(104, 54, 178, 0.55) 50%, rgba(16, 5, 38, 0.72));
  box-shadow: inset 0 2px 7px rgba(8, 1, 24, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 6px 14px rgba(12, 2, 30, 0.35);
}
.pp-wgk-fader-slot {
  width: 7px;
  margin-left: -3.5px;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(8, 1, 24, 0.85), rgba(30, 10, 66, 0.75));
  box-shadow: inset 0 1px 4px rgba(4, 0, 16, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.16);
}
.pp-wgk-fader-fill {
  border-radius: 999px;
  background: linear-gradient(0deg, var(--wgk-accent), #c77dff 55%, #ff6ec7 100%);
  box-shadow: 0 0 12px var(--wgk-accent), 0 0 20px rgba(199, 125, 255, 0.55);
  opacity: 1;
}
.pp-wgk-fader-ticks { opacity: 0.4; }
.pp-wgk-fader-thumb {
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.9);
  background: linear-gradient(180deg, #ffffff 0%, #f3e6ff 30%, #c79bff 46%, #7c3aed 54%, #a877ff 100%);
  box-shadow: 0 4px 12px rgba(14, 3, 34, 0.55), 0 0 16px rgba(199, 125, 255, 0.7), inset 0 2px 0 rgba(255, 255, 255, 0.95), inset 0 -4px 6px rgba(70, 25, 130, 0.6);
}
.pp-wgk-fader-thumb::after {
  top: 9px;
  height: 3px;
  border-radius: 999px;
  background: #ffffff;
  box-shadow: 0 0 9px var(--wgk-accent), 0 0 16px rgba(92, 225, 230, 0.8);
}
.pp-wgk-switch-btn {
  border: 1px solid rgba(255, 255, 255, 0.42);
  border-radius: 999px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.3) 0%, rgba(255, 255, 255, 0.08) 48%, rgba(255, 255, 255, 0.03) 100%),
    linear-gradient(180deg, rgba(120, 68, 196, 0.6), rgba(60, 26, 122, 0.62));
  color: #ffffff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.55), 0 4px 10px rgba(14, 3, 34, 0.32);
}
.pp-wgk-switch-rail {
  background: linear-gradient(180deg, rgba(10, 2, 28, 0.8), rgba(60, 26, 122, 0.7));
  box-shadow: inset 0 2px 4px rgba(4, 0, 16, 0.7), 0 0 0 1px rgba(255, 255, 255, 0.24);
}
.pp-wgk-switch-knob {
  background: radial-gradient(circle at 35% 30%, #ffffff, #f0e2ff 55%, #c77dff);
  box-shadow: 0 2px 5px rgba(14, 3, 34, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.95);
}
.pp-wgk-switch-btn[aria-checked="true"] .pp-wgk-switch-rail {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0.05) 50%, rgba(255, 255, 255, 0.02)),
    linear-gradient(180deg, #8b5cf6, #3fc8d8);
  box-shadow: inset 0 2px 4px rgba(14, 3, 34, 0.4), 0 0 14px rgba(92, 225, 230, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.45);
}
.pp-wgk-btn {
  position: relative;
  overflow: hidden;
  border-radius: 999px !important;
  border: 1px solid rgba(255, 255, 255, 0.42);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0.1) 46%, rgba(255, 255, 255, 0.04) 100%),
    linear-gradient(180deg, rgba(130, 76, 204, 0.64), rgba(64, 28, 128, 0.66));
  color: #fbf7ff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.58), 0 4px 10px rgba(14, 3, 34, 0.3);
}
.pp-wgk-btn:hover {
  filter: brightness(1.14);
  border-color: rgba(255, 255, 255, 0.78);
  box-shadow: 0 0 16px rgba(199, 125, 255, 0.45), 0 0 10px rgba(92, 225, 230, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.75);
}
.pp-wgk-btns--push .pp-wgk-btn {
  border-radius: 12px !important;
  border-color: rgba(255, 255, 255, 0.46);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.42) 0%, rgba(255, 255, 255, 0.12) 44%, rgba(255, 255, 255, 0.04) 54%, rgba(255, 255, 255, 0.12) 100%),
    linear-gradient(180deg, #8b5cf6 0%, #5b21b6 55%, #3b1869 100%);
  color: #ffffff;
  box-shadow: 0 5px 12px rgba(14, 3, 34, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.7), inset 0 -3px 6px rgba(24, 6, 52, 0.45);
}
.pp-wgk-btns--push .pp-wgk-btn[aria-pressed="true"] {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.62) 0%, rgba(255, 255, 255, 0.16) 44%, rgba(255, 255, 255, 0.05) 54%, rgba(255, 255, 255, 0.16) 100%),
    linear-gradient(180deg, #c77dff 0%, #7c3aed 46%, #3fc8d8 100%);
  border-color: rgba(255, 255, 255, 0.85);
  color: #ffffff;
  box-shadow: 0 0 18px rgba(92, 225, 230, 0.6), 0 0 26px rgba(199, 125, 255, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.9);
}
.pp-wgk-btns--push .pp-wgk-btn[aria-pressed="true"] span { color: #ffffff; }
.pp-wgk-ledmeter-track {
  border: 1px solid rgba(255, 255, 255, 0.34);
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(14, 4, 34, 0.72), rgba(48, 20, 94, 0.55));
  box-shadow: inset 0 2px 5px rgba(6, 1, 18, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.18);
}
.pp-wgk-ledmeter--vertical .pp-wgk-led,
.pp-wgk-ledmeter--horizontal .pp-wgk-led { border-radius: 999px; }
.pp-wgk-reactive-trail { mix-blend-mode: screen; opacity: calc(0.55 + var(--wgk-peak, 0) * 0.3); }

/* ---- Built-in plugin preset bar (Purple Frutiger Aero) ---- */
.pp-wgk-presetbar {
  flex: 1 0 100%;
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  padding: 4px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.45);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.3) 0%, rgba(255, 255, 255, 0.08) 46%, rgba(255, 255, 255, 0.03) 100%),
    linear-gradient(180deg, rgba(92, 225, 230, 0.22), rgba(59, 24, 105, 0.6));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6), 0 4px 12px rgba(10, 2, 28, 0.35);
}
.pp-wgk-presetbar[hidden] { display: none; }
.pp-wgk-preset-arrow {
  flex: none;
  width: 27px;
  height: 27px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.62);
  background:
    radial-gradient(circle at 35% 26%, rgba(255, 255, 255, 0.9), rgba(255, 255, 255, 0.18) 38%, transparent 60%),
    linear-gradient(180deg, rgba(199, 125, 255, 0.92), rgba(92, 60, 168, 0.92) 52%, rgba(46, 18, 96, 0.95));
  color: #ffffff;
  font-family: inherit;
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  touch-action: manipulation;
  text-shadow: 0 1px 3px rgba(20, 5, 44, 0.7);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.78), 0 2px 6px rgba(10, 2, 28, 0.42);
}
.pp-wgk-preset-arrow:hover,
.pp-wgk-preset-save:hover,
.pp-wgk-preset-confirm:hover,
.pp-wgk-preset-cancel:hover { filter: brightness(1.14); }
.pp-wgk-preset-arrow:focus-visible,
.pp-wgk-preset-save:focus-visible,
.pp-wgk-preset-confirm:focus-visible,
.pp-wgk-preset-cancel:focus-visible,
.pp-wgk-preset-select:focus-visible { outline: 2px solid var(--wgk-accent); outline-offset: 1px; }
.pp-wgk-preset-pick { position: relative; flex: 1 1 auto; min-width: 0; display: flex; align-items: center; }
.pp-wgk-preset-select {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  min-width: 0;
  height: 27px;
  padding: 0 22px 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.42);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0.05) 52%, rgba(255, 255, 255, 0.02)),
    rgba(18, 5, 40, 0.62);
  color: #a9f4f7;
  font-family: inherit;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-overflow: ellipsis;
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), inset 0 -1px 2px rgba(8, 1, 24, 0.4);
  text-shadow: 0 0 8px rgba(92, 225, 230, 0.55);
}
.pp-wgk-preset-select option,
.pp-wgk-preset-select optgroup { background: #2a1150; color: #fbf7ff; font-weight: 600; }
.pp-wgk-preset-pick::after {
  content: "\\25BE";
  position: absolute;
  right: 9px;
  top: 50%;
  transform: translateY(-50%);
  pointer-events: none;
  font-size: 9px;
  color: #e9d5ff;
  text-shadow: 0 0 6px rgba(199, 125, 255, 0.8);
}
.pp-wgk-preset-save {
  flex: none;
  height: 27px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.6);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0.1) 48%, rgba(255, 255, 255, 0.03)),
    linear-gradient(180deg, #ff8fd6 0%, #d946ef 46%, #7c3aed 100%);
  color: #ffffff;
  font-family: inherit;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.06em;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
  text-shadow: 0 1px 3px rgba(70, 15, 100, 0.6);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85), 0 3px 8px rgba(14, 3, 34, 0.4), 0 0 12px rgba(255, 110, 199, 0.32);
}
.pp-wgk-preset-save[data-state="saved"] { filter: brightness(1.22); }
.pp-wgk-preset-form { flex: 1 0 100%; display: flex; align-items: center; gap: 5px; min-width: 0; }
.pp-wgk-preset-form[hidden] { display: none; }
.pp-wgk-preset-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 27px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.45);
  background: rgba(18, 5, 40, 0.68);
  color: #ffffff;
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
  outline: none;
  box-shadow: inset 0 2px 4px rgba(8, 1, 24, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.18);
}
.pp-wgk-preset-input::placeholder { color: rgba(224, 207, 247, 0.6); }
.pp-wgk-preset-input:focus-visible { border-color: var(--wgk-accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--wgk-accent) 45%, transparent), inset 0 2px 4px rgba(8, 1, 24, 0.5); }
.pp-wgk-preset-confirm,
.pp-wgk-preset-cancel {
  flex: none;
  height: 27px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.5);
  font-family: inherit;
  font-size: 9px;
  font-weight: 700;
  color: #ffffff;
  cursor: pointer;
  touch-action: manipulation;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.3), rgba(255, 255, 255, 0.05)),
    linear-gradient(180deg, rgba(130, 76, 204, 0.8), rgba(64, 28, 128, 0.85));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6), 0 2px 6px rgba(10, 2, 28, 0.4);
}
.pp-wgk-preset-confirm {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.45), rgba(255, 255, 255, 0.08)),
    linear-gradient(180deg, #8b5cf6, #3fc8d8);
  border-color: rgba(255, 255, 255, 0.7);
}
@media (max-width: 330px) {
  .pp-wgk-preset-save { padding: 0 8px; }
}

/* ---- FL Studio skin: graphite faceplates, tangerine and lime LEDs ---- */
.pp-wgk { --wgk-accent: #FF8800 !important; --wgk-lime: #4ADE80; }
.pp-wgk input[type="range"] { accent-color: #FF8800; }
.pp-wgk.pp-wgk--obsidian:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--black:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--aluminum:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--silver:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--slate:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--glass:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--purple:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--console:not(.pp-wgk--borderless) {
  --wgk-ink: #E3E8EC;
  --wgk-ink-soft: #9AA5AE;
  --wgk-line: #111315;
  --wgk-inset: #1F2326;
  --wgk-value-bg: #15181A;
  border-radius: 3px !important;
  background: linear-gradient(180deg, #30363B 0%, #262B2F 44%, #23272B 46%, #1C2023 100%) !important;
  border: 1px solid #111315 !important;
  color: var(--wgk-ink) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), inset 0 -1px 0 rgba(0, 0, 0, 0.55), 0 8px 20px rgba(0, 0, 0, 0.45) !important;
}
.pp-wgk .pp-wgk-body canvas,
.pp-wgk canvas {
  border: 1px solid #111315 !important;
  border-radius: 3px !important;
  background: #0B0D0E !important;
  box-shadow: inset 0 2px 7px rgba(0, 0, 0, 0.8), 0 1px 0 rgba(255, 255, 255, 0.05) !important;
}
.pp-wgk .pp-wgk-reactive-wrap {
  border-radius: 3px;
  overflow: hidden;
}
.pp-wgk canvas.pp-wgk-reactive-trail {
  border: 0 !important;
  background: transparent !important;
  box-shadow: none !important;
}
.pp-wgk::before { background: none !important; opacity: 0 !important; }
.pp-wgk-screw { display: none !important; }
.pp-wgk-kicker { color: #FFB259 !important; text-shadow: none !important; letter-spacing: 0.16em; }
.pp-wgk-title { color: #F2F5F7 !important; text-shadow: none !important; }
.pp-wgk-title-dot { width: 8px !important; height: 8px !important; background: #4ADE80 !important; box-shadow: 0 0 8px rgba(74, 222, 128, 0.75) !important; }
.pp-wgk-subtitle { color: #FFB259 !important; text-shadow: none !important; }
.pp-wgk-tagline { color: #9AA5AE !important; }
.pp-wgk-section { color: #A7B0B8 !important; text-shadow: none !important; }
.pp-wgk-section::after { background: linear-gradient(90deg, #3A4147, transparent) !important; }
.pp-wgk-panel,
.pp-wgk-panel--navy {
  border: 1px solid #111315 !important;
  border-radius: 3px !important;
  background: #15181A !important;
  color: #E3E8EC !important;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.6) !important;
}
.pp-wgk-knob-label,
.pp-wgk-fader-label,
.pp-wgk-switch-label,
.pp-wgk-ledmeter-label { color: #A7B0B8 !important; text-shadow: none !important; }
.pp-wgk-knob-stage { filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.5)) !important; }
.pp-wgk-knob-value,
.pp-wgk-fader-value {
  border: 1px solid #111315 !important;
  border-radius: 2px !important;
  background: #101214 !important;
  color: #4ADE80 !important;
  text-shadow: 0 0 6px rgba(74, 222, 128, 0.35) !important;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.6) !important;
}
.pp-wgk-fader-stage {
  border: 1px solid #111315 !important;
  border-radius: 3px !important;
  background: linear-gradient(90deg, #0B0D0E, #23282C 50%, #0B0D0E) !important;
  box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.8) !important;
}
.pp-wgk-fader-slot {
  border-radius: 2px !important;
  background: #101214 !important;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.9) !important;
}
.pp-wgk-fader-fill {
  border-radius: 1px !important;
  background: linear-gradient(0deg, #FF8800, #FFB259) !important;
  box-shadow: none !important;
  opacity: 1 !important;
}
.pp-wgk-fader-ticks { opacity: 0.35 !important; }
.pp-wgk-fader-thumb {
  border-radius: 2px !important;
  border: 1px solid #0B0D0E !important;
  background: linear-gradient(180deg, #79828B 0%, #4C555D 44%, #2B3035 52%, #3A4148 100%) !important;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.3) !important;
}
.pp-wgk-fader-thumb::after {
  top: 50% !important;
  height: 2px !important;
  margin-top: -1px;
  border-radius: 1px !important;
  background: #FF8800 !important;
  box-shadow: 0 0 4px rgba(255, 136, 0, 0.7) !important;
}
.pp-wgk-switch-btn {
  border: 1px solid #111315 !important;
  border-radius: 3px !important;
  background: linear-gradient(180deg, #3A4148, #2A2F34) !important;
  color: #E3E8EC !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08) !important;
}
.pp-wgk-switch-rail {
  border-radius: 2px !important;
  background: #101214 !important;
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.8) !important;
}
.pp-wgk-switch-knob {
  border-radius: 1px !important;
  background: radial-gradient(circle at 35% 30%, #ffffff, #b6bdc8 55%, #535c69) !important;
}
.pp-wgk-switch-btn[aria-checked="true"] .pp-wgk-switch-rail {
  background: #4ADE80 !important;
  box-shadow: 0 0 8px rgba(74, 222, 128, 0.6) !important;
}
.pp-wgk-btn {
  border-radius: 3px !important;
  border: 1px solid #111315 !important;
  background: linear-gradient(180deg, #3E464D 0%, #32383E 50%, #2A2F34 100%) !important;
  color: #DDE3E8 !important;
  text-shadow: none !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4) !important;
}
.pp-wgk-btn:hover {
  filter: brightness(1.12) !important;
  border-color: #111315 !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12) !important;
}
.pp-wgk-btns--push .pp-wgk-btn {
  border-radius: 2px !important;
  border-color: #111315 !important;
  background: linear-gradient(180deg, #3E464D 0%, #32383E 50%, #2A2F34 100%) !important;
  color: #E3E8EC !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4) !important;
}
.pp-wgk-btns--push .pp-wgk-btn[aria-pressed="true"] {
  background: linear-gradient(180deg, #FFA033 0%, #FF8800 55%, #E07400 100%) !important;
  border-color: #111315 !important;
  color: #1B1205 !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 0 8px rgba(255, 136, 0, 0.45) !important;
}
.pp-wgk-btns--push .pp-wgk-btn[aria-pressed="true"] span { color: #1B1205 !important; }
.pp-wgk-btns:not(.pp-wgk-btns--push) .pp-wgk-btn[aria-pressed="true"] {
  background: linear-gradient(180deg, #FFA033 0%, #FF8800 55%, #E07400 100%) !important;
  border-color: #111315 !important;
  color: #1B1205 !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 0 8px rgba(255, 136, 0, 0.4) !important;
}
.pp-wgk-btns:not(.pp-wgk-btns--push) .pp-wgk-btn[aria-pressed="true"] span { color: #1B1205 !important; }
.pp-wgk-ledmeter-track {
  border: 1px solid #111315 !important;
  border-radius: 2px !important;
  background: #101214 !important;
  box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.8) !important;
}
.pp-wgk-ledmeter--vertical .pp-wgk-led,
.pp-wgk-ledmeter--horizontal .pp-wgk-led { border-radius: 1px !important; }
.pp-wgk-presetbar {
  border-radius: 999px !important;
  border: 1px solid #111315 !important;
  padding: 3px 4px !important;
  background: linear-gradient(180deg, #2E3338 0%, #23272B 100%) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.45) !important;
}
.pp-wgk-preset-arrow {
  width: 25px !important;
  height: 25px !important;
  border-radius: 50% !important;
  border: 1px solid #111315 !important;
  background: linear-gradient(180deg, #3E454C, #2A2F34) !important;
  color: #FFB259 !important;
  text-shadow: none !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 1px 2px rgba(0, 0, 0, 0.45) !important;
}
.pp-wgk-preset-arrow:hover {
  background: linear-gradient(180deg, #FFA033, #E07400) !important;
  color: #1B1205 !important;
}
.pp-wgk-preset-select {
  height: 25px !important;
  border-radius: 999px !important;
  border: 1px solid #111315 !important;
  background: linear-gradient(180deg, #171A1C, #101214) !important;
  color: #E3E8EC !important;
  padding: 0 22px 0 11px !important;
  text-shadow: none !important;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.75), 0 1px 0 rgba(255, 255, 255, 0.05) !important;
}
.pp-wgk-preset-select:focus-visible {
  outline: 2px solid #FF8800 !important;
  outline-offset: 1px;
}
.pp-wgk-preset-pick { border-radius: 999px; overflow: hidden; }
.pp-wgk-preset-select option,
.pp-wgk-preset-select optgroup { background: #282D32 !important; color: #E3E8EC !important; }
.pp-wgk-preset-pick::after { color: #FF8800 !important; text-shadow: none !important; }
.pp-wgk-preset-save {
  height: 25px !important;
  border-radius: 999px !important;
  border: 1px solid #111315 !important;
  background: linear-gradient(180deg, #FFA033 0%, #FF8800 52%, #E07400 100%) !important;
  color: #1B1205 !important;
  text-shadow: none !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 0 8px rgba(255, 136, 0, 0.3) !important;
}
.pp-wgk-preset-input {
  height: 25px !important;
  border-radius: 999px !important;
  border: 1px solid #111315 !important;
  background: #101214 !important;
  color: #ffffff !important;
  padding: 0 11px !important;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.6) !important;
}
.pp-wgk-preset-input::placeholder { color: #7B868E !important; }
.pp-wgk-preset-confirm,
.pp-wgk-preset-cancel {
  height: 25px !important;
  border-radius: 999px !important;
  border: 1px solid #111315 !important;
  background: linear-gradient(180deg, #3E464D, #2A2F34) !important;
  color: #E3E8EC !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1) !important;
}
.pp-wgk-preset-confirm { background: linear-gradient(180deg, #FFA033, #E07400) !important; color: #1B1205 !important; }
`;
var CAP_STOPS = {
  obsidian: ["#6A737C", "#3A4148", "#15181A"],
  black: ["#565E66", "#2C3237", "#0C0E10"],
  bakelite: ["#FFB259", "#C96A00", "#4A2A04"],
  aluminum: ["#F2F5F7", "#C9D0D6", "#7B868E"],
  red: ["#FF9A8E", "#FF4D3D", "#7A1A12"],
  blue: ["#B8E4FF", "#3D9AD9", "#143A5A"],
  green: ["#B8F7CF", "#4ADE80", "#145A32"],
  navy: ["#8E9AA6", "#3A4652", "#131A21"],
  cream: ["#FFFFFF", "#E3E8EC", "#98A2AA"]
};
var WGK_ORANGE = "#FF8800";
var WGK_ORANGE_LIGHT = "#FFB259";
var WGK_GREEN = "#4ADE80";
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
function makeKnobSvg(cap, _accent, pointerColor, uid, defaultNorm = 0) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("class", "pp-wgk-knob-svg");
  svg.setAttribute("aria-hidden", "true");
  const stops = CAP_STOPS[cap] || CAP_STOPS.obsidian;
  const defAngle = -135 + clamp01(defaultNorm) * 270;
  const defA = polar(50, 50, 39.6, defAngle);
  const defB = polar(50, 50, 45.2, defAngle);
  const ticks = [];
  for (let i = 0; i <= 12; i++) {
    const deg = -135 + 270 * i / 12;
    const major = i % 2 === 0;
    const p0 = polar(50, 50, major ? 45.5 : 46.2, deg);
    const p1 = polar(50, 50, major ? 49 : 48.2, deg);
    ticks.push(`<line x1="${p0.x.toFixed(2)}" y1="${p0.y.toFixed(2)}" x2="${p1.x.toFixed(2)}" y2="${p1.y.toFixed(2)}" stroke="rgba(210,218,224,${major ? 0.7 : 0.36})" stroke-width="${major ? 1.5 : 1}" stroke-linecap="round"/>`);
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
      <linearGradient id="wgk-arc-${uid}" x1="10%" y1="90%" x2="90%" y2="10%">
        <stop offset="0%" stop-color="${WGK_ORANGE}"/>
        <stop offset="62%" stop-color="${WGK_ORANGE_LIGHT}"/>
        <stop offset="100%" stop-color="${WGK_GREEN}"/>
      </linearGradient>
    </defs>
    <circle cx="50" cy="50" r="41.5" fill="rgba(10,12,14,0.45)" stroke="rgba(255,255,255,0.14)" stroke-width="0.8"/>
    <g>${ticks.join("")}</g>
    <path d="${arcPath(50, 50, 41.5, -135, 135)}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="4" stroke-linecap="round"/>
    <path class="pp-wgk-knob-arc-glow" d="" fill="none" stroke="url(#wgk-arc-${uid})" stroke-width="5.2" stroke-linecap="round" filter="url(#wgk-glow-${uid})" opacity="0.6"/>
    <path class="pp-wgk-knob-arc" d="" fill="none" stroke="url(#wgk-arc-${uid})" stroke-width="2.8" stroke-linecap="round"/>
    <line class="pp-wgk-knob-default" x1="${defA.x.toFixed(2)}" y1="${defA.y.toFixed(2)}" x2="${defB.x.toFixed(2)}" y2="${defB.y.toFixed(2)}" stroke="${WGK_GREEN}" stroke-width="2.1" stroke-linecap="round" filter="url(#wgk-glow-${uid})" opacity="0.95"/>
    <circle cx="50" cy="50" r="29" fill="rgba(8,10,12,0.65)"/>
    <circle cx="50" cy="50" r="27.5" fill="url(#wgk-body-${uid})" stroke="#0B0D0E" stroke-width="1.2"/>
    <path d="M 27 50 A 23 23 0 0 1 50 27 A 23 23 0 0 1 73 50 A 23 23 0 0 0 50 38 A 23 23 0 0 0 27 50 Z" fill="rgba(255,255,255,0.16)"/>
    <circle cx="50" cy="50" r="27.5" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="0.9"/>
    <circle cx="50" cy="50" r="20.5" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="0.8"/>
    <g class="pp-wgk-knob-pointer" transform="rotate(-135 50 50)">
      <line x1="50" y1="25.5" x2="50" y2="36.5" stroke="${pointerColor}" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="50" cy="24.2" r="2.2" fill="${WGK_GREEN}"/>
    </g>
  `;
  return svg;
}
var PRESET_DB_NAME = "riffbox-studio";
var PRESET_DB_VERSION = 3;
var PRESET_STORE = "kv";
var presetDbPromise = null;
function openPresetDb() {
  if (presetDbPromise) return presetDbPromise;
  presetDbPromise = new Promise((resolve) => {
    if (typeof indexedDB === "undefined") {
      resolve(null);
      return;
    }
    let settled = false;
    const done = (db) => {
      if (settled) return;
      settled = true;
      resolve(db);
    };
    try {
      const request = indexedDB.open(PRESET_DB_NAME, PRESET_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
        if (!db.objectStoreNames.contains("covers")) db.createObjectStore("covers");
        if (!db.objectStoreNames.contains("audioBlobs")) db.createObjectStore("audioBlobs");
        if (!db.objectStoreNames.contains("downloadedWams")) db.createObjectStore("downloadedWams");
      };
      request.onsuccess = () => done(request.result);
      request.onerror = () => done(null);
      request.onblocked = () => done(null);
      window.setTimeout(() => done(null), 3e3);
    } catch {
      done(null);
    }
  });
  return presetDbPromise;
}
function pluginPresetStorageKey(pluginId) {
  return `pluginUserPresets:${pluginId}`;
}
function sanitizePresetValues(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    const num = Number(value);
    if (key && Number.isFinite(num)) out[key] = num;
  }
  return out;
}
function sanitizeUserPresets(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const record = item;
    const name = typeof record.name === "string" ? record.name.trim().slice(0, 32) : "";
    if (!name) continue;
    const baseId = typeof record.id === "string" && record.id ? record.id : `p${i}`;
    let id = baseId;
    let n = 1;
    while (seen.has(id)) {
      n += 1;
      id = `${baseId}-${n}`;
    }
    seen.add(id);
    const createdAt = Number.isFinite(Number(record.createdAt)) ? Number(record.createdAt) : Date.now();
    out.push({ id, name, createdAt, values: sanitizePresetValues(record.values) });
  }
  return out;
}
function localPresetFallbackKey(pluginId) {
  return `riffbox:${pluginPresetStorageKey(pluginId)}`;
}
function readLocalUserPresets(pluginId) {
  try {
    const raw = window.localStorage.getItem(localPresetFallbackKey(pluginId));
    return raw ? sanitizeUserPresets(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}
function writeLocalUserPresets(pluginId, presets) {
  try {
    window.localStorage.setItem(localPresetFallbackKey(pluginId), JSON.stringify(presets));
    return true;
  } catch {
    return false;
  }
}
async function loadPluginUserPresets(pluginId) {
  const db = await openPresetDb();
  if (!db) return readLocalUserPresets(pluginId);
  return new Promise((resolve) => {
    try {
      const request = db.transaction(PRESET_STORE, "readonly").objectStore(PRESET_STORE).get(pluginPresetStorageKey(pluginId));
      request.onsuccess = () => resolve(sanitizeUserPresets(request.result));
      request.onerror = () => resolve(readLocalUserPresets(pluginId));
    } catch {
      resolve(readLocalUserPresets(pluginId));
    }
  });
}
async function savePluginUserPresets(pluginId, presets) {
  const db = await openPresetDb();
  if (!db) return writeLocalUserPresets(pluginId, presets);
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PRESET_STORE, "readwrite");
      tx.objectStore(PRESET_STORE).put(JSON.parse(JSON.stringify(presets)), pluginPresetStorageKey(pluginId));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(writeLocalUserPresets(pluginId, presets));
      tx.onabort = () => resolve(writeLocalUserPresets(pluginId, presets));
    } catch {
      resolve(writeLocalUserPresets(pluginId, presets));
    }
  });
}
var presetControllersByNode = /* @__PURE__ */ new WeakMap();
var pendingPresetController = null;
var presetUid = 0;
function claimPresetController(node) {
  if (!node || typeof node !== "object" && typeof node !== "function") return null;
  const pending = pendingPresetController;
  if (pending && !pending.node) {
    pending.node = node;
    presetControllersByNode.set(node, pending);
    pendingPresetController = null;
    return pending;
  }
  return presetControllersByNode.get(node) ?? null;
}
function registerPresetControl(node, control) {
  if (!node) return;
  const controller = claimPresetController(node);
  if (controller) controller.addControl(control);
}
function normalizeFactoryPresets(presets) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const raw of presets ?? []) {
    if (!raw || typeof raw.name !== "string") continue;
    const name = raw.name.trim().slice(0, 40) || "Preset";
    const lower = name.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push({ name, values: sanitizePresetValues(raw.values) });
  }
  if (!seen.has("init") && !seen.has("default")) out.unshift({ name: "Init", values: {} });
  return out;
}
function buildPresetBar(root, header, options) {
  const pluginId = (options.presetId || options.title || "plugin").trim() || "plugin";
  root.dataset.ppPluginId = pluginId;
  const factory = normalizeFactoryPresets(options.presets);
  let user = [];
  const controls = [];
  let activeKey = "__custom";
  let destroyed = false;
  let applying = false;
  let optionSignature = "";
  const bar = document.createElement("div");
  bar.className = "pp-wgk-presetbar";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Plugin presets");
  const prevBtn = document.createElement("button");
  prevBtn.type = "button";
  prevBtn.className = "pp-wgk-preset-arrow pp-wgk-preset-prev";
  prevBtn.textContent = "\u25C0";
  prevBtn.title = "Previous preset";
  prevBtn.setAttribute("aria-label", "Previous preset");
  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "pp-wgk-preset-arrow pp-wgk-preset-next";
  nextBtn.textContent = "\u25B6";
  nextBtn.title = "Next preset";
  nextBtn.setAttribute("aria-label", "Next preset");
  const pick = document.createElement("span");
  pick.className = "pp-wgk-preset-pick";
  const select = document.createElement("select");
  select.className = "pp-wgk-preset-select";
  select.setAttribute("aria-label", "Preset");
  select.title = "Choose a factory or user preset";
  pick.appendChild(select);
  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "pp-wgk-preset-save";
  saveBtn.textContent = "+ Save";
  saveBtn.title = "Save the current knob positions as a custom preset";
  saveBtn.setAttribute("aria-label", "Save current settings as a custom preset");
  bar.append(prevBtn, pick, nextBtn, saveBtn);
  const form = document.createElement("form");
  form.className = "pp-wgk-preset-form";
  form.hidden = true;
  const input = document.createElement("input");
  input.type = "text";
  input.className = "pp-wgk-preset-input";
  input.maxLength = 32;
  input.placeholder = "Preset name";
  input.setAttribute("aria-label", "New preset name");
  input.autocomplete = "off";
  input.spellcheck = false;
  const confirmBtn = document.createElement("button");
  confirmBtn.type = "submit";
  confirmBtn.className = "pp-wgk-preset-confirm";
  confirmBtn.textContent = "Save";
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "pp-wgk-preset-cancel";
  cancelBtn.textContent = "Cancel";
  form.append(input, confirmBtn, cancelBtn);
  header.append(bar, form);
  const flatEntries = () => [
    ...factory.map((preset, index) => ({
      key: `f:${index}`,
      kind: "factory",
      name: preset.name,
      values: preset.values
    })),
    ...user.map((preset) => ({
      key: `u:${preset.id}`,
      kind: "user",
      name: preset.name,
      values: preset.values
    }))
  ];
  const uniqueControls = () => {
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const control of controls) {
      if (seen.has(control.paramId)) continue;
      seen.add(control.paramId);
      out.push(control);
    }
    return out;
  };
  const collectValues = () => {
    const out = {};
    for (const control of uniqueControls()) {
      const value = control.getValue();
      if (Number.isFinite(value)) out[control.paramId] = value;
    }
    return out;
  };
  const expectedValue = (values, control) => {
    if (Object.prototype.hasOwnProperty.call(values, control.paramId) && Number.isFinite(values[control.paramId])) {
      return values[control.paramId];
    }
    return control.defaultValue;
  };
  const matchesPreset = (entry) => {
    const list = uniqueControls();
    if (list.length === 0) return false;
    for (const control of list) {
      const actual = control.getValue();
      const expected = expectedValue(entry.values, control);
      if (!Number.isFinite(actual) || Math.abs(actual - expected) > Math.max(1e-4, Math.abs(expected) * 5e-4)) return false;
    }
    return true;
  };
  const paintSelect = () => {
    const signature = JSON.stringify([factory.map((p) => p.name), user.map((p) => [p.id, p.name])]);
    if (signature !== optionSignature) {
      optionSignature = signature;
      select.innerHTML = "";
      const custom = document.createElement("option");
      custom.value = "__custom";
      custom.textContent = "Custom";
      custom.disabled = true;
      select.appendChild(custom);
      const factoryGroup = document.createElement("optgroup");
      factoryGroup.label = "Factory Presets";
      factory.forEach((preset, index) => {
        const option = document.createElement("option");
        option.value = `f:${index}`;
        option.textContent = preset.name;
        factoryGroup.appendChild(option);
      });
      select.appendChild(factoryGroup);
      const userGroup = document.createElement("optgroup");
      userGroup.label = "User Saved Presets";
      if (user.length === 0) {
        const none = document.createElement("option");
        none.value = "__none";
        none.textContent = "No saved presets yet";
        none.disabled = true;
        userGroup.appendChild(none);
      } else {
        user.forEach((preset) => {
          const option = document.createElement("option");
          option.value = `u:${preset.id}`;
          option.textContent = preset.name;
          userGroup.appendChild(option);
        });
      }
      select.appendChild(userGroup);
    }
    select.value = activeKey;
    if (select.value !== activeKey) select.value = "__custom";
  };
  const detectActive = () => {
    if (applying || destroyed) return;
    const entries = flatEntries();
    const match = entries.find((entry) => matchesPreset(entry));
    activeKey = match ? match.key : "__custom";
    paintSelect();
  };
  const notifyHost = (name, kind, values) => {
    try {
      root.dispatchEvent(
        new CustomEvent("pp-wgk-preset", {
          bubbles: true,
          composed: true,
          detail: { pluginId, presetName: name, presetKind: kind, values: { ...values } }
        })
      );
    } catch {
    }
  };
  const applyEntry = (entry) => {
    applying = true;
    try {
      const targets = /* @__PURE__ */ new Map();
      for (const control of uniqueControls()) targets.set(control.paramId, expectedValue(entry.values, control));
      for (const control of controls) {
        const target = targets.get(control.paramId);
        if (target === void 0) continue;
        try {
          control.apply(target);
        } catch {
        }
      }
    } finally {
      applying = false;
    }
    activeKey = entry.key;
    paintSelect();
    notifyHost(entry.name, entry.kind, collectValues());
  };
  const cycle = (direction) => {
    const entries = flatEntries();
    if (entries.length === 0) return;
    const index = entries.findIndex((entry) => entry.key === activeKey);
    const nextIndex = index < 0 ? direction > 0 ? 0 : entries.length - 1 : (index + direction + entries.length) % entries.length;
    applyEntry(entries[nextIndex]);
    const active = select.value;
    select.value = active;
  };
  prevBtn.addEventListener("click", () => cycle(-1));
  nextBtn.addEventListener("click", () => cycle(1));
  select.addEventListener("change", () => {
    const entry = flatEntries().find((item) => item.key === select.value);
    if (entry) applyEntry(entry);
    else paintSelect();
  });
  let defaultName = "";
  const openForm = () => {
    const current = flatEntries().find((entry) => entry.key === activeKey);
    let candidate = `My Preset ${user.length + 1}`;
    if (current && current.name.toLowerCase() !== "init") candidate = `${current.name} Custom`;
    if (user.some((preset) => preset.name.toLowerCase() === candidate.toLowerCase())) candidate = `My Preset ${user.length + 1}`;
    defaultName = candidate;
    input.value = candidate;
    form.hidden = false;
    window.setTimeout(() => {
      try {
        input.focus({ preventScroll: true });
        input.select();
      } catch {
      }
    }, 0);
  };
  const closeForm = () => {
    form.hidden = true;
  };
  const flashSave = (text, ok) => {
    saveBtn.textContent = text;
    saveBtn.dataset.state = ok ? "saved" : "error";
    window.setTimeout(() => {
      if (destroyed) return;
      saveBtn.textContent = "+ Save";
      delete saveBtn.dataset.state;
    }, 1300);
  };
  const commitSave = async () => {
    const name = input.value.trim().slice(0, 32) || defaultName || `My Preset ${user.length + 1}`;
    const values = collectValues();
    const existing = user.find((preset) => preset.name.toLowerCase() === name.toLowerCase());
    let key = "";
    if (existing) {
      existing.values = values;
      existing.createdAt = Date.now();
      key = `u:${existing.id}`;
    } else {
      presetUid += 1;
      const id = `p${Date.now().toString(36)}${presetUid.toString(36)}`;
      user.push({ id, name, values, createdAt: Date.now() });
      key = `u:${id}`;
    }
    const saved = await savePluginUserPresets(pluginId, user);
    if (destroyed) return;
    closeForm();
    activeKey = key;
    paintSelect();
    flashSave(saved ? "Saved" : "Save failed", saved);
    notifyHost(name, "user", values);
  };
  saveBtn.addEventListener("click", () => {
    if (!form.hidden) {
      closeForm();
      return;
    }
    openForm();
  });
  cancelBtn.addEventListener("click", () => {
    closeForm();
    try {
      saveBtn.focus({ preventScroll: true });
    } catch {
    }
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeForm();
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void commitSave();
  });
  const scheduleDetect = () => {
    window.setTimeout(detectActive, 0);
  };
  root.addEventListener("pointerup", scheduleDetect);
  root.addEventListener("keyup", scheduleDetect);
  root.addEventListener("wheel", () => window.setTimeout(detectActive, 30), { passive: true });
  const controller = {
    node: null,
    element: bar,
    addControl: (control) => {
      controls.push(control);
    }
  };
  pendingPresetController = controller;
  paintSelect();
  const reloadUserPresets = async () => {
    const list = await loadPluginUserPresets(pluginId);
    if (destroyed) return;
    user = list;
    const entries = flatEntries();
    if (activeKey.startsWith("u:") && !entries.some((entry) => entry.key === activeKey)) activeKey = "__custom";
    paintSelect();
    detectActive();
  };
  void reloadUserPresets();
  return {
    element: bar,
    destroy: () => {
      destroyed = true;
      if (pendingPresetController === controller) pendingPresetController = null;
      root.removeEventListener("pointerup", scheduleDetect);
      root.removeEventListener("keyup", scheduleDetect);
    }
  };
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
  const preset = buildPresetBar(root, header, options);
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
  return { root, body, header, titleEl, taglineEl, presetBar: preset.element };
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
function bindHostParamSetter(el, paramId, apply) {
  el.dataset.paramId = paramId;
  el.addEventListener("pp-wgk-host-set", (event) => {
    const value = event.detail?.value;
    if (typeof value === "number" && Number.isFinite(value)) apply(value);
  });
}
function notifyHostParameterInput(el, paramId, value) {
  try {
    el.dispatchEvent(
      new CustomEvent("pp-wgk-input", {
        bubbles: true,
        composed: true,
        detail: { paramId, value }
      })
    );
  } catch {
  }
}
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
  const accent = options.accent || WGK_ORANGE;
  const size = options.size || 70;
  const cap = options.cap || "obsidian";
  const pointerColor = options.pointerColor || (cap === "aluminum" || cap === "cream" ? "#1b2028" : WGK_ORANGE_LIGHT);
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
  const defaultNorm = normalizeParam(info, Number.isFinite(Number(info.defaultValue)) ? Number(info.defaultValue) : 0);
  const svg = makeKnobSvg(cap, accent, pointerColor, knobUid, defaultNorm);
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
  const auraEl = document.createElement("span");
  auraEl.className = "pp-wgk-knob-aura";
  auraEl.setAttribute("aria-hidden", "true");
  stage.insertBefore(auraEl, svg);
  if (node) registerReactiveKnob(node, wrap, stage, glowEl, arcEl, accent);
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
      notifyHostParameterInput(wrap, info.id, value);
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
  if (node) {
    registerPresetControl(node, {
      paramId: info.id,
      getValue: () => value,
      apply: (next) => setValue(next, true),
      defaultValue: def
    });
  }
  bindHostParamSetter(wrap, info.id, (next) => setValue(next, false));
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
  const accent = options.accent || WGK_ORANGE;
  const row = document.createElement("div");
  row.className = `pp-wgk-btns pp-wgk-btns--${options.variant || "segment"}`;
  row.style.setProperty("--wgk-accent", accent);
  const columns = Math.max(1, options.columns || labels.length || 1);
  row.style.setProperty("--wgk-btn-cols", String(columns));
  if (options.ariaLabel) row.setAttribute("role", "group");
  if (options.ariaLabel) row.setAttribute("aria-label", options.ariaLabel);
  const buttons = [];
  let index = clamp(Math.round(initialIndex), 0, Math.max(0, labels.length - 1));
  const defaultIndex = clamp(Math.round(options.defaultIndex ?? initialIndex), 0, Math.max(0, labels.length - 1));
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
  const setIndex = (next, fire = false) => {
    const clamped = clamp(Math.round(next), 0, Math.max(0, labels.length - 1));
    if (clamped === index) {
      paint();
      return;
    }
    index = clamped;
    paint();
    if (fire && options.onChange) options.onChange(index);
  };
  if (options.node && options.paramId) {
    const paramId = options.paramId;
    registerPresetControl(options.node, {
      paramId,
      getValue: () => index,
      apply: (next) => {
        const target = clamp(Math.round(next), 0, Math.max(0, labels.length - 1));
        setIndex(target, true);
        sendParameter(options.node, paramId, target);
      },
      defaultValue: defaultIndex
    });
  }
  paint();
  return {
    el: row,
    getIndex: () => index,
    setIndex
  };
}
var SPECTRUM_BINS = 32;
var WAVE_POINTS = 64;
var reactiveEngines = /* @__PURE__ */ new WeakMap();
function perfNow() {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}
function finiteClamp(value, lo = 0, hi = 1) {
  const n = Number(value);
  return Number.isFinite(n) ? clamp(n, lo, hi) : lo;
}
function createEngine(node) {
  const state = {
    level: 0,
    rms: 0,
    peak: 0,
    transient: 0,
    spring: 0,
    kick: 0,
    bass: 0,
    mid: 0,
    high: 0,
    spectrum: new Float32Array(SPECTRUM_BINS),
    wave: new Float32Array(WAVE_POINTS),
    active: false,
    analyser: null,
    time: 0
  };
  return {
    node,
    state,
    analyser: null,
    freq: null,
    timeBytes: null,
    timeFloat: null,
    triedAnalyser: false,
    lastSample: 0,
    prevPeak: 0,
    slowLevel: 0,
    spring: 0,
    springVel: 0,
    kick: 0,
    lastKick: 0,
    meterLevel: 0,
    meterPeak: 0,
    meterAt: 0,
    rawWave: []
  };
}
function attachAnalyser(engine) {
  if (engine.triedAnalyser) return;
  engine.triedAnalyser = true;
  const node = engine.node;
  let analyser = null;
  try {
    if (node && typeof node.getAnalyser === "function") {
      const provided = node.getAnalyser();
      if (provided && typeof provided.getByteFrequencyData === "function") analyser = provided;
    }
  } catch {
  }
  if (!analyser) {
    try {
      const ctx = node && node.context;
      if (ctx && typeof ctx.createAnalyser === "function" && typeof node.connect === "function") {
        const created = ctx.createAnalyser();
        created.fftSize = 512;
        created.smoothingTimeConstant = 0.78;
        created.minDecibels = -92;
        created.maxDecibels = -8;
        node.connect(created);
        analyser = created;
      }
    } catch {
      analyser = null;
    }
  }
  if (analyser) {
    engine.analyser = analyser;
    try {
      engine.freq = new Uint8Array(analyser.frequencyBinCount);
      engine.timeBytes = new Uint8Array(analyser.fftSize);
      engine.timeFloat = new Float32Array(analyser.fftSize);
    } catch {
      engine.analyser = null;
    }
  }
}
function readMeterLevels(engine, now) {
  if (now - engine.meterAt < 30) return;
  engine.meterAt = now;
  const node = engine.node;
  let state = null;
  try {
    if (node && typeof node.getMeterState === "function") state = node.getMeterState();
  } catch {
    state = null;
  }
  if (!state || typeof state !== "object") {
    engine.meterLevel = 0;
    engine.meterPeak = 0;
    return;
  }
  let level = 0;
  let peak = 0;
  const levelKeys = ["level", "fast", "slow", "left", "right", "outPeak", "outRms", "rms", "input", "env", "mid", "side", "l", "r", "peakL", "peakR"];
  for (const key of levelKeys) {
    const value = Number(state[key]);
    if (Number.isFinite(value) && value >= 0) level = Math.max(level, Math.min(1.5, value));
  }
  const peakKeys = ["peak", "transient", "clipped", "clip", "hit", "trigger", "gateEnv"];
  for (const key of peakKeys) {
    const value = Number(state[key]);
    if (Number.isFinite(value) && value >= 0) peak = Math.max(peak, Math.min(1.5, value));
  }
  if (peak === 0 && level > 0) peak = Math.min(1, level * 0.85);
  engine.meterLevel = finiteClamp(level);
  engine.meterPeak = finiteClamp(peak);
}
function sampleEngine(engine, now) {
  const state = engine.state;
  if (engine.lastSample > 0 && now - engine.lastSample < 5) return state;
  const dt = engine.lastSample > 0 ? clamp((now - engine.lastSample) / 1e3, 4e-3, 0.05) : 0.016;
  engine.lastSample = now;
  attachAnalyser(engine);
  readMeterLevels(engine, now);
  let rms = 0;
  let instPeak = 0;
  let bass = 0;
  let mid = 0;
  let high = 0;
  const analyser = engine.analyser;
  if (analyser) {
    try {
      if (engine.timeFloat) {
        analyser.getFloatTimeDomainData(engine.timeFloat);
        const data = engine.timeFloat;
        let sum = 0;
        let peak = 0;
        for (let i = 0; i < data.length; i++) {
          const v = data[i];
          sum += v * v;
          const a = v < 0 ? -v : v;
          if (a > peak) peak = a;
        }
        rms = Math.sqrt(sum / Math.max(1, data.length));
        instPeak = peak;
        const step = Math.max(1, Math.floor(data.length / WAVE_POINTS));
        for (let i = 0; i < WAVE_POINTS; i++) state.wave[i] = clamp(data[Math.min(data.length - 1, i * step)] || 0, -1, 1);
      } else if (engine.timeBytes) {
        analyser.getByteTimeDomainData(engine.timeBytes);
        const data = engine.timeBytes;
        let sum = 0;
        let peak = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
          const a = v < 0 ? -v : v;
          if (a > peak) peak = a;
        }
        rms = Math.sqrt(sum / Math.max(1, data.length));
        instPeak = peak;
        const step = Math.max(1, Math.floor(data.length / WAVE_POINTS));
        for (let i = 0; i < WAVE_POINTS; i++) state.wave[i] = clamp(((data[Math.min(data.length - 1, i * step)] || 128) - 128) / 128, -1, 1);
      }
      if (engine.freq) {
        analyser.getByteFrequencyData(engine.freq);
        const bins = engine.freq.length;
        const bassEnd = Math.max(2, Math.floor(bins * 0.06));
        const midEnd = Math.max(bassEnd + 1, Math.floor(bins * 0.28));
        const highEnd = Math.max(midEnd + 1, Math.floor(bins * 0.82));
        const avg = (from, to) => {
          let sum = 0;
          const end = Math.min(bins, to);
          for (let i = from; i < end; i++) sum += engine.freq[i];
          return end > from ? sum / (end - from) / 255 : 0;
        };
        bass = avg(1, bassEnd);
        mid = avg(bassEnd, midEnd);
        high = avg(midEnd, highEnd);
        for (let i = 0; i < SPECTRUM_BINS; i++) {
          const u0 = i / SPECTRUM_BINS;
          const u1 = (i + 1) / SPECTRUM_BINS;
          const b0 = Math.max(1, Math.floor(1 + Math.pow(u0, 1.8) * (bins - 2)));
          const b1 = Math.max(b0 + 1, Math.floor(1 + Math.pow(u1, 1.8) * (bins - 2)));
          let top = 0;
          for (let b = b0; b < Math.min(bins, b1); b++) top = Math.max(top, engine.freq[b]);
          state.spectrum[i] = Math.pow(top / 255, 0.82);
        }
      }
    } catch {
    }
  }
  const rawLevel = clamp01(Math.max(rms * 2.8, engine.meterLevel));
  instPeak = clamp01(Math.max(instPeak * 1.35, engine.meterPeak, rawLevel * 0.82));
  const active = rawLevel > 0.014 || instPeak > 0.03;
  if (!analyser) {
    for (let i = 0; i < SPECTRUM_BINS; i++) {
      const target2 = active ? instPeak * Math.pow(1 - i / SPECTRUM_BINS, 0.8) * (0.55 + 0.45 * Math.sin(now * 4e-3 + i * 0.7)) : 0;
      state.spectrum[i] += (Math.max(0, target2) - state.spectrum[i]) * 0.25;
    }
  }
  const attack = clamp(dt * 28, 0.05, 0.7);
  const release = clamp(dt * 6.5, 0.02, 0.25);
  state.level += (rawLevel - state.level) * (rawLevel > state.level ? attack : release);
  state.rms = rms;
  state.peak = Math.max(instPeak, state.peak * Math.exp(-dt * 5.2));
  state.bass += (clamp01(bass * 1.25) - state.bass) * (bass > state.bass ? 0.45 : 0.16);
  state.mid += (clamp01(mid * 1.2) - state.mid) * (mid > state.mid ? 0.45 : 0.16);
  state.high += (clamp01(high * 1.35) - state.high) * (high > state.high ? 0.45 : 0.16);
  state.active = active;
  state.time = now / 1e3;
  engine.slowLevel += (rawLevel - engine.slowLevel) * (rawLevel > engine.slowLevel ? 0.12 : 0.045);
  const rise = Math.max(0, instPeak - engine.prevPeak);
  engine.prevPeak += (instPeak - engine.prevPeak) * (instPeak > engine.prevPeak ? 0.5 : 0.06);
  const transient = clamp01(Math.max(rise * 2.2, (instPeak - engine.slowLevel * 0.55) * 1.15));
  state.transient = transient;
  if (transient > 0.22 && now - engine.lastKick > 90) {
    engine.lastKick = now;
    engine.kick = Math.max(engine.kick, Math.min(1, transient * 1.15));
    engine.springVel += transient * 6.5;
  }
  engine.kick *= Math.exp(-dt * 4.8);
  const target = active ? state.level * 0.55 + state.peak * 0.65 : 0;
  engine.springVel += (target - engine.spring) * 170 * dt;
  engine.springVel *= Math.exp(-11 * dt);
  engine.spring += engine.springVel * dt;
  if (engine.spring < 0) {
    engine.spring = 0;
    engine.springVel = 0;
  } else if (engine.spring > 1.8) {
    engine.spring = 1.8;
  }
  state.spring = engine.spring;
  state.kick = clamp01(Math.max(engine.kick, engine.spring * 0.55));
  return state;
}
function ensureEngine(node) {
  if (!node || typeof node !== "object" && typeof node !== "function") {
    const fallback = createEngine(node);
    fallback.triedAnalyser = true;
    return fallback;
  }
  let engine = reactiveEngines.get(node);
  if (!engine) {
    engine = createEngine(node);
    reactiveEngines.set(node, engine);
  }
  return engine;
}
function getReactiveAudio(node) {
  const engine = ensureEngine(node);
  return sampleEngine(engine, perfNow());
}
var reactiveKnobs = [];
var reactiveMeterHandles = /* @__PURE__ */ new WeakMap();
var reactiveOverlayByCanvas = /* @__PURE__ */ new WeakMap();
var reactiveRoots = /* @__PURE__ */ new WeakMap();
var reactiveUiRaf = 0;
var reactiveUiIdleFrames = 0;
function registerReactiveKnob(node, el, stage, glowEl, arcEl, accent) {
  reactiveKnobs.push({ node, el, stage, glowEl, arcEl, accent, deadFrames: 0 });
  startReactiveUi();
}
function parseAccent(accent) {
  const value = (accent || WGK_ORANGE).trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value);
  if (hex) {
    const raw = hex[1];
    if (raw.length === 3) return [parseInt(raw[0] + raw[0], 16), parseInt(raw[1] + raw[1], 16), parseInt(raw[2] + raw[2], 16)];
    return [parseInt(raw.slice(0, 2), 16), parseInt(raw.slice(2, 4), 16), parseInt(raw.slice(4, 6), 16)];
  }
  const rgb = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(value);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return [255, 136, 0];
}
function rgba(accent, alpha) {
  const [r, g, b] = parseAccent(accent);
  return `rgba(${r},${g},${b},${clamp01(alpha).toFixed(3)})`;
}
function wrapCanvasReactive(canvas, binding) {
  if (!canvas || reactiveOverlayByCanvas.has(canvas) || canvas.dataset.ppReactive === "1" || canvas.classList.contains("pp-wgk-reactive-trail")) return;
  const parent = canvas.parentNode;
  if (!parent) return;
  canvas.dataset.ppReactive = "1";
  const wrap = document.createElement("div");
  wrap.className = "pp-wgk-reactive-wrap";
  parent.insertBefore(wrap, canvas);
  wrap.appendChild(canvas);
  const overlay = document.createElement("canvas");
  overlay.className = "pp-wgk-reactive-trail";
  overlay.setAttribute("aria-hidden", "true");
  overlay.width = Math.max(1, canvas.width || 480);
  overlay.height = Math.max(1, canvas.height || 200);
  wrap.appendChild(overlay);
  const item = {
    canvas,
    overlay,
    ctx: overlay.getContext("2d"),
    node: binding.node,
    accent: binding.accent,
    trails: [new Float32Array(WAVE_POINTS), new Float32Array(WAVE_POINTS), new Float32Array(WAVE_POINTS)],
    deadFrames: 0
  };
  binding.overlayList.push(item);
  reactiveOverlayByCanvas.set(canvas, item);
}
function bindReactiveRoot(root, node, accent, now) {
  let binding = reactiveRoots.get(root);
  if (!binding) {
    binding = { node, accent, lastScan: 0, childCount: -1, overlayList: [], meterList: [] };
    reactiveRoots.set(root, binding);
    root.classList.add("pp-wgk--reactive");
  } else {
    binding.node = node;
  }
  if (now - binding.lastScan > 350 || binding.childCount !== root.childElementCount) {
    binding.lastScan = now;
    binding.childCount = root.childElementCount;
    root.querySelectorAll("canvas").forEach((canvas) => wrapCanvasReactive(canvas, binding));
    binding.meterList = Array.from(root.querySelectorAll(".pp-wgk-ledmeter"));
  }
  binding.overlayList = binding.overlayList.filter((item) => item.canvas.isConnected && item.overlay.isConnected);
  return binding;
}
function drawReactiveOverlay(item, state, now) {
  const canvas = item.canvas;
  const overlay = item.overlay;
  const ctx = item.ctx;
  if (!ctx || !overlay.isConnected) return;
  if (overlay.width !== canvas.width || overlay.height !== canvas.height) {
    overlay.width = Math.max(1, canvas.width || 480);
    overlay.height = Math.max(1, canvas.height || 200);
  }
  const w = overlay.width;
  const h = overlay.height;
  ctx.clearRect(0, 0, w, h);
  const t = now / 1e3;
  const level = state.level;
  const peak = state.peak;
  const spring = Math.min(1.4, state.spring);
  const energy = clamp01(level * 0.62 + spring * 0.48 + peak * 0.18);
  const accent = WGK_ORANGE;
  item.trails.pop();
  const fresh = new Float32Array(WAVE_POINTS);
  for (let i = 0; i < WAVE_POINTS; i++) {
    const real = state.wave[i] || 0;
    const idle = Math.sin(t * 2.2 + i * 0.36) * 0.14 + Math.sin(t * 3.7 + i * 0.91) * 0.05;
    fresh[i] = real * (0.35 + peak * 0.9 + spring * 0.35) + idle * (state.active ? 0.25 : 0.55);
  }
  item.trails.unshift(fresh);
  if (item.trails.length > 3) item.trails.length = 3;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const midY = h * 0.58;
  const amp = h * (0.04 + Math.min(0.14, energy * 0.1 + peak * 0.055));
  for (let layer = item.trails.length - 1; layer >= 0; layer--) {
    const trail = item.trails[layer];
    const alpha = (0.1 + energy * 0.32) * (1 - layer * 0.3);
    ctx.beginPath();
    for (let i = 0; i < WAVE_POINTS; i++) {
      const x = i / (WAVE_POINTS - 1) * w;
      const y = midY + trail[i] * amp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(accent, alpha);
    ctx.lineWidth = Math.max(0.7, (0.8 + energy * 1.35) * (1 - layer * 0.2) * (w / 480));
    ctx.lineJoin = "round";
    ctx.shadowColor = accent;
    ctx.shadowBlur = 4 + peak * 8 + spring * 5;
    ctx.stroke();
  }
  const bars = SPECTRUM_BINS;
  const gap = Math.max(1, w * 35e-4);
  const barW = Math.max(1.2, (w - gap * (bars - 1)) / bars - gap);
  const maxBar = h * (0.06 + Math.min(0.2, energy * 0.15 + spring * 0.06));
  for (let i = 0; i < bars; i++) {
    let s = state.spectrum[i] || 0;
    if (!state.active && s < 0.01) s = 0.05 + 0.05 * Math.max(0, Math.sin(t * 2.4 + i * 0.55));
    const shaped = Math.pow(clamp01(s), 0.85) * (0.35 + energy * 0.75);
    const bh = Math.max(1, shaped * maxBar);
    const x = i * (barW + gap);
    const grad = ctx.createLinearGradient(0, h, 0, h - bh);
    grad.addColorStop(0, rgba(WGK_ORANGE, 0.08 + energy * 0.18));
    grad.addColorStop(0.65, rgba(WGK_GREEN, 0.2 + energy * 0.3));
    grad.addColorStop(1, `rgba(74,222,128,${(0.16 + energy * 0.42).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 2 + peak * 5;
    ctx.fillRect(x, h - bh, barW, bh);
  }
  ctx.restore();
}
function tickReactiveUi(now) {
  reactiveUiRaf = 0;
  let connected = false;
  for (let i = reactiveKnobs.length - 1; i >= 0; i--) {
    const item = reactiveKnobs[i];
    if (!item.el.isConnected) {
      item.deadFrames += 1;
      if (item.deadFrames > 90) reactiveKnobs.splice(i, 1);
      continue;
    }
    item.deadFrames = 0;
    connected = true;
    const root = item.el.closest(".pp-wgk");
    if (root) bindReactiveRoot(root, item.node, item.accent, now);
    const state = getReactiveAudio(item.node);
    const pulse = clamp01(state.level * 0.52 + state.peak * 0.42 + state.kick * 0.55);
    const spring = clamp(state.spring, 0, 1.4);
    item.stage.style.setProperty("--wgk-pulse", pulse.toFixed(3));
    item.stage.style.setProperty("--wgk-spring", spring.toFixed(3));
    item.stage.classList.toggle("is-hot", pulse > 0.3 || state.kick > 0.25);
    if (item.glowEl) {
      item.glowEl.style.opacity = clamp(0.28 + state.level * 0.32 + spring * 0.45, 0, 1).toFixed(3);
      item.glowEl.style.strokeWidth = (4.4 + Math.min(3.6, spring * 2.6)).toFixed(2);
    }
    if (item.arcEl) item.arcEl.style.filter = spring > 0.15 ? `drop-shadow(0 0 ${(2 + spring * 6).toFixed(1)}px ${item.accent})` : "";
  }
  reactiveKnobs.forEach((item) => {
    if (!item.el.isConnected) return;
    const root = item.el.closest(".pp-wgk");
    if (!root) return;
    const binding = reactiveRoots.get(root);
    if (!binding) return;
    const state = getReactiveAudio(binding.node);
    root.style.setProperty("--wgk-level", state.level.toFixed(3));
    root.style.setProperty("--wgk-peak", state.peak.toFixed(3));
    root.classList.toggle("pp-wgk--live", state.active);
    for (const overlayItem of binding.overlayList) {
      if (!overlayItem.overlay.isConnected) continue;
      if (overlayItem.canvas.offsetParent === null) continue;
      connected = true;
      drawReactiveOverlay(overlayItem, state, now);
    }
    for (const meterEl of binding.meterList) {
      if (!meterEl.isConnected) continue;
      const handle = reactiveMeterHandles.get(meterEl);
      if (!handle) continue;
      const lastSet = Number(meterEl.dataset.ppSet || "0");
      if (now - lastSet > 160) handle.set(state.level, Math.max(state.peak, state.kick));
      meterEl.style.setProperty("--wgk-pulse", clamp01(state.level * 0.5 + state.kick * 0.7).toFixed(3));
    }
  });
  if (connected) {
    reactiveUiIdleFrames = 0;
    reactiveUiRaf = requestAnimationFrame(tickReactiveUi);
  } else {
    reactiveUiIdleFrames += 1;
    if (reactiveUiIdleFrames < 40) reactiveUiRaf = requestAnimationFrame(tickReactiveUi);
  }
}
function startReactiveUi() {
  if (typeof requestAnimationFrame !== "function") return;
  if (reactiveUiRaf) return;
  reactiveUiIdleFrames = 0;
  reactiveUiRaf = requestAnimationFrame(tickReactiveUi);
}

// plugins-src/serum-wave-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("SerumWave GUI could not read parameters", err);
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
  const fmtRate = (v) => `${Math.round(v)} BPM`;
  const ACCENT = "#f472b6";
  const LFO_COLORS = ["#f472b6", "#a78bfa", "#22d3ee"];
  const plate = createFaceplate({
    title: "SerumWave",
    subtitle: "DUAL WAVETABLE",
    tagline: "Dark-neon wavetable synth with animated 3D tables, dual filters and draggable LFO shapes.",
    accent: ACCENT,
    variant: "obsidian",
    screws: true,
    presetId: DESCRIPTOR.identifier,
    presets: [
      { name: "Init Saw", values: { bpm: 120, osc1Wave: 0, osc1Pos: 0, osc1Level: 0.8, osc1Oct: 2, osc2Wave: 0, osc2Pos: 0, osc2Level: 0, osc2Oct: 2, uniDetune: 0.08, uniBlend: 0.3, subLevel: 0.1, subWave: 0, subOct: 0, filterType: 0, cutoff: 12e3, resonance: 0.05, filterDrive: 0, ampA: 5e-3, ampD: 0.3, ampS: 0.85, ampR: 0.18, env2A: 5e-3, env2D: 0.2, env2S: 0.5, env2R: 0.25, env2Amt: 0.1, env3A: 0.01, env3D: 0.3, env3S: 0.3, env3R: 0.3, env3Amt: 0, fxHyper: 0, fxDist: 0, fxChorus: 0, fxReverb: 0.05, lfo1Rate: 2, lfo1Target: 0, lfo1Depth: 0, lfo2Rate: 3, lfo2Target: 0, lfo2Depth: 0, lfo3Rate: 4, lfo3Target: 0, lfo3Depth: 0, master: 0.8 } },
      { name: "Rage SuperLead", values: { bpm: 120, osc1Wave: 2, osc1Pos: 0.55, osc1Level: 0.92, osc1Oct: 3, osc2Wave: 1, osc2Pos: 0.4, osc2Level: 0.6, osc2Oct: 3, uniDetune: 0.42, uniBlend: 0.85, subLevel: 0.22, subWave: 0, subOct: 0, filterType: 0, cutoff: 6200, resonance: 0.3, filterDrive: 0.55, ampA: 4e-3, ampD: 0.2, ampS: 0.78, ampR: 0.22, env2A: 4e-3, env2D: 0.2, env2S: 0.4, env2R: 0.25, env2Amt: 0.5, env3A: 5e-3, env3D: 0.25, env3S: 0.3, env3R: 0.3, env3Amt: 0.2, fxHyper: 0.5, fxDist: 0.35, fxChorus: 0.2, fxReverb: 0.22, lfo1Rate: 3, lfo1Target: 2, lfo1Depth: 0.08, lfo2Rate: 3, lfo2Target: 0, lfo2Depth: 0, lfo3Rate: 4, lfo3Target: 0, lfo3Depth: 0, master: 0.82 } },
      { name: "Pluggnb Sine Bell", values: { bpm: 120, osc1Wave: 3, osc1Pos: 0.35, osc1Level: 0.85, osc1Oct: 3, osc2Wave: 3, osc2Pos: 0.6, osc2Level: 0.5, osc2Oct: 4, uniDetune: 0.14, uniBlend: 0.5, subLevel: 0.12, subWave: 0, subOct: 0, filterType: 0, cutoff: 9e3, resonance: 0.12, filterDrive: 0.08, ampA: 2e-3, ampD: 0.24, ampS: 0.05, ampR: 0.32, env2A: 2e-3, env2D: 0.18, env2S: 0.05, env2R: 0.3, env2Amt: 0.55, env3A: 2e-3, env3D: 0.22, env3S: 0.05, env3R: 0.3, env3Amt: 0.4, fxHyper: 0.3, fxDist: 0.05, fxChorus: 0.35, fxReverb: 0.42, lfo1Rate: 3, lfo1Target: 3, lfo1Depth: 0.06, lfo2Rate: 3, lfo2Target: 0, lfo2Depth: 0, lfo3Rate: 4, lfo3Target: 0, lfo3Depth: 0, master: 0.8 } },
      { name: "Hyperpop Detune", values: { bpm: 120, osc1Wave: 1, osc1Pos: 0.65, osc1Level: 0.85, osc1Oct: 3, osc2Wave: 1, osc2Pos: 0.25, osc2Level: 0.7, osc2Oct: 3, uniDetune: 0.85, uniBlend: 0.95, subLevel: 0.25, subWave: 0, subOct: 0, filterType: 0, cutoff: 11e3, resonance: 0.22, filterDrive: 0.25, ampA: 3e-3, ampD: 0.25, ampS: 0.8, ampR: 0.28, env2A: 4e-3, env2D: 0.22, env2S: 0.45, env2R: 0.3, env2Amt: 0.35, env3A: 5e-3, env3D: 0.3, env3S: 0.4, env3R: 0.3, env3Amt: 0.3, fxHyper: 0.8, fxDist: 0.2, fxChorus: 0.55, fxReverb: 0.45, lfo1Rate: 4, lfo1Target: 3, lfo1Depth: 0.12, lfo2Rate: 2, lfo2Target: 2, lfo2Depth: 0.06, lfo3Rate: 4, lfo3Target: 0, lfo3Depth: 0, master: 0.82 } },
      { name: "Sub Zero 808", values: { bpm: 120, osc1Wave: 2, osc1Pos: 0.15, osc1Level: 0.9, osc1Oct: 1, osc2Wave: 0, osc2Pos: 0, osc2Level: 0.35, osc2Oct: 1, uniDetune: 0.06, uniBlend: 0.35, subLevel: 0.92, subWave: 0, subOct: 1, filterType: 0, cutoff: 420, resonance: 0.14, filterDrive: 0.3, ampA: 2e-3, ampD: 0.3, ampS: 0.9, ampR: 0.06, env2A: 2e-3, env2D: 0.22, env2S: 0.4, env2R: 0.15, env2Amt: 0.25, env3A: 2e-3, env3D: 0.25, env3S: 0.1, env3R: 0.2, env3Amt: 0.05, fxHyper: 0.05, fxDist: 0.18, fxChorus: 0.02, fxReverb: 0, lfo1Rate: 2, lfo1Target: 0, lfo1Depth: 0, lfo2Rate: 3, lfo2Target: 0, lfo2Depth: 0, lfo3Rate: 4, lfo3Target: 0, lfo3Depth: 0, master: 0.88 } },
      { name: "Dark Pad Choir", values: { bpm: 120, osc1Wave: 0, osc1Pos: 0.25, osc1Level: 0.7, osc1Oct: 2, osc2Wave: 3, osc2Pos: 0.5, osc2Level: 0.62, osc2Oct: 2, uniDetune: 0.52, uniBlend: 0.9, subLevel: 0.22, subWave: 0, subOct: 0, filterType: 0, cutoff: 1100, resonance: 0.18, filterDrive: 0.12, ampA: 0.55, ampD: 0.55, ampS: 0.86, ampR: 0.75, env2A: 0.5, env2D: 0.55, env2S: 0.55, env2R: 0.6, env2Amt: 0.25, env3A: 0.45, env3D: 0.6, env3S: 0.5, env3R: 0.6, env3Amt: 0.35, fxHyper: 0.55, fxDist: 0.05, fxChorus: 0.65, fxReverb: 0.78, lfo1Rate: 0, lfo1Target: 1, lfo1Depth: 0.14, lfo2Rate: 2, lfo2Target: 3, lfo2Depth: 0.2, lfo3Rate: 4, lfo3Target: 4, lfo3Depth: 0.06, master: 0.78 } },
      { name: "Acid Squelch", values: { bpm: 120, osc1Wave: 0, osc1Pos: 0.08, osc1Level: 0.92, osc1Oct: 2, osc2Wave: 1, osc2Pos: 0.8, osc2Level: 0.15, osc2Oct: 2, uniDetune: 0.05, uniBlend: 0.35, subLevel: 0.35, subWave: 1, subOct: 0, filterType: 0, cutoff: 320, resonance: 0.88, filterDrive: 0.65, ampA: 2e-3, ampD: 0.22, ampS: 0.62, ampR: 0.1, env2A: 2e-3, env2D: 0.1, env2S: 0.04, env2R: 0.15, env2Amt: 0.9, env3A: 2e-3, env3D: 0.2, env3S: 0.2, env3R: 0.2, env3Amt: 0.2, fxHyper: 0.08, fxDist: 0.45, fxChorus: 0.06, fxReverb: 0.1, lfo1Rate: 3, lfo1Target: 1, lfo1Depth: 0.22, lfo2Rate: 3, lfo2Target: 0, lfo2Depth: 0, lfo3Rate: 4, lfo3Target: 0, lfo3Depth: 0, master: 0.78 } },
      { name: "Warm Pad", values: { bpm: 120, osc1Wave: 0, osc1Pos: 0.35, osc1Level: 0.72, osc1Oct: 2, osc2Wave: 2, osc2Pos: 0.4, osc2Level: 0.6, osc2Oct: 1, uniDetune: 0.55, uniBlend: 0.85, subLevel: 0.25, subWave: 0, subOct: 0, filterType: 0, cutoff: 1300, resonance: 0.22, filterDrive: 0.1, ampA: 0.38, ampD: 0.5, ampS: 0.82, ampR: 0.55, env2A: 0.4, env2D: 0.5, env2S: 0.5, env2R: 0.3, env2Amt: 0.3, env3Amt: 0, fxHyper: 0.45, fxDist: 0.05, fxChorus: 0.5, fxReverb: 0.55, lfo1Rate: 2, lfo1Target: 0, lfo1Depth: 0, lfo2Rate: 3, lfo2Target: 3, lfo2Depth: 0.15, lfo3Rate: 4, lfo3Target: 0, lfo3Depth: 0, master: 0.78 } },
      { name: "Glass Pluck", values: { bpm: 120, osc1Wave: 3, osc1Pos: 0.6, osc1Level: 0.8, osc1Oct: 3, osc2Wave: 0, osc2Pos: 0.2, osc2Level: 0.35, osc2Oct: 2, uniDetune: 0.25, uniBlend: 0.55, subLevel: 0.1, subWave: 0, subOct: 0, filterType: 0, cutoff: 3600, resonance: 0.35, filterDrive: 0.1, ampA: 5e-3, ampD: 0.16, ampS: 0.05, ampR: 0.28, env2A: 5e-3, env2D: 0.18, env2S: 0.08, env2R: 0.3, env2Amt: 0.7, env3Amt: 0.4, fxHyper: 0.35, fxDist: 0.08, fxChorus: 0.3, fxReverb: 0.42, lfo1Rate: 2, lfo1Target: 1, lfo1Depth: 0.12, lfo2Rate: 3, lfo2Target: 0, lfo2Depth: 0, lfo3Rate: 4, lfo3Target: 0, lfo3Depth: 0, master: 0.8 } }
    ]
  });
  const root = plate.root;
  const body = plate.body;
  root.classList.add("pp-sw");
  root.style.background = "radial-gradient(120% 95% at 18% 0%, rgba(126,34,206,0.34), transparent 58%), radial-gradient(95% 70% at 92% 8%, rgba(34,211,238,0.16), transparent 60%), linear-gradient(160deg, #160b23 0%, #090610 52%, #130a1d 100%)";
  root.style.borderColor = "rgba(244,114,182,0.28)";
  root.style.setProperty("--wgk-ink", "#fdf2f8");
  root.style.setProperty("--wgk-ink-soft", "#b6a4cf");
  root.style.setProperty("--wgk-line", "rgba(244,114,182,0.22)");
  root.style.setProperty("--wgk-inset", "rgba(10,6,18,0.52)");
  root.style.setProperty("--wgk-value-bg", "rgba(8,5,15,0.86)");
  ensureGuiStyles(
    "pp-sw-style",
    `.pp-sw .pp-wgk-title{letter-spacing:0.08em;text-shadow:0 0 16px rgba(244,114,182,0.5);}
.pp-sw .pp-wgk-kicker{color:#8ee8f5;}
.pp-sw .pp-wgk-subtitle{color:#22d3ee;text-shadow:0 0 10px rgba(34,211,238,0.4);}
.pp-sw .pp-wgk-tagline{color:#c0aed8;}
.pp-sw-strip{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:9px;border:1px solid rgba(244,114,182,0.28);background:linear-gradient(90deg, rgba(244,114,182,0.09), rgba(34,211,238,0.06));font-family:"JetBrains Mono",ui-monospace,monospace;}
.pp-sw-strip span:first-child{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9px;font-weight:700;color:#fce7f3;letter-spacing:0.02em;}
.pp-sw-strip span:last-child{flex:none;white-space:nowrap;font-size:8px;font-weight:700;color:#67e8f9;letter-spacing:0.06em;}
.pp-sw-canvas{display:block;width:100%;height:auto;border-radius:13px;border:1px solid rgba(244,114,182,0.26);background:#080511;box-shadow:inset 0 1px 0 rgba(255,255,255,0.07), 0 8px 22px rgba(0,0,0,0.46);}
.pp-sw-lfo-canvas{touch-action:none;cursor:crosshair;}
.pp-sw-tabs .pp-wgk-btn{min-height:38px;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:11px;font-weight:700;letter-spacing:0.14em;background:linear-gradient(180deg, rgba(244,114,182,0.08), rgba(0,0,0,0.24));}
.pp-sw-card{display:flex;flex-direction:column;gap:6px;min-width:0;padding:8px 8px 9px;border-radius:11px;border:1px solid rgba(244,114,182,0.18);background:linear-gradient(180deg, rgba(255,255,255,0.045), rgba(0,0,0,0.2));box-shadow:inset 0 1px 0 rgba(255,255,255,0.06);box-sizing:border-box;}
.pp-sw-cardtitle{display:flex;align-items:center;gap:6px;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8.5px;font-weight:700;letter-spacing:0.11em;text-transform:uppercase;line-height:1.3;min-width:0;}
.pp-sw-cardtitle::before{content:"";flex:none;width:6px;height:6px;border-radius:50%;background:currentColor;box-shadow:0 0 8px currentColor;}
.pp-sw-hint{font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8px;letter-spacing:0.05em;color:#8f7aa8;line-height:1.45;}
@media (max-width:400px){.pp-sw .pp-sw-oscgrid{grid-template-columns:minmax(0,1fr) !important;}}.pp-sw .pp-sw-oscgrid>*{min-width:0;}
@media (max-width:350px){.pp-sw .pp-wgk-title-wrap{flex-basis:100%;}.pp-sw .pp-wgk-subtitle{text-align:left;}}`
  );
  const knobs = /* @__PURE__ */ new Map();
  const rows = /* @__PURE__ */ new Map();
  const addKnob = (parent, id, opts = {}) => {
    const info = infos.get(id);
    if (!info) return null;
    if (opts.format) info.format = opts.format;
    const knob = createKnob(node, info, initial(id), {
      accent: opts.accent || ACCENT,
      size: opts.size || 58,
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
      node,
      paramId: id,
      defaultIndex: Math.round(info.defaultValue ?? 0),
      onChange: (index) => {
        send(id, index);
        refreshStrip();
      }
    });
    rows.set(id, row);
    if (opts.className) row.el.classList.add(opts.className);
    parent.appendChild(row.el);
    return row;
  };
  const valOf = (id, fallback) => {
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
  strip.className = "pp-sw-strip";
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
  waveCanvas.height = 232;
  waveCanvas.className = "pp-sw-canvas";
  waveCanvas.setAttribute("aria-label", "SerumWave animated 3D wavetable and filter response");
  oscPanel.appendChild(waveCanvas);
  oscPanel.appendChild(createSectionTitle("Wavetable Oscillators"));
  const oscGrid = createGrid(2, { gap: "7px", narrowCols: 1 });
  oscGrid.classList.add("pp-sw-oscgrid");
  const makeOscCard = (n, color) => {
    const card = document.createElement("div");
    card.className = "pp-sw-card";
    const title = document.createElement("div");
    title.className = "pp-sw-cardtitle";
    title.style.color = color;
    title.textContent = `OSC ${n}`;
    card.appendChild(title);
    addRow(card, `osc${n}Wave`, { accent: color, columns: 2, label: `Osc ${n} Table` });
    const kg = createGrid(2, { gap: "5px" });
    addKnob(kg, `osc${n}Pos`, { accent: color, format: fmtPct, size: 58, label: "Position" });
    addKnob(kg, `osc${n}Level`, { accent: color, format: fmtPct, size: 58, label: "Level" });
    card.appendChild(kg);
    addRow(card, `osc${n}Oct`, { accent: color, columns: 5, variant: "segment", label: `Osc ${n} Octave` });
    oscGrid.appendChild(card);
  };
  makeOscCard(1, "#f472b6");
  makeOscCard(2, "#a78bfa");
  oscPanel.appendChild(oscGrid);
  const uniCard = document.createElement("div");
  uniCard.className = "pp-sw-card";
  const uniTitle = document.createElement("div");
  uniTitle.className = "pp-sw-cardtitle";
  uniTitle.style.color = "#22d3ee";
  uniTitle.textContent = "8-VOICE UNISON";
  uniCard.appendChild(uniTitle);
  const uniGrid = createGrid(2, { gap: "6px" });
  addKnob(uniGrid, "uniDetune", { accent: "#22d3ee", format: fmtCt, size: 58 });
  addKnob(uniGrid, "uniBlend", { accent: "#22d3ee", format: fmtPct, size: 58 });
  uniCard.appendChild(uniGrid);
  oscPanel.appendChild(uniCard);
  oscPanel.appendChild(createSectionTitle("Sub \xB7 Filter \xB7 Envelopes"));
  const sfGrid = createGrid(2, { gap: "7px", narrowCols: 1 });
  const subCard = document.createElement("div");
  subCard.className = "pp-sw-card";
  const subTitle = document.createElement("div");
  subTitle.className = "pp-sw-cardtitle";
  subTitle.style.color = "#5ce1b9";
  subTitle.textContent = "SUB OSCILLATOR";
  subCard.appendChild(subTitle);
  const subKnobGrid = createGrid(2, { gap: "5px" });
  addKnob(subKnobGrid, "subLevel", { accent: "#5ce1b9", format: fmtPct, size: 56 });
  subCard.appendChild(subKnobGrid);
  addRow(subCard, "subWave", { accent: "#5ce1b9", columns: 3 });
  addRow(subCard, "subOct", { accent: "#5ce1b9", columns: 2 });
  sfGrid.appendChild(subCard);
  const filtCard = document.createElement("div");
  filtCard.className = "pp-sw-card";
  const filtTitle = document.createElement("div");
  filtTitle.className = "pp-sw-cardtitle";
  filtTitle.style.color = "#67e8f9";
  filtTitle.textContent = "MULTI-MODE FILTER";
  filtCard.appendChild(filtTitle);
  addRow(filtCard, "filterType", { accent: "#67e8f9", columns: 2 });
  const filtGrid = createGrid(2, { gap: "5px" });
  addKnob(filtGrid, "cutoff", { accent: "#67e8f9", format: fmtHz, size: 56 });
  addKnob(filtGrid, "resonance", { accent: "#67e8f9", format: fmtPct, size: 56 });
  addKnob(filtGrid, "filterDrive", { accent: "#fbbf24", format: fmtPct, size: 56 });
  addKnob(filtGrid, "env2Amt", { accent: "#fbbf24", format: fmtPct, size: 56, label: "Env Amount" });
  filtCard.appendChild(filtGrid);
  sfGrid.appendChild(filtCard);
  oscPanel.appendChild(sfGrid);
  const envDefs = [
    ["AMP ENVELOPE", "amp", "#f472b6", false],
    ["FILTER ENVELOPE", "env2", "#22d3ee", false],
    ["AUX / WT ENVELOPE", "env3", "#fbbf24", true]
  ];
  envDefs.forEach(([label, pre, color, withAmt]) => {
    const card = document.createElement("div");
    card.className = "pp-sw-card";
    const title = document.createElement("div");
    title.className = "pp-sw-cardtitle";
    title.style.color = color;
    title.textContent = label;
    card.appendChild(title);
    const eg = createGrid(5, { gap: "5px 4px", narrowCols: 2 });
    const rows4 = [["Attack", "A", fmtTime], ["Decay", "D", fmtTime], ["Sustain", "S", fmtPct], ["Release", "R", fmtTime]];
    rows4.forEach(([name, suffix, fmt]) => addKnob(eg, `${pre}${suffix}`, { accent: color, format: fmt, size: 52, label: name }));
    if (withAmt) addKnob(eg, "env3Amt", { accent: color, format: fmtPct, size: 52, label: "Amount" });
    card.appendChild(eg);
    oscPanel.appendChild(card);
  });
  const fxCanvas = document.createElement("canvas");
  fxCanvas.width = 520;
  fxCanvas.height = 124;
  fxCanvas.className = "pp-sw-canvas";
  fxCanvas.setAttribute("aria-label", "SerumWave animated FX rack signal flow");
  fxPanel.appendChild(fxCanvas);
  fxPanel.appendChild(createSectionTitle("FX Rack"));
  const fxCard = document.createElement("div");
  fxCard.className = "pp-sw-card";
  const fxGrid = createGrid(3, { gap: "7px 5px", narrowCols: 2 });
  addKnob(fxGrid, "fxHyper", { accent: "#c084fc", format: fmtPct, size: 62, label: "Hyper" });
  addKnob(fxGrid, "fxDist", { accent: "#fb923c", format: fmtPct, size: 62 });
  addKnob(fxGrid, "fxChorus", { accent: "#22d3ee", format: fmtPct, size: 62 });
  addKnob(fxGrid, "fxReverb", { accent: "#818cf8", format: fmtPct, size: 62 });
  addKnob(fxGrid, "master", { accent: "#f9a8d4", format: fmtPct, size: 66 });
  fxCard.appendChild(fxGrid);
  fxPanel.appendChild(fxCard);
  const fxHint = document.createElement("div");
  fxHint.className = "pp-sw-hint";
  fxHint.textContent = "SIGNAL FLOW: HYPER / DIMENSION \u2192 DISTORTION \u2192 CHORUS \u2192 REVERB \u2192 MASTER";
  fxPanel.appendChild(fxHint);
  const lfoState = [0, 1, 2].map(() => {
    const shape = [];
    for (let k = 0; k < 16; k++) shape.push(Math.sin(k / 15 * Math.PI * 2));
    return shape;
  });
  let activeLfo = 0;
  const lfoPanels = [];
  const lfoSelector = createButtonRow(["LFO 1", "LFO 2", "LFO 3"], 0, {
    accent: "#a78bfa",
    variant: "pill",
    columns: 3,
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
  lfoCanvas.className = "pp-sw-canvas pp-sw-lfo-canvas";
  lfoCanvas.setAttribute("aria-label", "Draggable LFO shape editor");
  matPanel.appendChild(lfoCanvas);
  const lfoHint = document.createElement("div");
  lfoHint.className = "pp-sw-hint";
  lfoHint.textContent = "DRAG THE 16 SHAPE POINTS UP OR DOWN \xB7 DEPTH UPDATES LIVE \xB7 SELECT LFO 1 / 2 / 3 ABOVE";
  matPanel.appendChild(lfoHint);
  for (let n = 1; n <= 3; n++) {
    const card = document.createElement("div");
    card.className = "pp-sw-card";
    card.style.display = n === 1 ? "" : "none";
    const color = LFO_COLORS[n - 1];
    const title = document.createElement("div");
    title.className = "pp-sw-cardtitle";
    title.style.color = color;
    title.textContent = `LFO ${n} \xB7 TEMPO SYNC`;
    card.appendChild(title);
    addRow(card, `lfo${n}Rate`, { accent: color, columns: 4, label: `LFO ${n} Rate` });
    addRow(card, `lfo${n}Target`, { accent: color, columns: 4, label: `LFO ${n} Target` });
    const kg = createGrid(2, { gap: "6px" });
    addKnob(kg, `lfo${n}Depth`, { accent: color, format: fmtPct, size: 62 });
    card.appendChild(kg);
    lfoPanels.push(card);
    matPanel.appendChild(card);
  }
  const bpmCard = document.createElement("div");
  bpmCard.className = "pp-sw-card";
  const bpmTitle = document.createElement("div");
  bpmTitle.className = "pp-sw-cardtitle";
  bpmTitle.style.color = "#5ce1b9";
  bpmTitle.textContent = "GLOBAL TEMPO / MATRIX";
  bpmCard.appendChild(bpmTitle);
  const bpmGrid = createGrid(2, { gap: "6px" });
  addKnob(bpmGrid, "bpm", { accent: "#5ce1b9", format: fmtRate, size: 58 });
  bpmCard.appendChild(bpmGrid);
  matPanel.appendChild(bpmCard);
  const panels = [oscPanel, fxPanel, matPanel];
  body.appendChild(oscPanel);
  body.appendChild(fxPanel);
  body.appendChild(matPanel);
  let activeTab = 0;
  const tabRow = createButtonRow(["OSC", "FX", "MATRIX"], 0, {
    accent: "#f472b6",
    variant: "segment",
    columns: 3,
    ariaLabel: "SerumWave tabs",
    onChange: (index) => setTab(index)
  });
  tabRow.el.classList.add("pp-sw-tabs");
  body.insertBefore(tabRow.el, oscPanel);
  function setTab(index) {
    activeTab = index;
    panels.forEach((panel, i) => {
      panel.style.display = i === activeTab ? "flex" : "none";
    });
    refreshStrip();
  }
  function refreshStrip() {
    const o1 = labelOf("osc1Wave", "Basic Shapes");
    const o2 = labelOf("osc2Wave", "Digital");
    const f = labelOf("filterType", "Low Pass");
    const lfoN = activeLfo + 1;
    const lfoRate = labelOf(`lfo${lfoN}Rate`, "1/4");
    const lfoTarget = labelOf(`lfo${lfoN}Target`, "Off");
    stripMain.textContent = `OSC1 ${o1.toUpperCase()} \xB7 OSC2 ${o2.toUpperCase()} \xB7 ${f.toUpperCase()} ${fmtHz(valOf("cutoff", 2200))}`;
    stripTag.textContent = `${lfoRate} \u2192 ${lfoTarget.toUpperCase()} \xB7 ${Math.round(valOf("bpm", 120))} BPM`;
  }
  const onAutomation = (event) => {
    const data = event && event.detail && event.detail.data;
    if (!data || !data.id || !infos.has(data.id)) return;
    const info = infos.get(data.id);
    let value = Number(data.value);
    if (!Number.isFinite(value)) return;
    if (data.normalized) value = info.minValue + value * (info.maxValue - info.minValue);
    if (knobs.has(data.id)) knobs.get(data.id).setFromCode(value);
    if (rows.has(data.id)) rows.get(data.id).setIndex(Math.round(value));
    refreshStrip();
  };
  node.addEventListener("wam-automation", onAutomation);
  const wtSample = (kind, pos, ph) => {
    const p = ph - Math.floor(ph);
    if (kind === 0) {
      const saw = 2 * p - 1;
      const sq = p < 0.5 ? 1 : -1;
      const tri = 1 - 4 * Math.abs(p - 0.5);
      return pos < 0.5 ? saw + (sq - saw) * pos * 2 : sq + (tri - sq) * (pos - 0.5) * 2;
    }
    if (kind === 1) {
      const fold = 1 + pos * 4;
      const base = Math.sin(Math.PI * 2 * p + pos * 3.1);
      const dig = Math.sin(Math.PI * 2 * p * (1 + Math.floor(pos * 3))) * 0.65;
      return Math.tanh((base * 0.6 + dig) * fold * 1.4) * 0.9;
    }
    if (kind === 2) {
      const saw = 2 * p - 1;
      const growl = Math.sin(Math.PI * 2 * p * (1 + pos * 5) + saw * (1 + pos * 2));
      return Math.tanh((saw * 0.65 + growl * 0.65) * (1.2 + pos * 2)) * 0.85;
    }
    const ratio = 1 + pos * 3.5;
    const mod = Math.sin(Math.PI * 2 * p * ratio) * pos * 2.4;
    return Math.sin(Math.PI * 2 * p + mod) * 0.85 + Math.sin(Math.PI * 2 * p * 2) * 0.15;
  };
  const filterMag = (type, u, cutoffU, res) => {
    const rel = u - cutoffU;
    const shape = clamp012(u);
    let mag;
    if (type === 0) mag = 1 / (1 + Math.pow(Math.max(0, rel + 0.62) / 0.24, 5.2));
    else if (type === 1) mag = 1 - 1 / (1 + Math.pow(Math.max(0, rel + 0.62) / 0.24, 5.2));
    else if (type === 2) mag = Math.exp(-Math.pow(rel / 0.17, 2));
    else mag = 1 - 0.86 * Math.exp(-Math.pow(rel / 0.14, 2));
    const peak = Math.exp(-Math.pow(rel / 0.11, 2)) * (0.35 + res * 1.05);
    return clampNum(mag * 0.82 + peak, 0, 1.32) * (type === 2 ? 0.95 : 1);
  };
  const waveCtx = waveCanvas.getContext("2d");
  const fxCtx = fxCanvas.getContext("2d");
  const lfoCtx = lfoCanvas.getContext("2d");
  let alive = true;
  let raf = 0;
  let t = 0;
  let frameNo = 0;
  let meterState = { active: false };
  const drawWavetable = () => {
    const ctx = waveCtx;
    if (!ctx) return;
    const w = waveCanvas.width;
    const h = waveCanvas.height;
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#12081f");
    bg.addColorStop(0.52, "#080511");
    bg.addColorStop(1, "#0c0a1d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.42, 10, w * 0.5, h * 0.42, w * 0.6);
    const activePulse = meterState.active ? 0.2 + Math.sin(t * 6) * 0.05 : 0.1;
    glow.addColorStop(0, `rgba(244,114,182,${activePulse})`);
    glow.addColorStop(0.5, "rgba(126,34,206,0.1)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(244,114,182,0.1)";
    ctx.lineWidth = 1;
    for (let x = 40; x < w; x += 55) {
      ctx.beginPath();
      ctx.moveTo(x, 24);
      ctx.lineTo(x, 176);
      ctx.stroke();
    }
    for (let y = 46; y <= 134; y += 22) {
      ctx.beginPath();
      ctx.moveTo(22, y);
      ctx.lineTo(w - 22, y);
      ctx.stroke();
    }
    const kind1 = idxOf("osc1Wave");
    const kind2 = idxOf("osc2Wave");
    const pos1 = clamp012(valOf("osc1Pos", 0.2));
    const pos2 = clamp012(valOf("osc2Pos", 0.35));
    const level1 = clamp012(valOf("osc1Level", 0.72));
    const level2 = clamp012(valOf("osc2Level", 0.55));
    const cutoff = valOf("cutoff", 2200);
    const res = clamp012(valOf("resonance", 0.28));
    const filterType = idxOf("filterType");
    const rowCount = 7;
    for (let r = 0; r < rowCount; r++) {
      const depth = r / (rowCount - 1);
      const halfSpan = 168 + r * 28;
      const x0 = w / 2 - halfSpan;
      const x1 = w / 2 + halfSpan;
      const baseY = 48 + r * 13;
      const amp = 22 + r * 5;
      const rowPos = clamp012(pos1 + (r - 3) * 0.065 + Math.sin(t * 0.7 + r * 0.8) * 0.02);
      const steps = 84;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const sample = wtSample(kind1, rowPos, u * 2 + t * (0.18 + r * 0.025) + r * 0.06);
        const y = baseY - sample * amp * (0.72 + level1 * 0.32);
        const x = x0 + u * (x1 - x0);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const fill = ctx.createLinearGradient(0, baseY - amp, 0, baseY + amp);
      const alpha = 0.035 + depth * 0.12;
      fill.addColorStop(0, `rgba(244,114,182,${alpha * 1.5})`);
      fill.addColorStop(0.55, `rgba(168,85,247,${alpha})`);
      fill.addColorStop(1, "rgba(0,0,0,0)");
      ctx.lineTo(x1, baseY + amp * 0.5);
      ctx.lineTo(x0, baseY + amp * 0.5);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const sample = wtSample(kind1, rowPos, u * 2 + t * (0.18 + r * 0.025) + r * 0.06);
        const y = baseY - sample * amp * (0.72 + level1 * 0.32);
        const x = x0 + u * (x1 - x0);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.save();
      ctx.shadowColor = r === rowCount - 1 ? "#f472b6" : "#a855f7";
      ctx.shadowBlur = 4 + depth * 10;
      ctx.strokeStyle = `rgba(${Math.round(167 + depth * 77)},${Math.round(139 - depth * 25)},${Math.round(250 - depth * 6)},${0.24 + depth * 0.68})`;
      ctx.lineWidth = 1.1 + depth * 1.7;
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.restore();
    }
    if (level2 > 0.02) {
      const x0 = 38;
      const x1 = w - 38;
      const baseY = 145;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const u = i / 96;
        const sample = wtSample(kind2, clamp012(pos2 + Math.sin(t * 0.6) * 0.025), u * 2 + t * 0.35);
        const x = x0 + u * (x1 - x0);
        const y = baseY - sample * 15 * (0.5 + level2 * 0.5);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.shadowColor = "#22d3ee";
      ctx.shadowBlur = 10;
      ctx.strokeStyle = `rgba(103,232,249,${0.3 + level2 * 0.55})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }
    const fy = 184;
    const fh = 40;
    ctx.fillStyle = "rgba(5,4,12,0.72)";
    ctx.fillRect(24, fy, w - 48, fh);
    ctx.strokeStyle = "rgba(34,211,238,0.16)";
    ctx.lineWidth = 1;
    ctx.strokeRect(24.5, fy + 0.5, w - 49, fh - 1);
    for (let i = 1; i < 4; i++) {
      const gx = 24 + (w - 48) * i / 4;
      ctx.beginPath();
      ctx.moveTo(gx, fy);
      ctx.lineTo(gx, fy + fh);
      ctx.stroke();
    }
    const cutoffU = clamp012(Math.log(Math.max(30, cutoff) / 30) / Math.log(18e3 / 30));
    const curveY = fy + 12;
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const u = i / 120;
      const mag = filterMag(filterType, u, cutoffU, res);
      const x = 24 + u * (w - 48);
      const y = curveY + (1 - Math.min(1, mag)) * (fh - 16);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.shadowColor = "#22d3ee";
    ctx.shadowBlur = 9;
    ctx.strokeStyle = "#67e8f9";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    const markerX = 24 + cutoffU * (w - 48);
    ctx.strokeStyle = "rgba(251,191,36,0.85)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(markerX, fy + 3);
    ctx.lineTo(markerX, fy + fh - 3);
    ctx.stroke();
    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.arc(markerX, curveY + 2, 3, 0, Math.PI * 2);
    ctx.fill();
    const scanU = (t * 0.17 + 0.04) % 1;
    const scanX = 24 + scanU * (w - 48);
    const scanMag = filterMag(filterType, scanU, cutoffU, res);
    const scanY = curveY + (1 - Math.min(1, scanMag)) * (fh - 16);
    ctx.strokeStyle = "rgba(103,232,249,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(scanX, fy + 3);
    ctx.lineTo(scanX, fy + fh - 3);
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = "#f0abfc";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#f5d0fe";
    ctx.beginPath();
    ctx.arc(scanX, scanY, 3.4 + Math.sin(t * 5) * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.font = '700 13px "Space Grotesk", system-ui, sans-serif';
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillStyle = "#f9a8d4";
    ctx.fillText("SERUMWAVE \xB7 3D WAVETABLE", 24, 10);
    ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = "right";
    ctx.fillStyle = "#67e8f9";
    ctx.fillText(`${labelOf("osc1Wave", "TABLE").toUpperCase()} ${Math.round(pos1 * 100)}% + ${labelOf("osc2Wave", "TABLE").toUpperCase()} ${Math.round(pos2 * 100)}%`, w - 24, 12);
    ctx.textAlign = "left";
    ctx.fillStyle = "#fbbf24";
    ctx.fillText(`FILTER ${labelOf("filterType", "LP").toUpperCase()} \xB7 ${fmtHz(cutoff)} \xB7 RES ${Math.round(res * 100)}%`, 32, fy + 4);
    ctx.textAlign = "right";
    ctx.fillStyle = "#8ee8f5";
    ctx.fillText(`${meterState.active ? "\u25CF VOICE ACTIVE" : "\u25CB READY \xB7 MIDI IN"}`, w - 32, fy + 4);
  };
  const drawFx = () => {
    const ctx = fxCtx;
    if (!ctx) return;
    const w = fxCanvas.width;
    const h = fxCanvas.height;
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#0c0718");
    bg.addColorStop(1, "#0d0b1c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const vals = [
      ["HYPER", clamp012(valOf("fxHyper", 0.32)), "#c084fc"],
      ["DIST", clamp012(valOf("fxDist", 0.12)), "#fb923c"],
      ["CHORUS", clamp012(valOf("fxChorus", 0.26)), "#22d3ee"],
      ["REVERB", clamp012(valOf("fxReverb", 0.24)), "#818cf8"]
    ];
    const xs = [74, 198, 322, 446];
    const cy = 58;
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(24, cy);
    ctx.lineTo(w - 24, cy);
    ctx.stroke();
    for (let n = 0; n < vals.length; n++) {
      const [name, value, color] = vals[n];
      const x = xs[n];
      const r = 32;
      if (n > 0) {
        ctx.strokeStyle = "rgba(244,114,182,0.25)";
        ctx.beginPath();
        ctx.moveTo(xs[n - 1] + 14, cy);
        ctx.lineTo(x - 14, cy);
        ctx.stroke();
      }
      const pul = 0.55 + 0.45 * Math.sin(t * (2 + n * 0.7) + n);
      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = 10 + value * 18;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2 + value * 2;
      ctx.beginPath();
      ctx.arc(x, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      const inner = ctx.createRadialGradient(x, cy, 0, x, cy, r * 0.85);
      inner.addColorStop(0, `${color}44`);
      inner.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = inner;
      ctx.beginPath();
      ctx.arc(x, cy, r * 0.78 * (0.82 + value * 0.18), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.arc(x + Math.cos(t * 2 + n) * 12, cy + Math.sin(t * 2.4 + n) * 12, 2.2 + value * 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillStyle = color;
      ctx.fillText(name, x, cy + r + 6);
      ctx.fillStyle = "rgba(253,242,248,0.8)";
      ctx.fillText(`${Math.round(value * 100)}%`, x, cy + r + 17);
    }
    ctx.textAlign = "left";
    ctx.fillStyle = "#f9a8d4";
    ctx.font = '700 12px "Space Grotesk", system-ui, sans-serif';
    ctx.textBaseline = "top";
    ctx.fillText("FX CHAIN \xB7 LIVE", 16, 8);
  };
  const drawLfo = () => {
    const ctx = lfoCtx;
    if (!ctx) return;
    const w = lfoCanvas.width;
    const h = lfoCanvas.height;
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#0c0717");
    bg.addColorStop(1, "#0a0a1a");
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
    const shape = lfoState[activeLfo];
    const depth = clamp012(valOf(`lfo${activeLfo + 1}Depth`, 0.25));
    const maxAbs = Math.max(0.08, ...shape.map((v) => Math.abs(v)));
    const amp = (h - 46) * 0.43;
    const pts = shape.map((v, i) => ({
      x: 18 + i / 15 * (w - 36),
      y: midY - v / maxAbs * depth * amp
    }));
    ctx.beginPath();
    pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.lineTo(pts[pts.length - 1].x, midY);
    ctx.lineTo(pts[0].x, midY);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, midY - amp, 0, midY + amp);
    fill.addColorStop(0, `${color}40`);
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
    pts.forEach((p, i) => {
      const hot = i === 0 || i === pts.length - 1;
      ctx.fillStyle = hot ? "#fff7fb" : color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
    });
    const playX = 18 + t * 0.22 % 1 * (w - 36);
    const playU = (playX - 18) / (w - 36);
    const fIdx = playU * 15;
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(15, i0 + 1);
    const frac = fIdx - i0;
    const playY = pts[i0].y + (pts[i1].y - pts[i0].y) * frac;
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
    ctx.fillStyle = "#fce7f3";
    ctx.fillText(`RATE ${labelOf(`lfo${activeLfo + 1}Rate`, "\u2014")} \xB7 TARGET ${labelOf(`lfo${activeLfo + 1}Target`, "\u2014").toUpperCase()} \xB7 DEPTH ${Math.round(depth * 100)}%`, w - 18, 10);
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
    const shape = lfoState[activeLfo];
    shape[pt.idx] = pt.val;
    const maxAbs = Math.max(0.08, ...shape.map((v) => Math.abs(v)));
    const depthKnob = knobs.get(`lfo${activeLfo + 1}Depth`);
    if (depthKnob) depthKnob.setValue(clamp012(maxAbs), true);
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
    if (lfoDragId === ev.pointerId) lfoDragId = null;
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
    if (activeTab === 0) drawWavetable();
    else if (activeTab === 1) drawFx();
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
