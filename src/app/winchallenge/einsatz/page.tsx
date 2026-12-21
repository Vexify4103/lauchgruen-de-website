import type { Metadata } from "next";
import { DiscordSignInButton } from "@/app/tournament/DiscordSignInButton";
import { currentUser } from "@/lib/winchallenge/http";
import { SubpageHeader } from "../parts";
import { EinsatzClient } from "./EinsatzClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Einsatz", robots: { index: false, follow: false } };

export default async function EinsatzPage() {
	const user = await currentUser();
	return (
		<div className="stage wc">
			<SubpageHeader title="Dein Einsatz">
				Nach dem Ende schenkt jeder einen Twitch-Sub an ein Team aus den Top 3. Hier siehst du, an wen, und wer dir etwas schenkt.
			</SubpageHeader>
			{user ? (
				<EinsatzClient />
			) : (
				<DiscordSignInButton redirectTo="/winchallenge/einsatz" returnToCurrentPage className="button primary">
					Mit Discord anmelden
				</DiscordSignInButton>
			)}
		</div>
	);
}
