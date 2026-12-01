"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { LauchgruenObsResponse } from "@/lib/streamer-obs";
import { averageCsPerMinute, csPerMinute } from "@/components/obs/shared/utils";
import { engraved, technical } from "@/components/obs/spaceffs/marksman-fonts";

type Game = LauchgruenObsResponse["lastGames"][number];

const BRASS = "#f0c672";
const ARCANE = "#58d4ff";
const VIOLET = "#b48cff";
const MISS = "#ff6b6b";
const ENGRAVED = { fontFamily: engraved.style.fontFamily, fontWeight: 600 };
const HEXAGON = "polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)";
// Outline of the panel. The clip path and the SVG frame share these points.
const PANEL_POINTS = [
	[30, 1],
	[510, 1],
	[531, 22],
	[531, 190],
	[510, 211],
	[30, 211],
	[1, 182],
	[1, 30],
];
const PANEL_CLIP = `polygon(${PANEL_POINTS.map(([x, y]) => `${x}px ${y}px`).join(", ")})`;

// Each scene belongs to one marksman: Caitlyn for the session, Ezreal for the last game.
const SCENES = {
	session: { champion: "Caitlyn", accent: VIOLET, position: "58% 22%" },
	last: { champion: "Ezreal", accent: ARCANE, position: "55% 18%" },
} as const;

/** Marksman rank overlay (Caitlyn/Ezreal) for Spaceffs. Same data as the other rank overlays. */
export function SpaceffsRankOverlay({ data }: { data: LauchgruenObsResponse }) {
	const gameName = (data.riotId.split("#")[0] ?? "").replace(/^twtv\s+/i, "").trim() || "Spaceffs";
	const games = data.lastGames.slice(0, 5);
	const [showLastGame, setShowLastGame] = useState(false);
	const lastGame = games[0];
	const hasLastGame = Boolean(lastGame);
	const sceneKey = lastGame && showLastGame ? "last" : "session";
	const scene = SCENES[sceneKey];

	useEffect(() => {
		if (!hasLastGame) return;
		const interval = window.setInterval(() => setShowLastGame((current) => !current), 30_000);
		return () => window.clearInterval(interval);
	}, [hasLastGame]);

	return (
		<div className="pointer-events-none min-h-screen overflow-hidden bg-transparent p-4 text-white">
			<section
				className="mk-hud relative h-[232px] w-[720px] overflow-visible [text-shadow:0_1px_2px_#000,0_2px_7px_#000]"
				style={{ "--mk-accent": scene.accent, fontFamily: technical.style.fontFamily, fontWeight: 600 } as CSSProperties}
			>
				<ResultScale games={games} />
				<ScopePortrait gameName={gameName} profileIconUrl={data.profileIconUrl} />

				<div className="absolute left-[188px] top-[10px] h-[212px] w-[532px]">
					<div className="mk-panel absolute inset-0" style={{ clipPath: PANEL_CLIP }}>
						<div
							key={`art-${sceneKey}`}
							aria-hidden
							className="mk-art absolute inset-y-0 right-0 w-[330px]"
							style={{
								backgroundImage: `url(https://ddragon.leagueoflegends.com/cdn/img/champion/centered/${scene.champion}_0.jpg)`,
								backgroundPosition: scene.position,
							}}
						/>
						<div key={sceneKey} className="mk-scene absolute inset-0 flex flex-col justify-center py-4 pl-9 pr-7">
							{lastGame && sceneKey === "last" ? <LastGameScene game={lastGame} /> : <SessionScene data={data} gameName={gameName} games={games} />}
						</div>
						<div key={`shot-${sceneKey}`} aria-hidden className="mk-shot absolute left-0 top-1/2 h-[3px] w-[260px]" />
					</div>
					<PanelFrame />
				</div>

				<style>{`
					.mk-panel {
						background: linear-gradient(100deg, rgba(8,12,28,.6) 0%, rgba(10,14,32,.5) 58%, rgba(14,14,36,.4) 100%);
					}
					.mk-art {
						background-size: 620px auto;
						background-repeat: no-repeat;
						opacity: .4;
						-webkit-mask-image: linear-gradient(90deg, transparent, #000 60%);
						mask-image: linear-gradient(90deg, transparent, #000 60%);
						animation: mk-art-in 1.4s ease-out both;
					}
					.mk-accent { color: var(--mk-accent); }
					.mk-frame { stroke: var(--mk-accent); transition: stroke 800ms ease; }
					.mk-shot {
						background: linear-gradient(90deg, transparent, var(--mk-accent) 55%, #fff);
						border-radius: 99px;
						box-shadow: 0 0 10px var(--mk-accent);
						animation: mk-shot 520ms cubic-bezier(.3,0,.6,1) both;
					}
					@keyframes mk-hud-enter {
						from { opacity: 0; transform: translateX(-24px); filter: blur(8px); }
						to { opacity: 1; transform: none; filter: blur(0); }
					}
					@keyframes mk-art-in {
						from { opacity: 0; transform: translateX(26px); }
						to { opacity: .4; transform: none; }
					}
					@keyframes mk-scene-in {
						0%, 30% { opacity: 0; transform: translateX(16px); }
						100% { opacity: 1; transform: none; }
					}
					@keyframes mk-shot {
						0% { opacity: 1; transform: translateX(-280px); }
						85% { opacity: 1; }
						100% { opacity: 0; transform: translateX(560px); }
					}
					@keyframes mk-spin { to { transform: rotate(360deg); } }
					@keyframes mk-aim {
						0%, 100% { transform: scale(1.06); }
						45%, 55% { transform: scale(.97); }
					}
					@keyframes mk-laser {
						0%, 100% { opacity: .35; }
						50% { opacity: 1; }
					}
					@keyframes mk-load {
						from { opacity: 0; transform: translateX(-14px); }
						to { opacity: 1; transform: none; }
					}
					@keyframes mk-card-in {
						from { opacity: 0; transform: scale(1.5); }
						to { opacity: 1; transform: none; }
					}
					@keyframes mk-lock {
						0% { opacity: 0; transform: scale(2) rotate(30deg); }
						70% { opacity: 1; transform: scale(.94) rotate(-2deg); }
						100% { opacity: 1; transform: none; }
					}
					.mk-hud { animation: mk-hud-enter 700ms cubic-bezier(.16,.84,.2,1) both; }
					.mk-scene { animation: mk-scene-in 800ms cubic-bezier(.16,.84,.2,1) both; }
					.mk-spin { animation: mk-spin 26s linear infinite; transform-origin: 50% 50%; }
					.mk-aim { animation: mk-aim 5s ease-in-out infinite; transform-origin: 50% 50%; }
					.mk-laser { animation: mk-laser 2.4s ease-in-out infinite; }
					.mk-load { animation: mk-load 420ms cubic-bezier(.16,.84,.2,1) both; }
					.mk-card { animation: mk-card-in 420ms cubic-bezier(.16,.84,.2,1) both; }
					.mk-lock { animation: mk-lock 560ms cubic-bezier(.2,.9,.2,1) 420ms both; transform-origin: 50% 50%; }
				`}</style>
			</section>
		</div>
	);
}

