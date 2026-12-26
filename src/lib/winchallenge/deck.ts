/** Stream Deck: what a key press means for a team, and the small state the keys show. Pure and tested. */
import { WinActionError, type WinTeamAction } from "@/lib/winchallenge/actions";
import { teamGames } from "@/lib/winchallenge/team-rules";
import type { WinChallenge, WinTeam } from "@/lib/winchallenge/types";

/** Without `gameId` the press goes to the current game ("current": the next open one). */
export type DeckInput = { action: "plus" | "minus" | "reset" | "timer" | "current"; gameId?: string };

export type DeckState = {
	team: string;
	status: WinTeam["status"];
	ended: boolean;
	startAt: string;
	currentGameId: string | null;
	games: { id: string; title: string; counter: boolean; count: number; target: number; done: boolean }[];
};

export function deckState(team: WinTeam, challenge: Pick<WinChallenge, "games" | "status" | "startAt">): DeckState {
	return {
		team: team.name,
		status: team.status,
		ended: challenge.status !== "open",
		startAt: challenge.startAt,
		currentGameId: team.currentGameId ?? null,
		games: teamGames(challenge.games, team.gameRules).map((game) => ({
			id: game.id,
			title: game.title,
			counter: game.type === "counter",
			count: team.progress[game.id]?.count ?? 0,
			target: game.type === "counter" ? Math.max(1, game.target ?? 1) : 1,
			done: Boolean(team.progress[game.id]?.doneAt),
		})),
	};
}

/** Translates a key into the same action the website button sends. Throws when the key cannot do anything. */
export function deckAction(state: DeckState, input: DeckInput, lastDoneId: string | null): WinTeamAction {
	if (input.action === "timer") {
		if (state.status === "running") return { action: "pause" };
		if (state.status === "paused") return { action: "resume" };
		if (state.status === "finished") throw new WinActionError("finished", "Ihr seid schon fertig.");
		if (state.status === "gave-up") throw new WinActionError("not-running", "Euer Team hat aufgegeben.");
		return { action: "start" };
	}
	const open = state.games.filter((game) => !game.done);
	if (input.action === "current" && !input.gameId) {
		const position = state.games.findIndex((game) => game.id === state.currentGameId);
		const next = [...state.games.slice(position + 1), ...state.games.slice(0, position + 1)].find((game) => !game.done);
		if (!next) throw new WinActionError("finished", "Alle Spiele sind geschafft.");
		return { action: "current", gameId: next.id };
	}
	// After the last win no game is current any more, so "minus" takes back that win.
	const id = input.gameId ?? state.currentGameId ?? (input.action === "minus" ? lastDoneId : null) ?? (open.length === 1 && input.action === "plus" ? open[0].id : null);
	if (!id) throw new WinActionError("no-game", "Kein aktuelles Spiel gewählt.");
	const game = state.games.find((entry) => entry.id === id);
	if (!game) throw new WinActionError("unknown-game", "Unbekanntes Spiel.");
	if (input.action !== "minus" && game.done) throw new WinActionError("already-done", "Das Spiel ist schon geschafft.");
	if (input.action === "current") return { action: "current", gameId: id };
	if (game.counter) return { action: input.action, gameId: id };
	if (input.action === "reset") throw new WinActionError("wrong-type", "Dieses Spiel hat keinen Zähler.");
	return { action: input.action === "plus" ? "done" : "undo", gameId: id };
}

/** Game this team completed last, or null. */
export function lastDoneGame(team: Pick<WinTeam, "progress">): string | null {
	const done = Object.entries(team.progress).filter(([, progress]) => progress.doneAt);
	done.sort(([, a], [, b]) => Date.parse(b.doneAt!) - Date.parse(a.doneAt!));
	return done[0]?.[0] ?? null;
}
