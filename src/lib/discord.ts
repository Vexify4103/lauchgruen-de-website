const DISCORD_API = "https://discord.com/api/v10";
const DISCORD_ROLE_MAX_ATTEMPTS = 5;
const DISCORD_NICKNAME_MAX_ATTEMPTS = 5;
const DISCORD_MEMBER_MAX_ATTEMPTS = 5;
const DISCORD_DM_MAX_ATTEMPTS = 5;
// A connection that never answers must not stop the whole job queue.
const DISCORD_TIMEOUT_MS = 20_000;
const UNKNOWN_MEMBER = 10007;
const UNKNOWN_ROLE = 10011;
const UNKNOWN_USER = 10013;

export const LEFT_SERVER = "nicht mehr auf dem Server";
/** `skipped`: nothing to do, for example because the person left the server. Never counts as an error. */
export type DiscordOperationResult = { ok: true; skipped?: string } | { ok: false; message: string };

let discordRoleMutationQueue: Promise<void> = Promise.resolve();
let discordNicknameMutationQueue: Promise<void> = Promise.resolve();

export const DISCORD_INVITE_URL = "https://discord.gg/GFYv7K3SKb";

export type DiscordMessagePayload = {
	content?: string;
	embeds?: Array<{
		author?: { name: string; icon_url?: string };
		title?: string;
		description?: string;
		color?: number;
		fields?: Array<{ name: string; value: string; inline?: boolean }>;
		footer?: { text: string; icon_url?: string };
		timestamp?: string;
	}>;
	components?: Array<{
		type: 1;
		components: Array<{
			type: 2;
			style: 5;
			label: string;
			url: string;
		}>;
	}>;
};

export type DiscordDirectMessagePayload = DiscordMessagePayload;

function discordBotToken() {
	return process.env.DISCORD_TOKEN ?? process.env.DISCORD_BOT_TOKEN ?? "";
}

function discordGuildId() {
	return process.env.DISCORD_GUILD_ID ?? "";
}

type DiscordMember = {
	user?: { id?: string };
	nick?: string | null;
	roles?: string[];
};

export type DiscordGuildMemberSummary = { id: string; roles: string[]; nick?: string | null };

export type DiscordRoleCheck =
	| { status: "missing-config"; message: string }
	| { status: "missing-member"; message: string }
	| { status: "missing-role"; message: string }
	| { status: "synced"; message: string }
	| { status: "error"; message: string };

export function formatTournamentNickname(displayName: string, riotId: string) {
	const name = displayName.trim() || riotId.split("#")[0] || "Player";
	const separator = " | ";
	const availableNameLength = Math.max(1, 32 - separator.length - riotId.length);
	return `${name.slice(0, availableNameLength)}${separator}${riotId}`.slice(0, 32);
}

export async function isDiscordGuildMember(discordId: string): Promise<boolean | null> {
	const token = discordBotToken();
	const guildId = discordGuildId();
	if (!token || !guildId) return null;

	const response = await fetchDiscordGuildMemberResponse(discordId, token, guildId);

	if (!response) return null;
	if (response.status === 404) return false;
	if (!response.ok) return null;
	return true;
}