function SessionScene({ data, gameName, games }: { data: LauchgruenObsResponse; gameName: string; games: Game[] }) {
	const lpDelta = data.lpDelta;
	const averageCs = averageCsPerMinute(games);
	const aim = aimState(games);

	return (
		<>
			<div className="flex items-start justify-between gap-6">
				<div className="min-w-0">
					<div className="mk-accent flex items-center gap-2 text-[15px] leading-none">
						<Bullet />
						{data.rank?.queueType === "RANKED_FLEX_SR" ? "Flex Queue" : "Solo Queue"}
					</div>
					<div className="mt-1.5 truncate text-[32px] leading-none" style={ENGRAVED}>
						{gameName}
					</div>
					<div className="mt-2 flex items-baseline gap-2.5">
						<span className="text-[18px] leading-none" style={{ ...ENGRAVED, color: BRASS }}>
							{rankLabel(data.rank)}
						</span>
						{data.rank ? <span className="text-[18px] leading-none tabular-nums">{data.rank.leaguePoints} LP</span> : null}
					</div>
				</div>

				<div className="shrink-0 text-right">
					<div className="mk-accent text-[15px] leading-none">Session</div>
					<div className="mt-1 text-[30px] font-bold leading-none tabular-nums" style={{ color: lpDelta > 0 ? ARCANE : lpDelta < 0 ? MISS : "#fff" }}>
						{lpDelta > 0 ? "+" : ""}
						{lpDelta} LP
					</div>
					<div className="mt-1 text-[17px] leading-none tabular-nums">
						<span style={{ color: ARCANE }}>{data.sessionWins}W</span> <span style={{ color: MISS }}>{data.sessionLosses}L</span>
					</div>
				</div>
			</div>

			<div className="mt-4 flex items-end justify-between gap-4">
				<div>
					<div className="mb-1.5 flex w-[282px] items-baseline justify-between text-[15px] leading-none">
						<span>Recent Games</span>
						<span style={{ color: BRASS }}>{games.length ? `${data.winRate}% WR` : "No games"}</span>
					</div>
					<div className="flex gap-2">
						{[0, 1, 2, 3, 4].map((index) => (
							<GameHex key={games[index]?.matchId ?? index} game={games[index]} index={index} />
						))}
					</div>
				</div>

				<div className="text-right">
					<div className="mk-accent text-[15px] leading-none">CS/Min</div>
					<div className="text-[42px] font-bold leading-none tabular-nums" style={{ color: averageCs === null ? "rgba(255,255,255,.6)" : csColor(averageCs) }}>
						{averageCs === null ? "–" : averageCs.toFixed(1)}
					</div>
					<div className="whitespace-nowrap text-[17px] leading-none" style={{ color: aim.color }}>
						{aim.label}
					</div>
				</div>
			</div>
		</>
	);
}

