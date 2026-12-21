"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MAIN_CAST_EVENT } from "@/lib/tournament-cast-shared";

/** Saves at once, separate from every form. Returns an error or warning text, or null. */
export async function saveMainCast(matchId: string | null): Promise<{ ok: boolean; message: string | null }> {
	try {
		const response = await fetch("/api/tournament/cast", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ action: "set", matchId }),
		});
		const json = (await response.json().catch(() => null)) as { message?: string } | null;
		if (!response.ok) return { ok: false, message: json?.message ?? "Main Cast konnte nicht gespeichert werden." };
		window.dispatchEvent(new Event(MAIN_CAST_EVENT));
		return { ok: true, message: json?.message ?? null };
	} catch {
		return { ok: false, message: "Main Cast konnte nicht gespeichert werden. Bitte Verbindung prüfen." };
	}
}

export function MainCastButton({
	matchId,
	active,
	matchLabel,
	onMessage,
}: {
	matchId: string;
	active: boolean;
	matchLabel: string;
	onMessage: (message: string, failed?: boolean) => void;
}) {
	const router = useRouter();
	const [saving, setSaving] = useState(false);

	async function toggle() {
		if (saving) return;
		setSaving(true);
		const result = await saveMainCast(active ? null : matchId);
		setSaving(false);
		onMessage(result.message ?? (active ? "Main Cast entfernt." : `Main Cast: ${matchLabel}.`), !result.ok);
		router.refresh();
	}

	return (
		<button
			type="button"
			className="button ghost small cast-button"
			aria-pressed={active}
			aria-label={active ? `Main Cast entfernen: ${matchLabel}` : `Als Main Cast setzen: ${matchLabel}`}
			disabled={saving}
			onClick={() => void toggle()}
		>
			{saving ? "Speichert…" : active ? "Main Cast" : "Main Cast setzen"}
		</button>
	);
}
