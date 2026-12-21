import type { Metadata } from "next";
import { DiscordSignInButton } from "@/app/tournament/DiscordSignInButton";
import { currentUser } from "@/lib/winchallenge/http";
import { SubpageHeader } from "../parts";
import { ControlClient } from "./ControlClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Steuerung", robots: { index: false, follow: false } };

export default async function ControlPage() {
	const user = await currentUser();
	if (!user) {
		return (
			<div className="stage wc">
				<SubpageHeader title="Steuerung">Bitte mit Discord anmelden, um euren Timer zu steuern.</SubpageHeader>
				<DiscordSignInButton redirectTo="/winchallenge/control" returnToCurrentPage className="button primary">
					Mit Discord anmelden
				</DiscordSignInButton>
			</div>
		);
	}
	return <ControlClient />;
}