function LastGameScene({ game }: { game: Game }) {
	const minutes = Math.floor(game.durationSeconds / 60);
	const seconds = String(game.durationSeconds % 60).padStart(2, "0");
	const cs = csPerMinute(game);

	return (
		<div className="grid grid-cols-[88px_1fr_auto] items-center gap-4">
			<div className="relative h-[80px] w-[92px] p-[3px]" style={{ clipPath: HEXAGON, background: game.win ? `linear-gradient(160deg, ${BRASS}, ${ARCANE})` : MISS }}>
				{/* eslint-disable-next-line @next/next/no-img-element */}
				<img
					src={game.championIconUrl}
					alt={game.championName}
					className={`size-full object-cover ${game.win ? "" : "brightness-75 grayscale-[.5]"}`}
					style={{ clipPath: HEXAGON }}
				/>
			</div>

			<div className="min-w-0">
				<div className="mk-accent flex items-center gap-2 text-[15px] leading-none">
					<Bullet />
					Last Game
				</div>
				<div className="mt-1.5 truncate text-[27px] leading-none" style={ENGRAVED}>
					{game.championName}
				</div>
				<div className="mt-3 flex gap-3">
					<Metric label="KDA" value={game.kda} />
					<Metric label="CS/Min" value={cs === null ? "–" : cs.toFixed(1)} color={cs === null ? undefined : csColor(cs)} />
					<Metric label="Gold" value={`${(game.goldEarned / 1000).toFixed(1)}k`} />
					<Metric label="Time" value={`${minutes}:${seconds}`} />
				</div>
				<div className="mt-2.5 flex min-h-[30px] gap-1.5">
					{game.items.map((item, index) => (
						<div key={`${item.id}-${index}`} className="size-[30px] overflow-hidden rounded-[3px] border border-[#f0c672]/60 bg-black/40">
							{/* eslint-disable-next-line @next/next/no-img-element */}
							<img src={item.iconUrl} alt={`Item ${item.id}`} className="size-full object-cover" />
						</div>
					))}
				</div>
			</div>

			<ResultReticle win={game.win} />
		</div>
	);
}

function Metric({ label, value, color }: { label: string; value: string; color?: string }) {
	return (
		<div className="whitespace-nowrap">
			<div className="mk-accent text-[14px] leading-none">{label}</div>
			<div className="mt-1 text-[19px] leading-none tabular-nums" style={{ color }}>
				{value}
			</div>
		</div>
	);
}

/** The verdict with a reticle locking on around it. */
function ResultReticle({ win }: { win: boolean }) {
	const color = win ? ARCANE : MISS;
	return (
		<div className="mk-lock relative grid size-[104px] place-items-center">
			<svg aria-hidden viewBox="0 0 104 104" className="absolute inset-0" fill="none" stroke={color} strokeWidth="1.6" style={{ filter: `drop-shadow(0 0 4px ${color})` }}>
				<circle cx="52" cy="52" r="46" strokeDasharray="54 18.26" strokeDashoffset="-9" />
				<path d="M52 0v14M52 90v14M0 52h10M94 52h10" />
			</svg>
			<span className="text-[16px] leading-none" style={{ ...ENGRAVED, color }}>
				{win ? "Victory" : "Defeat"}
			</span>
		</div>
	);
}

