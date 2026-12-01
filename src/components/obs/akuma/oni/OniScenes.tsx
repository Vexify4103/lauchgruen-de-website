import type { LauchgruenObsResponse } from "@/lib/streamer-obs";
import { averageCsPerMinute, csPerMinute, tierName } from "@/components/obs/shared/utils";
import { ASH, BLOOD, FLAME } from "@/components/obs/akuma/oni/oni-css";
import { FireSweep, MINCHO, OniPortrait, PanelCracks } from "@/components/obs/akuma/oni/OniArt";
import { DEMON_STREAK, divisionProgress, winStreak, type OniGame, type OniRank, type OniReaction } from "@/components/obs/akuma/oni/oni-tracker";

const APEX_TIERS = new Set(["MASTER", "GRANDMASTER", "CHALLENGER"]);
/** The API shows five games, so a longer streak can only be shown as "5+". */
const VISIBLE_GAMES = 5;

function oniRankLabel(rank: OniRank) {
	if (!rank) return "Unranked";
	return APEX_TIERS.has(rank.tier.toUpperCase()) ? tierName(rank.tier) : `${tierName(rank.tier)} ${rank.rank}`;
}

function streakLabel(streak: number) {
	return streak >= VISIBLE_GAMES ? `${VISIBLE_GAMES}+` : String(streak);
}

function signedLp(value: number) {
	return `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value)} LP`;
}

function lpColor(value: number) {
	return value > 0 ? FLAME : value < 0 ? "#ff8a95" : "#fff";
}

function queueName(rank: OniRank) {
	return rank?.queueType === "RANKED_FLEX_SR" ? "Flex" : "Solo/Duo";
}

export function SessionScene({ data, gameName, games }: { data: LauchgruenObsResponse; gameName: string; games: OniGame[] }) {
	const averageCs = averageCsPerMinute(games);
	const mood = moodState(games);

	return (
		<>
			<div className="flex items-start justify-between gap-5">
				<div className="min-w-0">
					<div className="oni-accent text-[15px] leading-none">{queueName(data.rank)}</div>
					<div className="mt-1 truncate text-[32px] leading-[1.1]" style={MINCHO}>
						{gameName}
					</div>
					<div className="mt-1 flex items-baseline gap-2.5 leading-none">
						<span className="oni-accent text-[20px]">{oniRankLabel(data.rank)}</span>
						{data.rank ? <span className="text-[18px] tabular-nums">{data.rank.leaguePoints} LP</span> : null}
					</div>
				</div>
				<div className="shrink-0 text-right">
					<div className="oni-accent text-[15px] leading-none">Session</div>
					<div className="mt-1 text-[30px] font-bold leading-none tabular-nums" style={{ color: lpColor(data.lpDelta) }}>
						{signedLp(data.lpDelta)}
					</div>
					<div className="mt-1.5 text-[17px] leading-none tabular-nums">
						<span style={{ color: FLAME }}>{data.sessionWins}W</span> <span style={{ color: ASH }}>{data.sessionLosses}L</span>
						{games.length ? <span className="ml-2">{data.winRate}%</span> : null}
					</div>
				</div>
			</div>

			<RankBar rank={data.rank} />

			<div className="mt-3 flex items-end justify-between gap-4">
				<div className="flex gap-2">
					{Array.from({ length: VISIBLE_GAMES }, (_, index) => (
						<GameTile key={games[index]?.matchId ?? index} game={games[index]} index={index} />
					))}
				</div>
				<div className="shrink-0 text-right">
					<div className="flex items-baseline justify-end gap-2 leading-none">
						<span className="oni-accent text-[15px]">CS/Min</span>
						<span className="text-[30px] font-bold tabular-nums">{averageCs === null ? "–" : averageCs.toFixed(1)}</span>
					</div>
					<div className="mt-1.5 whitespace-nowrap text-[17px] leading-none" style={{ color: mood.color }}>
						{mood.label}
					</div>
				</div>
			</div>
		</>
	);
}

/** LP towards the next division, with the target named on the right. */
function RankBar({ rank }: { rank: OniRank }) {
	const next = divisionProgress(rank);
	if (!next) return null;
	return (
		<div className="mt-3 flex items-center gap-3">
			<div className="relative h-[7px] flex-1 bg-black/55">
				<div className="oni-bar h-full" style={{ width: `${next.percent}%` }} />
				<span className="oni-bar-tip absolute -top-[2px] h-[11px] w-[2px]" style={{ left: `calc(${next.percent}% - 1px)` }} />
			</div>
			<span className="whitespace-nowrap text-[15px] leading-none">{[tierName(next.tier), next.division].filter(Boolean).join(" ")}</span>
		</div>
	);
}

