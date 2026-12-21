/** One name per match state across the whole control room. */
export const ADMIN_MATCH_STATUS_LABELS: Record<string, string> = {
	Scheduled: "Geplant",
	Pending: "Champ Select",
	Live: "Live",
	Finished: "Beendet",
	Locked: "Wartet auf Teams",
};

export function adminMatchStatusLabel(status: string) {
	return ADMIN_MATCH_STATUS_LABELS[status] ?? status;
}