/** Hexagon per game. A loss is marked with a bullet hole instead of a letter. */
function GameHex({ game, index }: { game: Game | undefined; index: number }) {
	if (!game) {
		return (
			<div>
				<div className="h-[43px] w-[50px] bg-white/10" style={{ clipPath: HEXAGON }} />
				<div className="h-[17px]" />
			</div>
		);
	}
	const cs = csPerMinute(game);
	return (
		<div className="mk-card" style={{ animationDelay: `${350 + index * 80}ms` }}>
			<div className="relative h-[43px] w-[50px] p-[2px]" style={{ clipPath: HEXAGON, background: game.win ? BRASS : MISS }}>
				{/* eslint-disable-next-line @next/next/no-img-element */}
				<img
					src={game.championIconUrl}
					alt={game.championName}
					className={`size-full object-cover ${game.win ? "" : "brightness-[.8] grayscale-[.6]"}`}
					style={{ clipPath: HEXAGON }}
				/>
				{game.win ? null : (
					<svg aria-hidden viewBox="0 0 50 43" className="absolute inset-0 size-full" stroke="#ffe3e3" strokeOpacity=".8" strokeWidth=".8">
						<path d="M25 21.5 L16 13M25 21.5 L36 15M25 21.5 L31 32M25 21.5 L14 27M25 21.5 L26 9" fill="none" />
						<circle cx="25" cy="21.5" r="3.2" fill="#0a0a14" />
					</svg>
				)}
			</div>
			<div className="pt-[3px] text-center text-[14px] leading-[14px] tabular-nums" style={{ color: cs === null ? "rgba(255,255,255,.6)" : csColor(cs) }}>
				{cs === null ? "–" : cs.toFixed(1)}
			</div>
		</div>
	);
}

/** Profile picture in a rifle scope: the crosshair breathes, the dial turns slowly. */
function ScopePortrait({ gameName, profileIconUrl }: { gameName: string; profileIconUrl: string | null }) {
	return (
		<div className="absolute left-[32px] top-1/2 size-[152px] -translate-y-1/2">
			<div className="absolute inset-[26px] overflow-hidden rounded-full bg-[#0a1024]">
				{profileIconUrl ? (
					// eslint-disable-next-line @next/next/no-img-element
					<img src={profileIconUrl} alt={`Profilicon von ${gameName}`} className="size-full object-cover" />
				) : (
					<div className="grid size-full place-items-center text-4xl" style={{ ...ENGRAVED, color: BRASS }}>
						{gameName.charAt(0)}
					</div>
				)}
				<div aria-hidden className="absolute inset-0 rounded-full shadow-[inset_0_0_16px_rgba(0,0,0,.85)]" />
			</div>
			<svg aria-hidden viewBox="0 0 152 152" className="absolute inset-0 overflow-visible" fill="none">
				<circle cx="76" cy="76" r="51" stroke={BRASS} strokeWidth="3" />
				<circle cx="76" cy="76" r="55" stroke="#000" strokeOpacity=".55" strokeWidth="5" />
				<g className="mk-spin">
					<circle cx="76" cy="76" r="60" stroke={BRASS} strokeOpacity=".9" strokeWidth="5" strokeDasharray="1.5 4.783" />
					<circle cx="76" cy="76" r="65" className="mk-frame" strokeWidth="1.4" strokeDasharray="72 30.1" />
				</g>
				<g className="mk-aim" stroke="#fff" strokeWidth="1.6" strokeLinecap="round">
					<path d="M76 2v33M76 117v33M2 76h33M117 76h33" style={{ filter: "drop-shadow(0 0 2px #000)" }} />
					<path d="M71 45h10M73 51h6M71 107h10M73 101h6M45 71v10M51 73v6M107 71v10M101 73v6" strokeWidth="1.2" />
				</g>
				<circle className="mk-laser" cx="76" cy="76" r="2.6" fill={MISS} style={{ filter: `drop-shadow(0 0 4px ${MISS})` }} />
			</svg>
		</div>
	);
}