export async function listDiscordGuildMembers(): Promise<{ ok: true; members: DiscordGuildMemberSummary[] } | { ok: false; message: string }> {
	const token = discordBotToken();
	const guildId = discordGuildId();
	if (!token || !guildId) return { ok: false, message: "Discord Bot Token oder Guild ID fehlt." };

	const members: DiscordGuildMemberSummary[] = [];
	let after = "0";
	for (let page = 0; page < 100; page += 1) {
		let response: Response | null = null;
		for (let attempt = 1; attempt <= DISCORD_MEMBER_MAX_ATTEMPTS; attempt += 1) {
			try {
				response = await fetch(`${DISCORD_API}/guilds/${guildId}/members?limit=1000&after=${after}`, {
					headers: { authorization: `Bot ${token}` },
					cache: "no-store",
					signal: AbortSignal.timeout(DISCORD_TIMEOUT_MS),
				});
			} catch {
				if (attempt === DISCORD_MEMBER_MAX_ATTEMPTS) return { ok: false, message: "Discord-Mitglieder konnten wegen eines Netzwerkfehlers nicht geladen werden." };
				await wait(250 * attempt);
				continue;
			}
			if (response.status === 429 && attempt < DISCORD_MEMBER_MAX_ATTEMPTS) {
				const body = (await response
					.clone()
					.json()
					.catch(() => null)) as { retry_after?: number } | null;
				await wait(Math.ceil((body?.retry_after ?? 1) * 1000) + 150);
				continue;
			}
			break;
		}
		if (!response?.ok)
			return { ok: false, message: `Discord-Mitglieder konnten nicht geladen werden (HTTP ${response?.status ?? "Netzwerkfehler"}). Prüfe den Server-Members-Intent.` };
		const pageMembers = (await response.json()) as DiscordMember[];
		for (const member of pageMembers) {
			if (member.user?.id) members.push({ id: member.user.id, roles: member.roles ?? [], nick: member.nick ?? null });
		}
		if (pageMembers.length < 1000) break;
		after = pageMembers.at(-1)?.user?.id ?? after;
	}
	return { ok: true, members };
}

async function getDiscordGuildMember(discordId: string): Promise<DiscordMember | null | "missing-config" | "missing-member" | "error"> {
	const token = discordBotToken();
	const guildId = discordGuildId();
	if (!token || !guildId) return "missing-config";

	const response = await fetchDiscordGuildMemberResponse(discordId, token, guildId);

	if (!response) return "error";
	if (response.status === 404) return "missing-member";
	if (!response.ok) return "error";
	return (await response.json().catch(() => null)) as DiscordMember | null;
}

async function fetchDiscordGuildMemberResponse(discordId: string, token: string, guildId: string): Promise<Response | null> {
	for (let attempt = 1; attempt <= DISCORD_MEMBER_MAX_ATTEMPTS; attempt += 1) {
		let response: Response;
		try {
			response = await fetch(`${DISCORD_API}/guilds/${guildId}/members/${discordId}`, {
				headers: { authorization: `Bot ${token}` },
				cache: "no-store",
				signal: AbortSignal.timeout(DISCORD_TIMEOUT_MS),
			});
		} catch {
			if (attempt === DISCORD_MEMBER_MAX_ATTEMPTS) return null;
			await wait(250 * attempt);
			continue;
		}

		if (response.status === 429 && attempt < DISCORD_MEMBER_MAX_ATTEMPTS) {
			const body = (await response
				.clone()
				.json()
				.catch(() => null)) as { retry_after?: number } | null;
			const retryAfterSeconds =
				body?.retry_after ?? parseRetryAfter(response.headers.get("retry-after")) ?? parseRetryAfter(response.headers.get("x-ratelimit-reset-after")) ?? 1;
			await wait(Math.ceil(retryAfterSeconds * 1000) + 150);
			continue;
		}

		return response;
	}

	return null;
}

export async function checkDiscordMemberRole(input: { discordId: string; roleId?: string }): Promise<DiscordRoleCheck> {
	const roleId = input.roleId?.trim();
	if (!roleId) {
		return {
			status: "missing-config",
			message: "DISCORD_CAPTAINS_ROLE_ID fehlt.",
		};
	}

	const member = await getDiscordGuildMember(input.discordId);
	if (member === "missing-config") {
		return {
			status: "missing-config",
			message: "Discord Bot Token oder Guild ID fehlt.",
		};
	}
	if (member === "missing-member") {
		return {
			status: "missing-member",
			message: "User ist nicht auf dem Discord.",
		};
	}
	if (member === "error" || !member) {
		return {
			status: "error",
			message: "Discord Member konnte nicht gelesen werden.",
		};
	}
	if (!member.roles?.includes(roleId)) {
		return {
			status: "missing-role",
			message: "Captain-Rolle fehlt.",
		};
	}
	return {
		status: "synced",
		message: "Captain-Rolle synchronisiert.",
	};
}

type DiscordNicknameResult = { ok: true; changed: boolean; skipped?: string } | { ok: false; message: string };