function GameTile({ game, index }: { game: OniGame | undefined; index: number }) {
	if (!game) {
		return (
			<div>
				<div className="size-[44px] bg-white/10" />
				<div className="h-[17px]" />
			</div>
		);
	}
	const cs = csPerMinute(game);
	return (
		<div className="oni-card" style={{ animationDelay: `${300 + index * 70}ms` }}>
			<div
				className="relative size-[44px] overflow-hidden border-2"
				style={game.win ? { borderColor: FLAME, boxShadow: "0 0 10px rgba(142,234,255,.55)" } : { borderColor: "#59677c" }}
			>
				{/* eslint-disable-next-line @next/next/no-img-element */}
				<img src={game.championIconUrl} alt={game.championName} className={`size-full object-cover ${game.win ? "" : "brightness-[.8] grayscale"}`} />
				{game.win ? null : (
					<svg aria-hidden viewBox="0 0 40 40" className="absolute inset-0" fill={BLOOD}>
						<path d="M36 3 Q24 18 8 27 Q27 21 36 9 Z M39 14 Q27 28 13 36 Q31 31 39 20 Z" />
					</svg>
				)}
			</div>
			<div className="pt-[3px] text-center text-[14px] leading-[14px] tabular-nums">{cs === null ? "–" : cs.toFixed(1)}</div>
		</div>
	);
}

export function LastGameScene({ game }: { game: OniGame }) {
	return (
		<div className="flex items-center gap-5">
			<ChampionTile game={game} size={96} />
			<div className="min-w-0 flex-1">
				<div className="text-[15px] leading-none" style={{ color: game.win ? FLAME : ASH }}>
					Letztes Spiel
				</div>
				<div className="mt-1 flex items-baseline justify-between gap-4">
					<span className="truncate text-[30px] leading-[1.1]" style={MINCHO}>
						{game.championName}
					</span>
					<span className="shrink-0 text-[24px] leading-none" style={{ ...MINCHO, color: game.win ? FLAME : ASH }}>
						{game.win ? "Sieg" : "Niederlage"}
					</span>
				</div>
				<GameMetrics game={game} />
				<div className="mt-3 flex min-h-[32px] gap-1.5">
					{game.items.map((item, index) => (
						<div key={`${item.id}-${index}`} className="size-[32px] overflow-hidden border border-[#8eeaff]/50 bg-black/40">
							{/* eslint-disable-next-line @next/next/no-img-element */}
							<img src={item.iconUrl} alt={`Item ${item.id}`} className="size-full object-cover" />
						</div>
					))}
				</div>
			</div>
		</div>
	);
}

function ChampionTile({ game, size }: { game: OniGame; size: number }) {
	return (
		<div
			className="relative shrink-0 overflow-hidden border-2"
			style={{ width: size, height: size, ...(game.win ? { borderColor: FLAME, boxShadow: "0 0 18px rgba(142,234,255,.6)" } : { borderColor: "#59677c" }) }}
		>
			{/* eslint-disable-next-line @next/next/no-img-element */}
			<img src={game.championIconUrl} alt={game.championName} className={`size-full object-cover ${game.win ? "" : "brightness-75 grayscale-[.7]"}`} />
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
		<div className="mt-2.5 flex gap-5">
			{values.map(([label, value]) => (
				<div key={label} className="whitespace-nowrap">
					<div className="oni-accent text-[14px] leading-none">{label}</div>
					<div className="mt-1 text-[19px] leading-none tabular-nums">{value}</div>
				</div>
			))}
		</div>
	);
}

/** Full-panel moment after a game, a division change or the third win in a row. */
export function ReactionScene({ reaction }: { reaction: OniReaction }) {
	if (reaction.kind === "result") return <ResultReaction reaction={reaction} />;
	if (reaction.kind === "demon") {
		return (
			<div className="flex h-full items-center gap-6">
				<div className="oni-slam text-[112px] leading-none" style={{ ...MINCHO, color: BLOOD, textShadow: `0 0 26px ${BLOOD}, 0 3px 8px #000` }}>
					鬼
				</div>
				<div className="oni-scene">
					<div className="text-[36px] leading-[1.1]" style={MINCHO}>
						Dämonenmodus
					</div>
					<div className="oni-accent mt-1 text-[22px] leading-none">{streakLabel(reaction.streak)} Siege in Folge</div>
				</div>
			</div>
		);
	}
	const up = reaction.kind === "rankUp";
	return (
		<>
			{up ? null : <PanelCracks />}
			<div className="relative flex h-full flex-col justify-center">
				<div className="oni-scene text-[22px] leading-none" style={{ color: up ? FLAME : ASH }}>
					{up ? "Aufstieg" : "Abstieg"}
				</div>
				<div
					className="oni-slam mt-2 text-[54px] leading-[1.1]"
					style={{ ...MINCHO, transformOrigin: "0 50%", textShadow: up ? `0 0 24px ${FLAME}, 0 3px 8px #000` : "0 3px 8px #000" }}
				>
					{oniRankLabel(reaction.rank)}
				</div>
				<RankBar rank={reaction.rank} />
			</div>
			{up ? <FireSweep /> : null}
		</>
	);
}