// Centre of the scope portrait inside the overlay.
const SCOPE_X = 108;
const SCOPE_Y = 116;

/** Arc around the scope centre between two angles, in degrees above the horizontal on the left side. */
function scopeArc(radius: number, from: number, to: number) {
	const point = (angle: number) => {
		const radians = ((180 + angle) * Math.PI) / 180;
		return `${(SCOPE_X + radius * Math.cos(radians)).toFixed(2)} ${(SCOPE_Y + radius * Math.sin(radians)).toFixed(2)}`;
	};
	return `M${point(from)} A${radius} ${radius} 0 0 0 ${point(to)}`;
}

/** Elevation scale hugging the scope: one mark per recent game, newest on top. */
function ResultScale({ games }: { games: Game[] }) {
	return (
		<svg aria-hidden viewBox="0 0 108 232" className="absolute left-0 top-0 h-[232px] w-[108px] overflow-visible" fill="none">
			<path d={scopeArc(95, 40, -40)} stroke={BRASS} strokeOpacity=".55" strokeWidth="1" />
			{[0, 1, 2, 3, 4].map((index) => {
				const game = games[index];
				const from = 37.5 - index * 15.5;
				const color = game ? (game.win ? BRASS : MISS) : "#ffffff";
				return (
					<path
						key={game?.matchId ?? index}
						className="mk-load"
						d={scopeArc(88, from, from - 13)}
						stroke={color}
						strokeOpacity={game ? 1 : 0.3}
						strokeWidth={game?.win ? 5 : 2}
						style={{ animationDelay: `${200 + index * 90}ms`, filter: "drop-shadow(0 0 2px #000)" }}
					/>
				);
			})}
		</svg>
	);
}

/** Brass outline with stepped Piltover corners. */
function PanelFrame() {
	const outline = PANEL_POINTS.map(([x, y]) => `${x},${y}`).join(" ");
	return (
		<svg aria-hidden viewBox="0 0 532 212" className="absolute inset-0 overflow-visible" fill="none">
			<polygon points={outline} stroke={BRASS} strokeOpacity=".75" strokeWidth="1.4" />
			<g className="mk-frame" strokeWidth="1.4">
				<path d="M34 7H160M498 7H420M34 205H160M498 205H420" />
				<path d="M7 33V70M7 179V142M525 25V62M525 187V150" />
			</g>
			<g fill={BRASS}>
				<path d="M160 4l6 3-6 3zM420 4l-6 3 6 3zM160 202l6 3-6 3zM420 202l-6 3 6 3z" />
			</g>
		</svg>
	);
}

function Bullet() {
	return (
		<svg aria-hidden viewBox="0 0 24 8" className="h-[8px] w-[24px]">
			<path d="M1 1h12v6H1z" fill={BRASS} />
			<path d="M13 1c5 0 8 1.5 10 3-2 1.5-5 3-10 3z" fill="#d88b4a" />
		</svg>
	);
}

function csColor(value: number) {
	if (value >= 8) return BRASS;
	if (value >= 6.5) return "#ffffff";
	return MISS;
}

function aimState(games: Game[]) {
	if (!games.length) return { label: "Taking Aim", color: "#ffffff" };
	const newestResult = games[0].win;
	const firstOther = games.findIndex((game) => game.win !== newestResult);
	const streak = firstOther === -1 ? games.length : firstOther;
	if (streak >= 2) return newestResult ? { label: `Headshot ×${streak}`, color: BRASS } : { label: `Reloading ×${streak}`, color: MISS };
	const balance = games.reduce((score, game) => score + (game.win ? 1 : -1), 0);
	if (balance > 0) return { label: `On Target +${balance}`, color: ARCANE };
	if (balance < 0) return { label: `Off Target ${balance}`, color: MISS };
	return { label: "Steady Aim", color: "#ffffff" };
}

const TIERS_WITHOUT_DIVISION = new Set(["MASTER", "GRANDMASTER", "CHALLENGER"]);

function rankLabel(rank: LauchgruenObsResponse["rank"]) {
	if (!rank) return "Unranked";
	const tier = rank.tier.charAt(0).toUpperCase() + rank.tier.slice(1).toLowerCase();
	return TIERS_WITHOUT_DIVISION.has(rank.tier.toUpperCase()) || !rank.rank ? tier : `${tier} ${rank.rank}`;
}