export async function setDiscordNickname(input: { discordId: string; displayName: string; riotId: string }): Promise<DiscordNicknameResult> {
	const run = discordNicknameMutationQueue.then(
		() => setDiscordNicknameWithRetry(input),
		() => setDiscordNicknameWithRetry(input)
	);
	discordNicknameMutationQueue = run.then(
		() => undefined,
		() => undefined
	);
	return run;
}

export async function clearDiscordNickname(discordId: string): Promise<DiscordNicknameResult> {
	const run = discordNicknameMutationQueue.then(
		() => clearDiscordNicknameWithRetry(discordId),
		() => clearDiscordNicknameWithRetry(discordId)
	);
	discordNicknameMutationQueue = run.then(
		() => undefined,
		() => undefined
	);
	return run;
}

async function clearDiscordNicknameWithRetry(discordId: string): Promise<DiscordNicknameResult> {
	const token = discordBotToken();
	const guildId = discordGuildId();
	if (!token || !guildId) {
		return { ok: false, message: "Discord-Nickname-Reset übersprungen: Bot-Token oder Guild-ID fehlt." };
	}

	const member = await getDiscordGuildMember(discordId);
	if (member === "missing-config") {
		return { ok: false, message: "Discord-Nickname-Reset übersprungen: Bot-Token oder Guild-ID fehlt." };
	}
	// Left the server: there is no nickname to remove.
	if (member === "missing-member") {
		return { ok: true, changed: false, skipped: LEFT_SERVER };
	}
	if (member === "error" || !member) {
		return { ok: false, message: "Discord-Mitglied konnte vor dem Nickname-Reset nicht gelesen werden." };
	}
	if (!member.nick) {
		return { ok: true, changed: false };
	}

	for (let attempt = 1; attempt <= DISCORD_NICKNAME_MAX_ATTEMPTS; attempt += 1) {
		let response: Response;
		try {
			response = await fetch(`${DISCORD_API}/guilds/${guildId}/members/${discordId}`, {
				method: "PATCH",
				headers: {
					authorization: `Bot ${token}`,
					"content-type": "application/json",
				},
				body: JSON.stringify({ nick: null }),
				signal: AbortSignal.timeout(DISCORD_TIMEOUT_MS),
			});
		} catch {
			if (attempt === DISCORD_NICKNAME_MAX_ATTEMPTS) {
				return { ok: false, message: "Discord-Nickname konnte wegen eines Netzwerkfehlers nicht zurückgesetzt werden." };
			}
			await wait(300 * attempt);
			continue;
		}

		if (response.ok) {
			await wait(250);
			return { ok: true, changed: true };
		}

		if (response.status === 429 && attempt < DISCORD_NICKNAME_MAX_ATTEMPTS) {
			const body = (await response.json().catch(() => null)) as { retry_after?: number } | null;
			const retryAfterSeconds =
				body?.retry_after ?? parseRetryAfter(response.headers.get("retry-after")) ?? parseRetryAfter(response.headers.get("x-ratelimit-reset-after")) ?? 1;
			await wait(Math.ceil(retryAfterSeconds * 1000) + 250);
			continue;
		}

		if (response.status === 404) {
			return { ok: true, changed: false };
		}

		if (response.status === 403) {
			return {
				ok: false,
				message: "Discord-Nickname konnte nicht zurückgesetzt werden (HTTP 403). Prüfe „Nicknames verwalten“ und ob die Bot-Rolle über den Rollen der Spieler steht.",
			};
		}

		const detail = await response.text().catch(() => "");
		return {
			ok: false,
			message: `Discord-Nickname konnte nicht zurückgesetzt werden (HTTP ${response.status}${detail ? `: ${detail.slice(0, 180)}` : ""}).`,
		};
	}

	return { ok: false, message: "Discord-Nickname konnte nach mehreren Versuchen nicht zurückgesetzt werden." };
}

