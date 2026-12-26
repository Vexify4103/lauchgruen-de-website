"use client";

import { useCallback, useEffect, useState } from "react";
import { ThemedSelect } from "@/components/ThemedSelect";
import type { NotifySettings } from "@/lib/winchallenge/extras";
import { Message } from "../parts";
import { winFetch } from "../win-api";

type DiscordState = { settings: NotifySettings; channels: { id: string; name: string; group: string }[] | null; canSend: boolean };

/** Channel posts and reminder DMs. Both switches are off until somebody saves them on. */
export function DiscordPanel() {
	const [state, setState] = useState<DiscordState | null>(null);
	const [draft, setDraft] = useState<NotifySettings | null>(null);
	const [message, setMessage] = useState<{ text: string; danger?: boolean } | null>(null);
	const [busy, setBusy] = useState(false);

	const apply = useCallback((next: DiscordState) => {
		setState(next);
		setDraft(next.settings);
	}, []);

	async function run(task: () => Promise<unknown>, success: string) {
		setBusy(true);
		setMessage(null);
		try {
			await task();
			setMessage({ text: success });
		} catch (cause) {
			setMessage({ text: cause instanceof Error ? cause.message : "Das hat nicht geklappt.", danger: true });
		} finally {
			setBusy(false);
		}
	}

	useEffect(() => {
		winFetch<DiscordState>("/api/winchallenge/admin/discord")
			.then(apply)
			.catch((cause) => setMessage({ text: cause instanceof Error ? cause.message : "Laden fehlgeschlagen.", danger: true }));
	}, [apply]);

	const changed = Boolean(state && draft && JSON.stringify(state.settings) !== JSON.stringify(draft));

	return (
		<section className="wc-panel">
			<h2 className="wc-block-title">Discord-Nachrichten</h2>
			<p className="mt-1 max-w-3xl text-sm leading-6 text-[var(--muted)]">
				Alles ist aus, bis du es hier einschaltest und speicherst. Jede Nachricht geht höchstens einmal raus.
			</p>
			<div aria-live="polite" className="wc-messages mt-4">
				{message ? <Message tone={message.danger ? "danger" : undefined}>{message.text}</Message> : null}
			</div>
			{state && draft ? (
				<div className="mt-5 grid max-w-3xl gap-5">
					<label className="wc-check">
						<input type="checkbox" checked={draft.posts} onChange={(event) => setDraft({ ...draft, posts: event.target.checked })} />
						<span>
							Posts im Kanal
							<small className="block text-[var(--muted)]">Wenn ein Team ein Spiel schafft oder fertig ist. Ohne Ping.</small>
						</span>
					</label>
					<div className="grid gap-1.5 text-xs font-medium text-[var(--muted)]">
						Kanal
						{state.channels ? (
							<ThemedSelect
								value={draft.channelId}
								onChange={(channelId) => setDraft({ ...draft, channelId })}
								ariaLabel="Kanal"
								placeholder="Kanal wählen…"
								options={state.channels.map((channel) => ({ value: channel.id, label: `#${channel.name}`, group: channel.group }))}
							/>
						) : (
							<>
								<input
									aria-label="Kanal-ID"
									className="wc-input"
									inputMode="numeric"
									value={draft.channelId}
									onChange={(event) => setDraft({ ...draft, channelId: event.target.value.trim() })}
								/>
								Discord antwortet nicht, deshalb hier die Kanal-ID eintragen.
							</>
						)}
					</div>
					<label className="wc-check">
						<input type="checkbox" checked={draft.dms} onChange={(event) => setDraft({ ...draft, dms: event.target.checked })} />
						<span>
							Erinnerungen per Direktnachricht an alle Spieler
							<small className="block text-[var(--muted)]">
								24 Stunden und eine Stunde vor dem Start, mit dem, was der Person noch fehlt. Nach dem Ende nach 2 und 7 Tagen an alle mit offenem Sub.
							</small>
						</span>
					</label>
					<div className="flex flex-wrap gap-3">
						<button
							type="button"
							className="button primary"
							disabled={busy || !changed || (draft.posts && !draft.channelId)}
							onClick={() => {
								if (draft.dms && !state.settings.dms && !window.confirm("Direktnachrichten an alle angemeldeten Spieler einschalten?")) return;
								void run(async () => {
									await winFetch("/api/winchallenge/admin/discord", { method: "PUT", body: draft });
									apply(await winFetch<DiscordState>("/api/winchallenge/admin/discord"));
								}, "Discord-Einstellungen gespeichert.");
							}}
						>
							Speichern
						</button>
						<button
							type="button"
							className="button ghost"
							disabled={busy || changed || !state.settings.channelId || !state.canSend}
							onClick={() => void run(() => winFetch("/api/winchallenge/admin/discord", { body: { test: "channel" } }), "Testnachricht ist im Kanal.")}
						>
							Test im Kanal
						</button>
						<button
							type="button"
							className="button ghost"
							disabled={busy || !state.canSend}
							onClick={() => void run(() => winFetch("/api/winchallenge/admin/discord", { body: { test: "dm" } }), "Testnachricht an dich ist raus.")}
						>
							Test-DM an mich
						</button>
					</div>
					{state.canSend ? null : <p className="text-xs text-[var(--muted)]">Diese Vorschau verschickt nichts. Nachrichten gehen nur vom echten Server raus.</p>}
				</div>
			) : null}
		</section>
	);
}
