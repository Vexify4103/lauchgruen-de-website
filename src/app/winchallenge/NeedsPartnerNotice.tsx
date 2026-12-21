import { Message } from "./parts";

/** Shown to players without a full team: the Win Challenge is duo only. */
export function NeedsPartnerNotice() {
	return (
		<Message tone="amber">
			Die Win Challenge ist ein Duo-Event. Ohne Partner kannst du nicht mitspielen. Such dir einen Partner und gib ihm euren Team-Code, oder frag im Discord nach. Vor dem
			Start versucht die Orga, übrige Einzelspieler zusammenzubringen.
		</Message>
	);
}
