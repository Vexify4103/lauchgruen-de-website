"use client";

import { ErrorScreen } from "@/components/ErrorScreen";

export default function TournamentError({ error }: { error: Error & { digest?: string } }) {
	return (
		<ErrorScreen error={error} title="Diese Turnierdaten sind gerade nicht erreichbar.">
			Bitte versuche es erneut. Bereits gespeicherte Bewerbungen, Roster und Ergebnisse werden dadurch nicht verändert.
		</ErrorScreen>
	);
}
