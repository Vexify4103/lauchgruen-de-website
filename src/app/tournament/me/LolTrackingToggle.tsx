"use client";

import { useState } from "react";

/** Switch for LoL tracking by the Discord bot (LP feed, infopanel, rank role). */
export function LolTrackingToggle({ initialTracked }: { initialTracked: boolean }) {
	const [tracked, setTracked] = useState(initialTracked);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function update(next: boolean) {
		setSaving(true);
		setError(null);
		try {
			const response = await fetch("/api/riot/lol-tracking", {
				method: "PATCH",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ tracked: next }),
			});
			const result = (await response.json().catch(() => null)) as { message?: string } | null;
			if (!response.ok) {
				setError(result?.message ?? "Die Einstellung konnte nicht gespeichert werden.");
				return;
			}
			setTracked(next);
		} catch {
			setError("Die Einstellung konnte nicht gespeichert werden.");
		} finally {
			setSaving(false);
		}
	}

	return (
		<div className="lol-tracking-row">
			<label className="dm-toggle">
				<input type="checkbox" checked={tracked} disabled={saving} onChange={(event) => void update(event.target.checked)} />
				<i />
				{saving ? "Speichert…" : "LoL-Tracking im Discord"}
			</label>
			<small>
				{tracked
					? "Der LauchManager-Bot zeigt dich im Infopanel, in den Bestenlisten und im Wochenrückblick und postet deine Highlights (Aufstiege, Serien, Pentakills)."
					: "Aus: kein Infopanel, keine Bestenlisten, kein Rückblick, keine Highlight-Posts. Gespeicherte LP-Verläufe löscht der Bot in den nächsten Minuten."}
			</small>
			{error ? (
				<span role="alert" className="queue-note text-[var(--danger)]">
					{error}
				</span>
			) : null}
		</div>
	);
}
