/** Runs once when the server starts (not in the browser, not on the edge). */
export async function register() {
	if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
	const { startReminderClock } = await import("@/lib/winchallenge/notify");
	startReminderClock();
}