async function setDiscordNicknameWithRetry(input: { discordId: string; displayName: string; riotId: string }): Promise<DiscordNicknameResult> {
	const token = discordBotToken();
	const guildId = discordGuildId();
	if (!token || !guildId) {
		return { ok: false, message: "Discord-Nickname-Sync übersprungen: Bot-Token oder Guild-ID fehlt." };
	}

	const nickname = formatTournamentNickname(input.displayName, input.riotId);
	const member = await getDiscordGuildMember(input.discordId);
	if (member === "missing-config") {
		return { ok: false, message: "Discord-Nickname-Sync übersprungen: Bot-Token oder Guild-ID fehlt." };
	}
	if (member === "missing-member") {
		return { ok: true, changed: false, skipped: LEFT_SERVER };
	}
	if (member === "error" || !member) {
		return { ok: false, message: "Discord-Mitglied konnte vor dem Nickname-Sync nicht gelesen werden." };
	}
	if (member.nick === nickname) {
		return { ok: true, changed: false };
	}

	for (let attempt = 1; attempt <= DISCORD_NICKNAME_MAX_ATTEMPTS; attempt += 1) {
		let response: Response;
		try {
			response = await fetch(`${DISCORD_API}/guilds/${guildId}/members/${input.discordId}`, {
				method: "PATCH",
				headers: {
					authorization: `Bot ${token}`,
					"content-type": "application/json",
				},
				body: JSON.stringify({ nick: nickname }),
				signal: AbortSignal.timeout(DISCORD_TIMEOUT_MS),
			});
		} catch {
			if (attempt === DISCORD_NICKNAME_MAX_ATTEMPTS) {
				return { ok: false, message: "Discord-Nickname konnte wegen eines Netzwerkfehlers nicht geändert werden." };
			}
			await wait(300 * attempt);
			continue;
		}

		if (response.ok) {
			await wait(250);
			return { ok: true, changed: true };
		}

		if (response.status === 429 && attempt < DISCORD_NICKNAME_MAX_ATTEMPTS) {
			const body = (await response.json().catch(() => null)) as { retry_after?: number } | null;
			const retryAfterSeconds =
				body?.retry_after ?? parseRetryAfter(response.headers.get("retry-after")) ?? parseRetryAfter(response.headers.get("x-ratelimit-reset-after")) ?? 1;
			await wait(Math.ceil(retryAfterSeconds * 1000) + 250);
			continue;
		}

		if (response.status === 404) {
			return { ok: true, changed: false, skipped: LEFT_SERVER };
		}

		if (response.status === 403) {
			return {
				ok: false,
				message: "Discord-Nickname konnte nicht geändert werden (HTTP 403). Prüfe „Nicknames verwalten“ und ob die Bot-Rolle über den Rollen der Spieler steht.",
			};
		}

		const detail = await response.text().catch(() => "");
		return {
			ok: false,
			message: `Discord-Nickname konnte nicht geändert werden (HTTP ${response.status}${detail ? `: ${detail.slice(0, 180)}` : ""}).`,
		};
	}

	return { ok: false, message: "Discord-Nickname konnte nach mehreren Versuchen nicht geändert werden." };
}

export async function setDiscordMemberRole(input: { discordId: string; roleId: string; enabled: boolean }): Promise<DiscordOperationResult> {
	const run = discordRoleMutationQueue.then(
		() => setDiscordMemberRoleWithRetry(input),
		() => setDiscordMemberRoleWithRetry(input)
	);
	discordRoleMutationQueue = run.then(
		() => undefined,
		() => undefined
	);
	return run;
}

/** Discord refuses a DM the same way for closed DMs and for people without a shared server, so look the person up. */
async function hasLeftServer(discordId: string, response: Response | null) {
	return Boolean(response && [400, 403, 404].includes(response.status)) && (await isDiscordGuildMember(discordId)) === false;
}

