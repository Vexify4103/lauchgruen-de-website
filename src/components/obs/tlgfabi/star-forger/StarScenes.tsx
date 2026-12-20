import type { LauchgruenObsResponse } from "@/lib/streamer-obs";
import { averageCsPerMinute, csPerMinute, tierName } from "@/components/obs/shared/utils";
import { divisionProgress, winStreak, type OniGame, type OniRank, type OniReaction } from "@/components/obs/akuma/oni/oni-tracker";
import { SWALLOW_MS } from "@/components/obs/tlgfabi/star-forger/infall";
import { SkyCanvas } from "@/components/obs/tlgfabi/star-forger/SkyCanvas";
import { IMPACT_MS } from "@/components/obs/tlgfabi/star-forger/SkyfallCanvas";
import { CARVED, FallenStar, IconImage, StarPortrait, StreakStars } from "@/components/obs/tlgfabi/star-forger/StarArt";
import { ASH, GOLD, JADE, ROSE } from "@/components/obs/tlgfabi/star-forger/star-css";
import { championLabel, SKYFALL_STREAK, starMood, streakLabel, VISIBLE_GAMES } from "@/components/obs/tlgfabi/star-forger/star-labels";

const APEX_TIERS = new Set(["MASTER", "GRANDMASTER", "CHALLENGER"]);
const MOOD_COLORS = { gold: GOLD, star: JADE, dusk: ASH, plain: "#fff" } as const;

function rankName(rank: OniRank) {
	if (!rank) return "Unranked";
	return APEX_TIERS.has(rank.tier.toUpperCase()) ? tierName(rank.tier) : `${tierName(rank.tier)} ${rank.rank}`;
}

function signedLp(value: number) {
	return `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value)} LP`;
}

function lpColor(value: number) {
	return value > 0 ? JADE : value < 0 ? ROSE : "#fff";
}

function queueName(rank: OniRank) {
	return rank?.queueType === "RANKED_FLEX_SR" ? "Flex" : "Solo/Duo";
}

export function SessionScene({ data, gameName, games }: { data: LauchgruenObsResponse; gameName: string; games: OniGame[] }) {
	const averageCs = averageCsPerMinute(games);
	const mood = starMood(games);
	return (
		<>
			<div className="flex items-start justify-between gap-5">
				<div className="min-w-0">
					<div className="sf-ivory text-[14px] leading-none">{queueName(data.rank)}</div>
					<div className="mt-1 truncate text-[32px] leading-[1.1]" style={CARVED}>
						{gameName}
					</div>
					<div className="mt-1 flex items-baseline gap-2.5 leading-none">
						<span className="sf-gold text-[20px]">{rankName(data.rank)}</span>
						{data.rank ? <span className="text-[18px] tabular-nums">{data.rank.leaguePoints} LP</span> : null}
					</div>
				</div>
				<div className="shrink-0 text-right">
					<div className="sf-ivory text-[14px] leading-none">Session</div>
					<div className="mt-1 text-[28px] font-bold leading-none tabular-nums" style={{ color: lpColor(data.lpDelta) }}>
						{signedLp(data.lpDelta)}
					</div>
					<div className="mt-1.5 text-[16px] leading-none tabular-nums">
						<span style={{ color: JADE }}>{data.sessionWins}W</span> <span style={{ color: ASH }}>{data.sessionLosses}L</span>
						{games.length ? <span className="ml-2">{data.winRate}%</span> : null}
					</div>
				</div>
			</div>

			<RankBar rank={data.rank} />

			<div className="mt-3 flex items-end justify-between gap-4">
				<div className="flex gap-2.5">
					{Array.from({ length: VISIBLE_GAMES }, (_, index) => (
						<GamePlanet key={games[index]?.matchId ?? index} game={games[index]} index={index} />
					))}
				</div>
				<div className="shrink-0 text-right">
					<div className="flex items-baseline justify-end gap-2 leading-none">
						<span className="sf-ivory text-[14px]">CS/Min</span>
						<span className="text-[28px] font-bold tabular-nums">{averageCs === null ? "–" : averageCs.toFixed(1)}</span>
					</div>
					{mood.tone === "gold" ? (
						<div data-sf-piece className="sf-badge mt-1.5 whitespace-nowrap px-2.5 py-[5px] text-[17px] font-bold leading-none">{mood.label}</div>
					) : (
						<div className="mt-1.5 whitespace-nowrap text-[16px] leading-none" style={{ color: MOOD_COLORS[mood.tone] }}>
							{mood.label}
						</div>
					)}
				</div>
			</div>
		</>
	);
}

