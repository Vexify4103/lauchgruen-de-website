export const TOURNAMENT_MODES = ["teaser", "registration", "preparation", "live", "paused", "finished"] as const;

export type TournamentMode = (typeof TOURNAMENT_MODES)[number];

/** The switches that belong to a mode, so pausing means the same thing everywhere. */
export function tournamentModePatch(mode: TournamentMode) {
	return {
		tournamentMode: mode,
		tournamentLive: mode === "live",
		draftEnabled: mode === "live",
		applicationsOpen: mode === "registration",
	};
}

/** Captains need the portal from team publication on (team name, tag) until the event ends. */
export function captainPortalOpen(mode: TournamentMode): boolean {
	return mode === "preparation" || mode === "live" || mode === "paused";
}
