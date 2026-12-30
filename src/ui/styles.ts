const STYLE_ELEMENT_ATTR = "data-rouge-xianxia-hud-style";

const HUD_CSS = /* css */ `
.rg-hud-root {
  --rg-safe-top: env(safe-area-inset-top, 0px);
  --rg-safe-right: env(safe-area-inset-right, 0px);
  --rg-safe-bottom: env(safe-area-inset-bottom, 0px);
  --rg-safe-left: env(safe-area-inset-left, 0px);
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 100;
  pointer-events: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  touch-action: none;
  overscroll-behavior: none;
  font-family: "Noto Serif SC", "Songti SC", "STSong", "SimSun", "Microsoft YaHei", ui-monospace, monospace;
  color: #f8fafc;
  box-sizing: border-box;
  overflow: hidden;
}

.rg-hud-root *,
.rg-hud-root *::before,
.rg-hud-root *::after {
  box-sizing: border-box;
}

/* ==================== Shared Ancient Xianxia Pixel Frame ==================== */
.rg-panel {
  position: relative;
  background: linear-gradient(180deg, rgba(22, 26, 37, 0.92) 0%, rgba(13, 16, 24, 0.95) 100%);
  border: 2px solid #9a7420;
  box-shadow:
    inset 0 0 0 1px rgba(245, 208, 66, 0.22),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 6px 16px rgba(0, 0, 0, 0.62);
  pointer-events: none;
}

.rg-corner {
  position: absolute;
  width: 14px;
  height: 14px;
  pointer-events: none;
  background-repeat: no-repeat;
  image-rendering: -moz-crisp-edges;
  image-rendering: -webkit-crisp-edges;
  image-rendering: pixelated;
  image-rendering: crisp-edges;
  opacity: 0.92;
  z-index: 2;
}

.rg-corner-tl { top: -2px; left: -2px; }
.rg-corner-tr { top: -2px; right: -2px; transform: scaleX(-1); }
.rg-corner-bl { bottom: -2px; left: -2px; transform: scaleY(-1); }
.rg-corner-br { bottom: -2px; right: -2px; transform: scale(-1, -1); }

/* ==================== Pixel Sprite & Graceful Fallback ==================== */
.rg-spr {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background-repeat: no-repeat;
  image-rendering: -moz-crisp-edges;
  image-rendering: -webkit-crisp-edges;
  image-rendering: pixelated;
  image-rendering: crisp-edges;
}

.rg-spr-fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  color: #fffdf0;
  text-shadow: 1px 1px 0 #0f121a;
  transition: opacity 80ms linear;
}

.rg-spr.rg-spr-loaded .rg-spr-fallback {
  opacity: 0;
  pointer-events: none;
}

.rg-spr:not(.rg-spr-loaded) {
  background-image: none !important;
}

/* ==================== 1. Top-Left: Cultivator Status ==================== */
.rg-top-left {
  position: absolute;
  top: calc(14px + var(--rg-safe-top));
  left: calc(14px + var(--rg-safe-left));
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 340px;
}

.rg-cultivator-panel {
  padding: 9px 12px 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 248px;
}

.rg-cultivator-header {
  display: flex;
  align-items: center;
  gap: 8px;
  border-bottom: 1px solid rgba(184, 134, 11, 0.35);
  padding-bottom: 6px;
}

.rg-root-emblem-wrap {
  width: 28px;
  height: 28px;
  border: 2px solid var(--rg-el-outline, #f5d042);
  background: radial-gradient(circle, rgba(255, 253, 240, 0.14) 0%, rgba(15, 18, 26, 0.92) 72%);
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 6px rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.rg-root-emblem {
  width: 22px;
  height: 22px;
}

.rg-cultivator-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.rg-cultivator-name {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #fffdf0;
  text-shadow: 0 2px 0 #0f121a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rg-cultivator-root-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--rg-el-outline, #f5d042);
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-vitals-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  min-height: 24px;
}

.rg-hearts-group {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 3px;
}

.rg-heart-icon {
  width: 22px;
  height: 22px;
}

.rg-heart-icon:not(.rg-spr-loaded) .rg-spr-fallback {
  border: 1px solid #0f121a;
  font-size: 12px;
}

.rg-heart-icon[data-state="full"]:not(.rg-spr-loaded) .rg-spr-fallback {
  background: #ef4444;
  color: #fff0e5;
}

.rg-heart-icon[data-state="half"]:not(.rg-spr-loaded) .rg-spr-fallback {
  background: linear-gradient(90deg, #ef4444 50%, #334155 50%);
  color: #fff0e5;
}

.rg-heart-icon[data-state="empty"]:not(.rg-spr-loaded) .rg-spr-fallback {
  background: #334155;
  color: #94a3b8;
}

.rg-armor-group {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: 4px;
  padding-left: 6px;
  border-left: 1px solid rgba(148, 163, 184, 0.28);
}

.rg-armor-group[data-empty="true"] {
  display: none;
}

.rg-armor-icon {
  width: 22px;
  height: 22px;
}

.rg-armor-icon:not(.rg-spr-loaded) .rg-spr-fallback {
  background: #2563eb;
  border: 1px solid #f5d042;
  color: #e8f8ff;
}

.rg-armor-overflow {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
  font-weight: 700;
  color: #60a5fa;
  text-shadow: 1px 1px 0 #0f121a;
  margin-left: 2px;
}

.rg-resources-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-top: 2px;
}

.rg-res-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px 2px 4px;
  background: rgba(11, 14, 21, 0.78);
  border: 1px solid rgba(148, 163, 184, 0.26);
  box-shadow: inset 0 0 0 1px #0f121a;
}

.rg-res-icon {
  width: 20px;
  height: 20px;
}

.rg-res-icon[data-kind="blanks"]:not(.rg-spr-loaded) .rg-spr-fallback {
  background: #fbbf24;
  color: #7c2d12;
  border: 1px solid #0f121a;
}

.rg-res-icon[data-kind="keys"]:not(.rg-spr-loaded) .rg-spr-fallback {
  background: #34d399;
  color: #064e3b;
  border: 1px solid #0f121a;
}

.rg-res-icon[data-kind="coins"]:not(.rg-spr-loaded) .rg-spr-fallback {
  background: #38bdf8;
  color: #082f49;
  border: 1px solid #0f121a;
}

.rg-res-val {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 13px;
  font-weight: 700;
  color: #f8fafc;
  text-shadow: 1px 1px 0 #0f121a;
  min-width: 14px;
}

.rg-res-chip[data-kind="blanks"] .rg-res-val { color: #fde68a; }
.rg-res-chip[data-kind="keys"] .rg-res-val { color: #6ee7b7; }
.rg-res-chip[data-kind="coins"] .rg-res-val { color: #7dd3fc; }

/* ==================== 2. Bottom-Left: Active Treasure & WuXing Reactions ==================== */
.rg-bottom-left {
  position: absolute;
  bottom: calc(14px + var(--rg-safe-bottom));
  left: calc(14px + var(--rg-safe-left));
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  max-width: 340px;
}

.rg-reactions-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 224px;
}

.rg-reactions-list[data-empty="true"] {
  display: none;
}

.rg-reaction-badge {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 5px 8px;
  background: rgba(15, 18, 26, 0.9);
  border: 2px solid var(--rg-react-color, #f5d042);
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 0 1px #0f121a, 0 3px 8px rgba(0, 0, 0, 0.5);
}

.rg-reaction-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.rg-reaction-left {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.rg-reaction-glyph {
  width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 800;
  background: var(--rg-react-dark, #57410a);
  color: #fffdf0;
  border: 1px solid var(--rg-react-color, #f5d042);
  flex-shrink: 0;
}

.rg-reaction-name {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--rg-react-color, #f5d042);
  text-shadow: 1px 1px 0 #0f121a;
  white-space: nowrap;
}

.rg-reaction-pair {
  font-size: 10px;
  color: #cbd5e1;
  opacity: 0.85;
}

.rg-reaction-time {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
  color: #f8fafc;
  flex-shrink: 0;
}

.rg-reaction-bar-track {
  width: 100%;
  height: 4px;
  background: #0b0d12;
  border: 1px solid rgba(148, 163, 184, 0.28);
  overflow: hidden;
}

.rg-reaction-bar-fill {
  height: 100%;
  width: 100%;
  background: var(--rg-react-color, #f5d042);
  transform-origin: left center;
}

.rg-active-item-panel {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 11px;
  min-width: 214px;
  transition: border-color 140ms linear;
}

.rg-active-item-panel[data-empty="true"] {
  display: none;
}

.rg-active-item-panel[data-ready="true"] {
  border-color: #f5d042;
  box-shadow:
    inset 0 0 0 1px rgba(255, 253, 240, 0.35),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 0 14px rgba(245, 208, 66, 0.38);
}

.rg-active-icon-box {
  position: relative;
  width: 40px;
  height: 40px;
  background: #10141e;
  border: 2px solid #5c4b23;
  box-shadow: inset 0 0 0 1px #0f121a;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.rg-active-item-panel[data-ready="true"] .rg-active-icon-box {
  border-color: #f5d042;
  background: radial-gradient(circle, rgba(245, 208, 66, 0.22) 0%, #10141e 75%);
}

.rg-active-icon {
  width: 32px;
  height: 32px;
}

.rg-active-icon:not(.rg-spr-loaded) .rg-spr-fallback {
  background: linear-gradient(135deg, #b8860b, #f5d042);
  color: #0f121a;
  font-size: 14px;
}

.rg-active-spark {
  position: absolute;
  top: -6px;
  right: -6px;
  width: 18px;
  height: 18px;
  opacity: 0;
  pointer-events: none;
}

.rg-active-item-panel[data-ready="true"] .rg-active-spark {
  opacity: 1;
  animation: rg-spark-pulse 1.2s steps(4, end) infinite;
}

.rg-active-hotkey {
  position: absolute;
  bottom: -4px;
  left: -4px;
  padding: 0 4px;
  height: 15px;
  line-height: 13px;
  background: #0f121a;
  border: 1px solid #f5d042;
  color: #fffdf0;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10px;
  font-weight: 700;
}

.rg-active-info {
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1;
  min-width: 130px;
}

.rg-active-title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.rg-active-name {
  font-size: 13px;
  font-weight: 700;
  color: #fffdf0;
  letter-spacing: 0.05em;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-active-status {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
  color: #94a3b8;
}

.rg-active-item-panel[data-ready="true"] .rg-active-status {
  color: #f5d042;
}

.rg-active-cd-track {
  width: 100%;
  height: 7px;
  background: #0b0d12;
  border: 1px solid #475569;
  box-shadow: inset 0 1px 0 rgba(0, 0, 0, 0.7);
  overflow: hidden;
}

.rg-active-cd-fill {
  height: 100%;
  width: 0%;
  background: linear-gradient(90deg, #0369a1 0%, #38bdf8 100%);
}

.rg-active-item-panel[data-ready="true"] .rg-active-cd-fill {
  background: linear-gradient(90deg, #b8860b 0%, #f5d042 70%, #fffdf0 100%);
}

/* ==================== 3. Bottom-Right: Artifact Weapon Bar ==================== */
.rg-bottom-right {
  position: absolute;
  bottom: calc(14px + var(--rg-safe-bottom));
  right: calc(14px + var(--rg-safe-right));
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}

.rg-weapons-bar {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  pointer-events: none;
}

.rg-weapon-slot {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 138px;
  padding: 7px 9px 8px 9px;
  background: linear-gradient(180deg, rgba(22, 26, 37, 0.9) 0%, rgba(12, 15, 22, 0.95) 100%);
  border: 2px solid #475569;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 0 2px #0f121a, 0 4px 12px rgba(0, 0, 0, 0.55);
  color: #f8fafc;
  text-align: left;
  cursor: pointer;
  pointer-events: auto;
  font-family: inherit;
  outline: none;
  transition: transform 90ms steps(2, end), border-color 90ms linear;
}

.rg-weapon-slot:hover {
  border-color: var(--rg-el-outline, #f5d042);
  transform: translateY(-2px);
}

.rg-weapon-slot:focus-visible {
  outline: 2px solid #fffdf0;
  outline-offset: 2px;
}

.rg-weapon-slot[data-active="true"] {
  border-color: var(--rg-el-outline, #f5d042);
  background: linear-gradient(180deg, rgba(34, 38, 52, 0.96) 0%, rgba(16, 19, 28, 0.97) 100%);
  box-shadow:
    inset 0 0 0 1px var(--rg-el-core, #fffdf0),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 0 14px rgba(245, 208, 66, 0.25);
  transform: translateY(-4px);
}

.rg-weapon-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

.rg-weapon-key {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  background: #0f121a;
  border: 1px solid #64748b;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
  color: #cbd5e1;
}

.rg-weapon-slot[data-active="true"] .rg-weapon-key {
  background: var(--rg-el-dark, #b8860b);
  border-color: var(--rg-el-outline, #f5d042);
  color: #fffdf0;
}

.rg-weapon-el-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.rg-weapon-el-icon {
  width: 16px;
  height: 16px;
}

.rg-weapon-el-label {
  font-size: 10px;
  font-weight: 700;
  color: var(--rg-el-outline, #f5d042);
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-weapon-art-box {
  height: 36px;
  background: rgba(9, 11, 17, 0.78);
  border: 1px solid rgba(148, 163, 184, 0.22);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 2px;
}

.rg-weapon-slot[data-active="true"] .rg-weapon-art-box {
  border-color: rgba(245, 208, 66, 0.45);
}

.rg-weapon-thumb {
  width: 56px;
  height: 24px;
}

.rg-weapon-thumb:not(.rg-spr-loaded) .rg-spr-fallback {
  border: 1px solid var(--rg-el-outline, #f5d042);
  background: rgba(15, 18, 26, 0.9);
  color: var(--rg-el-outline, #f5d042);
  font-size: 12px;
  letter-spacing: 0.1em;
}

.rg-weapon-name {
  font-size: 12px;
  font-weight: 700;
  color: #f8fafc;
  letter-spacing: 0.04em;
  text-shadow: 1px 1px 0 #0f121a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rg-weapon-ammo-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.rg-weapon-mag {
  font-size: 13px;
  font-weight: 700;
  color: #fffdf0;
}

.rg-weapon-mag[data-low="true"] {
  color: #fb7128;
}

.rg-weapon-reserve {
  font-size: 12px;
  font-weight: 700;
  color: #94a3b8;
}

.rg-weapon-reserve[data-infinite="true"] {
  color: #f5d042;
  font-size: 15px;
  line-height: 1;
}

.rg-weapon-reload-track {
  width: 100%;
  height: 4px;
  background: #0b0d12;
  border: 1px solid rgba(148, 163, 184, 0.25);
  overflow: hidden;
  opacity: 0.25;
}

.rg-weapon-slot[data-reloading="true"] .rg-weapon-reload-track {
  opacity: 1;
  border-color: var(--rg-el-outline, #f5d042);
}

.rg-weapon-reload-fill {
  height: 100%;
  width: 0%;
  background: var(--rg-el-outline, #f5d042);
}

/* ==================== 4. Top-Right: Minimap & Pause Button ==================== */
.rg-top-right {
  position: absolute;
  top: calc(14px + var(--rg-safe-top));
  right: calc(14px + var(--rg-safe-right));
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}

.rg-top-right-bar {
  display: flex;
  align-items: center;
  gap: 6px;
}

.rg-util-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 32px;
  min-height: 30px;
  padding: 5px 8px;
  background: linear-gradient(180deg, rgba(28, 33, 47, 0.94) 0%, rgba(15, 18, 26, 0.96) 100%);
  border: 2px solid #9a7420;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 0 2px #0f121a, 0 4px 10px rgba(0, 0, 0, 0.5);
  color: #fffdf0;
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  outline: none;
}

.rg-util-btn:hover {
  border-color: #f5d042;
  background: linear-gradient(180deg, rgba(45, 50, 68, 0.96) 0%, rgba(20, 24, 35, 0.98) 100%);
}

.rg-util-btn:focus-visible {
  outline: 2px solid #fffdf0;
  outline-offset: 2px;
}

.rg-util-icon {
  width: 16px;
  height: 16px;
}

.rg-util-text {
  line-height: 1;
}

.rg-mute-btn[data-muted="true"] {
  border-color: #64748b;
  color: #94a3b8;
  opacity: 0.88;
}

.rg-autoaim-btn[data-visible="false"] {
  display: none;
}

.rg-autoaim-btn[data-enabled="true"] {
  border-color: #f5d042;
  color: #fffdf0;
  box-shadow:
    inset 0 0 0 1px rgba(245, 208, 66, 0.3),
    0 0 0 2px #0f121a,
    0 0 10px rgba(245, 208, 66, 0.25);
}

.rg-autoaim-btn[data-enabled="false"] {
  border-color: #475569;
  color: #94a3b8;
  opacity: 0.85;
}

.rg-floor-pill {
  padding: 5px 10px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #fffdf0;
}

.rg-floor-rooms {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  color: #94a3b8;
}

.rg-pause-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  background: linear-gradient(180deg, rgba(28, 33, 47, 0.94) 0%, rgba(15, 18, 26, 0.96) 100%);
  border: 2px solid #9a7420;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 0 2px #0f121a, 0 4px 10px rgba(0, 0, 0, 0.5);
  color: #fffdf0;
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.05em;
  cursor: pointer;
  pointer-events: auto;
  outline: none;
}

.rg-pause-btn:hover {
  border-color: #f5d042;
  background: linear-gradient(180deg, rgba(45, 50, 68, 0.96) 0%, rgba(20, 24, 35, 0.98) 100%);
}

.rg-pause-btn:focus-visible {
  outline: 2px solid #fffdf0;
  outline-offset: 2px;
}

.rg-pause-icon {
  width: 14px;
  height: 14px;
}

.rg-pause-hotkey {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10px;
  color: #f5d042;
  opacity: 0.9;
}

.rg-minimap-panel {
  width: 196px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rg-minimap-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: #cbd5e1;
  border-bottom: 1px solid rgba(184, 134, 11, 0.3);
  padding-bottom: 4px;
}

.rg-minimap-room-label {
  color: #f5d042;
  font-weight: 700;
}

.rg-minimap-viewport {
  position: relative;
  width: 176px;
  height: 124px;
  background:
    radial-gradient(circle at center, rgba(28, 36, 52, 0.72) 0%, rgba(10, 12, 18, 0.94) 100%);
  border: 1px solid rgba(148, 163, 184, 0.24);
  overflow: hidden;
}

.rg-minimap-stage {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 0;
  height: 0;
}

.rg-mm-door {
  position: absolute;
  background: #94a3b8;
  box-shadow: 0 0 0 1px #0f121a;
}

.rg-mm-door[data-visited="false"] {
  background: #475569;
  opacity: 0.65;
}

.rg-mm-room {
  position: absolute;
  width: 24px;
  height: 18px;
  margin-left: -12px;
  margin-top: -9px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--rg-rm-border, #64748b);
  background: var(--rg-rm-fill, #1f2432);
  box-shadow: 0 0 0 1px #0f121a;
}

.rg-mm-room[data-visited="false"] {
  opacity: 0.55;
  border-style: dashed;
}

.rg-mm-room[data-cleared="true"] {
  box-shadow: inset 0 0 0 1px rgba(52, 211, 153, 0.45), 0 0 0 1px #0f121a;
}

.rg-mm-room[data-current="true"] {
  border-color: #fffdf0;
  box-shadow: 0 0 0 1px #0f121a, 0 0 8px rgba(245, 208, 66, 0.9);
  z-index: 3;
  animation: rg-current-room-pulse 1.3s steps(3, end) infinite;
}

.rg-mm-icon {
  width: 14px;
  height: 14px;
}

.rg-mm-icon:not(.rg-spr-loaded) .rg-spr-fallback {
  font-size: 9px;
  color: #fffdf0;
}

.rg-mm-cleared-dot {
  position: absolute;
  bottom: -2px;
  right: -2px;
  width: 5px;
  height: 5px;
  background: #34d399;
  border: 1px solid #0f121a;
  display: none;
}

.rg-mm-room[data-cleared="true"][data-room-type="combat"] .rg-mm-cleared-dot,
.rg-mm-room[data-cleared="true"][data-room-type="boss"] .rg-mm-cleared-dot {
  display: block;
}

/* ==================== 5. Top-Center: Boss Bar & Combat Banner ==================== */
.rg-top-center {
  position: absolute;
  top: calc(14px + var(--rg-safe-top));
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: min(500px, calc(100vw - 440px - var(--rg-safe-left) - var(--rg-safe-right)));
  min-width: 280px;
}

.rg-boss-panel {
  width: 100%;
  padding: 8px 14px 10px 14px;
  border-color: #b91c1c;
  box-shadow:
    inset 0 0 0 1px rgba(251, 113, 40, 0.35),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 6px 20px rgba(0, 0, 0, 0.72);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rg-boss-panel[data-visible="false"] {
  display: none;
}

.rg-boss-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.rg-boss-title-group {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.rg-boss-crest {
  width: 20px;
  height: 20px;
}

.rg-boss-el-icon {
  width: 18px;
  height: 18px;
}

.rg-boss-name {
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: #fff0e5;
  text-shadow: 0 2px 0 #0f121a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rg-boss-phase-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.rg-boss-phase-text {
  font-size: 11px;
  font-weight: 700;
  color: #f5d042;
  letter-spacing: 0.05em;
}

.rg-boss-phase-pips {
  display: inline-flex;
  gap: 3px;
}

.rg-boss-pip {
  width: 7px;
  height: 7px;
  border: 1px solid #0f121a;
  background: #334155;
}

.rg-boss-pip[data-active="true"] {
  background: #fb7128;
  box-shadow: 0 0 4px rgba(251, 113, 40, 0.85);
}

.rg-boss-bar-wrap {
  position: relative;
  width: 100%;
  height: 16px;
  background: #100c0e;
  border: 2px solid #7f1d1d;
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.75);
  overflow: hidden;
}

.rg-boss-hp-fill {
  height: 100%;
  width: 100%;
  background: linear-gradient(180deg, #ff5b36 0%, #dc2626 55%, #991b1b 100%);
  transition: width 90ms linear;
}

.rg-boss-hp-text {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
  color: #fffdf0;
  text-shadow: 1px 1px 0 #0f121a, -1px -1px 0 #0f121a;
}

.rg-boss-shield-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.rg-boss-shield-row[data-visible="false"] {
  display: none;
}

.rg-boss-shield-el {
  width: 16px;
  height: 16px;
}

.rg-boss-shield-track {
  position: relative;
  flex: 1;
  height: 11px;
  background: #0b0d12;
  border: 1px solid var(--rg-shield-outline, #38bdf8);
  overflow: hidden;
}

.rg-boss-shield-fill {
  height: 100%;
  width: 100%;
  background: linear-gradient(90deg, var(--rg-shield-dark, #0369a1) 0%, var(--rg-shield-outline, #38bdf8) 100%);
  transition: width 90ms linear;
}

.rg-boss-shield-text {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10px;
  font-weight: 700;
  color: #fffdf0;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-banner {
  padding: 6px 20px;
  background: linear-gradient(90deg, rgba(15, 18, 26, 0.15) 0%, rgba(19, 23, 34, 0.94) 16%, rgba(19, 23, 34, 0.94) 84%, rgba(15, 18, 26, 0.15) 100%);
  border-top: 2px solid #f5d042;
  border-bottom: 2px solid #b8860b;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.65);
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #fffdf0;
  text-align: center;
  text-shadow: 0 2px 0 #0f121a;
  max-width: 100%;
  animation: rg-banner-enter 160ms steps(4, end);
}

.rg-banner[data-visible="false"] {
  display: none;
}

/* ==================== 6. Three-State Modals (paused / victory / gameover) ==================== */
.rg-modal-backdrop {
  position: fixed;
  inset: 0;
  display: none;
  align-items: center;
  justify-content: center;
  padding:
    calc(14px + var(--rg-safe-top))
    calc(16px + var(--rg-safe-right))
    calc(14px + var(--rg-safe-bottom))
    calc(16px + var(--rg-safe-left));
  background: rgba(7, 9, 14, 0.78);
  pointer-events: none;
  z-index: 200;
}

.rg-modal-backdrop[data-visible="true"] {
  display: flex;
  pointer-events: auto;
}

.rg-modal-card {
  width: min(490px, 94vw);
  max-height: calc(100vh - 28px - var(--rg-safe-top) - var(--rg-safe-bottom));
  max-height: calc(100dvh - 28px - var(--rg-safe-top) - var(--rg-safe-bottom));
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  padding: 22px 24px 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  pointer-events: auto;
  touch-action: pan-y;
}

.rg-modal-card[data-phase="victory"] {
  border-color: #f5d042;
}

.rg-modal-card[data-phase="gameover"] {
  border-color: #dc2626;
}

.rg-modal-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  text-align: center;
  border-bottom: 1px solid rgba(184, 134, 11, 0.42);
  padding-bottom: 12px;
}

.rg-modal-subtitle {
  font-size: 11px;
  letter-spacing: 0.24em;
  color: #94a3b8;
  text-transform: uppercase;
}

.rg-modal-title {
  font-size: 24px;
  font-weight: 800;
  letter-spacing: 0.18em;
  color: #fffdf0;
  text-shadow: 0 3px 0 #0f121a;
}

.rg-modal-card[data-phase="victory"] .rg-modal-title {
  color: #f5d042;
}

.rg-modal-card[data-phase="gameover"] .rg-modal-title {
  color: #fb7128;
}

.rg-modal-section[data-visible="false"] {
  display: none;
}

.rg-controls-section[data-mode="pc"] .rg-controls-touch {
  display: none;
}

.rg-controls-section[data-mode="touch"] .rg-controls-pc {
  display: none;
}

.rg-controls-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px 12px;
  padding: 10px 12px;
  background: rgba(9, 11, 17, 0.76);
  border: 1px solid rgba(148, 163, 184, 0.24);
}

.rg-control-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

.rg-control-key {
  padding: 2px 6px;
  background: #1b2232;
  border: 1px solid #9a7420;
  color: #f5d042;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.rg-control-desc {
  color: #e2e8f0;
  text-align: right;
}

.rg-stats-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.rg-stat-box {
  padding: 9px 12px;
  background: rgba(9, 11, 17, 0.8);
  border: 1px solid rgba(148, 163, 184, 0.26);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.rg-stat-label {
  font-size: 11px;
  color: #94a3b8;
  letter-spacing: 0.08em;
}

.rg-stat-value {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 16px;
  font-weight: 700;
  color: #fffdf0;
}

.rg-flawless-badge {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 2px solid #f5d042;
  background: linear-gradient(90deg, rgba(184, 134, 11, 0.26) 0%, rgba(251, 113, 40, 0.16) 100%);
  box-shadow: inset 0 0 0 1px #0f121a;
}

.rg-flawless-badge[data-achieved="false"] {
  border-color: #334155;
  background: rgba(15, 18, 26, 0.65);
  opacity: 0.78;
}

.rg-flawless-badge[data-visible="false"] {
  display: none;
}

.rg-flawless-icon {
  width: 30px;
  height: 30px;
}

.rg-flawless-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rg-flawless-title {
  font-size: 13px;
  font-weight: 700;
  color: #f5d042;
  letter-spacing: 0.06em;
}

.rg-flawless-badge[data-achieved="false"] .rg-flawless-title {
  color: #94a3b8;
}

.rg-flawless-desc {
  font-size: 11px;
  color: #e2e8f0;
}

.rg-modal-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px 12px;
  padding-top: 4px;
}

.rg-btn {
  min-width: 146px;
  padding: 10px 18px;
  font-family: inherit;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.12em;
  cursor: pointer;
  pointer-events: auto;
  border: 2px solid #9a7420;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 0 2px #0f121a, 0 4px 10px rgba(0, 0, 0, 0.55);
  color: #fffdf0;
  background: linear-gradient(180deg, #273043 0%, #161b27 100%);
  outline: none;
}

.rg-btn:hover {
  border-color: #f5d042;
  background: linear-gradient(180deg, #344059 0%, #1d2434 100%);
}

.rg-btn:focus-visible {
  outline: 2px solid #fffdf0;
  outline-offset: 2px;
}

.rg-btn-primary {
  border-color: #f5d042;
  background: linear-gradient(180deg, #a16207 0%, #713f12 100%);
  color: #fffdf0;
}

.rg-btn-primary:hover {
  background: linear-gradient(180deg, #ca8a04 0%, #854d0e 100%);
}

.rg-btn-hub {
  border-color: #64748b;
  background: linear-gradient(180deg, #1e293b 0%, #0f172a 100%);
  color: #e2e8f0;
}

.rg-btn-hub:hover {
  border-color: #38bdf8;
  background: linear-gradient(180deg, #27374f 0%, #152238 100%);
  color: #fffdf0;
}

.rg-btn[data-visible="false"] {
  display: none;
}

/* ==================== Curse Badge & Active Synergies (UI-02) ==================== */
.rg-curse-badge {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px 2px 4px;
  background: linear-gradient(180deg, rgba(88, 28, 135, 0.92) 0%, rgba(46, 16, 68, 0.96) 100%);
  border: 2px solid #c026d3;
  box-shadow:
    inset 0 0 0 1px rgba(245, 208, 254, 0.25),
    0 0 0 1px #0f121a,
    0 0 10px rgba(192, 38, 211, 0.45);
  color: #f5d0fe;
  flex-shrink: 0;
  pointer-events: auto;
}

.rg-curse-badge[data-visible="false"] {
  display: none;
}

.rg-curse-glyph {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  background: #7f1d1d;
  border: 1px solid #ef4444;
  color: #fff0e5;
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
}

.rg-curse-val {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
  font-weight: 800;
  color: #f5d0fe;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-synergies-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  max-width: 340px;
  pointer-events: none;
}

.rg-synergies-strip[data-empty="true"] {
  display: none;
}

.rg-synergy-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 7px 3px 5px;
  background: linear-gradient(90deg, rgba(19, 23, 34, 0.94) 0%, rgba(13, 16, 24, 0.94) 100%);
  border: 2px solid var(--rg-syn-c1, #f5d042);
  border-right-color: var(--rg-syn-c2, #f5d042);
  box-shadow:
    inset 0 0 0 1px #0f121a,
    0 0 0 1px #0f121a,
    0 3px 8px rgba(0, 0, 0, 0.52);
  pointer-events: auto;
  cursor: help;
}

.rg-synergy-dots {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.rg-synergy-dot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  border: 1px solid #0f121a;
  color: #0f121a;
  font-size: 9px;
  font-weight: 800;
  line-height: 1;
}

.rg-synergy-name {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: #fffdf0;
  text-shadow: 1px 1px 0 #0f121a;
  white-space: nowrap;
}

/* ==================== Hide Combat HUD During Hub Phase ==================== */
.rg-hud-root[data-phase="hub"] .rg-top-left,
.rg-hud-root[data-phase="hub"] .rg-top-center,
.rg-hud-root[data-phase="hub"] .rg-top-right,
.rg-hud-root[data-phase="hub"] .rg-bottom-left,
.rg-hud-root[data-phase="hub"] .rg-bottom-right {
  display: none;
}

/* ==================== 10. Sect Sanctum Hub Overlay (UI-02) ==================== */
.rg-hub-overlay {
  position: fixed;
  inset: 0;
  z-index: 160;
  display: none;
  background:
    radial-gradient(circle at 50% 18%, rgba(184, 134, 11, 0.16) 0%, rgba(15, 18, 26, 0.96) 58%, rgba(7, 9, 14, 0.99) 100%);
  padding:
    calc(12px + var(--rg-safe-top))
    calc(14px + var(--rg-safe-right))
    calc(12px + var(--rg-safe-bottom))
    calc(14px + var(--rg-safe-left));
  pointer-events: none;
  overflow: hidden;
}

.rg-hub-overlay[data-visible="true"] {
  display: flex;
  pointer-events: auto;
}

.rg-hub-shell {
  width: min(1120px, 100%);
  height: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
}

.rg-hub-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 14px;
  padding: 10px 14px;
  flex-shrink: 0;
  pointer-events: auto;
}

.rg-hub-brand {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.rg-hub-subtitle {
  font-size: 10px;
  letter-spacing: 0.22em;
  color: #94a3b8;
}

.rg-hub-title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #f5d042;
  text-shadow: 0 2px 0 #0f121a;
}

.rg-hub-header-stats {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.rg-hub-stat-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  background: rgba(9, 11, 17, 0.85);
  border: 1px solid rgba(148, 163, 184, 0.32);
  box-shadow: inset 0 0 0 1px #0f121a;
}

.rg-hub-dao-chip {
  border-color: #f5d042;
  background: linear-gradient(180deg, rgba(113, 63, 18, 0.45) 0%, rgba(15, 18, 26, 0.92) 100%);
}

.rg-hub-stat-label {
  font-size: 11px;
  color: #cbd5e1;
  letter-spacing: 0.06em;
}

.rg-hub-stat-value {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 13px;
  font-weight: 800;
  color: #fffdf0;
}

.rg-hub-dao-value {
  color: #f5d042;
  font-size: 15px;
}

.rg-hub-mute-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 44px;
  min-height: 44px;
  padding: 0 11px;
  background: linear-gradient(180deg, rgba(28, 33, 47, 0.94) 0%, rgba(15, 18, 26, 0.96) 100%);
  border: 2px solid #9a7420;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 0 2px #0f121a;
  color: #fffdf0;
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  outline: none;
}

.rg-hub-mute-btn:hover {
  border-color: #f5d042;
}

.rg-hub-mute-btn[data-muted="true"] {
  border-color: #64748b;
  color: #94a3b8;
}

.rg-hub-mute-icon {
  width: 16px;
  height: 16px;
}

.rg-hub-body {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr);
  gap: 10px;
}

.rg-hub-column {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 10px 12px;
  gap: 8px;
  pointer-events: auto;
}

.rg-hub-col-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1px solid rgba(184, 134, 11, 0.38);
  padding-bottom: 6px;
  flex-shrink: 0;
}

.rg-hub-col-title {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: #fffdf0;
  text-shadow: 0 2px 0 #0f121a;
}

.rg-hub-col-hint {
  font-size: 11px;
  color: #94a3b8;
}

.rg-hub-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  padding-right: 4px;
}

.rg-hub-empty-tip {
  padding: 20px 12px;
  text-align: center;
  font-size: 12px;
  color: #94a3b8;
}

.rg-hub-empty-tip[data-visible="false"] {
  display: none;
}

/* Character Roster Cards */
.rg-hub-roster-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.rg-hub-char-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 44px;
  padding: 9px 10px;
  text-align: left;
  font-family: inherit;
  color: #f8fafc;
  background: linear-gradient(180deg, rgba(24, 29, 42, 0.94) 0%, rgba(12, 15, 22, 0.96) 100%);
  border: 2px solid #475569;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 0 1px #0f121a;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  outline: none;
  transition: border-color 90ms linear, transform 90ms steps(2, end);
}

.rg-hub-char-card:hover:not(:disabled) {
  border-color: var(--rg-el-outline, #f5d042);
  transform: translateY(-1px);
}

.rg-hub-char-card:focus-visible {
  outline: 2px solid #fffdf0;
  outline-offset: 2px;
}

.rg-hub-char-card[data-selected="true"] {
  border-color: #f5d042;
  background: linear-gradient(180deg, rgba(42, 38, 28, 0.96) 0%, rgba(16, 19, 28, 0.98) 100%);
  box-shadow:
    inset 0 0 0 1px rgba(255, 253, 240, 0.35),
    inset 0 0 0 2px #0f121a,
    0 0 0 1px #0f121a,
    0 0 14px rgba(245, 208, 66, 0.35);
}

.rg-hub-char-card[data-unlocked="false"] {
  opacity: 0.62;
  filter: grayscale(0.55);
  border-style: dashed;
  border-color: #475569;
  cursor: not-allowed;
}

.rg-hub-char-top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.rg-hub-char-portrait-box {
  width: 56px;
  height: 56px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle, rgba(255, 253, 240, 0.1) 0%, rgba(9, 11, 17, 0.94) 76%);
  border: 2px solid var(--rg-el-outline, #64748b);
  box-shadow: inset 0 0 0 1px #0f121a;
}

.rg-hub-char-portrait {
  width: 48px;
  height: 48px;
}

.rg-hub-char-portrait:not(.rg-spr-loaded) .rg-spr-fallback {
  font-size: 18px;
  color: var(--rg-el-outline, #f5d042);
}

.rg-hub-char-head {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.rg-hub-char-title-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.rg-hub-char-name {
  font-size: 13px;
  font-weight: 800;
  color: #fffdf0;
  text-shadow: 1px 1px 0 #0f121a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rg-hub-char-state {
  flex-shrink: 0;
  padding: 1px 5px;
  font-size: 10px;
  font-weight: 700;
  background: rgba(15, 18, 26, 0.9);
  border: 1px solid #64748b;
  color: #cbd5e1;
}

.rg-hub-char-card[data-selected="true"] .rg-hub-char-state {
  background: #713f12;
  border-color: #f5d042;
  color: #fffdf0;
}

.rg-hub-char-card[data-unlocked="false"] .rg-hub-char-state {
  border-color: #ef4444;
  color: #fca5a5;
}

.rg-hub-char-subline {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.rg-hub-root-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 5px 1px 3px;
  background: rgba(9, 11, 17, 0.85);
  border: 1px solid var(--rg-el-outline, #f5d042);
  color: var(--rg-el-outline, #f5d042);
  font-size: 10px;
  font-weight: 700;
  flex-shrink: 0;
}

.rg-hub-root-icon {
  width: 13px;
  height: 13px;
}

.rg-hub-char-sect {
  font-size: 11px;
  color: #cbd5e1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rg-hub-char-vitals {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
  color: #fde68a;
}

.rg-hub-char-loadout {
  font-size: 11px;
  color: #e2e8f0;
  line-height: 1.35;
}

.rg-hub-char-passive {
  font-size: 10px;
  color: #94a3b8;
  line-height: 1.35;
}

/* Sect Vault Meta Unlock Cards */
.rg-hub-vault-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.rg-hub-vault-card {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 52px;
  padding: 7px 10px;
  text-align: left;
  font-family: inherit;
  color: #f8fafc;
  background: linear-gradient(180deg, rgba(22, 26, 37, 0.92) 0%, rgba(12, 15, 22, 0.96) 100%);
  border: 2px solid #475569;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 0 1px #0f121a;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  outline: none;
}

.rg-hub-vault-card[data-state="affordable"] {
  border-color: #f5d042;
  background: linear-gradient(180deg, rgba(52, 42, 20, 0.92) 0%, rgba(18, 19, 26, 0.96) 100%);
  box-shadow:
    inset 0 0 0 1px rgba(245, 208, 66, 0.35),
    0 0 0 1px #0f121a,
    0 0 10px rgba(245, 208, 66, 0.22);
}

.rg-hub-vault-card[data-state="affordable"]:hover {
  border-color: #fffdf0;
  background: linear-gradient(180deg, rgba(72, 56, 22, 0.95) 0%, rgba(22, 24, 34, 0.98) 100%);
}

.rg-hub-vault-card[data-state="unlocked"] {
  border-color: #0f766e;
  background: rgba(14, 24, 28, 0.8);
  opacity: 0.82;
  cursor: default;
}

.rg-hub-vault-card[data-state="locked"] {
  border-color: #334155;
  opacity: 0.6;
  cursor: not-allowed;
}

.rg-hub-vault-icon-box {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(9, 11, 17, 0.9);
  border: 1px solid rgba(148, 163, 184, 0.3);
  overflow: hidden;
}

.rg-hub-vault-icon {
  width: 32px;
  height: 32px;
}

.rg-hub-vault-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rg-hub-vault-title-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.rg-hub-vault-cat {
  flex-shrink: 0;
  padding: 1px 5px;
  font-size: 10px;
  font-weight: 700;
  background: rgba(9, 11, 17, 0.9);
  border: 1px solid var(--rg-cat-color, #94a3b8);
  color: var(--rg-cat-color, #94a3b8);
}

.rg-hub-vault-name {
  font-size: 13px;
  font-weight: 700;
  color: #fffdf0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rg-hub-vault-desc {
  font-size: 11px;
  color: #cbd5e1;
  line-height: 1.35;
}

.rg-hub-vault-status {
  flex-shrink: 0;
  padding: 4px 8px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
  border: 1px solid #475569;
  background: rgba(9, 11, 17, 0.88);
  color: #94a3b8;
  white-space: nowrap;
}

.rg-hub-vault-card[data-state="affordable"] .rg-hub-vault-status {
  background: #854d0e;
  border-color: #f5d042;
  color: #fffdf0;
}

.rg-hub-vault-card[data-state="unlocked"] .rg-hub-vault-status {
  background: rgba(15, 118, 110, 0.35);
  border-color: #34d399;
  color: #6ee7b7;
}

/* Bottom Sticky Departure Bar */
.rg-hub-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 14px;
  flex-shrink: 0;
  pointer-events: auto;
}

.rg-hub-selected-summary {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 8px;
  min-width: 0;
}

.rg-hub-summary-label {
  font-size: 12px;
  color: #94a3b8;
}

.rg-hub-summary-name {
  font-size: 15px;
  font-weight: 800;
  color: #f5d042;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-hub-summary-meta {
  font-size: 12px;
  color: #cbd5e1;
}

.rg-hub-start-btn {
  min-width: 168px;
  min-height: 44px;
  padding: 8px 22px;
  font-size: 15px;
  letter-spacing: 0.16em;
  flex-shrink: 0;
}

.rg-hub-start-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  filter: grayscale(0.6);
}

/* ==================== Animations ==================== */
@keyframes rg-spark-pulse {
  0%, 100% { transform: scale(1); opacity: 0.95; }
  50% { transform: scale(1.16); opacity: 0.55; }
}

@keyframes rg-current-room-pulse {
  0%, 100% { box-shadow: 0 0 0 1px #0f121a, 0 0 7px rgba(245, 208, 66, 0.95); }
  50% { box-shadow: 0 0 0 1px #0f121a, 0 0 12px rgba(255, 253, 240, 1); }
}

@keyframes rg-banner-enter {
  0% { opacity: 0; transform: translateY(-4px); }
  100% { opacity: 1; transform: translateY(0); }
}

@keyframes rg-interact-pulse {
  0%, 100% {
    box-shadow:
      inset 0 0 0 1px rgba(255, 253, 240, 0.45),
      0 0 0 2px #0f121a,
      0 0 12px rgba(245, 208, 66, 0.6);
  }
  50% {
    box-shadow:
      inset 0 0 0 1px rgba(255, 253, 240, 0.75),
      0 0 0 2px #0f121a,
      0 0 20px rgba(245, 208, 66, 0.92);
  }
}

@keyframes rg-autoaim-ring {
  0%, 100% {
    box-shadow:
      inset 0 0 0 2px rgba(245, 208, 66, 0.4),
      0 0 10px rgba(245, 208, 66, 0.42);
  }
  50% {
    box-shadow:
      inset 0 0 0 2px rgba(255, 253, 240, 0.72),
      0 0 18px rgba(245, 208, 66, 0.75);
  }
}

@keyframes rg-rotate-nudge {
  0%, 100% { transform: rotate(-12deg) scale(1); opacity: 0.78; }
  50% { transform: rotate(12deg) scale(1.08); opacity: 1; }
}

/* ==================== 7. Mobile Touch Controls (MOB-UI-01) ==================== */
.rg-touch-layer {
  position: fixed;
  inset: 0;
  z-index: 120;
  pointer-events: none;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

.rg-touch-layer[data-visible="false"] {
  display: none;
}

.rg-touch-zone {
  position: absolute;
  pointer-events: auto;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.rg-touch-zone-left {
  left: var(--rg-safe-left);
  bottom: var(--rg-safe-bottom);
  width: min(38vw, 224px);
  height: min(62vh, 212px);
}

.rg-joy-base {
  position: absolute;
  width: 96px;
  height: 96px;
  border-radius: 50%;
  background: radial-gradient(
    circle at center,
    rgba(28, 34, 48, 0.42) 0%,
    rgba(13, 16, 24, 0.62) 68%,
    rgba(15, 18, 26, 0.78) 100%
  );
  border: 2px solid rgba(154, 116, 32, 0.72);
  box-shadow:
    inset 0 0 0 2px rgba(15, 18, 26, 0.75),
    0 0 0 1px rgba(15, 18, 26, 0.85),
    0 4px 12px rgba(0, 0, 0, 0.42);
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  opacity: 0.64;
  transition: opacity 90ms linear, border-color 90ms linear;
}

.rg-joy-base-left {
  left: 18px;
  bottom: 16px;
}

.rg-joy-base[data-active="true"] {
  opacity: 0.94;
  border-color: #f5d042;
  box-shadow:
    inset 0 0 0 2px rgba(245, 208, 66, 0.24),
    0 0 0 1px #0f121a,
    0 0 14px rgba(245, 208, 66, 0.32);
}

.rg-joy-compass-ring {
  position: absolute;
  inset: 7px;
  border-radius: 50%;
  border: 1px dashed rgba(245, 208, 66, 0.42);
  pointer-events: none;
}

.rg-joy-compass-ring::before,
.rg-joy-compass-ring::after {
  content: "";
  position: absolute;
  background: rgba(245, 208, 66, 0.34);
}

.rg-joy-compass-ring::before {
  top: 50%;
  left: 4px;
  right: 4px;
  height: 1px;
  transform: translateY(-50%);
}

.rg-joy-compass-ring::after {
  left: 50%;
  top: 4px;
  bottom: 4px;
  width: 1px;
  transform: translateX(-50%);
}

.rg-joy-center-glyph {
  position: absolute;
  font-size: 11px;
  font-weight: 700;
  color: rgba(245, 208, 66, 0.45);
  text-shadow: 1px 1px 0 #0f121a;
  pointer-events: none;
}

.rg-joy-knob {
  position: relative;
  z-index: 2;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: radial-gradient(
    circle at 35% 32%,
    rgba(255, 253, 240, 0.95) 0%,
    rgba(245, 208, 66, 0.84) 42%,
    rgba(154, 116, 32, 0.9) 100%
  );
  border: 2px solid #0f121a;
  box-shadow:
    inset 0 0 0 1px rgba(255, 253, 240, 0.65),
    0 2px 8px rgba(0, 0, 0, 0.62);
  pointer-events: none;
  will-change: transform;
}

.rg-joy-knob-left {
  background: radial-gradient(
    circle at 35% 32%,
    rgba(232, 248, 255, 0.95) 0%,
    rgba(56, 189, 248, 0.85) 45%,
    rgba(3, 105, 161, 0.92) 100%
  );
}

.rg-joy-knob-right {
  background: radial-gradient(
    circle at 35% 32%,
    rgba(255, 253, 240, 0.96) 0%,
    rgba(251, 113, 40, 0.88) 48%,
    rgba(185, 28, 28, 0.92) 100%
  );
}

/* Right Aim Joystick + Thumb Arc Skill Cluster */
.rg-touch-right-cluster {
  position: absolute;
  right: calc(10px + var(--rg-safe-right));
  bottom: calc(10px + var(--rg-safe-bottom));
  width: 244px;
  height: 190px;
  pointer-events: none;
}

.rg-touch-zone-right {
  right: 6px;
  bottom: 6px;
  width: 108px;
  height: 108px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.rg-joy-base-right {
  position: relative;
  width: 92px;
  height: 92px;
  border-color: rgba(251, 113, 40, 0.72);
}

.rg-joy-base-right[data-active="true"] {
  border-color: #fb7128;
}

.rg-joy-base-right[data-auto-firing="true"] {
  border-color: #f5d042;
  animation: rg-autoaim-ring 0.9s steps(3, end) infinite;
}

/* Thumb Arc Skill Buttons (all >= 44x44px touch target) */
.rg-skill-btn {
  position: absolute;
  min-width: 44px;
  min-height: 44px;
  padding: 0;
  border-radius: 50%;
  background: radial-gradient(
    circle at 35% 28%,
    rgba(30, 36, 50, 0.82) 0%,
    rgba(12, 15, 22, 0.86) 100%
  );
  border: 2px solid rgba(154, 116, 32, 0.85);
  box-shadow:
    inset 0 0 0 1px rgba(245, 208, 66, 0.16),
    0 0 0 2px rgba(15, 18, 26, 0.9),
    0 3px 10px rgba(0, 0, 0, 0.5);
  color: #fffdf0;
  font-family: inherit;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  cursor: pointer;
  pointer-events: auto;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  outline: none;
  transition: transform 60ms linear, border-color 70ms linear, box-shadow 70ms linear;
}

.rg-skill-btn[data-pressed="true"] {
  transform: scale(0.92);
  border-color: #fffdf0;
  box-shadow:
    inset 0 0 0 1px rgba(255, 253, 240, 0.6),
    0 0 0 2px #0f121a,
    0 0 14px rgba(245, 208, 66, 0.72);
}

.rg-skill-icon {
  position: relative;
  z-index: 2;
  width: 20px;
  height: 20px;
}

.rg-skill-label {
  position: relative;
  z-index: 2;
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
  color: #e2e8f0;
  text-shadow: 1px 1px 0 #0f121a;
  pointer-events: none;
}

.rg-skill-badge {
  position: absolute;
  top: -3px;
  right: -3px;
  z-index: 3;
  min-width: 18px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: #0f121a;
  border: 1px solid #f5d042;
  color: #fde68a;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10px;
  font-weight: 700;
  line-height: 14px;
  text-align: center;
  pointer-events: none;
}

.rg-skill-cd-ring {
  position: absolute;
  inset: -2px;
  border-radius: 50%;
  background: conic-gradient(
    rgba(56, 189, 248, 0.52) var(--rg-cd-deg, 0deg),
    rgba(11, 13, 18, 0.2) 0deg
  );
  pointer-events: none;
  z-index: 1;
  opacity: 0.85;
}

/* 1. Dodge (Primary largest thumb button) */
.rg-skill-dodge {
  right: 122px;
  bottom: 8px;
  width: 58px;
  height: 58px;
  border-color: rgba(52, 211, 153, 0.88);
  background: radial-gradient(
    circle at 35% 28%,
    rgba(18, 48, 44, 0.82) 0%,
    rgba(11, 20, 24, 0.88) 100%
  );
}

.rg-skill-dodge .rg-skill-icon {
  width: 24px;
  height: 24px;
}

.rg-skill-dodge .rg-skill-label {
  font-size: 10px;
  color: #e8fff1;
}

/* 2. Blank Talisman */
.rg-skill-blank {
  right: 126px;
  bottom: 74px;
  width: 48px;
  height: 48px;
  border-color: rgba(251, 191, 36, 0.82);
}

.rg-skill-blank[data-disabled="true"] {
  opacity: 0.42;
  filter: grayscale(0.85);
  border-color: #475569;
}

.rg-skill-blank[data-disabled="true"] .rg-skill-badge {
  border-color: #64748b;
  color: #94a3b8;
}

/* 3. Active Treasure */
.rg-skill-active {
  right: 102px;
  bottom: 128px;
  width: 50px;
  height: 50px;
}

.rg-skill-active[data-empty="true"] {
  opacity: 0.32;
  pointer-events: none;
  border-color: #334155;
}

.rg-skill-active[data-ready="true"] {
  border-color: #f5d042;
  box-shadow:
    inset 0 0 0 1px rgba(255, 253, 240, 0.45),
    0 0 0 2px #0f121a,
    0 0 14px rgba(245, 208, 66, 0.65);
}

.rg-skill-active[data-ready="true"] .rg-skill-cd-ring {
  background: conic-gradient(rgba(245, 208, 66, 0.55) 360deg, transparent 0deg);
}

.rg-skill-active-badge {
  top: auto;
  right: auto;
  bottom: -4px;
  left: 50%;
  transform: translateX(-50%);
  white-space: nowrap;
  font-size: 9px;
}

.rg-skill-active[data-ready="true"] .rg-skill-active-badge {
  background: #713f12;
  color: #fffdf0;
}

/* 4. Reload */
.rg-skill-reload {
  right: 50px;
  bottom: 126px;
  width: 44px;
  height: 44px;
  border-color: rgba(56, 189, 248, 0.75);
}

.rg-skill-reload-ring {
  opacity: 0;
}

.rg-skill-reload[data-reloading="true"] {
  border-color: #38bdf8;
}

.rg-skill-reload[data-reloading="true"] .rg-skill-reload-ring {
  opacity: 0.9;
}

/* 5. Cycle Weapon */
.rg-skill-cycle {
  right: 0;
  bottom: 120px;
  width: 44px;
  height: 44px;
  border-color: var(--rg-el-outline, #f5d042);
}

/* 6. Dynamic Highlight Interact Button */
.rg-skill-interact {
  right: 158px;
  bottom: 130px;
  width: auto;
  min-width: 78px;
  max-width: 164px;
  height: 44px;
  padding: 0 11px;
  border-radius: 22px;
  flex-direction: row;
  gap: 5px;
  border-color: #f5d042;
  background: linear-gradient(
    180deg,
    rgba(161, 98, 7, 0.92) 0%,
    rgba(92, 53, 12, 0.94) 100%
  );
  transition: opacity 110ms linear, transform 110ms linear;
}

.rg-skill-interact[data-available="true"] {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  animation: rg-interact-pulse 1.3s steps(3, end) infinite;
}

.rg-skill-interact[data-available="false"] {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: scale(0.9);
}

.rg-interact-label {
  position: relative;
  z-index: 2;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: #fffdf0;
  text-shadow: 1px 1px 0 #0f121a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ==================== 8. Portrait Orientation Guide Overlay (MOB-UI-02) ==================== */
.rg-portrait-overlay {
  position: fixed;
  inset: 0;
  z-index: 300;
  display: none;
  align-items: center;
  justify-content: center;
  padding:
    calc(20px + var(--rg-safe-top))
    calc(20px + var(--rg-safe-right))
    calc(20px + var(--rg-safe-bottom))
    calc(20px + var(--rg-safe-left));
  background: rgba(7, 9, 14, 0.94);
  pointer-events: none;
  touch-action: none;
}

.rg-portrait-overlay[data-visible="true"] {
  display: flex;
  pointer-events: auto;
}

.rg-portrait-card {
  width: min(320px, 88vw);
  padding: 24px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
  border-color: #f5d042;
}

.rg-rotate-diagram {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 10px 14px;
  background: rgba(9, 11, 17, 0.72);
  border: 1px solid rgba(245, 208, 66, 0.35);
}

.rg-rotate-device {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 2px solid #94a3b8;
  background: rgba(22, 26, 37, 0.9);
  box-shadow: inset 0 0 0 1px #0f121a;
}

.rg-rotate-device-v {
  width: 24px;
  height: 40px;
  opacity: 0.55;
  border-style: dashed;
}

.rg-rotate-device-h {
  width: 46px;
  height: 28px;
  border-color: #f5d042;
  background: radial-gradient(circle, rgba(245, 208, 66, 0.24) 0%, #141926 75%);
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 10px rgba(245, 208, 66, 0.38);
}

.rg-rotate-glyph {
  font-size: 12px;
  font-weight: 800;
  color: #fffdf0;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-rotate-arc {
  font-size: 22px;
  font-weight: 800;
  color: #f5d042;
  line-height: 1;
  animation: rg-rotate-nudge 1.6s steps(4, end) infinite;
}

.rg-portrait-subtitle {
  font-size: 10px;
  letter-spacing: 0.22em;
  color: #94a3b8;
}

.rg-portrait-title {
  font-size: 19px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #fffdf0;
  text-shadow: 0 2px 0 #0f121a;
}

.rg-portrait-hint {
  font-size: 12px;
  color: #cbd5e1;
  line-height: 1.5;
}

/* ==================== 9. Compact Mobile Landscape HUD (.rg-touch-layout) ==================== */
.rg-hud-root.rg-touch-layout .rg-top-left {
  top: calc(6px + var(--rg-safe-top));
  left: calc(8px + var(--rg-safe-left));
  gap: 4px;
  max-width: 220px;
}

.rg-hud-root.rg-touch-layout .rg-cultivator-panel {
  padding: 5px 8px 6px 8px;
  gap: 4px;
  min-width: 170px;
}

.rg-hud-root.rg-touch-layout .rg-cultivator-header {
  gap: 6px;
  padding-bottom: 3px;
}

.rg-hud-root.rg-touch-layout .rg-root-emblem-wrap {
  width: 20px;
  height: 20px;
}

.rg-hud-root.rg-touch-layout .rg-root-emblem {
  width: 14px;
  height: 14px;
}

.rg-hud-root.rg-touch-layout .rg-cultivator-name {
  font-size: 11px;
}

.rg-hud-root.rg-touch-layout .rg-cultivator-root-tag {
  font-size: 9px;
}

.rg-hud-root.rg-touch-layout .rg-vitals-row {
  min-height: 17px;
  gap: 2px;
}

.rg-hud-root.rg-touch-layout .rg-heart-icon,
.rg-hud-root.rg-touch-layout .rg-armor-icon {
  width: 16px;
  height: 16px;
}

.rg-hud-root.rg-touch-layout .rg-resources-row {
  gap: 5px;
  padding-top: 0;
}

.rg-hud-root.rg-touch-layout .rg-res-chip {
  gap: 3px;
  padding: 1px 5px 1px 3px;
}

.rg-hud-root.rg-touch-layout .rg-res-icon {
  width: 14px;
  height: 14px;
}

.rg-hud-root.rg-touch-layout .rg-res-val {
  font-size: 11px;
  min-width: 10px;
}

/* Move reactions cleanly below top-left panel + arts/synergy strips and hide duplicate active panel (integrated in right thumb arc) */
.rg-hud-root.rg-touch-layout .rg-bottom-left {
  top: calc(134px + var(--rg-safe-top));
  bottom: auto;
  left: calc(8px + var(--rg-safe-left));
  max-width: 180px;
  gap: 4px;
}

.rg-hud-root.rg-touch-layout .rg-active-item-panel {
  display: none;
}

.rg-hud-root.rg-touch-layout .rg-reactions-list {
  width: 156px;
  gap: 3px;
}

.rg-hud-root.rg-touch-layout .rg-reaction-badge {
  padding: 3px 6px;
  gap: 2px;
}

.rg-hud-root.rg-touch-layout .rg-reaction-glyph {
  width: 14px;
  height: 14px;
  font-size: 9px;
}

.rg-hud-root.rg-touch-layout .rg-reaction-name,
.rg-hud-root.rg-touch-layout .rg-reaction-time {
  font-size: 10px;
}

/* Compact Top-Right: Floor Pill, Auto-Aim, Mute, Pause & Minimap */
.rg-hud-root.rg-touch-layout .rg-top-right {
  top: calc(6px + var(--rg-safe-top));
  right: calc(8px + var(--rg-safe-right));
  gap: 4px;
}

.rg-hud-root.rg-touch-layout .rg-top-right-bar {
  gap: 4px;
}

.rg-hud-root.rg-touch-layout .rg-floor-pill {
  padding: 3px 6px;
  gap: 4px;
  font-size: 10px;
}

.rg-hud-root.rg-touch-layout .rg-floor-rooms {
  font-size: 9px;
}

.rg-hud-root.rg-touch-layout .rg-util-btn,
.rg-hud-root.rg-touch-layout .rg-pause-btn {
  min-height: 28px;
  padding: 3px 7px;
  font-size: 10px;
  gap: 3px;
}

.rg-hud-root.rg-touch-layout .rg-pause-hotkey,
.rg-hud-root.rg-touch-layout .rg-pause-text {
  display: none;
}

.rg-hud-root.rg-touch-layout .rg-minimap-panel {
  width: 118px;
  padding: 4px;
  gap: 3px;
}

.rg-hud-root.rg-touch-layout .rg-minimap-header {
  font-size: 9px;
  padding-bottom: 2px;
}

.rg-hud-root.rg-touch-layout .rg-minimap-viewport {
  width: 106px;
  height: 66px;
}

/* Compact Top-Center Boss Bar & Banner */
.rg-hud-root.rg-touch-layout .rg-top-center {
  top: calc(6px + var(--rg-safe-top));
  width: min(260px, calc(100vw - 380px - var(--rg-safe-left) - var(--rg-safe-right)));
  min-width: 156px;
  gap: 4px;
}

.rg-hud-root.rg-touch-layout .rg-boss-panel {
  padding: 4px 8px 5px 8px;
  gap: 3px;
}

.rg-hud-root.rg-touch-layout .rg-boss-crest,
.rg-hud-root.rg-touch-layout .rg-boss-el-icon {
  width: 14px;
  height: 14px;
}

.rg-hud-root.rg-touch-layout .rg-boss-name {
  font-size: 11px;
}

.rg-hud-root.rg-touch-layout .rg-boss-phase-text {
  font-size: 9px;
}

.rg-hud-root.rg-touch-layout .rg-boss-bar-wrap {
  height: 12px;
}

.rg-hud-root.rg-touch-layout .rg-boss-hp-text {
  font-size: 9px;
}

.rg-hud-root.rg-touch-layout .rg-banner {
  padding: 3px 12px;
  font-size: 11px;
}

/* Compact Bottom-Center Weapon Strip (zero overlap with left/right joysticks & skill arc) */
.rg-hud-root.rg-touch-layout .rg-bottom-right {
  bottom: calc(6px + var(--rg-safe-bottom));
  left: calc(50% - 24px);
  right: auto;
  transform: translateX(-50%);
  align-items: center;
  max-width: calc(100vw - 340px - var(--rg-safe-left) - var(--rg-safe-right));
}

.rg-hud-root.rg-touch-layout .rg-weapons-bar {
  gap: 4px;
}

.rg-hud-root.rg-touch-layout .rg-weapon-slot {
  width: 82px;
  padding: 4px 5px;
  gap: 2px;
}

.rg-hud-root.rg-touch-layout .rg-weapon-key {
  display: none;
}

.rg-hud-root.rg-touch-layout .rg-weapon-art-box {
  height: 24px;
  padding: 1px;
}

.rg-hud-root.rg-touch-layout .rg-weapon-thumb {
  transform: scale(0.72);
  transform-origin: center;
}

.rg-hud-root.rg-touch-layout .rg-weapon-name {
  font-size: 10px;
}

.rg-hud-root.rg-touch-layout .rg-weapon-mag,
.rg-hud-root.rg-touch-layout .rg-weapon-reserve {
  font-size: 10px;
}

/* Compact Mobile Landscape Modals (touch layout) */
.rg-hud-root.rg-touch-layout .rg-modal-card {
  width: min(520px, 94vw);
  padding: 12px 16px;
  gap: 8px;
}

.rg-hud-root.rg-touch-layout .rg-modal-header {
  padding-bottom: 6px;
  gap: 2px;
}

.rg-hud-root.rg-touch-layout .rg-modal-subtitle {
  font-size: 9px;
}

.rg-hud-root.rg-touch-layout .rg-modal-title {
  font-size: 18px;
}

.rg-hud-root.rg-touch-layout .rg-controls-grid {
  gap: 4px 10px;
  padding: 7px 9px;
}

.rg-hud-root.rg-touch-layout .rg-control-row {
  font-size: 11px;
}

.rg-hud-root.rg-touch-layout .rg-control-key {
  font-size: 10px;
  padding: 1px 5px;
}

.rg-hud-root.rg-touch-layout .rg-stats-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.rg-hud-root.rg-touch-layout .rg-stat-box {
  padding: 6px 8px;
  gap: 2px;
}

.rg-hud-root.rg-touch-layout .rg-stat-label {
  font-size: 10px;
}

.rg-hud-root.rg-touch-layout .rg-stat-value {
  font-size: 13px;
}

.rg-hud-root.rg-touch-layout .rg-flawless-badge {
  padding: 6px 9px;
  gap: 8px;
}

.rg-hud-root.rg-touch-layout .rg-flawless-icon {
  width: 24px;
  height: 24px;
}

.rg-hud-root.rg-touch-layout .rg-flawless-title {
  font-size: 12px;
}

.rg-hud-root.rg-touch-layout .rg-flawless-desc {
  font-size: 10px;
}

.rg-hud-root.rg-touch-layout .rg-modal-actions {
  gap: 10px;
  padding-top: 2px;
}

.rg-hud-root.rg-touch-layout .rg-btn {
  min-width: 124px;
  padding: 7px 14px;
  font-size: 13px;
}

/* Compact Mobile Landscape Hub & Synergy/Curse HUD (.rg-touch-layout) */
.rg-hud-root.rg-touch-layout .rg-curse-badge {
  padding: 1px 4px 1px 3px;
  gap: 3px;
}

.rg-hud-root.rg-touch-layout .rg-curse-glyph {
  width: 13px;
  height: 13px;
  font-size: 9px;
}

.rg-hud-root.rg-touch-layout .rg-curse-val {
  font-size: 10px;
}

.rg-hud-root.rg-touch-layout .rg-synergies-strip {
  max-width: 220px;
  gap: 3px;
}

.rg-hud-root.rg-touch-layout .rg-synergy-badge {
  padding: 2px 5px 2px 3px;
  gap: 3px;
}

.rg-hud-root.rg-touch-layout .rg-synergy-dot {
  width: 11px;
  height: 11px;
  font-size: 8px;
}

.rg-hud-root.rg-touch-layout .rg-synergy-name {
  font-size: 9px;
}

.rg-hud-root.rg-touch-layout .rg-hub-overlay {
  padding:
    calc(6px + var(--rg-safe-top))
    calc(8px + var(--rg-safe-right))
    calc(6px + var(--rg-safe-bottom))
    calc(8px + var(--rg-safe-left));
}

.rg-hud-root.rg-touch-layout .rg-hub-shell {
  gap: 6px;
}

.rg-hud-root.rg-touch-layout .rg-hub-header {
  padding: 5px 10px;
  gap: 4px 8px;
}

.rg-hud-root.rg-touch-layout .rg-hub-subtitle {
  display: none;
}

.rg-hud-root.rg-touch-layout .rg-hub-title {
  font-size: 14px;
  letter-spacing: 0.08em;
}

.rg-hud-root.rg-touch-layout .rg-hub-stat-chip {
  padding: 3px 7px;
  gap: 4px;
}

.rg-hud-root.rg-touch-layout .rg-hub-stat-label {
  font-size: 10px;
}

.rg-hud-root.rg-touch-layout .rg-hub-stat-value {
  font-size: 11px;
}

.rg-hud-root.rg-touch-layout .rg-hub-mute-btn {
  min-width: 44px;
  min-height: 44px;
  padding: 0 8px;
  font-size: 11px;
}

.rg-hud-root.rg-touch-layout .rg-hub-column {
  padding: 6px 8px;
  gap: 5px;
}

.rg-hud-root.rg-touch-layout .rg-hub-col-header {
  padding-bottom: 4px;
}

.rg-hud-root.rg-touch-layout .rg-hub-col-title {
  font-size: 12px;
}

.rg-hud-root.rg-touch-layout .rg-hub-col-hint {
  font-size: 10px;
}

.rg-hud-root.rg-touch-layout .rg-hub-roster-grid {
  grid-template-columns: 1fr;
  gap: 5px;
}

.rg-hud-root.rg-touch-layout .rg-hub-char-card {
  padding: 6px 8px;
  gap: 3px;
}

.rg-hud-root.rg-touch-layout .rg-hub-char-portrait-box {
  width: 40px;
  height: 40px;
}

.rg-hud-root.rg-touch-layout .rg-hub-char-portrait {
  width: 34px;
  height: 34px;
}

.rg-hud-root.rg-touch-layout .rg-hub-char-name {
  font-size: 12px;
}

.rg-hud-root.rg-touch-layout .rg-hub-char-vitals,
.rg-hud-root.rg-touch-layout .rg-hub-char-loadout,
.rg-hud-root.rg-touch-layout .rg-hub-char-passive {
  font-size: 10px;
}

.rg-hud-root.rg-touch-layout .rg-hub-vault-card {
  min-height: 44px;
  padding: 5px 8px;
  gap: 7px;
}

.rg-hud-root.rg-touch-layout .rg-hub-vault-icon-box {
  width: 32px;
  height: 32px;
}

.rg-hud-root.rg-touch-layout .rg-hub-vault-name {
  font-size: 11px;
}

.rg-hud-root.rg-touch-layout .rg-hub-vault-desc {
  font-size: 10px;
}

.rg-hud-root.rg-touch-layout .rg-hub-footer {
  padding: 5px 10px;
}

.rg-hud-root.rg-touch-layout .rg-hub-summary-label,
.rg-hud-root.rg-touch-layout .rg-hub-summary-meta {
  font-size: 10px;
}

.rg-hud-root.rg-touch-layout .rg-hub-summary-name {
  font-size: 13px;
}

.rg-hud-root.rg-touch-layout .rg-hub-start-btn {
  min-width: 136px;
  min-height: 44px;
  padding: 6px 16px;
  font-size: 13px;
}

/* Short-Height Viewport Modals & Hub (667x375 / 844x390 / 915x412) */
@media (max-height: 460px) {
  .rg-hub-overlay {
    padding:
      calc(6px + var(--rg-safe-top))
      calc(8px + var(--rg-safe-right))
      calc(6px + var(--rg-safe-bottom))
      calc(8px + var(--rg-safe-left));
  }

  .rg-hub-shell {
    gap: 6px;
  }

  .rg-hub-header {
    padding: 5px 10px;
  }

  .rg-hub-subtitle {
    display: none;
  }

  .rg-hub-title {
    font-size: 14px;
  }

  .rg-hub-column {
    padding: 6px 8px;
    gap: 5px;
  }

  .rg-hub-roster-grid {
    grid-template-columns: 1fr;
    gap: 5px;
  }

  .rg-hub-char-portrait-box {
    width: 40px;
    height: 40px;
  }

  .rg-hub-char-portrait {
    width: 34px;
    height: 34px;
  }

  .rg-hub-footer {
    padding: 5px 10px;
  }

  .rg-hub-start-btn {
    min-width: 136px;
    min-height: 44px;
    padding: 6px 16px;
    font-size: 13px;
  }
  .rg-modal-card {
    width: min(520px, 94vw);
    padding: 12px 16px;
    gap: 8px;
  }

  .rg-modal-header {
    padding-bottom: 6px;
    gap: 2px;
  }

  .rg-modal-subtitle {
    font-size: 9px;
  }

  .rg-modal-title {
    font-size: 18px;
  }

  .rg-controls-grid {
    gap: 4px 10px;
    padding: 7px 9px;
  }

  .rg-control-row {
    font-size: 11px;
  }

  .rg-control-key {
    font-size: 10px;
    padding: 1px 5px;
  }

  .rg-stats-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
  }

  .rg-stat-box {
    padding: 6px 8px;
    gap: 2px;
  }

  .rg-stat-label {
    font-size: 10px;
  }

  .rg-stat-value {
    font-size: 13px;
  }

  .rg-flawless-badge {
    padding: 6px 9px;
    gap: 8px;
  }

  .rg-flawless-icon {
    width: 24px;
    height: 24px;
  }

  .rg-flawless-title {
    font-size: 12px;
  }

  .rg-flawless-desc {
    font-size: 10px;
  }

  .rg-modal-actions {
    gap: 10px;
    padding-top: 2px;
  }

  .rg-btn {
    min-width: 112px;
    min-height: 40px;
    padding: 6px 12px;
    font-size: 12px;
  }
}

@media (max-width: 720px) {
  .rg-hub-roster-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 900px) {
  .rg-hud-root:not(.rg-touch-layout) .rg-top-center {
    width: min(360px, calc(100vw - 260px - var(--rg-safe-left) - var(--rg-safe-right)));
    min-width: 200px;
  }

  .rg-hud-root:not(.rg-touch-layout) .rg-weapon-slot {
    width: 112px;
    padding: 5px 6px 6px 6px;
  }

  .rg-hud-root:not(.rg-touch-layout) .rg-minimap-panel {
    width: 164px;
  }

  .rg-hud-root:not(.rg-touch-layout) .rg-minimap-viewport {
    width: 144px;
    height: 102px;
  }
}

/* ==================== 11. Cultivation Realm HUD & Acquired Arts Strip (V11-UI-01) ==================== */
.rg-cultivation-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 5px;
  border-top: 1px solid rgba(184, 134, 11, 0.28);
}

.rg-cultivation-block[data-visible="false"] {
  display: none;
}

.rg-cult-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.rg-cult-realm-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 6px 1px 3px;
  background: var(--rg-realm-bg, #1e293b);
  border: 1px solid var(--rg-realm-accent, #f5d042);
  box-shadow: inset 0 0 0 1px #0f121a;
}

.rg-cult-realm-glyph {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  background: rgba(15, 18, 26, 0.82);
  color: var(--rg-realm-accent, #f5d042);
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
}

.rg-cult-realm-name {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #fffdf0;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-cult-exp-text {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
  color: #fde68a;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-cult-bar-track {
  width: 100%;
  height: 5px;
  background: #0b0d12;
  border: 1px solid rgba(245, 208, 66, 0.45);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.8);
  overflow: hidden;
}

.rg-cult-bar-fill {
  height: 100%;
  width: 0%;
  background: linear-gradient(90deg, #b8860b 0%, #f5d042 65%, #fffdf0 100%);
  transition: width 120ms linear;
}

.rg-cultivation-block[data-max-realm="true"] .rg-cult-bar-track {
  border-color: #f5d042;
  box-shadow: 0 0 8px rgba(245, 208, 66, 0.42);
}

.rg-cultivation-block[data-max-realm="true"] .rg-cult-bar-fill {
  background: linear-gradient(90deg, #fb7128 0%, #f5d042 50%, #fffdf0 100%);
}

.rg-arts-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  max-width: 340px;
  pointer-events: none;
}

.rg-arts-strip[data-empty="true"] {
  display: none;
}

.rg-art-badge {
  position: relative;
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 18, 26, 0.92);
  border: 2px solid var(--rg-el-outline, #f5d042);
  box-shadow: inset 0 0 0 1px #0f121a, 0 2px 6px rgba(0, 0, 0, 0.55);
  pointer-events: auto;
  cursor: help;
}

.rg-art-icon {
  width: 22px;
  height: 22px;
}

.rg-art-icon:not(.rg-spr-loaded) .rg-spr-fallback {
  background: var(--rg-el-dark, #57410a);
  color: #fffdf0;
  font-size: 11px;
}

.rg-art-stack {
  position: absolute;
  right: -4px;
  bottom: -4px;
  padding: 0 3px;
  min-width: 15px;
  height: 13px;
  line-height: 11px;
  text-align: center;
  background: #0f121a;
  border: 1px solid #f5d042;
  color: #fef08a;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 9px;
  font-weight: 800;
}

.rg-art-stack[data-visible="false"] {
  display: none;
}

/* ==================== 12. Breakthrough 3-Choice Overlay (V11-UI-01) ==================== */
.rg-breakthrough-overlay {
  position: fixed;
  inset: 0;
  z-index: 220;
  display: none;
  align-items: center;
  justify-content: center;
  padding:
    calc(14px + var(--rg-safe-top))
    calc(16px + var(--rg-safe-right))
    calc(14px + var(--rg-safe-bottom))
    calc(16px + var(--rg-safe-left));
  background:
    radial-gradient(circle at 50% 18%, rgba(245, 208, 66, 0.16) 0%, rgba(10, 12, 20, 0.9) 56%, rgba(6, 8, 13, 0.96) 100%);
  pointer-events: none;
  overflow: hidden;
}

.rg-breakthrough-overlay[data-visible="true"] {
  display: flex;
  pointer-events: auto;
}

.rg-bt-shell {
  width: min(920px, 100%);
  max-height: calc(100vh - 28px - var(--rg-safe-top) - var(--rg-safe-bottom));
  max-height: calc(100dvh - 28px - var(--rg-safe-top) - var(--rg-safe-bottom));
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
}

.rg-bt-header {
  padding: 12px 18px;
  border-color: #f5d042;
  flex-shrink: 0;
  background: linear-gradient(180deg, rgba(35, 31, 22, 0.96) 0%, rgba(15, 18, 26, 0.97) 100%);
  box-shadow:
    inset 0 0 0 1px rgba(245, 208, 66, 0.35),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 8px 24px rgba(0, 0, 0, 0.7);
}

.rg-bt-emblem-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
}

.rg-bt-realm-glyph {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--rg-realm-bg, #064e3b);
  border: 2px solid var(--rg-realm-accent, #f5d042);
  box-shadow:
    inset 0 0 0 2px #0f121a,
    0 0 14px rgba(245, 208, 66, 0.35);
  color: #fffdf0;
  font-size: 22px;
  font-weight: 800;
  text-shadow: 0 2px 0 #0f121a;
}

.rg-bt-header-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.rg-bt-subtitle {
  font-size: 10px;
  letter-spacing: 0.24em;
  color: #cbd5e1;
}

.rg-bt-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.rg-bt-title {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: #f5d042;
  text-shadow: 0 2px 0 #0f121a;
}

.rg-bt-level-badge {
  padding: 2px 8px;
  background: rgba(15, 18, 26, 0.9);
  border: 1px solid var(--rg-realm-accent, #f5d042);
  color: var(--rg-realm-accent, #f5d042);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.rg-bt-hint {
  font-size: 12px;
  color: #cbd5e1;
  letter-spacing: 0.04em;
}

.rg-bt-cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  padding: 4px 2px 6px 2px;
  touch-action: pan-y;
}

.rg-bt-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 14px 12px 14px;
  min-height: 236px;
  text-align: left;
  font-family: inherit;
  color: #f8fafc;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  border-color: var(--rg-rarity-border, #f5d042);
  background: linear-gradient(180deg, rgba(25, 30, 44, 0.96) 0%, rgba(12, 15, 24, 0.98) 100%);
  box-shadow:
    inset 0 0 0 1px rgba(255, 253, 240, 0.16),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 6px 18px rgba(0, 0, 0, 0.65);
  transition: transform 90ms steps(2, end), box-shadow 120ms linear, border-color 120ms linear;
  outline: none;
}

.rg-bt-card:hover,
.rg-bt-card:focus-visible {
  transform: translateY(-4px);
  box-shadow:
    inset 0 0 0 1px var(--rg-rarity-border, #f5d042),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 0 22px var(--rg-rarity-glow, rgba(245, 208, 66, 0.45));
}

.rg-bt-card:focus-visible {
  outline: 2px solid #fffdf0;
  outline-offset: 2px;
}

.rg-bt-card-top {
  display: flex;
  align-items: center;
  gap: 6px;
}

.rg-bt-hotkey {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 1px 6px;
  background: #0f121a;
  border: 1px solid #f5d042;
  color: #fef08a;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 800;
}

.rg-bt-rarity {
  padding: 1px 7px;
  background: var(--rg-rarity-badge-bg, rgba(113, 63, 18, 0.9));
  border: 1px solid var(--rg-rarity-border, #f5d042);
  color: var(--rg-rarity-text, #fef08a);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.rg-bt-stacks {
  margin-left: auto;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
  color: #94a3b8;
}

.rg-bt-stacks[data-upgrading="true"] {
  color: #34d399;
}

.rg-bt-card-hero {
  display: flex;
  align-items: center;
  gap: 11px;
}

.rg-bt-icon-box {
  width: 56px;
  height: 56px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle, rgba(245, 208, 66, 0.14) 0%, #0d111a 78%);
  border: 2px solid var(--rg-rarity-border, #f5d042);
  box-shadow: inset 0 0 0 1px #0f121a;
}

.rg-bt-icon {
  width: 48px;
  height: 48px;
}

.rg-bt-icon:not(.rg-spr-loaded) .rg-spr-fallback {
  font-size: 20px;
  color: var(--rg-rarity-text, #fef08a);
}

.rg-bt-card-title-meta {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  flex: 1;
}

.rg-bt-card-name {
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: #fffdf0;
  text-shadow: 0 2px 0 #0f121a;
  line-height: 1.25;
}

.rg-bt-card-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.rg-bt-el-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px 1px 4px;
  background: rgba(11, 14, 21, 0.86);
  border: 1px solid var(--rg-el-outline, #94a3b8);
}

.rg-bt-el-icon {
  width: 14px;
  height: 14px;
}

.rg-bt-el-label {
  font-size: 10px;
  font-weight: 700;
  color: var(--rg-el-outline, #cbd5e1);
}

.rg-bt-tag {
  padding: 1px 6px;
  background: rgba(30, 41, 59, 0.85);
  border: 1px solid rgba(148, 163, 184, 0.36);
  color: #e2e8f0;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.rg-bt-card-desc {
  flex: 1;
  font-size: 13px;
  line-height: 1.55;
  color: #e2e8f0;
  padding: 8px 10px;
  background: rgba(9, 11, 17, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.2);
}

.rg-bt-card-cta {
  margin-top: auto;
  padding: 7px 10px;
  text-align: center;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #fffdf0;
  background: linear-gradient(180deg, rgba(161, 98, 7, 0.78) 0%, rgba(92, 53, 12, 0.88) 100%);
  border: 1px solid var(--rg-rarity-border, #f5d042);
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-bt-card:hover .rg-bt-card-cta {
  background: linear-gradient(180deg, #ca8a04 0%, #854d0e 100%);
}

/* ==================== 13. 3-Floor Ascension Highlight & Cultivation Modal Summary ==================== */
.rg-modal-card[data-ascension="true"] {
  border-color: #f5d042;
  box-shadow:
    inset 0 0 0 1px rgba(255, 253, 240, 0.45),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 0 32px rgba(245, 208, 66, 0.45);
}

.rg-ascension-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  background: linear-gradient(90deg, rgba(202, 138, 4, 0.34) 0%, rgba(168, 85, 247, 0.24) 55%, rgba(251, 113, 40, 0.28) 100%);
  border: 2px solid #f5d042;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 16px rgba(245, 208, 66, 0.28);
}

.rg-ascension-banner[data-visible="false"] {
  display: none;
}

.rg-ascension-crest {
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: #713f12;
  border: 2px solid #f5d042;
  color: #fffdf0;
  font-size: 16px;
  font-weight: 800;
}

.rg-ascension-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rg-ascension-title {
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: #fef08a;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-ascension-desc {
  font-size: 11px;
  color: #f8fafc;
  line-height: 1.4;
}

.rg-modal-cultivation {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 11px;
  background: rgba(9, 11, 17, 0.78);
  border: 1px solid rgba(245, 208, 66, 0.35);
}

.rg-modal-cultivation[data-visible="false"] {
  display: none;
}

.rg-modal-cult-realm {
  font-size: 12px;
  font-weight: 700;
  color: #f5d042;
  letter-spacing: 0.06em;
}

.rg-modal-cult-arts {
  font-size: 11px;
  color: #cbd5e1;
  line-height: 1.45;
}

/* ==================== 14. Compact Mobile Landscape Overrides for V11-UI-01 ==================== */
.rg-hud-root.rg-touch-layout .rg-cultivation-block {
  padding-top: 3px;
  gap: 2px;
}

.rg-hud-root.rg-touch-layout .rg-cult-realm-badge {
  padding: 0 4px 0 2px;
  gap: 3px;
}

.rg-hud-root.rg-touch-layout .rg-cult-realm-glyph {
  width: 11px;
  height: 11px;
  font-size: 8px;
}

.rg-hud-root.rg-touch-layout .rg-cult-realm-name,
.rg-hud-root.rg-touch-layout .rg-cult-exp-text {
  font-size: 9px;
}

.rg-hud-root.rg-touch-layout .rg-cult-bar-track {
  height: 4px;
}

.rg-hud-root.rg-touch-layout .rg-arts-strip {
  max-width: 220px;
  gap: 3px;
}

.rg-hud-root.rg-touch-layout .rg-art-badge {
  width: 22px;
  height: 22px;
}

.rg-hud-root.rg-touch-layout .rg-art-icon {
  width: 16px;
  height: 16px;
}

.rg-hud-root.rg-touch-layout .rg-art-stack {
  font-size: 8px;
  min-width: 12px;
  height: 11px;
  line-height: 9px;
}

.rg-hud-root.rg-touch-layout .rg-bt-hotkey,
.rg-breakthrough-overlay[data-touch="true"] .rg-bt-hotkey {
  display: none;
}

.rg-hud-root.rg-touch-layout .rg-breakthrough-overlay {
  padding:
    calc(6px + var(--rg-safe-top))
    calc(10px + var(--rg-safe-right))
    calc(6px + var(--rg-safe-bottom))
    calc(10px + var(--rg-safe-left));
}

.rg-hud-root.rg-touch-layout .rg-bt-shell {
  gap: 8px;
  max-height: calc(100vh - 12px - var(--rg-safe-top) - var(--rg-safe-bottom));
  max-height: calc(100dvh - 12px - var(--rg-safe-top) - var(--rg-safe-bottom));
}

.rg-hud-root.rg-touch-layout .rg-bt-header {
  padding: 6px 12px;
}

.rg-hud-root.rg-touch-layout .rg-bt-realm-glyph {
  width: 30px;
  height: 30px;
  font-size: 15px;
}

.rg-hud-root.rg-touch-layout .rg-bt-subtitle {
  display: none;
}

.rg-hud-root.rg-touch-layout .rg-bt-title {
  font-size: 15px;
}

.rg-hud-root.rg-touch-layout .rg-bt-hint {
  font-size: 10px;
}

.rg-hud-root.rg-touch-layout .rg-bt-cards {
  gap: 8px;
}

.rg-hud-root.rg-touch-layout .rg-bt-card {
  min-height: 148px;
  padding: 8px 9px;
  gap: 6px;
}

.rg-hud-root.rg-touch-layout .rg-bt-icon-box {
  width: 40px;
  height: 40px;
}

.rg-hud-root.rg-touch-layout .rg-bt-icon {
  width: 32px;
  height: 32px;
}

.rg-hud-root.rg-touch-layout .rg-bt-card-name {
  font-size: 13px;
}

.rg-hud-root.rg-touch-layout .rg-bt-card-desc {
  font-size: 11px;
  line-height: 1.38;
  padding: 5px 7px;
}

.rg-hud-root.rg-touch-layout .rg-bt-card-cta {
  min-height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px 8px;
  font-size: 12px;
}

@media (max-height: 460px) {
  .rg-breakthrough-overlay {
    padding:
      calc(6px + var(--rg-safe-top))
      calc(10px + var(--rg-safe-right))
      calc(6px + var(--rg-safe-bottom))
      calc(10px + var(--rg-safe-left));
  }

  .rg-bt-shell {
    gap: 8px;
    max-height: calc(100vh - 12px - var(--rg-safe-top) - var(--rg-safe-bottom));
    max-height: calc(100dvh - 12px - var(--rg-safe-top) - var(--rg-safe-bottom));
  }

  .rg-bt-header {
    padding: 6px 12px;
  }

  .rg-bt-realm-glyph {
    width: 30px;
    height: 30px;
    font-size: 15px;
  }

  .rg-bt-subtitle {
    display: none;
  }

  .rg-bt-title {
    font-size: 15px;
  }

  .rg-bt-hint {
    font-size: 10px;
  }

  .rg-bt-cards {
    gap: 8px;
  }

  .rg-bt-card {
    min-height: 148px;
    padding: 8px 9px;
    gap: 6px;
  }

  .rg-bt-icon-box {
    width: 38px;
    height: 38px;
  }

  .rg-bt-icon {
    width: 32px;
    height: 32px;
  }

  .rg-bt-card-name {
    font-size: 13px;
  }

  .rg-bt-card-desc {
    font-size: 11px;
    line-height: 1.38;
    padding: 5px 7px;
  }

  .rg-bt-card-cta {
    min-height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 5px 8px;
    font-size: 11px;
  }

  .rg-ascension-banner {
    padding: 6px 9px;
    gap: 8px;
  }

  .rg-ascension-title {
    font-size: 12px;
  }

  .rg-ascension-desc,
  .rg-modal-cult-realm,
  .rg-modal-cult-arts {
    font-size: 10px;
  }
}

/* ==================== 15. V11-UI-02: WuXing Generation Link Burst Bar ==================== */
.rg-gen-link-bar {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 260px;
  max-width: min(460px, 86vw);
  padding: 6px 11px 7px 11px;
  border-color: var(--rg-gen-to, #f5d042);
  background: linear-gradient(
    90deg,
    rgba(22, 24, 34, 0.94) 0%,
    rgba(28, 22, 18, 0.95) 50%,
    rgba(16, 20, 30, 0.94) 100%
  );
  box-shadow:
    inset 0 0 0 1px var(--rg-gen-from, #34d399),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 0 16px rgba(245, 208, 66, 0.34);
  pointer-events: none;
  animation: rg-banner-enter 120ms steps(3, end);
}

.rg-gen-link-bar[data-visible="false"] {
  display: none;
}

.rg-gen-link-top {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.rg-gen-link-pair {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}

.rg-gen-glyph {
  width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 800;
  color: #fffdf0;
  text-shadow: 1px 1px 0 #0f121a;
  border: 1px solid #0f121a;
}

.rg-gen-glyph-from {
  background: var(--rg-gen-from-dark, #0f766e);
  border-color: var(--rg-gen-from, #34d399);
}

.rg-gen-glyph-to {
  background: var(--rg-gen-to-dark, #b91c1c);
  border-color: var(--rg-gen-to, #fb7128);
}

.rg-gen-arrow {
  font-size: 10px;
  font-weight: 800;
  color: #f5d042;
}

.rg-gen-link-title {
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: var(--rg-gen-to, #f5d042);
  text-shadow: 1px 1px 0 #0f121a;
  white-space: nowrap;
}

.rg-gen-link-summary {
  font-size: 11px;
  color: #e2e8f0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
  flex: 1;
}

.rg-gen-link-time {
  margin-left: auto;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 800;
  color: #fffdf0;
  flex-shrink: 0;
}

.rg-gen-link-track {
  width: 100%;
  height: 5px;
  background: #0b0d12;
  border: 1px solid rgba(245, 208, 66, 0.36);
  overflow: hidden;
}

.rg-gen-link-fill {
  height: 100%;
  width: 100%;
  background: linear-gradient(90deg, var(--rg-gen-from, #34d399) 0%, var(--rg-gen-to, #fb7128) 70%, #fffdf0 100%);
}

/* ==================== 16. V11-UI-02: Top-Right Tower Anomalies Strip ==================== */
.rg-anomalies-strip {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 5px;
  max-width: 260px;
  pointer-events: none;
}

.rg-anomalies-strip[data-empty="true"] {
  display: none;
}

.rg-anomaly-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px 2px 4px;
  background: var(--rg-anom-bg, rgba(15, 18, 26, 0.92));
  border: 2px solid var(--rg-anom-border, #38bdf8);
  box-shadow:
    inset 0 0 0 1px #0f121a,
    0 0 0 1px #0f121a,
    0 0 10px var(--rg-anom-glow, rgba(56, 189, 248, 0.3));
  color: var(--rg-anom-text, #bae6fd);
  pointer-events: auto;
  cursor: help;
}

.rg-anomaly-icon {
  width: 18px;
  height: 18px;
}

.rg-anomaly-icon:not(.rg-spr-loaded) .rg-spr-fallback {
  background: rgba(15, 18, 26, 0.85);
  border: 1px solid var(--rg-anom-border, #38bdf8);
  font-size: 10px;
}

.rg-anomaly-name {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-shadow: 1px 1px 0 #0f121a;
  white-space: nowrap;
}

/* ==================== 17. V11-UI-02: Weapon Slot Forge Micro-Badges ==================== */
.rg-weapon-forge-badges {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
  margin-right: 4px;
}

.rg-weapon-infused-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  background: var(--rg-infused-dark, #0f121a);
  border: 1px solid var(--rg-infused-outline, #f5d042);
  box-shadow: 0 0 6px rgba(245, 208, 66, 0.25);
}

.rg-weapon-infused-badge[data-visible="false"] {
  display: none;
}

.rg-weapon-infused-icon {
  width: 14px;
  height: 14px;
}

.rg-weapon-infused-icon:not(.rg-spr-loaded) .rg-spr-fallback {
  font-size: 9px;
  color: #fffdf0;
}

.rg-weapon-affix-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 4px;
  height: 16px;
  background: linear-gradient(180deg, #a16207 0%, #713f12 100%);
  border: 1px solid #f5d042;
  color: #fffdf0;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-weapon-affix-badge[data-visible="false"] {
  display: none;
}

/* Interact button forge accent */
.rg-skill-interact[data-kind="forge"] {
  border-color: #fb7128;
  background: linear-gradient(180deg, rgba(154, 52, 18, 0.94) 0%, rgba(67, 20, 7, 0.96) 100%);
}

/* ==================== 18. V11-UI-02: Hub Three-Mode Switcher & Daily Records ==================== */
.rg-hub-mode-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 12px;
  flex-shrink: 0;
  pointer-events: auto;
}

.rg-hub-mode-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.rg-hub-mode-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 44px;
  min-height: 44px;
  padding: 6px 10px;
  background: linear-gradient(180deg, rgba(22, 26, 37, 0.92) 0%, rgba(12, 15, 22, 0.96) 100%);
  border: 2px solid #475569;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 0 1px #0f121a;
  color: #cbd5e1;
  font-family: inherit;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  outline: none;
  transition: border-color 90ms linear, transform 90ms steps(2, end);
}

.rg-hub-mode-btn:hover {
  border-color: var(--rg-mode-accent, #f5d042);
  color: #fffdf0;
}

.rg-hub-mode-btn:focus-visible {
  outline: 2px solid #fffdf0;
  outline-offset: 2px;
}

.rg-hub-mode-btn[data-selected="true"] {
  border-color: var(--rg-mode-accent, #f5d042);
  background: linear-gradient(180deg, var(--rg-mode-dark, #713f12) 0%, rgba(16, 19, 28, 0.98) 100%);
  color: #fffdf0;
  box-shadow:
    inset 0 0 0 1px rgba(255, 253, 240, 0.28),
    0 0 0 1px #0f121a,
    0 0 12px rgba(245, 208, 66, 0.26);
}

.rg-hub-mode-title {
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-hub-mode-sub {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10px;
  font-weight: 700;
  color: #94a3b8;
}

.rg-hub-mode-btn[data-selected="true"] .rg-hub-mode-sub {
  color: var(--rg-mode-accent, #f5d042);
}

.rg-hub-mode-detail {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rg-hub-mode-overview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 12px;
}

.rg-hub-mode-desc {
  font-size: 11px;
  color: #cbd5e1;
  line-height: 1.4;
}

.rg-hub-endless-best {
  padding: 2px 9px;
  background: rgba(124, 45, 18, 0.85);
  border: 1px solid #fb7128;
  color: #fed7aa;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 800;
  white-space: nowrap;
}

.rg-hub-endless-best[data-visible="false"] {
  display: none;
}

.rg-hub-daily-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 7px 9px;
  background: rgba(9, 12, 20, 0.85);
  border: 1px solid rgba(56, 189, 248, 0.42);
}

.rg-hub-daily-box[data-visible="false"] {
  display: none;
}

.rg-hub-daily-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
}

.rg-hub-daily-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  background: rgba(15, 23, 42, 0.92);
  border: 1px solid rgba(148, 163, 184, 0.35);
}

.rg-hub-daily-chip-label {
  font-size: 10px;
  color: #94a3b8;
}

.rg-hub-daily-chip-val {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 800;
  color: #7dd3fc;
}

.rg-hub-daily-anomalies {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.rg-hub-daily-anom {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px 2px 4px;
  background: var(--rg-anom-bg, rgba(12, 74, 110, 0.88));
  border: 1px solid var(--rg-anom-border, #38bdf8);
  color: var(--rg-anom-text, #bae6fd);
  font-size: 11px;
  cursor: help;
}

.rg-hub-daily-anom-icon {
  width: 16px;
  height: 16px;
}

.rg-hub-daily-anom-sev {
  font-size: 9px;
  font-weight: 800;
  padding: 0 3px;
  background: rgba(15, 18, 26, 0.85);
  border: 1px solid var(--rg-anom-border, #38bdf8);
}

.rg-hub-daily-anom-name {
  font-weight: 700;
}

.rg-hub-daily-records {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 92px;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
}

.rg-hub-daily-empty {
  font-size: 11px;
  color: #94a3b8;
  padding: 4px 2px;
}

.rg-hub-daily-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 3px 7px;
  background: rgba(15, 18, 26, 0.88);
  border: 1px solid rgba(148, 163, 184, 0.22);
  font-size: 11px;
}

.rg-hub-daily-row[data-cleared="true"] {
  border-color: rgba(245, 208, 66, 0.48);
}

.rg-hub-daily-rank {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-weight: 800;
  color: #f5d042;
  min-width: 22px;
}

.rg-hub-daily-date {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  color: #94a3b8;
  font-size: 10px;
}

.rg-hub-daily-char {
  font-weight: 700;
  color: #fffdf0;
}

.rg-hub-daily-stats {
  margin-left: auto;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10px;
  color: #cbd5e1;
}

.rg-hub-daily-status {
  padding: 1px 5px;
  font-size: 10px;
  font-weight: 700;
  background: rgba(127, 29, 29, 0.7);
  border: 1px solid #ef4444;
  color: #fecaca;
}

.rg-hub-daily-row[data-cleared="true"] .rg-hub-daily-status {
  background: rgba(6, 78, 59, 0.82);
  border-color: #34d399;
  color: #a7f3d0;
}

/* ==================== 19. V11-UI-02: Spirit Forge Workshop Overlay ==================== */
.rg-forge-overlay {
  position: fixed;
  inset: 0;
  z-index: 225;
  display: none;
  align-items: center;
  justify-content: center;
  padding:
    calc(12px + var(--rg-safe-top))
    calc(14px + var(--rg-safe-right))
    calc(12px + var(--rg-safe-bottom))
    calc(14px + var(--rg-safe-left));
  background:
    radial-gradient(circle at 50% 16%, rgba(251, 113, 40, 0.22) 0%, rgba(16, 13, 14, 0.92) 55%, rgba(7, 8, 12, 0.97) 100%);
  pointer-events: none;
  overflow: hidden;
}

.rg-forge-overlay[data-visible="true"] {
  display: flex;
  pointer-events: auto;
}

.rg-forge-shell {
  width: min(1040px, 100%);
  max-height: calc(100vh - 24px - var(--rg-safe-top) - var(--rg-safe-bottom));
  max-height: calc(100dvh - 24px - var(--rg-safe-top) - var(--rg-safe-bottom));
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
}

.rg-forge-header {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 11px 14px;
  flex-shrink: 0;
  border-color: #d99b38;
  background: linear-gradient(180deg, rgba(40, 26, 18, 0.96) 0%, rgba(18, 16, 22, 0.98) 100%);
  box-shadow:
    inset 0 0 0 1px rgba(245, 208, 66, 0.34),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 8px 24px rgba(0, 0, 0, 0.72);
  pointer-events: auto;
}

.rg-forge-header-top {
  display: flex;
  align-items: center;
  gap: 12px;
}

.rg-forge-hearth-box {
  width: 52px;
  height: 52px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle, rgba(251, 113, 40, 0.28) 0%, #120f12 78%);
  border: 2px solid #f5d042;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 12px rgba(251, 113, 40, 0.35);
}

.rg-forge-hearth-icon {
  width: 48px;
  height: 48px;
}

.rg-forge-hearth-icon:not(.rg-spr-loaded) .rg-spr-fallback {
  font-size: 20px;
  color: #fb7128;
}

.rg-forge-title-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.rg-forge-subtitle {
  font-size: 10px;
  letter-spacing: 0.22em;
  color: #fbbf24;
}

.rg-forge-weapon-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.rg-forge-weapon-name {
  margin: 0;
  font-size: 19px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #fffdf0;
  text-shadow: 0 2px 0 #0f121a;
}

.rg-forge-el-badge,
.rg-forge-infused-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px 2px 5px;
  background: rgba(11, 14, 21, 0.9);
  border: 1px solid var(--rg-el-outline, #64748b);
  color: var(--rg-el-outline, #cbd5e1);
  font-size: 11px;
  font-weight: 700;
}

.rg-forge-infused-badge[data-infused="false"] {
  border-style: dashed;
  border-color: #64748b;
  color: #94a3b8;
}

.rg-forge-el-icon,
.rg-forge-orb-icon {
  width: 16px;
  height: 16px;
}

.rg-forge-coins-chip {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  background: linear-gradient(180deg, rgba(12, 74, 110, 0.55) 0%, rgba(11, 14, 21, 0.94) 100%);
  border: 2px solid #38bdf8;
  box-shadow: inset 0 0 0 1px #0f121a;
  flex-shrink: 0;
}

.rg-forge-coin-icon {
  width: 20px;
  height: 20px;
}

.rg-forge-coins-label {
  font-size: 11px;
  color: #bae6fd;
}

.rg-forge-coins-val {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 16px;
  font-weight: 800;
  color: #7dd3fc;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-forge-affix-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding-top: 6px;
  border-top: 1px solid rgba(217, 155, 56, 0.3);
}

.rg-forge-affix-title {
  font-size: 11px;
  font-weight: 700;
  color: #cbd5e1;
  flex-shrink: 0;
}

.rg-forge-affix-list {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.rg-forge-affix-empty {
  font-size: 11px;
  color: #94a3b8;
}

.rg-forge-affix-pill {
  padding: 1px 7px;
  background: linear-gradient(180deg, rgba(113, 63, 18, 0.85) 0%, rgba(67, 20, 7, 0.92) 100%);
  border: 1px solid #f5d042;
  color: #fef08a;
  font-size: 11px;
  font-weight: 700;
}

.rg-forge-options-wrap {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-x pan-y;
  padding: 3px 2px 5px 2px;
}

.rg-forge-options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 10px;
}

.rg-forge-empty {
  padding: 26px 14px;
  text-align: center;
  font-size: 13px;
  color: #94a3b8;
}

.rg-forge-empty[data-visible="false"] {
  display: none;
}

.rg-forge-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 11px 12px;
  min-height: 192px;
  text-align: left;
  font-family: inherit;
  color: #f8fafc;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  border-color: var(--rg-forge-kind-border, #f5d042);
  background: linear-gradient(180deg, rgba(32, 26, 28, 0.96) 0%, rgba(13, 15, 22, 0.98) 100%);
  box-shadow:
    inset 0 0 0 1px rgba(255, 253, 240, 0.14),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 6px 16px rgba(0, 0, 0, 0.62);
  transition: transform 90ms steps(2, end), border-color 100ms linear, box-shadow 100ms linear;
  outline: none;
}

.rg-forge-card:hover:not(:disabled),
.rg-forge-card:focus-visible:not(:disabled) {
  transform: translateY(-3px);
  border-color: #fffdf0;
  box-shadow:
    inset 0 0 0 1px var(--rg-forge-kind-border, #f5d042),
    0 0 0 2px #0f121a,
    0 0 18px rgba(245, 208, 66, 0.38);
}

.rg-forge-card[data-affordable="false"]:not([data-applied="true"]) {
  opacity: 0.56;
  filter: grayscale(0.55);
  border-color: #475569;
  cursor: not-allowed;
}

.rg-forge-card[data-applied="true"] {
  opacity: 0.78;
  border-color: #34d399;
  background: linear-gradient(180deg, rgba(16, 36, 32, 0.94) 0%, rgba(11, 18, 22, 0.96) 100%);
  cursor: default;
}

.rg-forge-card-top {
  display: flex;
  align-items: center;
  gap: 5px;
}

.rg-forge-kind-tag {
  padding: 1px 6px;
  background: var(--rg-forge-kind-bg, rgba(113, 63, 18, 0.9));
  border: 1px solid var(--rg-forge-kind-border, #f5d042);
  color: var(--rg-forge-kind-text, #fef08a);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.05em;
}

.rg-forge-card-el {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 5px 1px 3px;
  background: rgba(11, 14, 21, 0.88);
  border: 1px solid var(--rg-el-outline, #64748b);
  color: var(--rg-el-outline, #cbd5e1);
  font-size: 10px;
  font-weight: 700;
}

.rg-forge-card-el-icon {
  width: 13px;
  height: 13px;
}

.rg-forge-card-cost {
  margin-left: auto;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 800;
  color: #7dd3fc;
}

.rg-forge-card[data-applied="true"] .rg-forge-card-cost {
  color: #6ee7b7;
}

.rg-forge-card[data-affordable="false"]:not([data-applied="true"]) .rg-forge-card-cost {
  color: #fca5a5;
}

.rg-forge-card-hero {
  display: flex;
  align-items: center;
  gap: 10px;
}

.rg-forge-card-icon-box {
  width: 48px;
  height: 48px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle, rgba(245, 208, 66, 0.14) 0%, #0d111a 78%);
  border: 2px solid var(--rg-forge-kind-border, #f5d042);
  box-shadow: inset 0 0 0 1px #0f121a;
}

.rg-forge-card-icon {
  width: 32px;
  height: 32px;
}

.rg-forge-card-icon:not(.rg-spr-loaded) .rg-spr-fallback {
  font-size: 18px;
  color: var(--rg-forge-kind-text, #fef08a);
}

.rg-forge-card-name {
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.05em;
  color: #fffdf0;
  text-shadow: 0 2px 0 #0f121a;
}

.rg-forge-card-desc {
  flex: 1;
  font-size: 12px;
  line-height: 1.48;
  color: #e2e8f0;
  padding: 7px 9px;
  background: rgba(9, 11, 17, 0.74);
  border: 1px solid rgba(148, 163, 184, 0.2);
}

.rg-forge-card-cta {
  margin-top: auto;
  min-height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px 8px;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #fffdf0;
  background: linear-gradient(180deg, rgba(161, 98, 7, 0.82) 0%, rgba(92, 53, 12, 0.92) 100%);
  border: 1px solid var(--rg-forge-kind-border, #f5d042);
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-forge-card[data-applied="true"] .rg-forge-card-cta {
  background: rgba(6, 78, 59, 0.78);
  border-color: #34d399;
  color: #a7f3d0;
}

.rg-forge-card[data-affordable="false"]:not([data-applied="true"]) .rg-forge-card-cta {
  background: rgba(30, 41, 59, 0.85);
  border-color: #475569;
  color: #94a3b8;
}

.rg-forge-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 14px;
  flex-shrink: 0;
  pointer-events: auto;
}

.rg-forge-footer-hint {
  font-size: 11px;
  color: #cbd5e1;
  line-height: 1.35;
}

.rg-forge-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.rg-forge-reroll-btn,
.rg-forge-close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 44px;
  min-height: 44px;
  padding: 6px 14px;
  font-size: 13px;
  pointer-events: auto;
  touch-action: manipulation;
}

.rg-forge-reroll-btn {
  border-color: #fb7128;
  background: linear-gradient(180deg, rgba(124, 45, 18, 0.92) 0%, rgba(67, 20, 7, 0.96) 100%);
  color: #fed7aa;
}

.rg-forge-reroll-btn:hover:not(:disabled) {
  border-color: #f5d042;
  color: #fffdf0;
}

.rg-forge-reroll-btn:disabled {
  opacity: 0.48;
  filter: grayscale(0.65);
  cursor: not-allowed;
}

.rg-forge-reroll-cost {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 800;
  color: #7dd3fc;
}

/* ==================== 20. Mobile Landscape Overrides for V11-UI-02 ==================== */
.rg-hud-root.rg-touch-layout .rg-gen-link-bar {
  min-width: 200px;
  padding: 4px 8px;
  gap: 3px;
}

.rg-hud-root.rg-touch-layout .rg-gen-link-title {
  font-size: 11px;
}

.rg-hud-root.rg-touch-layout .rg-gen-link-summary {
  display: none;
}

.rg-hud-root.rg-touch-layout .rg-anomalies-strip {
  max-width: 190px;
  gap: 3px;
}

.rg-hud-root.rg-touch-layout .rg-anomaly-badge {
  padding: 2px 4px;
}

.rg-hud-root.rg-touch-layout .rg-anomaly-name {
  font-size: 9px;
}

.rg-hud-root.rg-touch-layout .rg-forge-overlay,
.rg-forge-overlay[data-touch="true"] {
  padding:
    calc(6px + var(--rg-safe-top))
    calc(10px + var(--rg-safe-right))
    calc(6px + var(--rg-safe-bottom))
    calc(10px + var(--rg-safe-left));
}

.rg-hud-root.rg-touch-layout .rg-forge-shell,
.rg-forge-overlay[data-touch="true"] .rg-forge-shell {
  gap: 6px;
  max-height: calc(100vh - 12px - var(--rg-safe-top) - var(--rg-safe-bottom));
  max-height: calc(100dvh - 12px - var(--rg-safe-top) - var(--rg-safe-bottom));
}

.rg-hud-root.rg-touch-layout .rg-forge-card-cta,
.rg-forge-overlay[data-touch="true"] .rg-forge-card-cta {
  min-height: 44px;
}

@media (max-height: 460px) {
  .rg-forge-overlay {
    padding:
      calc(5px + var(--rg-safe-top))
      calc(8px + var(--rg-safe-right))
      calc(5px + var(--rg-safe-bottom))
      calc(8px + var(--rg-safe-left));
  }

  .rg-forge-shell {
    gap: 6px;
    max-height: calc(100vh - 10px - var(--rg-safe-top) - var(--rg-safe-bottom));
    max-height: calc(100dvh - 10px - var(--rg-safe-top) - var(--rg-safe-bottom));
  }

  .rg-forge-header {
    padding: 6px 10px;
    gap: 4px;
  }

  .rg-forge-hearth-box {
    width: 34px;
    height: 34px;
  }

  .rg-forge-hearth-icon {
    width: 30px;
    height: 30px;
  }

  .rg-forge-subtitle {
    display: none;
  }

  .rg-forge-weapon-name {
    font-size: 14px;
  }

  .rg-forge-coins-chip {
    padding: 3px 8px;
  }

  .rg-forge-coins-val {
    font-size: 13px;
  }

  .rg-forge-affix-bar {
    padding-top: 3px;
  }

  .rg-forge-options {
    grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
    gap: 7px;
  }

  .rg-forge-card {
    min-height: 136px;
    padding: 7px 9px;
    gap: 5px;
  }

  .rg-forge-card-icon-box {
    width: 36px;
    height: 36px;
  }

  .rg-forge-card-icon {
    width: 28px;
    height: 28px;
  }

  .rg-forge-card-name {
    font-size: 13px;
  }

  .rg-forge-card-desc {
    font-size: 10px;
    line-height: 1.35;
    padding: 4px 6px;
  }

  .rg-forge-card-cta {
    min-height: 44px;
    font-size: 11px;
  }

  .rg-forge-footer {
    padding: 5px 10px;
  }

  .rg-forge-footer-hint {
    font-size: 10px;
  }

  .rg-hub-mode-section {
    padding: 5px 8px;
    gap: 4px;
  }

  .rg-hub-mode-bar {
    gap: 5px;
  }

  .rg-hub-mode-btn {
    min-height: 44px;
    padding: 4px 6px;
  }

  .rg-hub-mode-title {
    font-size: 12px;
  }

  .rg-hub-mode-desc {
    display: none;
  }

  .rg-hub-daily-box {
    padding: 4px 7px;
    gap: 4px;
  }

  .rg-hub-daily-records {
    max-height: 54px;
  }
}

/* ==================== 21. V12-UI-01: Encounter Choice Scroll Overlay ==================== */
.rg-skill-interact[data-kind="encounter"] {
  border-color: #5eead4;
  background: linear-gradient(180deg, rgba(17, 94, 89, 0.94) 0%, rgba(12, 34, 42, 0.96) 100%);
}

.rg-encounter-overlay {
  position: fixed;
  inset: 0;
  z-index: 230;
  display: none;
  align-items: center;
  justify-content: center;
  padding:
    calc(12px + var(--rg-safe-top))
    calc(14px + var(--rg-safe-right))
    calc(12px + var(--rg-safe-bottom))
    calc(14px + var(--rg-safe-left));
  background:
    radial-gradient(circle at 50% 18%, rgba(20, 184, 166, 0.2) 0%, rgba(15, 16, 28, 0.94) 52%, rgba(6, 8, 14, 0.98) 100%);
  pointer-events: none;
  overflow: hidden;
}

.rg-encounter-overlay[data-visible="true"] {
  display: flex;
  pointer-events: auto;
}

.rg-enc-shell {
  width: min(760px, 100%);
  max-height: calc(100vh - 24px - var(--rg-safe-top) - var(--rg-safe-bottom));
  max-height: calc(100dvh - 24px - var(--rg-safe-top) - var(--rg-safe-bottom));
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  min-height: 0;
  border-color: #14b8a6;
  background: linear-gradient(180deg, rgba(19, 24, 38, 0.97) 0%, rgba(10, 13, 21, 0.99) 100%);
  box-shadow:
    inset 0 0 0 1px rgba(94, 234, 212, 0.28),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 12px 32px rgba(0, 0, 0, 0.8);
  pointer-events: auto;
}

.rg-enc-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 9px;
  border-bottom: 1px solid rgba(94, 234, 212, 0.3);
  flex-shrink: 0;
}

.rg-enc-emblem-box {
  width: 52px;
  height: 52px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle, rgba(94, 234, 212, 0.2) 0%, #0d121c 76%);
  border: 2px solid #5eead4;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 12px rgba(20, 184, 166, 0.32);
}

.rg-enc-emblem-icon {
  width: 36px;
  height: 36px;
}

.rg-enc-emblem-icon:not(.rg-spr-loaded) .rg-spr-fallback {
  font-size: 20px;
  color: #5eead4;
}

.rg-enc-head-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.rg-enc-subtitle {
  font-size: 10px;
  letter-spacing: 0.22em;
  color: #5eead4;
}

.rg-enc-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.rg-enc-title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #fffdf0;
  text-shadow: 0 2px 0 #0f121a;
}

.rg-enc-npc-badge {
  padding: 2px 8px;
  background: rgba(17, 94, 89, 0.85);
  border: 1px solid #5eead4;
  color: #ccfbf1;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
}

.rg-enc-npc-badge[data-visible="false"] {
  display: none;
}

.rg-enc-body-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 2px;
}

.rg-enc-desc {
  padding: 10px 12px;
  background: rgba(9, 12, 20, 0.86);
  border: 1px solid rgba(148, 163, 184, 0.3);
  border-left: 3px solid #f5d042;
  color: #e2e8f0;
  font-size: 13px;
  line-height: 1.62;
  letter-spacing: 0.03em;
}

.rg-enc-choices {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rg-enc-choices[data-visible="false"] {
  display: none;
}

.rg-enc-choice {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 54px;
  padding: 10px 12px;
  text-align: left;
  font-family: inherit;
  color: #f8fafc;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  border-color: var(--rg-enc-risk-border, #9a7420);
  background: linear-gradient(180deg, rgba(28, 34, 48, 0.94) 0%, rgba(13, 16, 25, 0.97) 100%);
  transition: transform 90ms steps(2, end), border-color 90ms linear, box-shadow 90ms linear;
  outline: none;
}

.rg-enc-choice:hover:not(:disabled),
.rg-enc-choice:focus-visible:not(:disabled) {
  transform: translateY(-2px);
  border-color: #fffdf0;
  box-shadow:
    inset 0 0 0 1px var(--rg-enc-risk-border, #f5d042),
    0 0 0 2px #0f121a,
    0 0 14px rgba(94, 234, 212, 0.3);
}

.rg-enc-choice[data-available="false"] {
  opacity: 0.54;
  filter: grayscale(0.6);
  border-color: #475569;
  cursor: not-allowed;
}

.rg-enc-choice-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.rg-enc-choice-label {
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.05em;
  color: #fffdf0;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-enc-risk-tag {
  flex-shrink: 0;
  padding: 2px 7px;
  background: var(--rg-enc-risk-bg, rgba(30, 41, 59, 0.9));
  border: 1px solid var(--rg-enc-risk-border, #94a3b8);
  color: var(--rg-enc-risk-text, #f8fafc);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.05em;
}

.rg-enc-choice-details {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.rg-enc-detail-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 12px;
  line-height: 1.4;
}

.rg-enc-detail-key {
  flex-shrink: 0;
  padding: 0 5px;
  background: rgba(15, 18, 26, 0.9);
  border: 1px solid rgba(148, 163, 184, 0.35);
  color: #94a3b8;
  font-size: 10px;
  font-weight: 700;
}

.rg-enc-cost-val {
  color: #fca5a5;
  font-weight: 700;
}

.rg-enc-cost-row[data-free="true"] .rg-enc-cost-val {
  color: #94a3b8;
  font-weight: 600;
}

.rg-enc-reward-val {
  color: #fde68a;
}

.rg-enc-disabled-reason {
  padding: 3px 8px;
  background: rgba(127, 29, 29, 0.72);
  border: 1px solid #ef4444;
  color: #fecaca;
  font-size: 11px;
  font-weight: 700;
}

.rg-enc-disabled-reason[data-visible="false"] {
  display: none;
}

.rg-enc-outcome-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
  background: linear-gradient(180deg, rgba(20, 40, 38, 0.92) 0%, rgba(11, 16, 24, 0.96) 100%);
  border: 2px solid #f5d042;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 18px rgba(245, 208, 66, 0.24);
}

.rg-enc-outcome-box[data-visible="false"] {
  display: none;
}

.rg-enc-outcome-heading {
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #f5d042;
  text-align: center;
}

.rg-enc-outcome-text {
  font-size: 14px;
  line-height: 1.65;
  color: #fffdf0;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-enc-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 8px;
  border-top: 1px solid rgba(148, 163, 184, 0.25);
  flex-shrink: 0;
}

.rg-enc-footer-hint {
  font-size: 11px;
  color: #94a3b8;
}

.rg-enc-close-btn {
  min-width: 140px;
  min-height: 44px;
  padding: 6px 18px;
  font-size: 14px;
  pointer-events: auto;
  touch-action: manipulation;
}

.rg-enc-close-btn[data-visible="false"] {
  display: none;
}

/* ==================== 22. V12-UI-01: Hub 4-Tab Nav, NPC Blessings, Codex & Achievements ==================== */
.rg-hub-nav {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  padding: 6px 10px;
  flex-shrink: 0;
  pointer-events: auto;
}

.rg-hub-nav-tab {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 44px;
  min-height: 44px;
  padding: 5px 10px;
  background: linear-gradient(180deg, rgba(22, 26, 37, 0.92) 0%, rgba(12, 15, 22, 0.96) 100%);
  border: 2px solid #475569;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 0 1px #0f121a;
  color: #cbd5e1;
  font-family: inherit;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  outline: none;
  transition: border-color 90ms linear, background 90ms linear;
}

.rg-hub-nav-tab:hover {
  border-color: #f5d042;
  color: #fffdf0;
}

.rg-hub-nav-tab[data-active="true"] {
  border-color: #f5d042;
  background: linear-gradient(180deg, rgba(113, 63, 18, 0.85) 0%, rgba(28, 22, 14, 0.96) 100%);
  color: #fffdf0;
  box-shadow:
    inset 0 0 0 1px rgba(255, 253, 240, 0.3),
    0 0 0 1px #0f121a,
    0 0 12px rgba(245, 208, 66, 0.3);
}

.rg-hub-nav-title {
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-hub-nav-sub {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10px;
  font-weight: 700;
  color: #94a3b8;
}

.rg-hub-nav-tab[data-active="true"] .rg-hub-nav-sub {
  color: #fde68a;
}

.rg-hub-tab-badge {
  position: absolute;
  top: -5px;
  right: -4px;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border-radius: 10px;
  background: #ef4444;
  border: 2px solid #0f121a;
  color: #fffdf0;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 800;
  line-height: 16px;
  text-align: center;
  box-shadow: 0 0 10px rgba(239, 68, 68, 0.7);
}

.rg-hub-tab-badge[data-visible="false"] {
  display: none;
}

.rg-hub-panels {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.rg-hub-tab-panel {
  display: none;
  flex: 1 1 auto;
  min-height: 0;
  flex-direction: column;
}

.rg-hub-tab-panel[data-active="true"] {
  display: flex;
}

.rg-hub-exp-scroll {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 4px;
}

.rg-hub-mode-top-row {
  display: flex;
  align-items: stretch;
  gap: 8px;
}

.rg-hub-mode-top-row .rg-hub-mode-bar {
  flex: 1 1 auto;
}

.rg-hub-training-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 158px;
  min-height: 44px;
  padding: 6px 12px;
  background: linear-gradient(180deg, rgba(6, 78, 59, 0.94) 0%, rgba(12, 34, 30, 0.98) 100%);
  border: 2px solid #34d399;
  box-shadow:
    inset 0 0 0 1px rgba(232, 255, 241, 0.25),
    0 0 0 1px #0f121a,
    0 0 12px rgba(52, 211, 153, 0.25);
  color: #fffdf0;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  flex-shrink: 0;
  outline: none;
  transition: transform 90ms steps(2, end), border-color 90ms linear;
}

.rg-hub-training-btn:hover,
.rg-hub-training-btn:focus-visible {
  border-color: #f5d042;
  transform: translateY(-1px);
}

.rg-hub-training-icon {
  width: 30px;
  height: 30px;
  flex-shrink: 0;
}

.rg-hub-training-copy {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.rg-hub-training-title {
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: #e8fff1;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-hub-training-sub {
  font-size: 10px;
  color: #6ee7b7;
}

.rg-hub-exp-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 0.85fr);
  gap: 10px;
  align-items: start;
}

.rg-hub-full-col {
  flex: 1 1 auto;
  min-height: 0;
}

.rg-hub-vault-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 8px;
}

/* Sect NPC Free Blessing Cards */
.rg-hub-npc-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rg-hub-npc-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 48px;
  padding: 9px 10px;
  text-align: left;
  font-family: inherit;
  color: #f8fafc;
  background: linear-gradient(180deg, rgba(24, 30, 44, 0.94) 0%, rgba(12, 16, 24, 0.97) 100%);
  border: 2px solid #475569;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 0 1px #0f121a;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  outline: none;
  transition: border-color 90ms linear, transform 90ms steps(2, end);
}

.rg-hub-npc-card:hover:not(:disabled) {
  border-color: #5eead4;
  transform: translateY(-1px);
}

.rg-hub-npc-card[data-selected="true"] {
  border-color: #f5d042;
  background: linear-gradient(180deg, rgba(46, 40, 22, 0.95) 0%, rgba(16, 20, 28, 0.98) 100%);
  box-shadow:
    inset 0 0 0 1px rgba(245, 208, 66, 0.35),
    0 0 0 1px #0f121a,
    0 0 12px rgba(245, 208, 66, 0.32);
}

.rg-hub-npc-card[data-rescued="false"] {
  opacity: 0.58;
  border-style: dashed;
  border-color: #475569;
  cursor: not-allowed;
}

.rg-hub-npc-card[data-rescued="false"] .rg-hub-npc-portrait {
  filter: brightness(0) saturate(0) opacity(0.6);
}

.rg-hub-npc-top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.rg-hub-npc-portrait-box {
  width: 42px;
  height: 42px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(9, 12, 20, 0.92);
  border: 2px solid #5eead4;
  box-shadow: inset 0 0 0 1px #0f121a;
}

.rg-hub-npc-card[data-rescued="false"] .rg-hub-npc-portrait-box {
  border-color: #475569;
}

.rg-hub-npc-portrait {
  width: 32px;
  height: 32px;
}

.rg-hub-npc-head {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.rg-hub-npc-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.rg-hub-npc-name {
  font-size: 13px;
  font-weight: 800;
  color: #fffdf0;
}

.rg-hub-npc-title {
  padding: 1px 5px;
  background: rgba(17, 94, 89, 0.72);
  border: 1px solid #5eead4;
  color: #ccfbf1;
  font-size: 10px;
  font-weight: 700;
}

.rg-hub-npc-status {
  margin-left: auto;
  padding: 1px 6px;
  background: rgba(15, 23, 42, 0.9);
  border: 1px solid #64748b;
  color: #cbd5e1;
  font-size: 10px;
  font-weight: 700;
  white-space: nowrap;
}

.rg-hub-npc-card[data-selected="true"] .rg-hub-npc-status {
  background: #713f12;
  border-color: #f5d042;
  color: #fef08a;
}

.rg-hub-npc-blessing-name {
  font-size: 12px;
  font-weight: 700;
  color: #f5d042;
}

.rg-hub-npc-blessing-desc {
  font-size: 11px;
  line-height: 1.4;
  color: #cbd5e1;
}

/* Myriad Codex Tab */
.rg-hub-codex-header {
  display: flex;
  flex-direction: column;
  gap: 7px;
  flex-shrink: 0;
}

.rg-hub-codex-progress-text {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
  font-weight: 800;
  color: #fde68a;
}

.rg-hub-codex-bar-track {
  width: 100%;
  height: 7px;
  background: #0b0d12;
  border: 1px solid rgba(245, 208, 66, 0.38);
  overflow: hidden;
}

.rg-hub-codex-bar-fill {
  height: 100%;
  width: 0%;
  background: linear-gradient(90deg, #14b8a6 0%, #34d399 55%, #f5d042 100%);
}

.rg-hub-codex-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.rg-hub-codex-filter-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 44px;
  min-height: 36px;
  padding: 4px 10px;
  background: rgba(15, 19, 28, 0.92);
  border: 2px solid #475569;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  outline: none;
}

.rg-hub-codex-filter-btn:hover {
  border-color: var(--rg-codex-accent, #f5d042);
  color: #fffdf0;
}

.rg-hub-codex-filter-btn[data-selected="true"] {
  border-color: var(--rg-codex-accent, #f5d042);
  background: rgba(34, 40, 56, 0.96);
  color: #fffdf0;
  box-shadow: inset 0 0 0 1px rgba(255, 253, 240, 0.2);
}

.rg-hub-codex-filter-count {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10px;
  color: #94a3b8;
}

.rg-hub-codex-filter-btn[data-selected="true"] .rg-hub-codex-filter-count {
  color: var(--rg-codex-accent, #f5d042);
}

.rg-hub-codex-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 8px;
}

.rg-hub-codex-card {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 8px 10px;
  background: linear-gradient(180deg, rgba(22, 26, 38, 0.94) 0%, rgba(12, 15, 22, 0.97) 100%);
  border: 2px solid #475569;
  box-shadow: inset 0 0 0 1px #0f121a;
}

.rg-hub-codex-card[data-discovered="true"] {
  border-color: rgba(217, 155, 56, 0.72);
}

.rg-hub-codex-card[data-discovered="false"] {
  opacity: 0.68;
  border-style: dashed;
  border-color: #334155;
}

.rg-hub-codex-icon-box {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(9, 11, 17, 0.92);
  border: 1px solid rgba(148, 163, 184, 0.3);
  overflow: hidden;
}

.rg-hub-codex-card[data-discovered="false"] .rg-hub-codex-icon {
  filter: brightness(0) saturate(0) opacity(0.55);
}

.rg-hub-codex-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.rg-hub-codex-head {
  display: flex;
  align-items: center;
  gap: 5px;
}

.rg-hub-codex-cat {
  padding: 0 5px;
  background: rgba(9, 11, 17, 0.9);
  border: 1px solid var(--rg-codex-cat, #94a3b8);
  color: var(--rg-codex-cat, #94a3b8);
  font-size: 10px;
  font-weight: 700;
}

.rg-hub-codex-el {
  padding: 0 4px;
  background: var(--rg-el-dark, #334155);
  border: 1px solid var(--rg-el-outline, #64748b);
  color: #fffdf0;
  font-size: 10px;
  font-weight: 700;
}

.rg-hub-codex-count {
  margin-left: auto;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10px;
  color: #94a3b8;
}

.rg-hub-codex-name {
  font-size: 13px;
  font-weight: 800;
  color: #fffdf0;
}

.rg-hub-codex-card[data-discovered="false"] .rg-hub-codex-name {
  color: #94a3b8;
  letter-spacing: 0.14em;
}

.rg-hub-codex-summary {
  font-size: 11px;
  line-height: 1.38;
  color: #cbd5e1;
}

/* Achievements Hall Tab */
.rg-hub-ach-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.rg-hub-ach-unclaimed-chip {
  padding: 2px 8px;
  background: rgba(127, 29, 29, 0.88);
  border: 1px solid #ef4444;
  color: #fecaca;
  font-size: 11px;
  font-weight: 800;
}

.rg-hub-ach-unclaimed-chip[data-visible="false"] {
  display: none;
}

.rg-hub-ach-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rg-hub-ach-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 11px;
  background: linear-gradient(180deg, rgba(22, 26, 38, 0.94) 0%, rgba(12, 15, 22, 0.97) 100%);
  border: 2px solid #475569;
  box-shadow: inset 0 0 0 1px #0f121a;
}

.rg-hub-ach-card[data-state="claimable"] {
  border-color: #f5d042;
  background: linear-gradient(180deg, rgba(56, 44, 18, 0.95) 0%, rgba(18, 20, 28, 0.98) 100%);
  box-shadow:
    inset 0 0 0 1px rgba(245, 208, 66, 0.36),
    0 0 14px rgba(245, 208, 66, 0.28);
}

.rg-hub-ach-card[data-state="claimed"] {
  border-color: #0f766e;
  opacity: 0.85;
}

.rg-hub-ach-icon-box {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(9, 11, 17, 0.92);
  border: 2px solid #64748b;
}

.rg-hub-ach-card[data-state="claimable"] .rg-hub-ach-icon-box {
  border-color: #f5d042;
}

.rg-hub-ach-card[data-state="claimed"] .rg-hub-ach-icon-box {
  border-color: #34d399;
}

.rg-hub-ach-icon {
  width: 32px;
  height: 32px;
}

.rg-hub-ach-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.rg-hub-ach-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.rg-hub-ach-cat {
  padding: 1px 5px;
  background: rgba(9, 11, 17, 0.9);
  border: 1px solid var(--rg-ach-cat, #f5d042);
  color: var(--rg-ach-cat, #f5d042);
  font-size: 10px;
  font-weight: 700;
}

.rg-hub-ach-name {
  font-size: 14px;
  font-weight: 800;
  color: #fffdf0;
}

.rg-hub-ach-reward {
  margin-left: auto;
  padding: 1px 7px;
  background: rgba(113, 63, 18, 0.85);
  border: 1px solid #f5d042;
  color: #fef08a;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 800;
}

.rg-hub-ach-desc {
  font-size: 11px;
  color: #cbd5e1;
  line-height: 1.38;
}

.rg-hub-ach-prog-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.rg-hub-ach-prog-track {
  flex: 1;
  height: 6px;
  background: #0b0d12;
  border: 1px solid rgba(148, 163, 184, 0.3);
  overflow: hidden;
}

.rg-hub-ach-prog-fill {
  height: 100%;
  width: 0%;
  background: linear-gradient(90deg, #38bdf8 0%, #34d399 100%);
}

.rg-hub-ach-card[data-state="claimable"] .rg-hub-ach-prog-fill {
  background: linear-gradient(90deg, #f5d042 0%, #fffdf0 100%);
}

.rg-hub-ach-prog-text {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
  color: #cbd5e1;
  min-width: 52px;
  text-align: right;
}

.rg-hub-ach-action {
  flex-shrink: 0;
  display: flex;
  align-items: center;
}

.rg-hub-ach-status {
  padding: 5px 10px;
  background: rgba(9, 11, 17, 0.9);
  border: 1px solid #475569;
  color: #94a3b8;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.rg-hub-ach-card[data-state="claimed"] .rg-hub-ach-status {
  background: rgba(6, 78, 59, 0.78);
  border-color: #34d399;
  color: #a7f3d0;
}

.rg-hub-ach-status[data-visible="false"] {
  display: none;
}

.rg-hub-ach-claim-btn {
  min-width: 96px;
  min-height: 44px;
  padding: 6px 14px;
  font-size: 12px;
  pointer-events: auto;
  touch-action: manipulation;
}

.rg-hub-ach-claim-btn[data-visible="false"] {
  display: none;
}

/* ==================== 23. V12-UI-01: Training DPS Panel & Gamepad Ready Badge ==================== */
.rg-gamepad-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  background: linear-gradient(180deg, rgba(17, 94, 89, 0.92) 0%, rgba(12, 34, 38, 0.96) 100%);
  border: 2px solid #5eead4;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 0 2px #0f121a;
  color: #ccfbf1;
  font-size: 11px;
  font-weight: 700;
  pointer-events: none;
}

.rg-gamepad-badge[data-visible="false"] {
  display: none;
}

.rg-gamepad-glyph {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  background: #0f121a;
  border: 1px solid #5eead4;
  color: #5eead4;
  font-size: 10px;
  font-weight: 800;
}

.rg-controls-gamepad-box {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed rgba(94, 234, 212, 0.4);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rg-controls-gamepad-box[data-visible="false"] {
  display: none;
}

.rg-controls-gamepad-title {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #5eead4;
  text-align: center;
}

.rg-training-panel {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: min(560px, 68vw);
  padding: 8px 11px;
  background: linear-gradient(180deg, rgba(16, 22, 32, 0.86) 0%, rgba(10, 14, 22, 0.9) 100%);
  border-color: #34d399;
  box-shadow:
    inset 0 0 0 1px rgba(52, 211, 153, 0.24),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 6px 18px rgba(0, 0, 0, 0.62);
  pointer-events: auto;
}

.rg-training-panel[data-visible="false"] {
  display: none;
}

.rg-training-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 10px;
}

.rg-training-metrics {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
}

.rg-training-metric {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.rg-training-metric-label {
  font-size: 9px;
  color: #94a3b8;
  letter-spacing: 0.05em;
}

.rg-training-metric-val {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 14px;
  font-weight: 800;
  color: #f8fafc;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-training-dps-main {
  font-size: 16px;
  color: #f5d042;
}

.rg-training-dps-peak {
  color: #fb7128;
}

.rg-training-dummy-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px 3px 5px;
  background: rgba(11, 14, 21, 0.92);
  border: 1px solid var(--rg-el-outline, #94a3b8);
  color: var(--rg-el-outline, #cbd5e1);
  font-size: 11px;
  font-weight: 800;
  white-space: nowrap;
}

.rg-training-dummy-el-icon {
  width: 16px;
  height: 16px;
}

.rg-training-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.rg-training-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  padding: 4px 10px;
  background: linear-gradient(180deg, rgba(28, 36, 52, 0.94) 0%, rgba(14, 18, 28, 0.96) 100%);
  border: 2px solid #9a7420;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 0 1px #0f121a;
  color: #fffdf0;
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  outline: none;
}

.rg-training-btn:hover {
  border-color: #f5d042;
}

.rg-training-btn-el {
  border-color: #34d399;
  color: #a7f3d0;
}

.rg-training-btn-hub {
  margin-left: auto;
  border-color: #64748b;
  color: #cbd5e1;
}

.rg-training-weapons {
  display: flex;
  align-items: center;
  gap: 5px;
  overflow-x: auto;
  padding-bottom: 2px;
  touch-action: pan-x;
}

.rg-training-wpn-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 28px;
  padding: 2px 8px;
  background: rgba(12, 16, 24, 0.92);
  border: 1px solid #475569;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  flex-shrink: 0;
  outline: none;
}

.rg-training-wpn-btn:hover {
  border-color: var(--rg-el-outline, #f5d042);
  color: #fffdf0;
}

.rg-training-wpn-btn[data-active="true"] {
  border-color: var(--rg-el-outline, #f5d042);
  background: var(--rg-el-dark, #713f12);
  color: #fffdf0;
  box-shadow: 0 0 8px rgba(245, 208, 66, 0.35);
}

.rg-training-wpn-el {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 15px;
  height: 15px;
  background: var(--rg-el-dark, #334155);
  border: 1px solid var(--rg-el-outline, #94a3b8);
  color: #fffdf0;
  font-size: 9px;
  font-weight: 800;
}

/* ==================== 24. Mobile Landscape Overrides for V12-UI-01 ==================== */
@media (max-width: 820px) {
  .rg-hub-exp-grid {
    grid-template-columns: 1fr;
  }

  .rg-hub-mode-top-row {
    flex-direction: column;
  }
}

.rg-hud-root.rg-touch-layout .rg-training-btn,
.rg-hud-root.rg-touch-layout .rg-hub-codex-filter-btn {
  min-height: 44px;
}

.rg-hud-root.rg-touch-layout .rg-training-panel {
  width: min(440px, 60vw);
  padding: 5px 8px;
  gap: 4px;
}

@media (max-height: 460px) {
  .rg-encounter-overlay {
    padding:
      calc(5px + var(--rg-safe-top))
      calc(8px + var(--rg-safe-right))
      calc(5px + var(--rg-safe-bottom))
      calc(8px + var(--rg-safe-left));
  }

  .rg-enc-shell {
    gap: 6px;
    padding: 8px 11px;
    max-height: calc(100vh - 10px - var(--rg-safe-top) - var(--rg-safe-bottom));
    max-height: calc(100dvh - 10px - var(--rg-safe-top) - var(--rg-safe-bottom));
  }

  .rg-enc-emblem-box {
    width: 36px;
    height: 36px;
  }

  .rg-enc-emblem-icon {
    width: 28px;
    height: 28px;
  }

  .rg-enc-subtitle {
    display: none;
  }

  .rg-enc-title {
    font-size: 15px;
  }

  .rg-enc-desc {
    padding: 6px 9px;
    font-size: 11px;
    line-height: 1.42;
  }

  .rg-enc-choice {
    min-height: 44px;
    padding: 7px 10px;
    gap: 4px;
  }

  .rg-enc-choice-label {
    font-size: 12px;
  }

  .rg-enc-detail-row {
    font-size: 10px;
  }

  .rg-hub-nav {
    padding: 4px 6px;
    gap: 5px;
  }

  .rg-hub-nav-tab {
    min-height: 44px;
    padding: 3px 6px;
  }

  .rg-hub-nav-title {
    font-size: 12px;
  }

  .rg-hub-nav-sub {
    font-size: 9px;
  }

  .rg-hub-training-btn {
    min-height: 44px;
    padding: 4px 8px;
  }

  .rg-training-panel {
    width: min(420px, 56vw);
    padding: 5px 8px;
    gap: 4px;
  }

  .rg-training-metric-val {
    font-size: 12px;
  }

  .rg-training-dps-main {
    font-size: 14px;
  }
}

/* ==================== 25. V12-UI-02: Secret Floor 4, Chaos Rift, 3-Phase Boss & True Ending ==================== */
@keyframes rg-chaos-rift-pulse {
  0%, 100% {
    box-shadow:
      inset 0 0 0 1px rgba(245, 208, 66, 0.55),
      0 0 0 2px #0f121a,
      0 0 14px rgba(192, 132, 252, 0.72),
      0 0 24px rgba(245, 208, 66, 0.32);
  }
  50% {
    box-shadow:
      inset 0 0 0 1px rgba(255, 253, 240, 0.8),
      0 0 0 2px #0f121a,
      0 0 22px rgba(245, 208, 66, 0.82),
      0 0 32px rgba(168, 85, 247, 0.65);
  }
}

/* Secret Floor 4 Top-Right Floor Pill Purple-Gold Void Aura */
.rg-floor-pill[data-secret-floor="true"] {
  background: linear-gradient(180deg, rgba(46, 16, 101, 0.96) 0%, rgba(18, 14, 29, 0.98) 100%);
  border-color: #c084fc;
  color: #fef08a;
  box-shadow:
    inset 0 0 0 1px rgba(245, 208, 66, 0.45),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 0 14px rgba(192, 132, 252, 0.55);
}

.rg-floor-pill[data-secret-floor="true"] .rg-floor-rooms {
  color: #e9d5ff;
}

/* Lightweight Chaos Rift Available Badge (Non-intrusive, pointer-events: none) */
.rg-chaos-rift-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: linear-gradient(90deg, rgba(46, 16, 101, 0.95) 0%, rgba(88, 28, 135, 0.92) 55%, rgba(113, 63, 18, 0.92) 100%);
  border: 2px solid #f5d042;
  color: #fef08a;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-shadow: 1px 1px 0 #0f121a;
  pointer-events: none;
  animation: rg-chaos-rift-pulse 1.8s ease-in-out infinite;
}

.rg-chaos-rift-badge[data-visible="false"] {
  display: none;
}

.rg-chaos-rift-icon {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
}

.rg-chaos-rift-icon:not(.rg-spr-loaded) .rg-spr-fallback {
  font-size: 10px;
  color: #f5d042;
}

.rg-chaos-rift-text {
  white-space: nowrap;
}

/* Touch Controls Chaos Rift Interact Button Shimmering Purple-Gold State */
.rg-skill-interact[data-kind="chaos_rift"] {
  border-color: #f5d042;
  background: linear-gradient(180deg, rgba(126, 34, 206, 0.96) 0%, rgba(46, 16, 101, 0.98) 100%);
  color: #fef08a;
  animation: rg-chaos-rift-pulse 1.5s ease-in-out infinite;
}

.rg-skill-interact[data-kind="chaos_rift"] .rg-interact-label {
  color: #fef08a;
  text-shadow: 0 1px 2px #0f121a, 0 0 6px rgba(192, 132, 252, 0.85);
}

/* 3-Phase Boss Bar Phase Divider Ticks & Taichu Chaos Sovereign Styling */
.rg-boss-phase-ticks {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.rg-boss-phase-tick {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  margin-left: -1px;
  background: rgba(15, 18, 26, 0.9);
  box-shadow: 1px 0 0 rgba(255, 253, 240, 0.45);
}

.rg-boss-panel[data-chaos-boss="true"] {
  border-color: #c084fc;
  background: linear-gradient(180deg, rgba(38, 18, 72, 0.96) 0%, rgba(15, 11, 26, 0.98) 100%);
  box-shadow:
    inset 0 0 0 1px rgba(245, 208, 66, 0.45),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 6px 22px rgba(126, 34, 206, 0.52);
}

.rg-boss-panel[data-chaos-boss="true"] .rg-boss-name {
  color: #fef08a;
  text-shadow: 0 2px 0 #0f121a, 0 0 10px rgba(192, 132, 252, 0.72);
}

.rg-boss-panel[data-chaos-boss="true"] .rg-boss-bar-wrap {
  border-color: #a855f7;
  background: #0c0716;
}

.rg-boss-panel[data-chaos-boss="true"] .rg-boss-hp-fill {
  background: linear-gradient(90deg, #7e22ce 0%, #c084fc 48%, #f5d042 100%);
}

.rg-boss-pip[data-current="true"] {
  border-color: #fffdf0;
  transform: scale(1.15);
}

.rg-boss-panel[data-chaos-boss="true"] .rg-boss-pip[data-active="true"] {
  background: #f5d042;
  box-shadow: 0 0 6px rgba(192, 132, 252, 0.95);
}

/* True Ending Purple-Gold Sovereign Victory Modal */
.rg-modal-card[data-true-ending="true"] {
  border-color: #f5d042;
  background:
    radial-gradient(circle at 50% 0%, rgba(168, 85, 247, 0.28) 0%, rgba(24, 15, 44, 0.97) 48%, rgba(11, 8, 20, 0.99) 100%);
  box-shadow:
    inset 0 0 0 1px rgba(192, 132, 252, 0.65),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 0 38px rgba(192, 132, 252, 0.58),
    0 0 64px rgba(245, 208, 66, 0.32);
}

.rg-modal-card[data-true-ending="true"] .rg-modal-subtitle {
  color: #e9d5ff;
  text-shadow: 0 0 8px rgba(192, 132, 252, 0.65);
}

.rg-modal-card[data-true-ending="true"] .rg-modal-title {
  color: #fef08a;
  text-shadow: 0 3px 0 #0f121a, 0 0 16px rgba(192, 132, 252, 0.85);
}

.rg-ascension-seal-icon {
  display: none;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  background-color: rgba(46, 16, 101, 0.92);
  border: 2px solid #f5d042;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 12px rgba(192, 132, 252, 0.72);
}

.rg-ascension-banner[data-true-ending="true"] {
  background: linear-gradient(90deg, rgba(88, 28, 135, 0.88) 0%, rgba(126, 34, 206, 0.62) 52%, rgba(161, 98, 7, 0.72) 100%);
  border-color: #f5d042;
  box-shadow:
    inset 0 0 0 1px rgba(233, 213, 255, 0.4),
    0 0 20px rgba(192, 132, 252, 0.45);
}

.rg-ascension-banner[data-true-ending="true"] .rg-ascension-crest {
  display: none;
}

.rg-ascension-banner[data-true-ending="true"] .rg-ascension-seal-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.rg-ascension-banner[data-true-ending="true"] .rg-ascension-title {
  color: #fef08a;
}

.rg-ascension-banner[data-true-ending="true"] .rg-ascension-desc {
  color: #f3e8ff;
}

.rg-flawless-badge[data-true-ending="true"][data-achieved="true"] {
  border-color: #c084fc;
  background: linear-gradient(90deg, rgba(88, 28, 135, 0.72) 0%, rgba(113, 63, 18, 0.52) 100%);
  box-shadow: inset 0 0 0 1px rgba(245, 208, 66, 0.45), 0 0 14px rgba(192, 132, 252, 0.4);
}

/* Hub Header True Ending Sovereign Seal (破界圣尊 ×N) */
.rg-hub-brand-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.rg-hub-sovereign-seal {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px 2px 6px;
  background: linear-gradient(90deg, rgba(88, 28, 135, 0.94) 0%, rgba(113, 63, 18, 0.92) 100%);
  border: 2px solid #f5d042;
  box-shadow:
    inset 0 0 0 1px rgba(233, 213, 255, 0.35),
    0 0 12px rgba(192, 132, 252, 0.55);
  color: #fef08a;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-hub-sovereign-seal[data-visible="false"] {
  display: none;
}

.rg-hub-sovereign-icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}

.rg-hub-sovereign-icon:not(.rg-spr-loaded) .rg-spr-fallback {
  font-size: 10px;
  color: #fef08a;
}

.rg-hub-sovereign-text {
  white-space: nowrap;
}

/* Codex Secret Boss & Hidden Ultimate Achievements Styling */
.rg-hub-codex-card[data-secret-boss="true"][data-discovered="true"] {
  border-color: #c084fc;
  background: linear-gradient(180deg, rgba(46, 16, 101, 0.88) 0%, rgba(15, 11, 26, 0.96) 100%);
  box-shadow: inset 0 0 0 1px rgba(245, 208, 66, 0.38), 0 0 12px rgba(192, 132, 252, 0.32);
}

.rg-hub-codex-card[data-secret-boss="true"][data-discovered="true"] .rg-hub-codex-name {
  color: #fef08a;
}

.rg-hub-ach-card[data-hidden="true"] {
  opacity: 0.72;
  border-style: dashed;
  border-color: #581c87;
  background: linear-gradient(180deg, rgba(24, 16, 38, 0.92) 0%, rgba(10, 9, 18, 0.96) 100%);
}

.rg-hub-ach-card[data-hidden="true"] .rg-hub-ach-icon {
  filter: brightness(0) saturate(0) opacity(0.5);
}

.rg-hub-ach-card[data-hidden="true"] .rg-hub-ach-name {
  color: #c084fc;
  letter-spacing: 0.14em;
}

.rg-hub-ach-card[data-ultimate="true"][data-hidden="false"] {
  border-color: #c084fc;
  background: linear-gradient(180deg, rgba(59, 20, 108, 0.92) 0%, rgba(20, 14, 34, 0.97) 100%);
  box-shadow: inset 0 0 0 1px rgba(245, 208, 66, 0.45), 0 0 14px rgba(192, 132, 252, 0.35);
}

.rg-hub-ach-card[data-ultimate="true"][data-hidden="false"] .rg-hub-ach-icon-box {
  border-color: #f5d042;
}

/* Mobile Landscape Compact Overrides for V12-UI-02 */
.rg-hud-root.rg-touch-layout .rg-chaos-rift-badge {
  padding: 2px 7px;
  font-size: 10px;
}

.rg-hud-root.rg-touch-layout .rg-chaos-rift-icon {
  width: 14px;
  height: 14px;
}

@media (max-height: 460px) {
  .rg-modal-card[data-true-ending="true"] {
    padding: 10px 14px;
    gap: 8px;
  }

  .rg-modal-card[data-true-ending="true"] .rg-modal-title {
    font-size: 17px;
    letter-spacing: 0.1em;
  }

  .rg-ascension-seal-icon {
    width: 24px;
    height: 24px;
  }

  .rg-hub-sovereign-seal {
    padding: 1px 6px 1px 4px;
    font-size: 10px;
  }

  .rg-chaos-rift-badge {
    padding: 2px 7px;
    font-size: 10px;
  }
}

/* ==================== 26. V13-UI-01: Hub Spirit Pets, Forge God Weapon Fusion & Active Pet HUD ==================== */

/* --- 26.1 Hub Five-Element Spirit Pet Contract Zone --- */
.rg-hub-pet-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border-color: #d99b38;
  background: linear-gradient(180deg, rgba(25, 23, 36, 0.95) 0%, rgba(13, 16, 24, 0.97) 100%);
}

.rg-hub-pet-section[data-visible="false"] {
  display: none;
}

.rg-hub-pet-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.rg-hub-pet-title-group {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
}

.rg-hub-pet-clear-btn {
  min-height: 32px;
  padding: 4px 10px;
  background: rgba(30, 41, 59, 0.88);
  border: 1px solid #64748b;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  touch-action: manipulation;
}

.rg-hub-pet-clear-btn[data-visible="false"] {
  display: none;
}

.rg-hub-pet-clear-btn:hover {
  border-color: #f5d042;
  color: #fef08a;
}

.rg-hub-pet-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(188px, 1fr));
  gap: 8px;
}

.rg-hub-pet-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 48px;
  padding: 9px 10px;
  text-align: left;
  font-family: inherit;
  color: #f8fafc;
  background: linear-gradient(180deg, rgba(22, 27, 40, 0.94) 0%, rgba(12, 15, 22, 0.97) 100%);
  border: 2px solid #3b4254;
  box-shadow: inset 0 0 0 1px #0f121a;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 90ms steps(2, end), border-color 120ms linear, box-shadow 120ms linear;
}

.rg-hub-pet-card:hover:not(:disabled),
.rg-hub-pet-card:focus-visible:not(:disabled) {
  transform: translateY(-2px);
  border-color: var(--rg-el-outline, #f5d042);
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 14px rgba(245, 208, 66, 0.25);
  outline: none;
}

.rg-hub-pet-card[data-selected="true"] {
  border-color: #f5d042;
  background: linear-gradient(180deg, rgba(46, 36, 18, 0.95) 0%, rgba(17, 20, 30, 0.98) 100%);
  box-shadow:
    inset 0 0 0 1px rgba(245, 208, 66, 0.45),
    0 0 16px rgba(245, 208, 66, 0.32);
}

.rg-hub-pet-card[data-state="affordable"] {
  border-color: #34d399;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 10px rgba(52, 211, 153, 0.22);
}

.rg-hub-pet-card[data-state="locked"] {
  opacity: 0.62;
  cursor: not-allowed;
  border-color: #334155;
}

.rg-hub-pet-card[data-state="locked"] .rg-hub-pet-portrait {
  filter: grayscale(0.85) brightness(0.75);
}

.rg-hub-pet-top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.rg-hub-pet-portrait-box {
  width: 48px;
  height: 48px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle, rgba(245, 208, 66, 0.14) 0%, #0b0e16 80%);
  border: 2px solid var(--rg-el-outline, #64748b);
  box-shadow: inset 0 0 0 1px #0f121a;
}

.rg-hub-pet-portrait {
  width: 42px;
  height: 42px;
}

.rg-hub-pet-portrait:not(.rg-spr-loaded) .rg-spr-fallback {
  font-size: 16px;
  color: var(--rg-el-outline, #f5d042);
}

.rg-hub-pet-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.rg-hub-pet-title-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
}

.rg-hub-pet-name {
  font-size: 13px;
  font-weight: 800;
  color: #fffdf0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rg-hub-pet-state {
  padding: 1px 6px;
  font-size: 10px;
  font-weight: 700;
  border: 1px solid #475569;
  background: rgba(15, 23, 42, 0.9);
  color: #cbd5e1;
  white-space: nowrap;
  flex-shrink: 0;
}

.rg-hub-pet-card[data-selected="true"] .rg-hub-pet-state {
  border-color: #f5d042;
  background: rgba(113, 63, 18, 0.95);
  color: #fef08a;
}

.rg-hub-pet-card[data-state="affordable"] .rg-hub-pet-state {
  border-color: #34d399;
  background: rgba(6, 78, 59, 0.95);
  color: #a7f3d0;
}

.rg-hub-pet-el-badge {
  align-self: flex-start;
}

.rg-hub-pet-ability {
  font-size: 11px;
  line-height: 1.42;
  color: #cbd5e1;
}

.rg-hub-pet-stages {
  margin-top: auto;
  padding-top: 4px;
  border-top: 1px dashed rgba(148, 163, 184, 0.25);
  font-size: 10px;
  color: #fde68a;
  letter-spacing: 0.03em;
}

/* --- 26.2 Spirit Forge God Weapon Fusion Zone --- */
.rg-forge-options-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  padding: 2px;
}

.rg-forge-fusion-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  flex-shrink: 0;
  border-color: #f5d042;
  background: linear-gradient(
    180deg,
    rgba(56, 36, 12, 0.95) 0%,
    rgba(24, 17, 15, 0.97) 100%
  );
  box-shadow:
    inset 0 0 0 1px rgba(254, 240, 138, 0.35),
    inset 0 0 0 2px #0f121a,
    0 0 0 2px #0f121a,
    0 0 22px rgba(245, 208, 66, 0.28);
  pointer-events: auto;
}

.rg-forge-fusion-section[data-visible="false"] {
  display: none;
}

.rg-forge-fusion-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.rg-forge-fusion-title-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.rg-forge-fusion-emblem {
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(180deg, #ca8a04 0%, #713f12 100%);
  border: 1px solid #fef08a;
  color: #fffdf0;
  font-size: 12px;
  font-weight: 800;
  text-shadow: 1px 1px 0 #0f121a;
}

.rg-forge-fusion-title {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #fef08a;
  text-shadow: 0 2px 0 #0f121a;
}

.rg-forge-fusion-sub {
  font-size: 11px;
  color: #fde68a;
}

.rg-forge-fusion-count {
  padding: 2px 8px;
  background: rgba(113, 63, 18, 0.9);
  border: 1px solid #f5d042;
  color: #fef08a;
  font-size: 11px;
  font-weight: 700;
}

.rg-forge-fusion-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(268px, 1fr));
  gap: 8px;
}

.rg-forge-fusion-card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-height: 48px;
  padding: 10px 11px;
  text-align: left;
  font-family: inherit;
  color: #fffdf0;
  border-color: #d99b38;
  background: linear-gradient(180deg, rgba(40, 28, 16, 0.94) 0%, rgba(16, 14, 20, 0.98) 100%);
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
  transition: transform 90ms steps(2, end), box-shadow 120ms linear, border-color 120ms linear;
}

.rg-forge-fusion-card[data-fusable="true"] {
  border-color: #f5d042;
  background: linear-gradient(180deg, rgba(68, 45, 14, 0.96) 0%, rgba(24, 18, 14, 0.98) 100%);
  box-shadow:
    inset 0 0 0 1px rgba(254, 240, 138, 0.45),
    inset 0 0 0 2px #0f121a,
    0 0 18px rgba(245, 208, 66, 0.42);
}

.rg-forge-fusion-card[data-fusable="true"]:hover,
.rg-forge-fusion-card[data-fusable="true"]:focus-visible {
  transform: translateY(-2px);
  box-shadow:
    inset 0 0 0 1px #fffdf0,
    inset 0 0 0 2px #0f121a,
    0 0 24px rgba(245, 208, 66, 0.6);
  outline: none;
}

.rg-forge-fusion-card:disabled {
  opacity: 0.64;
  cursor: not-allowed;
  border-color: #475569;
}

.rg-forge-fusion-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.rg-forge-fusion-rarity {
  padding: 1px 6px;
  background: linear-gradient(180deg, #b45309 0%, #713f12 100%);
  border: 1px solid #f5d042;
  color: #fef08a;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.06em;
}

.rg-forge-fusion-elements {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.rg-forge-fusion-plus {
  font-size: 10px;
  font-weight: 800;
  color: #f5d042;
}

.rg-forge-fusion-cost {
  margin-left: auto;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  font-weight: 800;
  color: #7dd3fc;
}

.rg-forge-fusion-hero {
  display: flex;
  align-items: center;
  gap: 9px;
}

.rg-forge-fusion-icon-box {
  width: 58px;
  height: 44px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle, rgba(245, 208, 66, 0.25) 0%, #0d1018 82%);
  border: 2px solid #f5d042;
  box-shadow: inset 0 0 0 1px #0f121a;
  overflow: hidden;
}

.rg-forge-fusion-icon:not(.rg-spr-loaded) .rg-spr-fallback {
  font-size: 18px;
  color: #fef08a;
}

.rg-forge-fusion-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.rg-forge-fusion-name {
  font-size: 14px;
  font-weight: 800;
  color: #fef08a;
  text-shadow: 0 1px 0 #0f121a;
}

.rg-forge-fusion-ingredients {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 10px;
}

.rg-forge-fusion-ing {
  padding: 1px 5px;
  background: rgba(15, 23, 42, 0.88);
  border: 1px solid #475569;
  color: #cbd5e1;
}

.rg-forge-fusion-ing[data-owned="true"] {
  border-color: #34d399;
  color: #a7f3d0;
  background: rgba(6, 78, 59, 0.72);
}

.rg-forge-fusion-join,
.rg-forge-fusion-arrow {
  color: #f5d042;
  font-weight: 800;
}

.rg-forge-fusion-ing-status {
  padding: 1px 5px;
  font-weight: 700;
  border: 1px solid #64748b;
  color: #94a3b8;
}

.rg-forge-fusion-ing-status[data-ready="true"] {
  border-color: #34d399;
  color: #6ee7b7;
  background: rgba(6, 78, 59, 0.8);
}

.rg-forge-fusion-desc {
  font-size: 11px;
  line-height: 1.45;
  color: #e2e8f0;
  padding: 5px 7px;
  background: rgba(10, 12, 18, 0.72);
  border: 1px solid rgba(245, 208, 66, 0.22);
}

.rg-forge-fusion-cta {
  margin-top: auto;
  min-height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 5px 8px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #cbd5e1;
  background: rgba(30, 41, 59, 0.88);
  border: 1px solid #475569;
}

.rg-forge-fusion-card[data-fusable="true"] .rg-forge-fusion-cta {
  color: #fffdf0;
  background: linear-gradient(180deg, #ca8a04 0%, #854d0e 100%);
  border-color: #fef08a;
  text-shadow: 1px 1px 0 #0f121a;
}

/* --- 26.3 In-Combat Active Spirit Pet Micro-Card (HUD Bottom-Left) --- */
.rg-pet-hud-card {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 214px;
  max-width: 268px;
  padding: 6px 9px;
  pointer-events: none;
  border-color: var(--rg-el-outline, #64748b);
  background: linear-gradient(180deg, rgba(20, 24, 36, 0.92) 0%, rgba(11, 14, 22, 0.95) 100%);
  box-shadow:
    inset 0 0 0 1px #0f121a,
    0 0 0 2px #0f121a,
    0 4px 12px rgba(0, 0, 0, 0.55);
}

.rg-pet-hud-card[data-visible="false"] {
  display: none;
}

.rg-pet-hud-card[data-stage="3"] {
  border-color: #f5d042;
  background: linear-gradient(180deg, rgba(46, 34, 15, 0.95) 0%, rgba(16, 14, 22, 0.96) 100%);
  box-shadow:
    inset 0 0 0 1px rgba(254, 240, 138, 0.45),
    0 0 0 2px #0f121a,
    0 0 16px rgba(245, 208, 66, 0.4);
}

.rg-pet-hud-card[data-synergy="true"] {
  box-shadow:
    inset 0 0 0 1px var(--rg-el-outline, #f5d042),
    0 0 0 2px #0f121a,
    0 0 18px rgba(245, 208, 66, 0.48);
}

.rg-pet-hud-avatar-box {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle, rgba(245, 208, 66, 0.16) 0%, #0b0e16 80%);
  border: 2px solid var(--rg-el-outline, #64748b);
  box-shadow: inset 0 0 0 1px #0f121a;
}

.rg-pet-hud-card[data-stage="3"] .rg-pet-hud-avatar-box {
  border-color: #f5d042;
  box-shadow: inset 0 0 0 1px #0f121a, 0 0 10px rgba(245, 208, 66, 0.5);
}

.rg-pet-hud-avatar {
  width: 32px;
  height: 32px;
}

.rg-pet-hud-avatar:not(.rg-spr-loaded) .rg-spr-fallback {
  font-size: 14px;
  color: var(--rg-el-outline, #f5d042);
}

.rg-pet-hud-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.rg-pet-hud-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.rg-pet-hud-name {
  font-size: 12px;
  font-weight: 800;
  color: #fffdf0;
  white-space: nowrap;
}

.rg-pet-hud-stage {
  padding: 0 5px;
  font-size: 10px;
  font-weight: 700;
  border: 1px solid var(--rg-pet-stage-border, #94a3b8);
  background: var(--rg-pet-stage-bg, rgba(30, 41, 59, 0.92));
  color: var(--rg-pet-stage-text, #e2e8f0);
  white-space: nowrap;
}

.rg-pet-hud-synergy {
  padding: 0 5px;
  font-size: 9px;
  font-weight: 800;
  color: #fef08a;
  background: linear-gradient(90deg, rgba(161, 98, 7, 0.92) 0%, rgba(180, 83, 9, 0.92) 100%);
  border: 1px solid #f5d042;
  white-space: nowrap;
}

.rg-pet-hud-synergy[data-active="false"] {
  display: none;
}

.rg-pet-hud-bars {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.rg-pet-hud-meter-row {
  display: flex;
  align-items: center;
  gap: 5px;
}

.rg-pet-hud-exp-track,
.rg-pet-hud-cd-track {
  flex: 1;
  height: 5px;
  background: #0b0d12;
  border: 1px solid rgba(148, 163, 184, 0.35);
  overflow: hidden;
}

.rg-pet-hud-exp-fill {
  height: 100%;
  width: 0%;
  background: linear-gradient(90deg, #d99b38 0%, #f5d042 70%, #fffdf0 100%);
}

.rg-pet-hud-cd-fill {
  height: 100%;
  width: 0%;
  background: linear-gradient(90deg, var(--rg-el-dark, #0369a1) 0%, var(--rg-el-outline, #38bdf8) 100%);
}

.rg-pet-hud-card[data-ready="true"] .rg-pet-hud-cd-fill {
  background: linear-gradient(90deg, #34d399 0%, #fef08a 100%);
}

.rg-pet-hud-meter-text {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 9px;
  font-weight: 700;
  color: #cbd5e1;
  min-width: 42px;
  text-align: right;
  white-space: nowrap;
}

.rg-pet-hud-card[data-ready="true"] .rg-pet-hud-cd-text {
  color: #6ee7b7;
}

/* --- 26.4 Mobile Landscape & Short-Height Overrides for V13-UI-01 --- */
.rg-hud-root.rg-touch-layout .rg-pet-hud-card {
  min-width: 146px;
  max-width: 174px;
  padding: 3px 6px;
  gap: 5px;
}

.rg-hud-root.rg-touch-layout .rg-pet-hud-avatar-box {
  width: 24px;
  height: 24px;
}

.rg-hud-root.rg-touch-layout .rg-pet-hud-avatar {
  width: 22px;
  height: 22px;
}

.rg-hud-root.rg-touch-layout .rg-pet-hud-name {
  font-size: 10px;
}

.rg-hud-root.rg-touch-layout .rg-pet-hud-stage,
.rg-hud-root.rg-touch-layout .rg-pet-hud-synergy {
  font-size: 8px;
  padding: 0 3px;
}

.rg-hud-root.rg-touch-layout .rg-pet-hud-exp-track,
.rg-hud-root.rg-touch-layout .rg-pet-hud-cd-track {
  height: 3px;
}

.rg-hud-root.rg-touch-layout .rg-pet-hud-meter-text {
  font-size: 8px;
  min-width: 32px;
}

.rg-hud-root.rg-touch-layout .rg-hub-pet-card,
.rg-hud-root.rg-touch-layout .rg-forge-fusion-card,
.rg-hud-root.rg-touch-layout .rg-forge-fusion-cta {
  min-height: 44px;
}

@media (max-height: 460px) {
  .rg-hub-pet-section {
    padding: 7px 9px;
    gap: 6px;
  }

  .rg-hub-pet-grid {
    grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
    gap: 6px;
  }

  .rg-hub-pet-card {
    padding: 7px 8px;
    gap: 4px;
    min-height: 44px;
  }

  .rg-hub-pet-portrait-box {
    width: 36px;
    height: 36px;
  }

  .rg-hub-pet-portrait {
    width: 32px;
    height: 32px;
  }

  .rg-forge-fusion-section {
    padding: 7px 9px;
    gap: 6px;
  }

  .rg-forge-fusion-sub {
    display: none;
  }

  .rg-forge-fusion-grid {
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 6px;
  }

  .rg-forge-fusion-card {
    padding: 7px 8px;
    gap: 5px;
  }

  .rg-forge-fusion-cta {
    min-height: 44px;
  }
}
`;

const styleRefCounts = new WeakMap<Document, { element: HTMLStyleElement; count: number }>();

/**
 * Injects the shared HUD stylesheet into `doc.head` with reference counting.
 * Returns a disposer that removes the `<style>` node once the last HUD instance unmounts.
 */
export function acquireHudStyles(doc: Document): () => void {
  const existing = styleRefCounts.get(doc);
  if (existing) {
    existing.count += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      existing.count -= 1;
      if (existing.count <= 0) {
        existing.element.remove();
        styleRefCounts.delete(doc);
      }
    };
  }

  const styleEl = doc.createElement("style");
  styleEl.setAttribute(STYLE_ELEMENT_ATTR, "1");
  styleEl.textContent = HUD_CSS;
  (doc.head ?? doc.documentElement).appendChild(styleEl);

  const entry = { element: styleEl, count: 1 };
  styleRefCounts.set(doc, entry);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    entry.count -= 1;
    if (entry.count <= 0) {
      entry.element.remove();
      styleRefCounts.delete(doc);
    }
  };
}
