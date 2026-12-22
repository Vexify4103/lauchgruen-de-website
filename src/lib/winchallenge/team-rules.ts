import type { WinGame, WinTeam, WinTeamGameRules } from "@/lib/winchallenge/types";

/** A game as one team has to play it. `ruleReason` is only set when the team has its own rule. */
export type WinTeamGame = WinGame & { ruleReason?: string };

/**
 * The game list as it applies to one team. A team rule replaces title and goal; the general note goes away
 * with it, because it describes the normal version. Id, type and target never change, so progress and ranking stay comparable.
 */
export function teamGames(games: WinGame[], rules: WinTeamGameRules | undefined): WinTeamGame[] {
	return games.map((game) => {
		const rule = rules?.[game.id];
		if (!rule) return game;
		return { ...game, title: rule.title, goal: rule.goal, note: undefined, ruleReason: rule.reason };
	});
}

/** Sets or (with null) removes the rule of one game. Leaves everything else on the team alone. */
export function withTeamRule(team: WinTeam, gameId: string, rule: WinTeamGameRules[string] | null): WinTeam {
	const gameRules = { ...team.gameRules };
	if (rule) gameRules[gameId] = rule;
	else delete gameRules[gameId];
	const next: WinTeam = { ...team, gameRules };
	if (Object.keys(gameRules).length === 0) delete next.gameRules;
	return next;
}
