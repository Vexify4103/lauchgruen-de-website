"use client";

import { useEffect, useMemo, useState } from "react";
import type { LauchgruenObsResponse } from "@/lib/streamer-obs";
import { brushScript, serifKr } from "@/components/obs/xzairen/ninja-fonts";
import { ShadowSmoke, type SmokeEmitter } from "@/components/obs/xzairen/hud/ShadowSmoke";
import { ELO_PANEL, STAGE, hudPoints, mapBox, pointsToPath, type HudLayout } from "@/components/obs/xzairen/hud/hud-layout";

const POLL_MS = 15_000;
const SHROUD = "#a66bff";
const LILAC = "#e2d0ff";
const DEEP = "#4b1fa8";
const JADE = "#3ee6a8";

const HUD_CSS = `
@keyframes zh-draw { from { stroke-dashoffset: 1000; } to { stroke-dashoffset: 0; } }
@keyframes zh-glint { 0% { stroke-dashoffset: 1060; } 70%, 100% { stroke-dashoffset: -60; } }
@keyframes zh-breathe { 0%, 100% { opacity: .45; } 50% { opacity: .85; } }
@keyframes zh-spin { to { transform: rotate(360deg); } }
@keyframes zh-pop { from { opacity: 0; transform: scale(.2) rotate(-90deg); } to { opacity: 1; transform: none; } }
@keyframes zh-sway { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(-4deg); } }
@keyframes zh-unveil { from { clip-path: circle(0% at 50% 55%); filter: blur(10px); } to { clip-path: circle(80% at 50% 55%); filter: blur(0); } }
@keyframes zh-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
.zh-draw { stroke-dasharray: 1000; animation: zh-draw 1.5s cubic-bezier(.6,0,.2,1) both; }
.zh-glint { stroke-dasharray: 60 1000; animation: zh-glint 6.5s cubic-bezier(.45,0,.3,1) 1.6s infinite; }
.zh-breathe { animation: zh-breathe 4.2s ease-in-out infinite; }
.zh-spin { animation: zh-spin 9s linear infinite; transform-box: fill-box; transform-origin: center; }
.zh-pop { animation: zh-pop 700ms cubic-bezier(.2,.9,.2,1.2) 900ms both; transform-box: fill-box; transform-origin: center; }
.zh-sway { animation: zh-sway 5s ease-in-out infinite; transform-box: fill-box; }
.zh-unveil { animation: zh-unveil 900ms cubic-bezier(.3,0,.2,1) both; }
.zh-rise { animation: zh-rise 700ms cubic-bezier(.16,.84,.2,1) 500ms both; }
`;

