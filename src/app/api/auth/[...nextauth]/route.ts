import type { NextRequest } from "next/server";
import { authStateCookieName, handlers } from "@/lib/auth";
import { strayAuthRequest } from "@/lib/auth-stray-requests";

export const { POST } = handlers;

export async function GET(req: NextRequest) {
	const stray = strayAuthRequest(req.nextUrl.pathname, Boolean(req.cookies.get(authStateCookieName())?.value));
	if (!stray) return handlers.GET(req);

	// Only a visitor coming back from Discord has both values. Keep one line, so
	// a real problem with lost login cookies does not go unnoticed.
	if (stray === "callback" && req.nextUrl.searchParams.has("code") && req.nextUrl.searchParams.has("state")) {
		console.warn("[auth] Discord callback without state cookie (login expired, cookies blocked, or a bot)");
	}

	// Relative on purpose: behind the proxy `req.url` can carry the internal host.
	return new Response(null, { status: 302, headers: { Location: "/me", "Cache-Control": "no-store" } });
}
