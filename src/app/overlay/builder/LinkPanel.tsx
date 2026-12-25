"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { communityOverlayParams, parseCommunityOverlayConfig, type CommunityOverlayConfig } from "@/lib/community-overlay-config";
import { STYLE_META, overlayQuery, overlaySize } from "./style-meta";

type SavedOverlay = { id: string; name: string; query: string; updatedAt: string };

/** Step 3: copy the OBS link. Saved overlays get a short link whose design can change later without touching OBS. */
export function LinkPanel({
	config,
	ready,
	baseUrl,
	onLoad,
}: {
	config: CommunityOverlayConfig;
	ready: boolean;
	baseUrl: string;
	onLoad: (config: CommunityOverlayConfig) => void;
}) {
	const [saved, setSaved] = useState<SavedOverlay[]>([]);
	const [signedIn, setSignedIn] = useState<boolean | null>(null);
	const [activeId, setActiveId] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
	const [pendingDelete, setPendingDelete] = useState<SavedOverlay | null>(null);
	const [importUrl, setImportUrl] = useState("");

	useEffect(() => {
		let cancelled = false;
		void fetch("/api/overlay/presets", { cache: "no-store" })
			.then(async (response) => {
				if (!response.ok) throw new Error("not available");
				return response.json() as Promise<{ presets: SavedOverlay[]; signedIn: boolean }>;
			})
			.then((result) => {
				if (cancelled) return;
				setSaved(result.presets);
				setSignedIn(result.signedIn);
			})
			.catch(() => {
				if (!cancelled) setSignedIn(false);
			});
		return () => {
			cancelled = true;
		};
	}, []);

	const active = saved.find((entry) => entry.id === activeId) ?? null;
	const query = overlayQuery(config);
	const changed = active !== null && overlayQuery(parseCommunityOverlayConfig(new URLSearchParams(active.query))) !== query;
	const longLink = `${baseUrl}/obs/community?${query}`;
	const shortLink = (id: string) => `${baseUrl}/obs/community?id=${id}`;
	const link = active ? shortLink(active.id) : longLink;
	const size = overlaySize(config);

	// "Gespeichert" must not stay next to unsaved changes.
	const shownMessage = changed && message?.tone === "success" ? null : message;

	async function copy(url: string, text = "Link kopiert.") {
		try {
			await navigator.clipboard.writeText(url);
			setMessage({ tone: "success", text });
		} catch {
			setMessage({ tone: "error", text: "Kopieren hat nicht geklappt. Markiere den Link unten und kopiere ihn von Hand." });
		}
	}

	async function save(target: SavedOverlay | null) {
		if (!ready || busy) return;
		setBusy(true);
		setMessage(null);
		try {
			const name = target?.name ?? `${STYLE_META[config.style].label} · ${config.ingame.split("#")[0]}`.slice(0, 48);
			const response = await fetch("/api/overlay/presets", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ ...(target ? { id: target.id } : {}), name, query }),
			});
			const result = (await response.json()) as { preset?: SavedOverlay; message?: string };
			if (!response.ok || !result.preset) throw new Error(result.message || "Overlay konnte nicht gespeichert werden.");
			const preset = result.preset;
			setSaved((current) => [preset, ...current.filter((entry) => entry.id !== preset.id)]);
			setActiveId(preset.id);
			if (target) setMessage({ tone: "success", text: "Gespeichert. OBS zeigt die Änderung in etwa einer Minute." });
			else await copy(shortLink(preset.id), "Gespeichert und Link kopiert.");
		} catch (error) {
			setMessage({ tone: "error", text: error instanceof Error ? error.message : "Overlay konnte nicht gespeichert werden." });
		} finally {
			setBusy(false);
		}
	}

	async function remove(target: SavedOverlay) {
		setBusy(true);
		try {
			const response = await fetch(`/api/overlay/presets?id=${encodeURIComponent(target.id)}`, { method: "DELETE" });
			if (!response.ok) throw new Error("Overlay konnte nicht gelöscht werden.");
			setSaved((current) => current.filter((entry) => entry.id !== target.id));
			if (activeId === target.id) setActiveId(null);
			setMessage({ tone: "success", text: "Overlay gelöscht." });
		} catch (error) {
			setMessage({ tone: "error", text: error instanceof Error ? error.message : "Overlay konnte nicht gelöscht werden." });
		} finally {
			setBusy(false);
		}
	}

	function open(entry: SavedOverlay) {
		onLoad(parseCommunityOverlayConfig(new URLSearchParams(entry.query)));
		setActiveId(entry.id);
		setMessage({ tone: "success", text: `„${entry.name}“ geöffnet.` });
	}

	function importLink() {
		const value = importUrl.trim();
		try {
			const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(value) || value.startsWith("/") ? value : `https://${value}`, baseUrl);
			if (!value || (url.pathname !== "/obs/community" && url.pathname !== "/overlay")) throw new Error("Das ist kein Link von diesem Overlay-Builder.");
			const id = url.searchParams.get("id");
			if (id !== null) {
				const entry = saved.find((candidate) => candidate.id === id.toLowerCase());
				if (!entry) throw new Error("Dieses Overlay gehört nicht zu deinem Konto. Melde dich mit dem Konto an, das es gespeichert hat.");
				open(entry);
				return;
			}
			const imported = parseCommunityOverlayConfig(url.searchParams);
			if (!imported.accountId && !imported.ingame.includes("#")) throw new Error("In diesem Link ist kein Riot-Account gespeichert.");
			onLoad(imported);
			setActiveId(null);
			setMessage({ tone: "success", text: "Overlay geladen. Du kannst es jetzt ändern." });
		} catch (error) {
			setMessage({ tone: "error", text: error instanceof TypeError ? "Der Link ist ungültig." : error instanceof Error ? error.message : "Der Link ist ungültig." });
		}
	}

	return (
		<section className="builder-panel builder-link" aria-labelledby="step-link">
			<h2 id="step-link" className="builder-step">
				<span>3</span> In OBS einfügen
			</h2>
			<div className="builder-actions">
				{active ? (
					<>
						<button type="button" className={`button small ${changed ? "primary" : "ghost"}`} disabled={!ready || busy || !changed} onClick={() => save(active)}>
							{busy ? "Speichert…" : changed ? "Änderungen speichern" : "Gespeichert"}
						</button>
						<button type="button" className={`button small ${changed ? "ghost" : "primary"}`} onClick={() => copy(link)}>
							OBS-Link kopieren
						</button>
						<button type="button" className="button ghost small" disabled={!ready || busy} onClick={() => save(null)}>
							Als neues Overlay speichern
						</button>
					</>
				) : signedIn ? (
					<>
						<button type="button" className="button primary small" disabled={!ready || busy} onClick={() => save(null)}>
							{busy ? "Speichert…" : "Speichern und OBS-Link kopieren"}
						</button>
						<button type="button" className="button ghost small" disabled={!ready} onClick={() => copy(longLink)}>
							Nur Link kopieren
						</button>
					</>
				) : (
					<button type="button" className="button primary small" disabled={!ready} onClick={() => copy(longLink)}>
						OBS-Link kopieren
					</button>
				)}
			</div>
			<p aria-live="polite" className="builder-message" data-tone={shownMessage?.tone}>
				{shownMessage?.text ??
					(!ready
						? "Trage zuerst deine Riot-ID ein. Dann bekommst du hier deinen Link."
						: changed
							? "Noch nicht gespeichert. OBS zeigt bis dahin das alte Design."
							: active
								? `Du bearbeitest „${active.name}“. Der Link in OBS bleibt gleich.`
								: signedIn
									? "Gespeicherte Overlays änderst du hier. OBS übernimmt es von selbst."
									: "Dieser Link enthält alle Einstellungen. Nach einer Änderung brauchst du einen neuen.")}
			</p>
			{signedIn === false ? (
				<div className="builder-signin">
					<p>Mit Discord bekommst du einen kurzen Link. Änderungen landen dann automatisch in OBS.</p>
					<button
						type="button"
						className="button ghost small"
						onClick={() => void signIn("discord", { redirectTo: `${window.location.origin}/overlay?${communityOverlayParams(config).toString()}` })}
					>
						Mit Discord anmelden
					</button>
				</div>
			) : null}
			{ready ? (
				<input
					readOnly
					name="overlay-url"
					aria-label="Link für die OBS-Browserquelle"
					value={link}
					onFocus={(event) => event.currentTarget.select()}
					className="builder-input builder-url"
				/>
			) : null}
			<ol className="builder-guide">
				<li>In OBS unter Quellen auf + klicken und „Browser“ wählen.</li>
				<li>Den Link bei URL einfügen.</li>
				<li>
					Breite <b>{size.width}</b> und Höhe <b>{size.height}</b> eintragen.
				</li>
			</ol>
			{saved.length ? (
				<div className="builder-saved">
					<h3>Deine Overlays</h3>
					<ul>
						{saved.map((entry) => (
							<li key={entry.id} data-active={entry.id === activeId}>
								<button type="button" onClick={() => open(entry)}>
									{entry.name}
								</button>
								<button type="button" className="builder-delete" disabled={busy} onClick={() => setPendingDelete(entry)} aria-label={`${entry.name} löschen`}>
									Löschen
								</button>
							</li>
						))}
					</ul>
				</div>
			) : null}
			<details className="builder-import">
				<summary>Vorhandenen Link ändern</summary>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						importLink();
					}}
				>
					<input
						value={importUrl}
						onChange={(event) => setImportUrl(event.target.value)}
						inputMode="url"
						name="overlay-import-url"
						autoComplete="off"
						spellCheck={false}
						placeholder="https://lauchgruen.de/obs/community?…"
						aria-label="Vorhandener Overlay-Link"
						className="builder-input"
					/>
					<button type="submit" className="button ghost small">
						Laden
					</button>
				</form>
			</details>
			<ConfirmDialog
				open={Boolean(pendingDelete)}
				tone="danger"
				title="Overlay löschen?"
				description={pendingDelete ? `„${pendingDelete.name}“ wird gelöscht. Der Link dazu bleibt in OBS dann leer.` : ""}
				confirmLabel="Overlay löschen"
				cancelLabel="Abbrechen"
				onConfirm={() => {
					if (pendingDelete) void remove(pendingDelete);
					setPendingDelete(null);
				}}
				onCancel={() => setPendingDelete(null)}
			/>
		</section>
	);
}