function ResultReaction({ reaction }: { reaction: Extract<OniReaction, { kind: "result" }> }) {
	const { game, lpChange, endedStreak } = reaction;
	return (
		<>
			{game.win ? null : <PanelCracks />}
			<div className={`relative flex h-full items-center gap-5 ${game.win ? "" : "oni-jolt"}`}>
				<ChampionTile game={game} size={104} />
				<div className="min-w-0 flex-1">
					<div className="flex items-baseline justify-between gap-4">
						<span className="oni-slam text-[38px] leading-[1.1]" style={{ ...MINCHO, transformOrigin: "0 50%", color: game.win ? FLAME : "#fff" }}>
							{game.win ? "Sieg" : "Niederlage"}
						</span>
						{lpChange === null ? null : (
							<span className="oni-slam shrink-0 text-[30px] font-bold leading-none tabular-nums" style={{ color: lpColor(lpChange) }}>
								{signedLp(lpChange)}
							</span>
						)}
					</div>
					<GameMetrics game={game} />
					{endedStreak >= DEMON_STREAK ? (
						<div className="mt-3 text-[17px] leading-none" style={{ color: ASH }}>{`Dämonenmodus beendet nach ${streakLabel(endedStreak)} Siegen`}</div>
					) : null}
				</div>
			</div>
			{game.win ? <FireSweep /> : null}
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
	const next = divisionProgress(data.rank);
	return (
		<div className="relative h-[104px] w-[470px]">
			<div className="absolute left-[40px] top-[18px] h-[68px] w-[430px]">
				<svg aria-hidden viewBox="0 0 430 68" className="absolute inset-0">
					<path d="M14 1 H429 V67 H1 V14 Z" fill="#050a18" fillOpacity=".6" className="oni-rim" strokeOpacity=".45" />
				</svg>
				<div className="absolute inset-0 flex items-center justify-between gap-4 pb-1 pl-[66px] pr-5">
					<div className="leading-none">
						<div className="whitespace-nowrap">
							<span className="oni-accent text-[20px]">{oniRankLabel(data.rank)}</span>
							{data.rank ? <span className="ml-2 text-[18px] tabular-nums">{data.rank.leaguePoints} LP</span> : null}
						</div>
						<div className="mt-1.5 whitespace-nowrap text-[15px]">
							{streak >= DEMON_STREAK ? (
								<span style={{ color: "#ff8a95" }}>Dämonenmodus ×{streakLabel(streak)}</span>
							) : (
								<span>{averageCs === null ? queueName(data.rank) : `${averageCs.toFixed(1)} CS/Min`}</span>
							)}
						</div>
					</div>
					<div className="text-right leading-none">
						<div className="text-[22px] font-bold tabular-nums" style={{ color: lpColor(data.lpDelta) }}>
							{signedLp(data.lpDelta)}
						</div>
						<div className="mt-1.5 text-[16px] tabular-nums">
							<span style={{ color: FLAME }}>{data.sessionWins}W</span> <span style={{ color: ASH }}>{data.sessionLosses}L</span>
						</div>
					</div>
				</div>
				{next ? <div className="oni-bar absolute bottom-0 left-0 h-[3px]" style={{ width: `${next.percent}%` }} /> : null}
			</div>
			<div className="absolute left-[-6px] top-[-6px] origin-top-left scale-[.5]">
				<OniPortrait name={gameName} imageUrl={championIconUrl ?? data.profileIconUrl} rankFrameUrl={rankFrameUrl} heat={heat} />
			</div>
		</div>
	);
}

function moodState(games: OniGame[]) {
	if (!games.length) return { label: "Noch kein Spiel", color: "#fff" };
	const streak = winStreak(games);
	if (streak >= DEMON_STREAK) return { label: `Dämonenmodus ×${streakLabel(streak)}`, color: "#ff8a95" };
	if (streak === 2) return { label: "Noch 1 Sieg", color: FLAME };
	if (streak === 1) return { label: "Das Auge erwacht", color: FLAME };
	const losses = games.findIndex((game) => game.win);
	const lossStreak = losses === -1 ? games.length : losses;
	return lossStreak >= 2 ? { label: `${streakLabel(lossStreak)} Niederlagen in Folge`, color: ASH } : { label: "Das Auge schläft", color: ASH };
}
