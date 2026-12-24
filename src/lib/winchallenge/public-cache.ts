/**
 * One shared copy of the public view for all overlays and visitors. Building it needs several database reads,
 * so requests that arrive close together share the result instead of reading again.
 */
import { advanceView } from "@/lib/winchallenge/overlay";
import { buildPublicChallenge, type PublicChallenge } from "@/lib/winchallenge/view";

const FRESH_MS = 1500;

// On globalThis, because each route can get its own copy of this module.
const g = globalThis as unknown as { __winPublicView?: { at: number; view: Promise<PublicChallenge> } };

/** Public view, at most 1.5 s old. Clocks are moved forward to now, so timers do not jump. Failures are not kept. */
export async function sharedPublicChallenge(): Promise<PublicChallenge> {
	const cached = g.__winPublicView;
	if (cached && Date.now() - cached.at < FRESH_MS) return advanceView(await cached.view, Date.now());
	const entry = { at: Date.now(), view: buildPublicChallenge() };
	g.__winPublicView = entry;
	try {
		return advanceView(await entry.view, Date.now());
	} catch (error) {
		if (g.__winPublicView === entry) delete g.__winPublicView;
		throw error;
	}
}