/** LP towards the next division as a comet, with the target named on the right. */
function RankBar({ rank }: { rank: OniRank }) {
	const next = divisionProgress(rank);
	if (!next) return null;
	return (
		<div className="mt-3 flex items-center gap-3.5">
			<div data-sf-piece className="relative h-[5px] flex-1 rounded-full bg-black/55">
				<div className="sf-bar h-full rounded-full" style={{ width: `${next.percent}%` }} />
				<svg aria-hidden viewBox="-12 -12 24 24" className="sf-bar-star absolute top-1/2 size-[24px] overflow-visible" style={{ left: `${next.percent}%` }}>
					<circle r="6" fill={GOLD} opacity=".8" style={{ filter: "blur(3px)" }} />
					<path d="M0 -11 Q1 -1 11 0 Q1 1 0 11 Q-1 1 -11 0 Q-1 -1 0 -11 Z" fill="#fff" />
				</svg>
			</div>
			<span className="whitespace-nowrap text-[14px] leading-none">{[tierName(next.tier), next.division].filter(Boolean).join(" ")}</span>
		</div>
	);
}

function GamePlanet({ game, index }: { game: OniGame | undefined; index: number }) {
	if (!game) {
		return (
			<div>
				<div className="size-[44px] rounded-full bg-white/10" />
				<div className="h-[18px]" />
			</div>
		);
	}
	const cs = csPerMinute(game);
	return (
		<div className="sf-card" style={{ animationDelay: `${300 + index * 70}ms` }}>
			<Planet game={game} size={44} />
			<div className="pt-1 text-center text-[13px] leading-[14px] tabular-nums">{cs === null ? "–" : cs.toFixed(1)}</div>
		</div>
	);
}

/** Champion as a planet: a win shines, a loss is eclipsed. */
function Planet({ game, size }: { game: OniGame; size: number }) {
	const shade = Math.round(size * 0.22);
	return (
		<div
			data-sf-piece
			className="relative shrink-0 overflow-hidden rounded-full"
			style={{ width: size, height: size, boxShadow: game.win ? `0 0 0 2px ${GOLD}, 0 0 ${size / 3}px 2px rgba(255,166,66,.8)` : "0 0 0 1.5px #9a8f80" }}
		>
			<IconImage src={game.championIconUrl} alt={game.championName} className={`scale-110 ${game.win ? "" : "brightness-90 grayscale-[.8]"}`} />
			{game.win ? null : (
				<span className="absolute inset-0 rounded-full" style={{ boxShadow: `inset ${-shade}px ${-shade / 2}px ${Math.round(shade * 0.7)}px rgba(8,6,4,.9)` }} />
			)}
		</div>
	);
}

