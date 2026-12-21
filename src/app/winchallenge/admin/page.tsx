import type { Metadata } from "next";
import { DiscordSignInButton } from "@/app/tournament/DiscordSignInButton";
import { currentUser } from "@/lib/winchallenge/http";
import { SubpageHeader } from "../parts";
import { WinAdminClient } from "./WinAdminClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function WinChallengeAdminPage() {
	const user = await currentUser();
	if (!user) {
		return (
			<div className="stage wc">
				<SubpageHeader title="Win Challenge Admin">Bitte mit Discord anmelden.</SubpageHeader>
				<DiscordSignInButton redirectTo="/winchallenge/admin" returnToCurrentPage className="button primary">
					Mit Discord anmelden
				</DiscordSignInButton>
			</div>
		);
	}
	if (!user.isOwner) {
		return (
			<div className="stage wc">
				<SubpageHeader title="Kein Zugriff">Diese Seite ist nur für die Orga.</SubpageHeader>
			</div>
		);
	}
	return <WinAdminClient />;
}
