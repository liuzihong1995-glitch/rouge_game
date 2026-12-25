const STYLE_ELEMENT_ATTR = "data-rouge-xianxia-hud-style";

const HUD_CSS = /* css */ `
.rg-hud-root {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 100;
  pointer-events: none;
  user-select: none;
  -webkit-user-select: none;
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
  top: 14px;
  left: 14px;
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
  bottom: 14px;
  left: 14px;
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
  bottom: 14px;
  right: 14px;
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
  top: 14px;
  right: 14px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}

.rg-top-right-bar {
  display: flex;
  align-items: center;
  gap: 8px;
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
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: min(500px, calc(100vw - 440px));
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
  padding: 20px;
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
  padding: 22px 24px 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  pointer-events: auto;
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
  gap: 12px;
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

.rg-btn[data-visible="false"] {
  display: none;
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

@media (max-width: 900px) {
  .rg-top-center {
    width: min(360px, calc(100vw - 260px));
    min-width: 200px;
  }

  .rg-weapon-slot {
    width: 112px;
    padding: 5px 6px 6px 6px;
  }

  .rg-minimap-panel {
    width: 164px;
  }

  .rg-minimap-viewport {
    width: 144px;
    height: 102px;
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
