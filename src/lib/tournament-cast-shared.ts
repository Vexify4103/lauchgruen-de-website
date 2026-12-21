import type { DiscordOperation } from "@/lib/discord-job-queue";

/** The main streamer (lauchgruen). Gets the cast DM and is the only one who can confirm a cast. */
export const MAIN_STREAMER_DISCORD_ID = "411520867978313730";
export const MAIN_STREAMER_NAME = "Lauchgruen";

/** Fired in the browser after the cast changed, so the banner does not wait for its next poll. */
export const MAIN_CAST_EVENT = "lauchgruen:main-cast";

export type MainCast = {
	matchId: string;
	teamA: string;
	teamB: string;
	round: string;
	status: string;
	/** Changes with every cast change; a confirmation only counts for the revision it was given for. */
	revision: string;
	changedAt: string;
	changedBy: string;
	seenAt: string | null;
};

export type MainCastView = {
	cast: MainCast | null;
	/** Revision of the last change, also when the cast was removed. */
	revision: string | null;
	tournamentLive: boolean;
	viewerIsStreamer: boolean;
};

export function buildMainCastDirectMessage(input: {
	match: { id: string; teamA: string; teamB: string; round: string } | null;
	changedBy: string;
	revision: string;
	changedAt: string;
	/** Ultimate Bravery has no captain draft to watch, so it links the match page. */
	hasDraft: boolean;
	tournamentUrl?: string;
}): DiscordOperation {
	const base = (input.tournamentUrl ?? "https://tournament.lauchgruen.de").replace(/\/$/, "");
	const cockpit = { type: 2 as const, style: 5 as const, label: "Live-Cockpit öffnen", url: `${base}/admin/live` };
	const match = input.match;
	const id = match ? encodeURIComponent(match.id) : "";
	return {
		kind: "direct-message",
		discordId: MAIN_STREAMER_DISCORD_ID,
		// One key per change: switching A, B and back to A must send three messages.
		dedupeKey: `main-cast:${input.revision}`,
		label: match ? `Main Cast: ${match.teamA} vs ${match.teamB}` : "Main Cast entfernt",
		payload: {
			content: match ? `🔴 Main Cast: ${match.teamA} vs ${match.teamB}` : "Kein Main Cast mehr gesetzt",
			embeds: [
				{
					author: { name: "LAUCHGRUEN · MAIN CAST" },
					title: match ? `${match.teamA} vs ${match.teamB}` : "Main Cast entfernt",
					description: match ? "Dieses Match läuft jetzt auf deinem Stream." : "Aktuell ist kein Match für deinen Stream ausgewählt.",
					color: match ? 0xff5a5f : 0x7c8a80,
					fields: [...(match ? [{ name: "RUNDE", value: match.round, inline: true }] : []), { name: "GEÄNDERT VON", value: input.changedBy, inline: true }],
					timestamp: input.changedAt,
				},
			],
			components: [
				{
					type: 1,
					components: [
						...(match
							? [
									{
										type: 2 as const,
										style: 5 as const,
										label: "Match ansehen",
										url: input.hasDraft ? `${base}/champ-select/${id}/spectate` : `${base}/matches/${id}`,
									},
								]
							: []),
						cockpit,
					],
				},
			],
		},
	};
}
