import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/mongo";
import { MAIN_STREAMER_DISCORD_ID, type MainCastView } from "@/lib/tournament-cast-shared";
import { getTournamentSettings } from "@/lib/tournament-settings";
import { readStoredMatch, setCastedMatch } from "@/lib/tournament-storage";

type CastDoc = {
	/** Tournament id: a new tournament starts without a cast. */
	_id: string;
	match: { id: string; teamA: string; teamB: string; round: string } | null;
	revision: string;
	changedAt: string;
	changedBy: string;
	seenAt: string | null;
};

async function castCollection() {
	return (await getDb()).collection<CastDoc>("tournament_main_cast");
}

/** Cheap enough for polling: reads the cast, its match and the settings, never the whole tournament. */
export async function getMainCastView(viewerDiscordId: string): Promise<MainCastView> {
	const settings = await getTournamentSettings();
	const doc = await (await castCollection()).findOne({ _id: settings.activeTournament.id });
	// The match document decides: a finished, reset or redrawn match is no longer the main cast.
	const stored = doc?.match ? await readStoredMatch(doc.match.id) : null;
	const running = Boolean(stored?.isCasted && stored.status !== "Finished");
	return {
		cast:
			doc?.match && running
				? {
						matchId: doc.match.id,
						teamA: doc.match.teamA,
						teamB: doc.match.teamB,
						round: doc.match.round,
						status: stored?.status ?? "Scheduled",
						revision: doc.revision,
						changedAt: doc.changedAt,
						changedBy: doc.changedBy,
						seenAt: doc.seenAt,
					}
				: null,
		revision: doc?.revision ?? null,
		tournamentLive: settings.activeTournament.mode === "live",
		viewerIsStreamer: viewerDiscordId === MAIN_STREAMER_DISCORD_ID,
	};
}

/** Makes one match the main cast, or removes it with `null`. The streamer's own choice counts as seen. */
export async function setMainCast(input: {
	tournamentId: string;
	match: { id: string; teamA: string; teamB: string; round: string } | null;
	actorDiscordId: string;
	actorLabel: string;
}): Promise<{ revision: string; changedAt: string }> {
	const changedAt = new Date().toISOString();
	const revision = randomUUID();
	await setCastedMatch(input.match ? { id: input.match.id, teamAName: input.match.teamA, teamBName: input.match.teamB } : null, changedAt);
	await (
		await castCollection()
	).updateOne(
		{ _id: input.tournamentId },
		{
			$set: {
				match: input.match,
				revision,
				changedAt,
				changedBy: input.actorLabel,
				seenAt: input.actorDiscordId === MAIN_STREAMER_DISCORD_ID ? changedAt : null,
			},
		},
		{ upsert: true }
	);
	return { revision, changedAt };
}

/** False when the cast changed in the meantime, so an old click never confirms a new cast. */
export async function markMainCastSeen(tournamentId: string, revision: string): Promise<boolean> {
	const result = await (await castCollection()).updateOne({ _id: tournamentId, revision }, { $set: { seenAt: new Date().toISOString() } });
	return result.matchedCount === 1;
}