export async function sendDiscordDirectMessage(input: { discordId: string; message?: string; payload?: DiscordDirectMessagePayload }): Promise<DiscordOperationResult> {
	const token = discordBotToken();
	if (!token) return { ok: false, message: "Discord-DM übersprungen: Bot-Token fehlt." };
	if (!input.message && !input.payload) return { ok: false, message: "Discord-DM übersprungen: Nachricht fehlt." };

	const channelResponse = await discordRequestWithRetry(`${DISCORD_API}/users/@me/channels`, {
		method: "POST",
		headers: { authorization: `Bot ${token}`, "content-type": "application/json" },
		body: JSON.stringify({ recipient_id: input.discordId }),
	});
	if (!channelResponse?.ok) {
		if (await hasLeftServer(input.discordId, channelResponse)) return { ok: true, skipped: LEFT_SERVER };
		return {
			ok: false,
			message:
				channelResponse?.status === 403
					? "Discord-DM konnte nicht geöffnet werden. Die Person blockiert möglicherweise Bot-DMs."
					: `Discord-DM-Kanal konnte nicht geöffnet werden (HTTP ${channelResponse?.status ?? "Netzwerkfehler"}).`,
		};
	}
	const channel = (await channelResponse.json().catch(() => null)) as { id?: string } | null;
	if (!channel?.id) return { ok: false, message: "Discord hat keinen DM-Kanal zurückgegeben." };

	const messageResponse = await discordRequestWithRetry(`${DISCORD_API}/channels/${channel.id}/messages`, {
		method: "POST",
		headers: { authorization: `Bot ${token}`, "content-type": "application/json" },
		body: JSON.stringify({
			...(input.payload ?? { content: input.message?.slice(0, 2000) }),
			...(input.payload?.content ? { content: input.payload.content.slice(0, 2000) } : {}),
			allowed_mentions: { parse: [] },
		}),
	});
	if (messageResponse?.ok) return { ok: true };
	if (await hasLeftServer(input.discordId, messageResponse)) return { ok: true, skipped: LEFT_SERVER };
	return {
		ok: false,
		message:
			messageResponse?.status === 403
				? "Discord-DM wurde abgelehnt. Die Person hat DMs möglicherweise deaktiviert."
				: `Discord-DM konnte nicht gesendet werden (HTTP ${messageResponse?.status ?? "Netzwerkfehler"}).`,
	};
}

export async function sendDiscordChannelMessage(input: {
	channelId: string;
	roleId?: string;
	userIds?: string[];
	message?: string;
	payload?: DiscordMessagePayload;
}): Promise<{ ok: true; messageId?: string } | { ok: false; message: string }> {
	const token = discordBotToken();
	if (!token) return { ok: false, message: "Discord-Teamnachricht übersprungen: Bot-Token fehlt." };
	if (!input.channelId.trim()) return { ok: false, message: "Discord-Teamnachricht übersprungen: Channel-ID fehlt." };
	if (!input.message && !input.payload) return { ok: false, message: "Discord-Teamnachricht übersprungen: Nachricht fehlt." };
	if (input.roleId) {
		const guildId = discordGuildId();
		if (!guildId) return { ok: false, message: "Discord-Teamnachricht übersprungen: Guild-ID fehlt." };
		const roleResponse = await discordRequestWithRetry(`${DISCORD_API}/guilds/${guildId}/roles/${input.roleId}`, {
			method: "PATCH",
			headers: { authorization: `Bot ${token}`, "content-type": "application/json" },
			body: JSON.stringify({ mentionable: true }),
		});
		if (!roleResponse?.ok) {
			return {
				ok: false,
				message:
					roleResponse?.status === 403
						? "Discord-Teamrolle konnte nicht für den Match-Call freigegeben werden. Prüfe „Rollen verwalten“ und die Bot-Rollenposition."
						: `Discord-Teamrolle konnte nicht vorbereitet werden (HTTP ${roleResponse?.status ?? "Netzwerkfehler"}).`,
			};
		}
	}

	const messageResponse = await discordRequestWithRetry(`${DISCORD_API}/channels/${input.channelId}/messages`, {
		method: "POST",
		headers: { authorization: `Bot ${token}`, "content-type": "application/json" },
		body: JSON.stringify({
			...(input.payload ?? { content: input.message?.slice(0, 2000) }),
			...(input.payload?.content ? { content: input.payload.content.slice(0, 2000) } : {}),
			allowed_mentions: { parse: [], roles: input.roleId ? [input.roleId] : [], ...(input.userIds?.length ? { users: input.userIds } : {}) },
		}),
	});
	if (messageResponse?.ok) {
		const sent = (await messageResponse.json().catch(() => null)) as { id?: string } | null;
		return { ok: true, messageId: sent?.id };
	}
	return {
		ok: false,
		message:
			messageResponse?.status === 403
				? "Discord-Teamnachricht wurde abgelehnt. Dem Bot fehlen wahrscheinlich Rechte für diesen Kanal."
				: `Discord-Teamnachricht konnte nicht gesendet werden (HTTP ${messageResponse?.status ?? "Netzwerkfehler"}).`,
	};
}

