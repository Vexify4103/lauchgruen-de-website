/**
 * Auth.js logs a full stack trace for GETs that can never succeed. Bots and
 * reopened tabs send them all the time, so answer those with a redirect instead.
 *
 *   - `signin`:   GET /api/auth/signin/<provider>. A real login is a POST.
 *   - `callback`: GET /api/auth/callback/<provider> without the state cookie.
 *
 * A callback with a state cookie is left alone: if that one fails, the error is
 * real and must stay in the log.
 */
export function strayAuthRequest(pathname: string, hasStateCookie: boolean): "signin" | "callback" | null {
	const match = /^\/api\/auth\/(signin|callback)\/[^/]+\/?$/.exec(pathname);
	if (!match) return null;
	if (match[1] === "signin") return "signin";
	return hasStateCookie ? null : "callback";
}