export function LastGameScene({ game }: { game: OniGame }) {
	return (
		<div className="flex items-center gap-5">
			<Planet game={game} size={92} />
			<div className="min-w-0 flex-1">
				<div className="text-[14px] leading-none" style={{ color: game.win ? JADE : ASH }}>
					Letztes Spiel
				</div>
				<div className="mt-1 flex items-baseline justify-between gap-4">
					<span className="truncate text-[29px] leading-[1.1]" style={CARVED}>
						{championLabel(game.championName)}
					</span>
					<span className="shrink-0 text-[22px] leading-none" style={{ ...CARVED, color: game.win ? GOLD : ASH }}>
						{game.win ? "Sieg" : "Niederlage"}
					</span>
				</div>
				<GameMetrics game={game} />
				<div className="mt-3 flex min-h-[30px] gap-1.5">
					{game.items.map((item, index) => (
						<div key={`${item.id}-${index}`} data-sf-piece className="size-[30px] overflow-hidden rounded-[6px] border border-[#ffcf7d]/45 bg-black/40">
							{/* eslint-disable-next-line @next/next/no-img-element */}
							<img src={item.iconUrl} alt={`Item ${item.id}`} className="size-full object-cover" />
						</div>
					))}
				</div>
			</div>
		</div>
	);
}

function GameMetrics({ game }: { game: OniGame }) {
	const cs = csPerMinute(game);
	const values = [
		["KDA", game.kda],
		["CS/Min", cs === null ? "–" : cs.toFixed(1)],
		["Gold", `${(game.goldEarned / 1000).toFixed(1)}k`],
		["Zeit", `${Math.floor(game.durationSeconds / 60)}:${String(game.durationSeconds % 60).padStart(2, "0")}`],
	];
	return (
		<div className="mt-2.5 flex gap-[18px]">
			{values.map(([label, value]) => (
				<div key={label} className="whitespace-nowrap">
					<div className="sf-ivory text-[13px] leading-none">{label}</div>
					<div className="mt-1 text-[18px] leading-none tabular-nums">{value}</div>
				</div>
			))}
		</div>
	);
}

/** Full-panel moment after a game, a division change or the third win in a row. */
export function ReactionScene({ reaction }: { reaction: OniReaction }) {
	if (reaction.kind === "result") return <ResultReaction reaction={reaction} />;
	if (reaction.kind === "demon") {
		// Everything lands together with the giant star of SkyfallCanvas.
		const impact = IMPACT_MS - SWALLOW_MS;
		return (
			<div className="flex h-full items-center gap-6">
				<div data-sf-piece className="sf-impact" style={{ animationDelay: `${impact}ms` }}>
					<FallenStar size={142} label={streakLabel(reaction.streak)} />
				</div>
				<div className="sf-impact" style={{ animationDelay: `${impact + 120}ms` }}>
					<div className="text-[40px] leading-[1.1]" style={{ ...CARVED, textShadow: "0 0 24px #ff9a35, 0 3px 8px #000" }}>
						Siege in Folge
					</div>
					<div className="sf-gold mt-2 text-[20px] leading-none">Einsturz des Himmels</div>
				</div>
			</div>
		);
	}
	const up = reaction.kind === "rankUp";
	return (
		<>
			<div className="relative flex h-full flex-col justify-center">
				<div className="sf-scene text-[21px] leading-none" style={{ color: up ? JADE : ASH }}>
					{up ? "Aufstieg" : "Abstieg"}
				</div>
				<div
					className="sf-slam mt-2 text-[52px] leading-[1.1]"
					style={{ ...CARVED, transformOrigin: "0 50%", color: up ? GOLD : "#fff", textShadow: up ? "0 0 26px rgba(255,150,54,.9), 0 3px 8px #000" : "0 3px 8px #000" }}
				>
					{rankName(reaction.rank)}
				</div>
				<RankBar rank={reaction.rank} />
			</div>
			{up ? <SkyCanvas effect="starfall" /> : null}
		</>
	);
}