/**
 * Replaces the content of a message the bot posted earlier. Without a stored message id it looks
 * through the last 100 messages for the bot's own post whose first embed title starts with `titlePrefix`.
 * Editing never pings anyone again.
 */
export async function editDiscordChannelMessage(input: {
	channelId: string;
	messageId?: string;
	titlePrefix: string;
	roleId?: string;
	userIds?: string[];
	payload: DiscordMessagePayload;
}): Promise<{ ok: true; messageId: string } | { ok: false; message: string }> {
	const token = discordBotToken();
	if (!token) return { ok: false, message: "Discord-Nachricht nicht bearbeitet: Bot-Token fehlt." };
	const headers = { authorization: `Bot ${token}`, "content-type": "application/json" };
	let messageId = input.messageId;
	if (!messageId) {
		const [meResponse, listResponse] = await Promise.all([
			discordRequestWithRetry(`${DISCORD_API}/users/@me`, { headers }),
			discordRequestWithRetry(`${DISCORD_API}/channels/${input.channelId}/messages?limit=100`, { headers }),
		]);
		if (!meResponse?.ok || !listResponse?.ok) {
			return { ok: false, message: `Alte Discord-Nachricht konnte nicht gesucht werden (HTTP ${listResponse?.status ?? meResponse?.status ?? "Netzwerkfehler"}).` };
		}
		const me = (await meResponse.json()) as { id: string };
		const messages = (await listResponse.json()) as { id: string; author?: { id: string }; embeds?: { title?: string }[] }[];
		// Newest first; the oldest match is the original post.
		messageId = messages.filter((message) => message.author?.id === me.id && message.embeds?.[0]?.title?.startsWith(input.titlePrefix)).at(-1)?.id;
		if (!messageId) return { ok: false, message: "Alte Discord-Nachricht nicht gefunden; nichts bearbeitet." };
	}
	const response = await discordRequestWithRetry(`${DISCORD_API}/channels/${input.channelId}/messages/${messageId}`, {
		method: "PATCH",
		headers,
		body: JSON.stringify({
			...input.payload,
			...(input.payload.content ? { content: input.payload.content.slice(0, 2000) } : {}),
			allowed_mentions: { parse: [], roles: input.roleId ? [input.roleId] : [], ...(input.userIds?.length ? { users: input.userIds } : {}) },
		}),
	});
	if (response?.ok) return { ok: true, messageId };
	return { ok: false, message: `Discord-Nachricht konnte nicht bearbeitet werden (HTTP ${response?.status ?? "Netzwerkfehler"}).` };
}

async function discordRequestWithRetry(url: string, init: RequestInit): Promise<Response | null> {
	for (let attempt = 1; attempt <= DISCORD_DM_MAX_ATTEMPTS; attempt += 1) {
		let response: Response;
		try {
			response = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(DISCORD_TIMEOUT_MS) });
		} catch {
			if (attempt === DISCORD_DM_MAX_ATTEMPTS) return null;
			await wait(300 * attempt);
			continue;
		}
		if (response.status !== 429 || attempt === DISCORD_DM_MAX_ATTEMPTS) return response;
		const body = (await response
			.clone()
			.json()
			.catch(() => null)) as { retry_after?: number } | null;
		const retryAfterSeconds =
			body?.retry_after ?? parseRetryAfter(response.headers.get("retry-after")) ?? parseRetryAfter(response.headers.get("x-ratelimit-reset-after")) ?? 1;
		await wait(Math.ceil(retryAfterSeconds * 1000) + 150);
	}
	return null;
}

