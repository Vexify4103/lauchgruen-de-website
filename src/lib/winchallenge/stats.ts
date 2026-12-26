/** Fun facts after the end, from the public view. Shown on the site only, never in overlays. Pure and tested. */
import type { PublicChallenge, PublicTeam } from "@/lib/winchallenge/view";

type Named = Pick<PublicTeam, "slug" | "name">;
export type WinStats = {
	/** Shortest play time per game. Games nobody finished with a tracked time are left out. */
	fastest: { gameId: string; title: string; team: Named; playMs: number }[];
	/** Most attempts at one counter game. */
	mostTries: { title: string; team: Named; tries: number; done: boolean } | null;
	/** Smallest gap between two finished teams that follow each other. */
	closest: { first: Named; second: Named; gapMs: number } | null;
};

const named = ({ slug, name }: PublicTeam): Named => ({ slug, name });

export function winStats(view: Pick<PublicChallenge, "teams" | "challenge">): WinStats {
	const games = view.challenge?.games ?? [];
	// A team with its own rule played a different task, so its time and attempts are not comparable.
	const rows = games.flatMap((game) =>
		view.teams.filter((team) => !team.gameRules[game.id]).flatMap((team) => team.games.filter((state) => state.id === game.id).map((state) => ({ game, team, state })))
	);
	const fastest = games.flatMap((game) => {
		// Without tracked time (never marked as current) a finished game would win with 0:00:00.
		const best = rows.filter((row) => row.game.id === game.id && row.state.doneAt && row.state.playMs > 0).sort((a, b) => a.state.playMs - b.state.playMs)[0];
		return best ? [{ gameId: game.id, title: game.title, team: named(best.team), playMs: best.state.playMs }] : [];
	});
	const tried = rows.filter((row) => row.game.type === "counter" && row.state.tries > 0).sort((a, b) => b.state.tries - a.state.tries)[0];
	const finished = view.teams.filter((team) => team.finishedAt).sort((a, b) => a.elapsedMs - b.elapsedMs);
	const gaps = finished
		.slice(1)
		.map((team, index) => ({ first: named(finished[index]), second: named(team), gapMs: team.elapsedMs - finished[index].elapsedMs }))
		.sort((a, b) => a.gapMs - b.gapMs);
	return {
		fastest,
		mostTries: tried ? { title: tried.game.title, team: named(tried.team), tries: tried.state.tries + 1, done: Boolean(tried.state.doneAt) } : null,
		closest: gaps[0] ?? null,
	};
}