function ResultReaction({ reaction }: { reaction: Extract<OniReaction, { kind: "result" }> }) {
	const { game, lpChange, endedStreak } = reaction;
	return (
		<>
			<div className="relative flex h-full items-center gap-5">
				<Planet game={game} size={98} />
				<div className="min-w-0 flex-1">
					<div className="flex items-baseline justify-between gap-4">
						<span className="sf-slam text-[37px] leading-[1.1]" style={{ ...CARVED, transformOrigin: "0 50%", color: game.win ? GOLD : "#fff" }}>
							{game.win ? "Sieg" : "Niederlage"}
						</span>
						{lpChange === null ? null : (
							<span className="sf-slam shrink-0 text-[28px] font-bold leading-none tabular-nums" style={{ color: lpColor(lpChange) }}>
								{signedLp(lpChange)}
							</span>
						)}
					</div>
					<GameMetrics game={game} />
					{endedStreak >= SKYFALL_STREAK ? (
						<div className="mt-3 text-[16px] leading-none" style={{ color: ASH }}>{`Serie von ${streakLabel(endedStreak)} Siegen beendet`}</div>
					) : null}
				</div>
			</div>
			{game.win ? <SkyCanvas effect="comet" /> : null}
		</>
	);
}

/** Small bar while a game runs. */
export function CompactBar({
	data,
	games,
	championIconUrl,
	rankFrameUrl,
	gameName,
	heat,
}: {
	data: LauchgruenObsResponse;
	games: OniGame[];
	championIconUrl: string | null;
	rankFrameUrl: string | null;
	gameName: string;
	heat: number;
}) {
	const averageCs = averageCsPerMinute(games);
	const streak = winStreak(games);
	const burning = streak >= SKYFALL_STREAK;
	const next = divisionProgress(data.rank);
	return (
		<div className="relative h-[112px] w-[476px]">
			<div className="absolute left-[52px] top-[22px] h-[68px] w-[424px]">
				{burning ? <div className="sf-blaze sf-halo absolute inset-0 rounded-r-[14px] bg-[#ff9a35]" /> : null}
				<div
					className={`absolute inset-0 overflow-hidden rounded-r-[14px] ${burning ? "border-2 border-l-0 border-[#ffe09a]" : "border border-l-0 border-[#ffcf7d]/50"}`}
					style={{
						background: burning ? "linear-gradient(90deg, rgba(30,17,8,.94), rgba(92,46,12,.9))" : "linear-gradient(90deg, rgba(15,12,11,.8), rgba(36,25,17,.68))",
					}}
				>
					{next ? (
						// Starts right of the portrait, so a low LP value stays visible.
						<div className="absolute bottom-0 left-[66px] right-0 h-[3px] bg-black/45">
							<div className="sf-bar h-full" style={{ width: `${next.percent}%` }} />
						</div>
					) : null}
				</div>
				<div className="absolute inset-0 flex items-center justify-between gap-4 pb-1 pl-[72px] pr-5">
					<div className="leading-none">
						<div className="whitespace-nowrap">
							<span className="sf-gold text-[19px]">{rankName(data.rank)}</span>
							{data.rank ? <span className="ml-2 text-[17px] tabular-nums">{data.rank.leaguePoints} LP</span> : null}
						</div>
						{burning ? (
							<div className="sf-badge mt-1 w-fit whitespace-nowrap px-2 py-1 text-[15px] font-bold">{streakLabel(streak)} Siege in Folge</div>
						) : (
							<div className="mt-1.5 flex items-center gap-2.5 whitespace-nowrap text-[15px]">
								{averageCs === null ? queueName(data.rank) : `${averageCs.toFixed(1)} CS/Min`}
								<StreakStars streak={streak} />
							</div>
						)}
					</div>
					<div className="text-right leading-none">
						<div className="text-[21px] font-bold tabular-nums" style={{ color: lpColor(data.lpDelta) }}>
							{signedLp(data.lpDelta)}
						</div>
						<div className="mt-1.5 text-[16px] tabular-nums">
							<span style={{ color: JADE }}>{data.sessionWins}W</span> <span style={{ color: ASH }}>{data.sessionLosses}L</span>
						</div>
					</div>
				</div>
			</div>
			<div className="absolute left-[2px] top-0 origin-top-left scale-[.5]">
				<StarPortrait name={gameName} imageUrl={championIconUrl ?? data.profileIconUrl} rankFrameUrl={rankFrameUrl} heat={heat} />
			</div>
		</div>
	);
}
