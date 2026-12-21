"use client";

import { ErrorScreen } from "@/components/ErrorScreen";

/** Inside the admin shell, so the navigation stays usable. Shows the cause, because only owners get here. */
export default function AdminError({ error }: { error: Error & { digest?: string } }) {
	return (
		<ErrorScreen error={error} title="Diese Admin-Seite ist abgestürzt." showDetails>
			Gespeicherte Daten sind nicht betroffen, nicht gespeicherte Änderungen auf dieser Seite sind weg. Wenn es nach dem Neuladen wieder passiert, hilft der Text unter
			„Technische Details“ bei der Suche.
		</ErrorScreen>
	);
}
