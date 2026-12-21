"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { isAdminVersionConflict, useAdminConflict } from "@/components/AdminConflictProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { tournamentModePatch } from "@/lib/tournament-mode";

export function TournamentPauseButton({ paused, version }: { paused: boolean; version: number }) {
	const router = useRouter();
	const { showConflict } = useAdminConflict();
	const [open, setOpen] = useState(false);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");

	async function save() {
		setOpen(false);
		setSaving(true);
		setError("");
		try {
			const response = await fetch("/api/tournament/settings", {
				method: "PATCH",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ ...tournamentModePatch(paused ? "live" : "paused"), expectedVersion: version }),
			});
			const json = (await response.json().catch(() => null)) as { message?: string } | null;
			if (isAdminVersionConflict(response, json)) showConflict(json);
			else if (!response.ok) setError(json?.message ?? "Status konnte nicht geändert werden.");
			router.refresh();
		} catch {
			setError("Status konnte nicht geändert werden. Bitte Verbindung prüfen.");
		} finally {
			setSaving(false);
		}
	}

	return (
		<>
			{error ? (
				<span role="alert" className="self-center text-sm text-[var(--danger)]">
					{error}
				</span>
			) : null}
			<button type="button" className={paused ? "button primary small" : "button ghost small"} disabled={saving} onClick={() => setOpen(true)}>
				{saving ? "Speichert…" : paused ? "Turnier fortsetzen" : "Turnier pausieren"}
			</button>
			<ConfirmDialog
				open={open}
				title={paused ? "Turnier fortsetzen?" : "Turnier pausieren?"}
				description={
					paused
						? "Die Turnierseite zeigt das Turnier wieder als live und Captains können in den Champ Select."
						: "Öffentliche Abläufe werden angehalten und Captains können nicht mehr in den Champ Select. Ergebnisse bleiben erhalten."
				}
				confirmLabel={paused ? "Fortsetzen" : "Pausieren"}
				tone={paused ? "default" : "danger"}
				onCancel={() => setOpen(false)}
				onConfirm={() => void save()}
			/>
		</>
	);
}
