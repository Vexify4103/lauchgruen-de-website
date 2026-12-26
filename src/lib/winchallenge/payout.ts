/**
 * Who gifts their sub to whom after the challenge (plan §9).
 *
 * The first three finished teams receive and pay nothing. Everyone else owes one sub; the places share
 * them by the split. So nobody can end up gifting to their own team.
 * Deterministic: the same input always gives the same assignment.
 */

export type PayoutPayer = { id: string; teamId: string };
export type PayoutPlace = { teamId: string; memberIds: string[] };
export type PayoutAssignment = { payerId: string; recipientId: string; place: 1 | 2 | 3 };

/** Splits `total` by percentages with the largest-remainder method. The result always sums to `total`. */
export function splitByPercent(total: number, percents: number[]): number[] {
	const sum = percents.reduce((a, b) => a + b, 0);
	if (total <= 0 || sum <= 0) return percents.map(() => 0);
	const raw = percents.map((percent) => (total * percent) / sum);
	const base = raw.map(Math.floor);
	let rest = total - base.reduce((a, b) => a + b, 0);
	const order = raw.map((value, index) => ({ index, fraction: value - Math.floor(value) })).sort((a, b) => b.fraction - a.fraction || a.index - b.index);
	for (const { index } of order) {
		if (rest === 0) break;
		base[index] += 1;
		rest -= 1;
	}
	return base;
}

/**
 * @param players everyone in a full team; members of a receiving team are left out here
 * @param places ranked teams that receive, best first (at most 3 used)
 * @param split percent per place, e.g. [50, 30, 20]
 */
export function assignPayouts(players: PayoutPayer[], places: PayoutPlace[], split: number[]): PayoutAssignment[] {
	const ranked = places.slice(0, 3).filter((place) => place.memberIds.length > 0);
	const receiving = new Set(ranked.map((place) => place.teamId));
	const payers = players.filter((player) => !receiving.has(player.teamId));
	if (ranked.length === 0 || payers.length === 0) return [];
	const sortedPayers = payers.sort((a, b) => a.id.localeCompare(b.id));
	// Unused shares (fewer than 3 places) go to the places that exist, in proportion.
	const shares = split.slice(0, ranked.length);
	const quotas = splitByPercent(sortedPayers.length, shares.some((share) => share > 0) ? shares : ranked.map(() => 1));

	const result: PayoutAssignment[] = [];
	ranked.forEach((place, placeIndex) => {
		const members = [...place.memberIds].sort();
		const incoming = sortedPayers.splice(0, quotas[placeIndex]);
		// Alternate between the two members, so their counts differ by at most one.
		incoming.forEach((payer, index) => {
			result.push({ payerId: payer.id, recipientId: members[index % members.length], place: (placeIndex + 1) as 1 | 2 | 3 });
		});
	});
	return result;
}

/** Subs that will be gifted when three teams finish. With fewer finished teams at the end it is more. */
export function expectedPot(playersInFullTeams: number): number {
	return Math.max(0, playersInFullTeams - 6);
}
