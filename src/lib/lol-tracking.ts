import { getDb } from "@/lib/mongo";

/**
 * LoL tracking opt-out, shared with the Discord bot (DiscordBot/src/lib/lol/optout.ts).
 * A doc in lol_tracking_optouts means the member is not tracked: no LP feed post,
 * not on the infopanel, no rank role. The bot deletes their stored LP history on
 * its next cycle.
 */
const COLLECTION = "lol_tracking_optouts";

type OptOutDoc = { _id: string; optedOutAt: string; source: "discord" | "website" };

async function optouts() {
	return (await getDb()).collection<OptOutDoc>(COLLECTION);
}

export async function isLolTrackingOptedOut(discordId: string): Promise<boolean> {
	return Boolean(await (await optouts()).findOne({ _id: discordId }, { projection: { _id: 1 } }));
}

export async function setLolTrackingOptedOut(discordId: string, optedOut: boolean): Promise<void> {
	const col = await optouts();
	if (optedOut) {
		await col.updateOne({ _id: discordId }, { $setOnInsert: { optedOutAt: new Date().toISOString(), source: "website" } }, { upsert: true });
	} else {
		await col.deleteOne({ _id: discordId });
	}
}
