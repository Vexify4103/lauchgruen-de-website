"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { CommunityObsSnapshot } from "@/lib/community-obs";

type PlayerData = { status: "empty" | "loading" | "ready" | "error"; data: CommunityObsSnapshot | null; error: string; retry: () => void };

/**
 * Loads the player once and always with the full data set. Design, color and toggle changes
 * therefore never ask Riot again. Only another player, region or channel does.
 */
export function usePlayerData(player: { riotId: string; accountId: string; region: string; streamer: string }, onLoaded: (data: CommunityObsSnapshot) => void): PlayerData {
	const [attempt, setAttempt] = useState(0);
	const [result, setResult] = useState<{ key: string; data: CommunityObsSnapshot | null; error: string }>({ key: "", data: null, error: "" });
	const loaded = useEffectEvent(onLoaded);

	const validRiotId = player.riotId.split("#").length === 2 && player.riotId.split("#").every((part) => part.trim().length > 0);
	let query = "";
	if (validRiotId || player.accountId) {
		const params = new URLSearchParams({ preview: "1", region: player.region, streamer: player.streamer, rows: "3", session: "0", livegame: "1", streamers: "1" });
		if (validRiotId) params.set("ingame", player.riotId.trim());
		else params.set("account", player.accountId);
		query = params.toString();
	}
	const key = query && `${query}|${attempt}`;

	useEffect(() => {
		if (!query) return;
		const controller = new AbortController();
		const timer = window.setTimeout(async () => {
			try {
				const response = await fetch(`/api/obs/community?${query}`, { cache: "no-store", signal: controller.signal });
				const json = (await response.json()) as CommunityObsSnapshot & { message?: string };
				if (!response.ok) throw new Error(json.message || "Spielerdaten konnten nicht geladen werden.");
				setResult({ key, data: json, error: "" });
				loaded(json);
			} catch (reason) {
				if (controller.signal.aborted) return;
				setResult({ key, data: null, error: reason instanceof Error ? reason.message : "Spielerdaten konnten nicht geladen werden." });
			}
		}, 700);
		return () => {
			window.clearTimeout(timer);
			controller.abort();
		};
	}, [key, query]);

	const current = result.key === key;
	return {
		status: !query ? "empty" : !current ? "loading" : result.error ? "error" : "ready",
		data: current ? result.data : null,
		error: current ? result.error : "",
		retry: () => setAttempt((value) => value + 1),
	};
}