async function setDiscordMemberRoleWithRetry(input: { discordId: string; roleId: string; enabled: boolean }): Promise<DiscordOperationResult> {
	const token = discordBotToken();
	const guildId = discordGuildId();
	if (!token || !guildId) {
		return { ok: false, message: "Discord role sync skipped: bot token or guild ID missing." };
	}

	for (let attempt = 1; attempt <= DISCORD_ROLE_MAX_ATTEMPTS; attempt += 1) {
		let response: Response;
		try {
			response = await fetch(`${DISCORD_API}/guilds/${guildId}/members/${input.discordId}/roles/${input.roleId}`, {
				method: input.enabled ? "PUT" : "DELETE",
				headers: { authorization: `Bot ${token}` },
				cache: "no-store",
				signal: AbortSignal.timeout(DISCORD_TIMEOUT_MS),
			});
		} catch {
			if (attempt === DISCORD_ROLE_MAX_ATTEMPTS) {
				return {
					ok: false,
					message: `Discord-Rolle konnte für ${input.discordId} wegen eines Netzwerkfehlers nicht ${input.enabled ? "vergeben" : "entfernt"} werden.`,
				};
			}
			await wait(250 * attempt);
			continue;
		}

		if (response.ok) {
			await wait(175);
			return { ok: true };
		}

		if (response.status === 429 && attempt < DISCORD_ROLE_MAX_ATTEMPTS) {
			const body = (await response.json().catch(() => null)) as { retry_after?: number } | null;
			const retryAfterSeconds =
				body?.retry_after ?? parseRetryAfter(response.headers.get("retry-after")) ?? parseRetryAfter(response.headers.get("x-ratelimit-reset-after")) ?? 1;
			await wait(Math.ceil(retryAfterSeconds * 1000) + 100);
			continue;
		}

		if (response.status === 404) {
			const { code } = ((await response.json().catch(() => null)) ?? {}) as { code?: number };
			if (code === UNKNOWN_MEMBER || code === UNKNOWN_USER) return { ok: true, skipped: LEFT_SERVER };
			if (code === UNKNOWN_ROLE) {
				return input.enabled ? { ok: false, message: "Die Rolle gibt es auf Discord nicht mehr." } : { ok: true, skipped: "Rolle gibt es nicht mehr" };
			}
		}

		return {
			ok: false,
			message: `Discord-Rolle konnte für ${input.discordId} nicht ${input.enabled ? "vergeben" : "entfernt"} werden (HTTP ${response.status}). Prüfe „Rollen verwalten“ und die Rollen-Hierarchie.`,
		};
	}

	return {
		ok: false,
		message: `Discord-Rolle konnte für ${input.discordId} nach mehreren Versuchen nicht ${input.enabled ? "vergeben" : "entfernt"} werden.`,
	};
}

/** Text and announcement channels of the server in display order, or null when Discord does not answer. */
export async function listDiscordTextChannels(): Promise<{ id: string; name: string; group: string }[] | null> {
	const token = discordBotToken();
	const guildId = discordGuildId();
	if (!token || token.startsWith("disabled") || !guildId) return null;
	const response = await discordRequestWithRetry(`${DISCORD_API}/guilds/${guildId}/channels`, { headers: { authorization: `Bot ${token}` } });
	if (!response?.ok) return null;
	const channels = (await response.json()) as { id: string; name: string; type: number; position: number; parent_id?: string | null }[];
	const parents = new Map(channels.filter((channel) => channel.type === 4).map((channel) => [channel.id, channel]));
	const parentOf = (channel: { parent_id?: string | null }) => (channel.parent_id ? parents.get(channel.parent_id) : undefined);
	return channels
		.filter((channel) => channel.type === 0 || channel.type === 5)
		.sort((a, b) => (parentOf(a)?.position ?? -1) - (parentOf(b)?.position ?? -1) || a.position - b.position)
		.map((channel) => ({ id: channel.id, name: channel.name, group: parentOf(channel)?.name ?? "Ohne Kategorie" }));
}

function parseRetryAfter(value: string | null): number | null {
	if (!value) return null;
	const parsed = Number.parseFloat(value);
	return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function wait(milliseconds: number) {
	return new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}