/** Full-screen browser source: Akali smoke frame around the HUD and the minimap, or a minimap cover. */
export function XzairenHudOverlay({
	initial,
	endpoint,
	layout,
	forceVisible,
}: {
	initial: LauchgruenObsResponse;
	endpoint: string;
	layout: HudLayout;
	forceVisible: boolean;
}) {
	const [data, setData] = useState(initial);
	const scale = useStageScale();

	useEffect(() => {
		let cancelled = false;
		const refresh = async () => {
			try {
				const response = await fetch(endpoint, { cache: "no-store" });
				if (!response.ok) return;
				const next = (await response.json()) as LauchgruenObsResponse;
				if (!cancelled && typeof next.leagueLive === "boolean") setData(next);
			} catch {
				// OBS keeps polling; a failed request keeps the last state.
			}
		};
		const timer = window.setInterval(refresh, POLL_MS);
		return () => {
			cancelled = true;
			window.clearInterval(timer);
		};
	}, [endpoint]);

	// The frames belong to a running game. The cover follows the League category,
	// because the live game is only detected a little after loading in.
	const framesVisible = forceVisible || (layout.always ? data.leagueLive : data.leagueLive && data.liveQueueId !== null);
	const coverVisible = forceVisible || data.leagueLive;

	const hud = useMemo(() => hudPoints(layout), [layout]);
	const map = useMemo(() => mapBox(layout.mapSize), [layout.mapSize]);
	const mapCorner: Array<[number, number]> = [
		[map.left - 4, STAGE.height],
		[map.left - 4, map.top + 13],
		[map.left + 9, map.top - 4],
		[STAGE.width, map.top - 4],
	];
	const showMapFrame = layout.map === "frame";
	const smoke = useMemo(() => smokeEmitters(layout.showHud ? hud : null, showMapFrame ? map : null), [layout.showHud, hud, showMapFrame, map]);
	const holes = useMemo(() => {
		const list: Array<Array<[number, number]>> = [];
		if (layout.showHud) list.push(hud);
		list.push(ELO_PANEL.map(([x, y]) => [x, y]));
		list.push([
			[map.left, map.top],
			[STAGE.width, map.top],
			[STAGE.width, STAGE.height],
			[map.left, STAGE.height],
		]);
		return list;
	}, [layout.showHud, hud, map]);

	return (
		<div className="pointer-events-none fixed inset-0 overflow-hidden bg-transparent">
			<style>{HUD_CSS}</style>
			{/* Gradients and filters live once in the page; both frame and cover SVGs refer to them. */}
			<svg className="absolute" width="0" height="0" aria-hidden>
				<FrameDefs />
			</svg>
			<div className="absolute left-0 top-0 origin-top-left" style={{ width: STAGE.width, height: STAGE.height, transform: `scale(${scale})` }}>
				{(layout.showHud || showMapFrame) && (
					<div className="absolute inset-0 transition-opacity duration-[1400ms]" style={{ opacity: framesVisible ? 1 : 0 }}>
						<ShadowSmoke width={STAGE.width} height={STAGE.height} emitters={smoke} exclude={holes} visible={framesVisible} reach={1.3} className="absolute inset-0" />
						{framesVisible && (
							<svg className="absolute inset-0" width={STAGE.width} height={STAGE.height} viewBox={`0 0 ${STAGE.width} ${STAGE.height}`} aria-hidden>
								{layout.showHud && <HudFrame points={hud} />}
								{showMapFrame && <MapFrame corner={mapCorner} left={map.left} top={map.top} />}
							</svg>
						)}
					</div>
				)}
				{layout.map === "cover" && (
					<div className="absolute transition-opacity duration-700" style={{ left: map.left, top: map.top, width: map.size, height: map.size, opacity: coverVisible ? 1 : 0 }}>
						<MapCover size={map.size} visible={coverVisible} />
					</div>
				)}
			</div>
		</div>
	);
}

/** Scales the 1920 x 1080 stage to the browser source, so a 1440p canvas works too. */
function useStageScale() {
	const [scale, setScale] = useState(1);
	useEffect(() => {
		const update = () => setScale(Math.min(window.innerWidth / STAGE.width, window.innerHeight / STAGE.height) || 1);
		update();
		window.addEventListener("resize", update);
		return () => window.removeEventListener("resize", update);
	}, []);
	return scale;
}

function smokeEmitters(hud: Array<[number, number]> | null, map: { left: number; top: number; size: number } | null): SmokeEmitter[] {
	const list: SmokeEmitter[] = [];
	if (hud) {
		for (let index = 1; index < hud.length - 2; index += 1) {
			const [x1, y1] = hud[index];
			const [x2, y2] = hud[index + 1];
			const length = Math.hypot(x2 - x1, y2 - y1);
			if (length < 20) continue;
			const vertical = Math.abs(x2 - x1) < 1;
			list.push({ x1, y1, x2, y2, nx: vertical ? 0.4 : 0, ny: vertical ? -0.3 : -0.4, rate: length / (length > 400 ? 40 : 26) });
		}
		const [rightX, rightY] = hud[hud.length - 2];
		// Heavier smoke at the right end of the HUD and a pool along the screen bottom.
		// The left end touches his elo overlay and stays clear.
		list.push({ x1: rightX, y1: rightY, x2: rightX, y2: 1080, nx: 1, ny: 0, rate: 9, rise: 0.6 });
		if (map) list.push({ x1: rightX + 10, y1: 1086, x2: map.left - 10, y2: 1086, nx: 0, ny: -0.2, rate: 7, rise: 0.5 });
	}
	if (map) {
		list.push({ x1: map.left + 6, y1: map.top - 2, x2: 1920, y2: map.top - 2, nx: 0, ny: -0.6, rate: map.size / 24 });
		list.push({ x1: map.left - 2, y1: map.top + 6, x2: map.left - 2, y2: 1080, nx: -0.7, ny: 0, rate: map.size / 30, rise: 0.8 });
	}
	return list;
}

