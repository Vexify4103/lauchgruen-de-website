import type { CommunityObsSnapshot } from "@/lib/community-obs";

export function duration(startedAt: string | null, now: number) {
	if (!startedAt) return "00:00:00";
	return formatSeconds(Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000)));
}

export function liveGameDuration(game: NonNullable<CommunityObsSnapshot["liveGame"]>, now: number) {
	const observedAt = new Date(game.observedAt).getTime();
	const elapsedSinceSnapshot = Number.isFinite(observedAt) ? Math.max(0, Math.floor((now - observedAt) / 1000)) : 0;
	return formatSeconds(game.gameLength + elapsedSinceSnapshot);
}

export function formatSeconds(seconds: number) {
	const safe = Math.max(0, seconds);
	const hours = Math.floor(safe / 3600);
	const minutes = Math.floor((safe % 3600) / 60);
	const rest = Math.floor(safe % 60);
	return hours > 0
		? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`
		: `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}
