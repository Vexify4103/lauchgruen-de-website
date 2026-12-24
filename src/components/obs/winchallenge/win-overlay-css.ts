/** Sizes include the 8 px margin around the panel: tracker 420 wide, bar 80 high, leaderboard 560 wide. */
export const WIN_OVERLAY_CSS = `
html, body { overflow: hidden !important; }
.wco { --line: rgba(239, 251, 242, 0.14); --dim: rgba(239, 251, 242, 0.2); --text: #effbf2; --muted: #cfe0d5; --accent: #bef264; --ink: #0a1f12; --live: #ff6b6b; --warn: #fcd34d;
  color: var(--text); font-family: var(--font-dm-sans), "Segoe UI", Arial, sans-serif; font-size: 16px; line-height: 1.3; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.65); }
.wco * { box-sizing: border-box; }
.wco p, .wco h1, .wco ul, .wco ol { margin: 0; padding: 0; list-style: none; }
.wco-panel { background: var(--bg); border-radius: 18px; }
.wco-num { font-family: var(--font-space-grotesk), "Segoe UI", Arial, sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; }
.wco-cut { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.wco-tracker { width: 404px; padding: 20px; }
.wco-head { display: flex; align-items: center; gap: 12px; }
.wco-faces { display: flex; flex: none; }
.wco-face { position: relative; width: 44px; height: 44px; border-radius: 50%; background: #1c3325; }
.wco-face + .wco-face { margin-left: -10px; }
.wco-face img { display: block; width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
.wco-face.is-live::after { content: ""; position: absolute; right: 0; bottom: 0; width: 12px; height: 12px; border-radius: 50%; background: var(--live); border: 2px solid var(--ink); }
.wco-names { min-width: 0; flex: 1; }
.wco-names h1 { font: 700 22px/1.15 var(--font-space-grotesk), sans-serif; letter-spacing: -0.02em; }
.wco-names p { color: var(--muted); font-size: 15px; }
.wco-place { flex: none; text-align: right; font-size: 14px; color: var(--muted); }
.wco-place b { display: block; color: var(--text); font-size: 30px; line-height: 1; }
.wco-time { margin-top: 16px; font-size: 68px; font-weight: 700; line-height: 1; }
.wco-time.is-days { font-size: 40px; line-height: 68px; }
.wco-time.is-still { color: var(--muted); }
.wco-time.is-finished { color: var(--accent); }
.wco-line { margin-top: 6px; min-height: 22px; display: flex; gap: 8px; align-items: center; font-size: 17px; color: var(--muted); }
.wco-tag { flex: none; padding: 1px 9px; border-radius: 6px; background: var(--warn); color: var(--ink); font-size: 14px; font-weight: 700; text-shadow: none; }

.wco-focus { margin-top: 16px; min-height: 132px; padding: 16px; border-radius: 12px; background: rgba(4, 12, 8, 0.6); display: flex; flex-direction: column; justify-content: center; }
.wco-focus-title { font: 700 28px/1.1 var(--font-space-grotesk), sans-serif; letter-spacing: -0.02em; }
.wco-focus-goal { margin-top: 4px; font-size: 16px; color: var(--muted); }
.wco-focus-foot { margin-top: 12px; display: flex; align-items: center; gap: 12px; font-size: 15px; color: var(--muted); }
.wco-slots { display: flex; flex: 1; gap: 6px; }
.wco-slot { flex: 1; max-width: 96px; height: 16px; border-radius: 4px; background: var(--dim); transform: skewX(-14deg); }
.wco-slot.is-won { background: var(--accent); }

.wco-moment { text-shadow: none; animation: wco-in 0.35s cubic-bezier(0.16, 1, 0.3, 1); }
.wco-moment, .wco-moment .wco-focus-goal { color: var(--ink); }
.wco-moment { background: var(--accent); }
.wco-moment.is-reset, .wco-moment.is-down { background: #24392c; }
.wco-moment.is-reset, .wco-moment.is-down, .wco-moment.is-reset .wco-focus-goal, .wco-moment.is-down .wco-focus-goal { color: var(--text); }
.wco-moment .wco-slot { background: rgba(10, 31, 18, 0.22); }
.wco-moment .wco-slot.is-won { background: var(--ink); }
.wco-moment .wco-slot.is-won:not(:has(+ .is-won)) { animation: wco-pop 0.6s 0.15s both cubic-bezier(0.2, 1.4, 0.4, 1); }
.wco-moment .wco-focus-title { font-size: 34px; }
.wco-moment .wco-focus-goal { font-size: 18px; }
.wco-moment.is-finish .wco-focus-title { font-size: 48px; }
.wco-moment.is-reset { animation: wco-shake 0.45s ease-out; }

.wco-strip { display: flex; gap: 4px; }
.wco-strip i { flex: 1; height: 8px; border-radius: 2px; background: var(--dim); transition: background 0.5s; }
.wco-strip .is-done { background: var(--accent); }
.wco-strip .is-current { background: linear-gradient(90deg, var(--accent) var(--part, 0%), rgba(190, 242, 100, 0.38) var(--part, 0%)); }
.wco-progress { margin-top: 16px; display: grid; gap: 8px; font-size: 16px; }
.wco-progress > div:first-child { display: flex; justify-content: space-between; gap: 12px; }
.wco-progress b { font-weight: 700; }
.wco-next { color: var(--muted); }
.wco-games { margin-top: 14px !important; display: grid; gap: 7px; font-size: 18px; }
.wco-games li { display: flex; justify-content: space-between; gap: 12px; }
.wco-games span:last-child { color: var(--muted); }
.wco-games .is-done { color: var(--accent); }
.wco-foot { margin-top: 12px !important; font-size: 15px; color: var(--muted); }

.wco-bar { display: flex; align-items: center; gap: 24px; height: 64px; padding: 0 24px; white-space: nowrap; overflow: hidden; }
.wco-bar .wco-time { margin: 0; font-size: 40px; }
.wco-bar .wco-time.is-days { font-size: 28px; line-height: 40px; }
.wco-bar-main { width: 440px; }
.wco-bar-main .wco-focus-title { font-size: 21px; }
.wco-bar-main .wco-slot { height: 10px; }
.wco-bar-main .wco-focus-foot { margin-top: 5px; line-height: 1; }
.wco-bar-main.wco-moment { align-self: stretch; padding: 0 16px; display: flex; align-items: center; gap: 12px; }
.wco-bar-main.wco-moment .wco-focus-title { flex: none; max-width: 70%; font-size: 24px; }
.wco-bar-main.wco-moment .wco-focus-goal { margin: 0; }
.wco-bar-main.wco-moment .wco-focus-foot { flex: 1; margin: 0; }
.wco-bar-games { width: 190px; font-size: 15px; display: grid; gap: 7px; line-height: 1; }
.wco-bar-place { display: flex; align-items: center; gap: 12px; max-width: 330px; }
.wco-bar-place b { font-size: 34px; }
.wco-bar-place span { font-size: 15px; color: var(--muted); }

.wco-board { width: 544px; padding: 18px 16px 14px; }
.wco-board-head { display: flex; align-items: center; gap: 10px; padding: 0 8px 12px; }
.wco-board-head img { width: 38px; height: 38px; object-fit: contain; border-radius: 8px; }
.wco-board-head h1 { flex: 1; font: 700 24px/1.1 var(--font-space-grotesk), sans-serif; letter-spacing: -0.02em; }
.wco-board-head div { text-align: right; font-size: 14px; color: var(--muted); }
.wco-board-head b { display: block; font-size: 24px; line-height: 1.1; color: var(--text); }
.wco-rows { position: relative; }
.wco-row { position: absolute; inset: 0 0 auto; height: 54px; padding: 0 8px; display: grid; grid-template-columns: 30px minmax(0, 1fr) 112px 78px; gap: 12px; align-items: center; border-radius: 10px; opacity: 0;
  transition: transform 0.7s cubic-bezier(0.65, 0, 0.35, 1), opacity 0.2s; }
.wco-row.is-visible { opacity: 1; transition: transform 0.7s cubic-bezier(0.65, 0, 0.35, 1), opacity 0.35s 0.25s; }
.wco-row.is-own { background: rgba(190, 242, 100, 0.16); }
.wco-row.is-out { color: var(--muted); }
.wco-row-place { font-size: 26px; font-weight: 700; }
.wco-row:not(.is-out) .is-first { color: var(--accent); }
.wco-row-name { font-size: 18px; font-weight: 700; line-height: 1.2; }
.wco-row-sub { font-size: 14px; color: var(--muted); }
.wco-row-end { text-align: right; font-size: 20px; font-weight: 700; }
.wco-row-end.is-time { font-size: 17px; color: var(--accent); }
.wco-dot { display: inline-block; width: 8px; height: 8px; margin-right: 7px; border-radius: 50%; background: var(--live); vertical-align: 2px; }

@keyframes wco-in { from { transform: translateY(12px); opacity: 0; } }
@keyframes wco-shake { 0% { opacity: 0; } 20% { transform: translateX(-9px); } 45% { transform: translateX(7px); } 70% { transform: translateX(-4px); } }
@keyframes wco-pop { from { transform: skewX(-14deg) scaleY(2.1); background: #fff; } }
@media (prefers-reduced-motion: reduce) { .wco * { animation: none !important; transition: none !important; } }
`;