function FrameDefs() {
	return (
		<defs>
			<linearGradient id="zh-line" x1="0" x2="1" y1="0" y2="0">
				<stop offset="0" stopColor={DEEP} />
				<stop offset=".18" stopColor={SHROUD} />
				<stop offset=".5" stopColor={LILAC} />
				<stop offset=".82" stopColor={SHROUD} />
				<stop offset="1" stopColor={DEEP} />
			</linearGradient>
			<linearGradient id="zh-blade" x1="0" x2="1" y1="0" y2="1">
				<stop offset="0" stopColor="#f4ecff" />
				<stop offset=".45" stopColor={SHROUD} />
				<stop offset="1" stopColor="#2a0d66" />
			</linearGradient>
			<filter id="zh-glow" x="-20%" y="-20%" width="140%" height="140%">
				<feGaussianBlur stdDeviation="6" />
			</filter>
			<filter id="zh-soft" x="-50%" y="-50%" width="200%" height="200%">
				<feGaussianBlur stdDeviation="2.2" result="blur" />
				<feMerge>
					<feMergeNode in="blur" />
					<feMergeNode in="SourceGraphic" />
				</feMerge>
			</filter>
		</defs>
	);
}

function HudFrame({ points }: { points: Array<[number, number]> }) {
	// His elo overlay ends right where the HUD starts, so the left side gets no line or blade.
	const [leftX, leftY] = [points[2][0] + 10, points[2][1]];
	const path = pointsToPath([[leftX, leftY], ...points.slice(3)]);
	const [rightX, rightY] = points[points.length - 2];
	return (
		<g>
			<path d={path} fill="none" stroke="#0a0214" strokeWidth="22" strokeOpacity=".35" filter="url(#zh-glow)" />
			<path d={path} fill="none" stroke={SHROUD} strokeWidth="12" filter="url(#zh-glow)" className="zh-breathe" />
			<path d={path} fill="none" stroke="#12051f" strokeWidth="5" strokeOpacity=".75" pathLength={1000} className="zh-draw" />
			<path d={path} fill="none" stroke="url(#zh-line)" strokeWidth="2" pathLength={1000} className="zh-draw" filter="url(#zh-soft)" />
			<path d={path} fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" pathLength={1000} className="zh-glint" filter="url(#zh-soft)" />
			<g transform={`translate(${leftX} ${leftY})`}>
				<g className="zh-pop">
					<g className="zh-spin">
						<Shuriken size={13} />
					</g>
				</g>
			</g>
			<g transform={`translate(${rightX + 2} ${rightY + 6}) scale(-1 1)`}>
				<g className="zh-pop">
					<Kama />
				</g>
			</g>
		</g>
	);
}

function MapFrame({ corner, left, top }: { corner: Array<[number, number]>; left: number; top: number }) {
	const path = pointsToPath(corner);
	return (
		<g>
			<path d={path} fill="none" stroke="#0a0214" strokeWidth="22" strokeOpacity=".35" filter="url(#zh-glow)" />
			<path d={path} fill="none" stroke={SHROUD} strokeWidth="12" filter="url(#zh-glow)" className="zh-breathe" />
			<path d={path} fill="none" stroke="#12051f" strokeWidth="5" strokeOpacity=".75" pathLength={1000} className="zh-draw" />
			<path d={path} fill="none" stroke="url(#zh-line)" strokeWidth="2" pathLength={1000} className="zh-draw" filter="url(#zh-soft)" />
			<path d={path} fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" pathLength={1000} className="zh-glint" filter="url(#zh-soft)" style={{ animationDelay: "3.4s" }} />
			<g transform={`translate(${left + 2} ${top + 1})`}>
				<g className="zh-pop">
					<g className="zh-spin">
						<Shuriken size={22} />
					</g>
				</g>
			</g>
			<g transform={`translate(${left + 150} ${top - 4})`}>
				<g className="zh-pop" style={{ animationDelay: "1.2s" }}>
					<Kunai />
				</g>
			</g>
		</g>
	);
}

/** Akali's sickle, blade up, handle down to the left. Origin is where blade and handle meet. */
function Kama() {
	return (
		<g className="zh-sway" style={{ transformOrigin: "0 0" }} filter="url(#zh-soft)">
			<path d="M0 0 L-9 30" stroke="#1b0a33" strokeWidth="6" strokeLinecap="round" />
			<path d="M0 0 L-9 30" stroke={SHROUD} strokeWidth="2" strokeLinecap="round" />
			<path d="M-9 30 l-2 6" stroke={JADE} strokeWidth="3" strokeLinecap="round" />
			<path d="M2 -2 C -4 -26 -28 -46 -58 -46 C -36 -38 -18 -22 -6 4 Z" fill="url(#zh-blade)" stroke={LILAC} strokeWidth=".8" strokeOpacity=".7" />
			<circle cx="0" cy="0" r="3.4" fill="#1b0a33" stroke={LILAC} strokeWidth="1.2" />
		</g>
	);
}

function Shuriken({ size }: { size: number }) {
	const s = size;
	const k = s * 0.26;
	return (
		<g filter="url(#zh-soft)">
			<path
				d={`M0 ${-s} L${k} ${-k} L${s} 0 L${k} ${k} L0 ${s} L${-k} ${k} L${-s} 0 L${-k} ${-k} Z M${s * 0.17} 0 A${s * 0.17} ${s * 0.17} 0 1 0 ${-s * 0.17} 0 A${s * 0.17} ${s * 0.17} 0 1 0 ${s * 0.17} 0 Z`}
				fill="url(#zh-blade)"
				fillRule="evenodd"
				stroke={LILAC}
				strokeWidth="1"
				strokeOpacity=".8"
			/>
			<circle r={s * 0.08} fill={JADE} />
		</g>
	);
}

/** Kunai stuck in the frame edge, pointing left. */
function Kunai() {
	return (
		<g filter="url(#zh-soft)">
			<path d="M-34 0 L-14 -5 L0 0 L-14 5 Z" fill="url(#zh-blade)" stroke={LILAC} strokeWidth=".8" strokeOpacity=".7" />
			<path d="M0 0 H16" stroke="#1b0a33" strokeWidth="5" strokeLinecap="round" />
			<path d="M0 0 H16" stroke={SHROUD} strokeWidth="1.6" strokeDasharray="2 2" />
			<circle cx="21" cy="0" r="4" fill="none" stroke={JADE} strokeWidth="1.6" />
		</g>
	);
}

/** Hides the minimap behind Akali's twilight shroud. */
function MapCover({ size, visible }: { size: number; visible: boolean }) {
	const center = size / 2;
	const emitters: SmokeEmitter[] = [
		{ x1: 0, y1: size + 20, x2: size, y2: size + 20, nx: 0, ny: -0.6, rate: 16, rise: 1.6 },
		{ x1: -10, y1: 0, x2: -10, y2: size, nx: 1, ny: 0, rate: 6 },
		{ x1: size + 10, y1: 0, x2: size + 10, y2: size, nx: -1, ny: 0, rate: 6 },
	];
	const area: Array<[number, number]> = [
		[0, 0],
		[size, 0],
		[size, size],
		[0, size],
	];
	return (
		<div className="zh-unveil absolute inset-0 overflow-hidden" style={{ background: `radial-gradient(circle at 50% 58%, #2a1150 0%, #14072a 55%, #07020f 100%)` }}>
			<ShadowSmoke width={size} height={size} emitters={emitters} include={area} visible={visible} density={1.4} reach={2.6} className="absolute inset-0" />
			<svg className="absolute inset-0" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
				<rect x="1.5" y="1.5" width={size - 3} height={size - 3} fill="none" stroke={SHROUD} strokeWidth="3" strokeOpacity=".55" />
				<rect x="8" y="8" width={size - 16} height={size - 16} fill="none" stroke={LILAC} strokeWidth="1" strokeOpacity=".25" strokeDasharray="3 7" />
				<circle cx={center} cy={center - 18} r="78" fill="none" stroke={SHROUD} strokeWidth="1.4" strokeOpacity=".35" className="zh-breathe" />
				<path
					d={`M${center + 52} ${center - 70} A 72 72 0 1 0 ${center + 52} ${center + 34} A 58 58 0 1 1 ${center + 52} ${center - 70} Z`}
					fill={SHROUD}
					fillOpacity=".22"
				/>
				<g transform={`translate(${center} ${center - 18})`}>
					<g className="zh-spin" style={{ animationDuration: "14s" }}>
						<Shuriken size={46} />
					</g>
				</g>
			</svg>
			<div className="zh-rise absolute inset-x-0 bottom-[46px] text-center" style={{ textShadow: "0 0 18px #7a3cff, 0 2px 4px #000" }}>
				<div style={{ fontFamily: brushScript.style.fontFamily, fontSize: 46, lineHeight: 1, color: "#f1e8ff" }}>Twilight Shroud</div>
				<div className="mt-2" style={{ fontFamily: serifKr.style.fontFamily, fontWeight: 500, fontSize: 15, letterSpacing: "0.08em", color: "#c9b2f0" }}>
					Minimap hidden
				</div>
			</div>
		</div>
	);
}
