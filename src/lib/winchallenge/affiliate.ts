/**
 * Whether a Twitch channel can receive subs at all. Only Affiliate and Partner channels have a sub
 * button; on any other channel nobody can buy or gift a sub. Cached for 10 minutes.
 */
import { getBroadcasterTypes } from "@/lib/twitch";

const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { type: string | null; expiresAt: number }>();

/** Channel that receives subs when the chosen one cannot (env WINCHALLENGE_FALLBACK_CHANNEL). */
export function fallbackChannel(): string {
	return (process.env.WINCHALLENGE_FALLBACK_CHANNEL ?? "lauchgruen").trim().toLowerCase();
}

export function canReceiveSubs(type: string | null | undefined): boolean {
	return type === "affiliate" || type === "partner";
}

/** Local test runs can answer from the fake Twitch server. Never honoured in production builds. */
async function fetchTypes(logins: string[]): Promise<Map<string, string> | null> {
	const fake = process.env.NODE_ENV !== "production" ? process.env.WINCHALLENGE_FAKE_TWITCH_URL?.trim() : undefined;
	if (!fake) return getBroadcasterTypes(logins);
	const response = await fetch(`${fake}/helix/users?${logins.map((login) => `login=${encodeURIComponent(login)}`).join("&")}`, { cache: "no-store" }).catch(() => null);
	if (!response?.ok) return null;
	const json = (await response.json()) as { data?: Array<{ login: string; broadcaster_type: string }> };
	return new Map((json.data ?? []).map((user) => [user.login.toLowerCase(), user.broadcaster_type ?? ""]));
}

/**
 * Broadcaster type per login: "partner", "affiliate", "" (neither) or null (unknown login).
 * Returns null as a whole when Twitch did not answer.
 */
export async function channelTypes(logins: string[]): Promise<Map<string, string | null> | null> {
	const wanted = [...new Set(logins.map((login) => login.toLowerCase()).filter(Boolean))];
	const now = Date.now();
	const result = new Map<string, string | null>();
	const missing: string[] = [];
	for (const login of wanted) {
		const hit = cache.get(login);
		if (hit && hit.expiresAt > now) result.set(login, hit.type);
		else missing.push(login);
	}
	if (missing.length) {
		const fetched = await fetchTypes(missing).catch(() => null);
		if (!fetched) return null;
		for (const login of missing) {
			const type = fetched.get(login) ?? null;
			cache.set(login, { type, expiresAt: now + CACHE_MS });
			result.set(login, type);
		}
	}
	return result;
}
