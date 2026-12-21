"use client";

import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useEffectEvent, useMemo, useState, useSyncExternalStore } from "react";
import type { PlayerRole, RosterApplicant, RosterSnapshot, RosterTeam } from "@/lib/roster";
import { snakeFillAssignments, type BalanceResult } from "@/lib/snake-fill";
import { formatRankScore, parseRank } from "@/lib/rank-score";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useUnsavedChanges } from "@/components/UnsavedChangesProvider";
import { isAdminVersionConflict, useAdminConflict } from "@/components/AdminConflictProvider";
import { ThemedSelect } from "@/components/ThemedSelect";
import { ThemedNumberInput } from "@/components/ThemedNumberInput";
import { GroupAssignmentBoard } from "./GroupAssignmentBoard";
import type { DayOneFormat } from "@/lib/tournament-structure";
import { ChevronDownIcon, CloseIcon, PencilIcon, SearchIcon, StarIcon } from "../AdminIcons";

/** Players are always shown by their Discord username, never by the nickname they typed into the form. */
function playerName(applicant: Pick<RosterApplicant, "discordUsername" | "discordHandle" | "displayName"> | undefined, fallback = ""): string {
	const username = applicant?.discordUsername?.replace(/^@+/, "").trim();
	if (username) return `@${username}`;
	return applicant?.discordHandle?.trim() || fallback || applicant?.displayName?.trim() || "";
}

const THRESHOLD_KEY = "roster-balance-threshold";
const THRESHOLD_DEFAULT = 22;
const thresholdListeners = new Set<() => void>();

function readThreshold(): number {
	try {
		return Math.min(35, Math.max(10, Number(localStorage.getItem(THRESHOLD_KEY)) || THRESHOLD_DEFAULT));
	} catch {
		return THRESHOLD_DEFAULT;
	}
}

/** Fairness threshold remembered in this browser. The server renders the default, so both sides match on load. */
function useSplitThreshold(): [number, (value: number) => void] {
	const subscribe = useCallback((listener: () => void) => {
		thresholdListeners.add(listener);
		return () => void thresholdListeners.delete(listener);
	}, []);
	const value = useSyncExternalStore(subscribe, readThreshold, () => THRESHOLD_DEFAULT);
	const set = useCallback((next: number) => {
		try {
			localStorage.setItem(THRESHOLD_KEY, String(next));
		} catch {
			return;
		}
		for (const listener of thresholdListeners) listener();
	}, []);
	return [value, set];
}

type SortMode = "rank-desc" | "rank-asc" | "role-available";

const SORT_OPTIONS: Array<{ value: SortMode; label: string; title: string }> = [
	{ value: "rank-desc", label: "Elo ↓", title: "Höchster Rang zuerst" },
	{ value: "rank-asc", label: "Elo ↑", title: "Niedrigster Rang zuerst" },
	{
		value: "role-available",
		label: "Rolle frei",
		title: "Wunschrolle ist in mindestens einem Team noch offen",
	},
];

function normalizeRoleName(raw: string): PlayerRole | null {
	const lower = raw.trim().toLowerCase();
	for (const role of ALL_ROLES) {
		if (role.toLowerCase() === lower) return role;
	}
	if (lower === "adc" || lower === "bot lane" || lower === "botlane") return "Bot";
	if (lower === "jg" || lower === "jng" || lower === "jgl") return "Jungle";
	if (lower === "supp") return "Support";
	return null;
}

const ROLES: PlayerRole[] = ["Top", "Jungle", "Mid", "Bot", "Support"];
const ALL_ROLES: PlayerRole[] = [...ROLES, "Fill", "Sub"];

function opggUrl(riotId: string): string {
	return `https://www.op.gg/summoners/euw/${encodeURIComponent(riotId.replace("#", "-"))}`;
}

type Assignment = {
	/** teamKey OR "" if unassigned */
	teamKey: string;
	role: PlayerRole | null;
};

type State = {
	/** discordId → assignment */
	assignments: Map<string, Assignment>;
	/** teamKey → captain discordId | null */
	captains: Map<string, string | null>;
	/** Admin-entered substitutes without completed account verification. */
	manualPlayers: Map<string, RosterApplicant>;
};

type TeamMutationResponse = {
	key: string;
	name: string;
	tag?: string;
	group?: string;
	seed?: number | null;
	version?: number;
	warnings?: string[];
	discordJob?: DiscordJobStatus | null;
};

type DiscordJobStatus = {
	id: string;
	title: string;
	status: "queued" | "running" | "completed" | "failed";
	total: number;
	completed: number;
	failed: number;
	current?: string;
	warnings: string[];
};

function initialState(snapshot: RosterSnapshot): State {
	const assignments = new Map<string, Assignment>();
	for (const team of snapshot.teams) {
		for (const player of team.players) {
			if (!player.discordId) continue;
			assignments.set(player.discordId, {
				teamKey: team.key,
				role: player.role,
			});
		}
	}
	const captains = new Map<string, string | null>();
	for (const team of snapshot.teams) {
		captains.set(team.key, team.captainDiscordId);
	}
	const manualPlayers = new Map(snapshot.applicants.filter((applicant) => applicant.source === "manual").map((applicant) => [applicant.discordId, applicant]));
	return { assignments, captains, manualPlayers };
}

function serializeRosterState(state: State) {
	return JSON.stringify({
		assignments: [...state.assignments.entries()].sort(([a], [b]) => a.localeCompare(b)),
		captains: [...state.captains.entries()].sort(([a], [b]) => a.localeCompare(b)),
		manualPlayers: [...state.manualPlayers.entries()]
			.map(([discordId, player]) => [
				discordId,
				{
					discordUsername: player.discordUsername ?? "",
					displayName: player.displayName,
					riotId: player.riotId,
				},
			])
			.sort(([a], [b]) => String(a).localeCompare(String(b))),
	});
}

function teamFromMutationResponse(response: TeamMutationResponse): RosterTeam {
	return {
		key: response.key,
		name: response.name,
		tag: response.tag ?? "",
		group: response.group,
		seed: response.seed ?? undefined,
		captainDiscordId: null,
		players: [],
	};
}

export function RosterBuilder({
	snapshot: initialSnapshot,
	dayOneFormat,
	slotLayout,
	plannedTeamCount,
	excludedTeamKeys,
}: {
	snapshot: RosterSnapshot;
	initialVersion: number;
	dayOneFormat: DayOneFormat;
	/** Groups or a single seed list, when the Day-1 format needs published slots. */
	slotLayout: { groupCount: number; kind: "groups" | "seed-list" } | null;
	/** Teams on the Day-1 stage (without play-in losers). */
	plannedTeamCount: number;
	excludedTeamKeys: string[];
}) {
	const router = useRouter();
	const { showConflict } = useAdminConflict();
	const [snapshot, setSnapshot] = useState<RosterSnapshot>(initialSnapshot);
	const [state, setState] = useState<State>(() => initialState(snapshot));
	const [savedRosterState, setSavedRosterState] = useState(() => serializeRosterState(initialState(snapshot)));
	const [picker, setPicker] = useState<null | {
		teamKey: string;
		role: PlayerRole;
	}>(null);
	const [saving, setSaving] = useState(false);
	const [publishing, setPublishing] = useState(false);
	const [discordJob, setDiscordJob] = useState<DiscordJobStatus | null>(null);
	const [message, setMessage] = useState<null | {
		tone: "ok" | "error";
		text: string;
	}>(null);
	const [autoConfirm, setAutoConfirm] = useState(false);
	const [autoRunning, setAutoRunning] = useState(false);
	const [splitThreshold, setSplitThreshold] = useSplitThreshold();

	// Fresh data from the server: take over the assignments too, unless there are unsaved changes here.
	const applyServerSnapshot = useEffectEvent((next: RosterSnapshot) => {
		const modeChanged = snapshot.testModeActive !== next.testModeActive;
		const unsaved = serializeRosterState(state) !== savedRosterState;
		setSnapshot(next);
		if (modeChanged || !unsaved) {
			const nextState = initialState(next);
			setState(nextState);
			setSavedRosterState(serializeRosterState(nextState));
		}
	});
	useEffect(() => {
		const frame = window.requestAnimationFrame(() => applyServerSnapshot(initialSnapshot));
		return () => window.cancelAnimationFrame(frame);
	}, [initialSnapshot]);

	useEffect(() => {
		if (!discordJob || discordJob.status === "completed" || discordJob.status === "failed") return;
		let cancelled = false;
		const timer = window.setInterval(async () => {
			const response = await fetch(`/api/tournament/discord-jobs/${discordJob.id}`);
			const json = (await response.json().catch(() => null)) as { job?: DiscordJobStatus } | null;
			if (!cancelled && json?.job) setDiscordJob(json.job);
		}, 1200);
		return () => {
			cancelled = true;
			window.clearInterval(timer);
		};
	}, [discordJob]);
	const [balanceResult, setBalanceResult] = useState<BalanceResult | null>(null);
	const [editingRankId, setEditingRankId] = useState<string | null>(null);
	const [editingRankTier, setEditingRankTier] = useState("");
	const [editingRankDivision, setEditingRankDivision] = useState("");
	const [editingRankLp, setEditingRankLp] = useState("");
	const [seeding, setSeeding] = useState(false);
	const [clearing, setClearing] = useState(false);
	const [testDataAction, setTestDataAction] = useState<"seed" | "clear" | null>(null);
	const [pulseId, setPulseId] = useState<string | null>(null);
	const [sortMode, setSortMode] = useState<SortMode>("rank-desc");
	const [poolQuery, setPoolQuery] = useState("");
	const [collapsedTeams, setCollapsedTeams] = useState<Set<string>>(() => new Set());
	const [createOpen, setCreateOpen] = useState(false);
	const [creating, setCreating] = useState(false);
	const [newTeamName, setNewTeamName] = useState("");
	const [editTeamTarget, setEditTeamTarget] = useState<RosterTeam | null>(null);
	const [editingTeam, setEditingTeam] = useState(false);
	const [editTeamName, setEditTeamName] = useState("");
	const [editTeamTag, setEditTeamTag] = useState("");
	const [deleteTeamTarget, setDeleteTeamTarget] = useState<RosterTeam | null>(null);
	const [deletingTeam, setDeletingTeam] = useState(false);
	const [manualSubOpen, setManualSubOpen] = useState(false);
	const [manualSubDiscordId, setManualSubDiscordId] = useState("");
	const [manualSubDiscordUsername, setManualSubDiscordUsername] = useState("");
	const [manualSubDisplayName, setManualSubDisplayName] = useState("");
	const [manualSubRiotId, setManualSubRiotId] = useState("");
	const [manualSubTeamKey, setManualSubTeamKey] = useState("");
	const [manualSubRole, setManualSubRole] = useState<PlayerRole>("Sub");
	const usesGroups = slotLayout !== null;
	const groupCount = slotLayout?.groupCount ?? 1;
	const markStagePlanDirty = useCallback(() => {
		setSnapshot((current) => ({
			...current,
			publication: {
				...current.publication,
				draftUpdatedAt: new Date().toISOString(),
				hasUnpublishedChanges: !current.testModeActive,
			},
		}));
	}, []);
	const currentRosterState = useMemo(() => serializeRosterState(state), [state]);
	const rosterDirty = currentRosterState !== savedRosterState;
	const createTeamDirty = Boolean(createOpen && newTeamName.trim());
	const editTeamDirty = Boolean(editTeamTarget && (editTeamName !== editTeamTarget.name || editTeamTag !== editTeamTarget.tag));

	// Auto-dismiss "ok" toasts so they don't sit stuck after the next router
	// refresh. Errors stay until manually replaced.
	useEffect(() => {
		if (message?.tone !== "ok") return;
		const t = setTimeout(() => setMessage(null), 4000);
		return () => clearTimeout(t);
	}, [message]);

	const applicantById = useMemo(() => {
		const applicants = new Map(snapshot.applicants.map((a) => [a.discordId, a]));
		for (const [discordId, player] of state.manualPlayers) {
			applicants.set(discordId, player);
		}
		return applicants;
	}, [snapshot.applicants, state.manualPlayers]);

	const allApplicants = useMemo(() => [...applicantById.values()], [applicantById]);

	const teamByKey = useMemo(() => new Map(snapshot.teams.map((t) => [t.key, t])), [snapshot.teams]);

	/** Average rating of each team's starters, used for snake seeding into groups. */
	const teamStrength = useMemo(() => {
		const scores = new Map<string, number[]>();
		for (const [discordId, assignment] of state.assignments) {
			if (!assignment.teamKey || assignment.role === "Sub") continue;
			const applicant = applicantById.get(discordId);
			const score = parseRank(applicant?.manualRankOverride || applicant?.currentRank);
			if (score > 0) scores.set(assignment.teamKey, [...(scores.get(assignment.teamKey) ?? []), score]);
		}
		return Object.fromEntries([...scores.entries()].map(([teamKey, values]) => [teamKey, values.reduce((total, value) => total + value, 0) / values.length]));
	}, [applicantById, state.assignments]);
	const playersByTeamRole = useMemo(() => {
		const map = new Map<string, Map<PlayerRole, string[]>>();
		for (const team of snapshot.teams) {
			map.set(team.key, new Map());
		}
		for (const [discordId, assignment] of state.assignments) {
			if (!assignment.teamKey) continue;
			const teamMap = map.get(assignment.teamKey);
			if (!teamMap) continue;
			const role = assignment.role ?? "Fill";
			if (!teamMap.has(role)) teamMap.set(role, []);
			teamMap.get(role)!.push(discordId);
		}
		return map;
	}, [snapshot.teams, state.assignments]);

	/** Roles that still have at least one open slot somewhere across all teams. */
	const openRolesAnywhere = useMemo(() => {
		const open = new Set<PlayerRole>();
		for (const team of snapshot.teams) {
			const filled = playersByTeamRole.get(team.key) ?? new Map();
			for (const role of ROLES) {
				if ((filled.get(role) ?? []).length === 0) open.add(role);
			}
		}
		return open;
	}, [snapshot.teams, playersByTeamRole]);

	const unassigned = useMemo(() => {
		const base = allApplicants.filter((a) => !state.assignments.has(a.discordId) || state.assignments.get(a.discordId)?.teamKey === "");
		const sorted = [...base];
		if (sortMode === "rank-desc") {
			sorted.sort((a, b) => parseRank(b.manualRankOverride || b.currentRank) - parseRank(a.manualRankOverride || a.currentRank));
		} else if (sortMode === "rank-asc") {
			sorted.sort((a, b) => parseRank(a.manualRankOverride || a.currentRank) - parseRank(b.manualRankOverride || b.currentRank));
		} else {
			// role-available: the earliest still-open preference wins.
			sorted.sort((a, b) => {
				const aPriority = a.preferredRoles.findIndex((r) => {
					const role = normalizeRoleName(r);
					return role !== null && openRolesAnywhere.has(role);
				});
				const bPriority = b.preferredRoles.findIndex((r) => {
					const role = normalizeRoleName(r);
					return role !== null && openRolesAnywhere.has(role);
				});
				if (aPriority !== bPriority) return (aPriority < 0 ? Number.MAX_SAFE_INTEGER : aPriority) - (bPriority < 0 ? Number.MAX_SAFE_INTEGER : bPriority);
				return parseRank(b.manualRankOverride || b.currentRank) - parseRank(a.manualRankOverride || a.currentRank);
			});
		}
		// Late signups are substitutes: always below the regular pool.
		return [...sorted.filter((a) => !a.late), ...sorted.filter((a) => a.late)];
	}, [allApplicants, state.assignments, sortMode, openRolesAnywhere]);

	const visibleUnassigned = useMemo(() => {
		const query = poolQuery.trim().toLowerCase();
		if (!query) return unassigned;
		return unassigned.filter((applicant) =>
			[
				applicant.discordUsername,
				applicant.discordHandle,
				applicant.displayName,
				applicant.riotId,
				applicant.preferenceGroupCode,
				applicant.manualRankOverride || applicant.currentRank,
				...applicant.preferredRoles,
			]
				.filter(Boolean)
				.some((value) => String(value).toLowerCase().includes(query))
		);
	}, [unassigned, poolQuery]);

	// Wish groups already on the team the picker is filling, so their missing members sort first.
	const pickerGroupCodes = useMemo(() => {
		const codes = new Set<string>();
		if (!picker) return codes;
		for (const ids of (playersByTeamRole.get(picker.teamKey) ?? new Map<PlayerRole, string[]>()).values()) {
			for (const id of ids) {
				const code = applicantById.get(id)?.preferenceGroupCode;
				if (code) codes.add(code);
			}
		}
		return codes;
	}, [picker, playersByTeamRole, applicantById]);

	const toggleTeamCollapsed = useCallback((teamKey: string) => {
		setCollapsedTeams((current) => {
			const next = new Set(current);
			if (next.has(teamKey)) next.delete(teamKey);
			else next.add(teamKey);
			return next;
		});
	}, []);

	const preferenceGroups = useMemo(() => {
		const grouped = new Map<string, RosterApplicant[]>();
		for (const applicant of snapshot.applicants) {
			if (!applicant.preferenceGroupCode) continue;
			const members = grouped.get(applicant.preferenceGroupCode) ?? [];
			members.push(applicant);
			grouped.set(applicant.preferenceGroupCode, members);
		}
		return [...grouped.entries()].map(([code, members]) => ({ code, members })).sort((a, b) => a.code.localeCompare(b.code));
	}, [snapshot.applicants]);

	const preferenceGroupSummary = useMemo(() => {
		const rows = preferenceGroups.map(({ code, members }) => {
			const teamCounts = new Map<string, number>();
			let unassigned = 0;
			for (const member of members) {
				const teamKey = state.assignments.get(member.discordId)?.teamKey;
				if (!teamKey) {
					unassigned += 1;
					continue;
				}
				teamCounts.set(teamKey, (teamCounts.get(teamKey) ?? 0) + 1);
			}
			const largestTogether = Math.max(0, ...teamCounts.values());
			const assigned = members.length - unassigned;
			const status = assigned === 0 ? "open" : teamCounts.size === 1 && unassigned === 0 ? "together" : largestTogether >= 2 ? "partial" : "split";
			return {
				code,
				total: members.length,
				assigned,
				unassigned,
				largestTogether,
				status,
			};
		});
		const count = (status: (typeof rows)[number]["status"]) => rows.filter((row) => row.status === status).length;
		const membersTogether = rows.reduce((total, row) => total + row.largestTogether, 0);
		const totalMembers = rows.reduce((total, row) => total + row.total, 0);
		return {
			rows,
			together: count("together"),
			partial: count("partial"),
			split: count("split"),
			open: count("open"),
			membersTogether,
			totalMembers,
		};
	}, [preferenceGroups, state.assignments]);

	const applicantEloSummary = useMemo(() => {
		const eligibleApplicants = allApplicants.filter((applicant) => applicant.verified);
		const scores = eligibleApplicants.map((applicant) => parseRank(applicant.manualRankOverride || applicant.currentRank)).filter((score) => score > 0);
		return {
			average: scores.length > 0 ? Math.round(scores.reduce((total, score) => total + score, 0) / scores.length) : null,
			rated: scores.length,
			total: eligibleApplicants.length,
		};
	}, [allApplicants]);

	const assignPlayer = useCallback((discordId: string, teamKey: string, role: PlayerRole) => {
		setState((prev) => {
			const next = new Map(prev.assignments);
			next.set(discordId, { teamKey, role });
			return { ...prev, assignments: next };
		});
	}, []);

	const unassignPlayer = useCallback((discordId: string) => {
		setState((prev) => {
			const next = new Map(prev.assignments);
			next.set(discordId, { teamKey: "", role: null });
			const captains = new Map(prev.captains);
			for (const [tk, cid] of captains) {
				if (cid === discordId) captains.set(tk, null);
			}
			return { ...prev, assignments: next, captains };
		});
	}, []);

	const setRole = useCallback((discordId: string, role: PlayerRole) => {
		setState((prev) => {
			const current = prev.assignments.get(discordId);
			if (!current || !current.teamKey) return prev;
			const next = new Map(prev.assignments);
			next.set(discordId, { ...current, role });
			return { ...prev, assignments: next };
		});
	}, []);

	async function saveRankOverride(applicant: RosterApplicant, override: string | null) {
		const appId = applicant.applicationId ?? applicant.puuid + "|" + applicant.discordId;
		const versionRes = await fetch(`/api/tournament/applications?versionFor=${encodeURIComponent(appId)}`);
		const versionData = await versionRes.json().catch(() => null);
		const appVersion: number = versionData?.version ?? 0;

		const response = await fetch("/api/tournament/applications", {
			method: "PATCH",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				id: appId,
				expectedVersion: appVersion,
				manualRankOverride: override,
			}),
		});
		const json = await response.json().catch(() => null);
		if (!response.ok) {
			setMessage({
				tone: "error",
				text: json?.message ?? "Fehler beim Speichern der Rang-Überschreibung.",
			});
			return;
		}
		setSnapshot((prev) => ({
			...prev,
			applicants: prev.applicants.map((a) => (a.discordId === applicant.discordId ? { ...a, manualRankOverride: override } : a)),
		}));
		setMessage({
			tone: "ok",
			text: override ? `Rang-Überschreibung für ${playerName(applicant)} gesetzt: ${override}` : `Rang-Überschreibung für ${playerName(applicant)} entfernt.`,
		});
	}

	const toggleCaptain = useCallback(
		(teamKey: string, discordId: string) => {
			if (state.manualPlayers.has(discordId)) {
				setMessage({
					tone: "error",
					text: "Nicht verifizierte Ersatzspieler können nicht als Captain eingetragen werden.",
				});
				return;
			}
			setState((prev) => {
				const captains = new Map(prev.captains);
				captains.set(teamKey, captains.get(teamKey) === discordId ? null : discordId);
				return { ...prev, captains };
			});
		},
		[state.manualPlayers]
	);

	const openManualSubstituteDialog = useCallback(
		(teamKey = "") => {
			setManualSubTeamKey(teamKey || snapshot.teams[0]?.key || "");
			setManualSubDiscordId("");
			setManualSubDiscordUsername("");
			setManualSubDisplayName("");
			setManualSubRiotId("");
			setManualSubRole("Sub");
			setManualSubOpen(true);
		},
		[snapshot.teams]
	);

	const handleAssignClick = useCallback((teamKey: string, role: PlayerRole) => setPicker({ teamKey, role }), []);

	const handleDeleteTeam = useCallback(
		(teamKey: string) => {
			const t = snapshot.teams.find((tm) => tm.key === teamKey);
			if (t) setDeleteTeamTarget(t);
		},
		[snapshot.teams]
	);

	function addManualSubstitute() {
		const discordId = manualSubDiscordId.trim();
		const discordUsername = manualSubDiscordUsername.replace(/^@+/, "").trim();
		const displayName = manualSubDisplayName.trim();
		const riotId = manualSubRiotId.trim();
		const teamKey = manualSubTeamKey;

		if (!/^\d{17,20}$/.test(discordId)) {
			setMessage({
				tone: "error",
				text: "Bitte eine gültige numerische Discord-ID eingeben.",
			});
			return;
		}
		if (!discordUsername) {
			setMessage({
				tone: "error",
				text: "Bitte den Discord-Benutzernamen eingeben.",
			});
			return;
		}
		if (!displayName) {
			setMessage({ tone: "error", text: "Bitte den gewünschten Discord-Nickname eingeben." });
			return;
		}
		if (!/^.+#[^#]+$/.test(riotId)) {
			setMessage({
				tone: "error",
				text: "Die Riot-ID muss im Format Name#Tag angegeben werden.",
			});
			return;
		}
		if (!teamByKey.has(teamKey)) {
			setMessage({ tone: "error", text: "Bitte ein Zielteam auswählen." });
			return;
		}
		const existing = applicantById.get(discordId);
		if (existing && existing.source !== "manual") {
			setMessage({
				tone: "error",
				text: "Diese Discord-ID gehört bereits zu einem verifizierten Bewerber.",
			});
			return;
		}
		const duplicateRiotId = allApplicants.find(
			(applicant) => applicant.discordId !== discordId && applicant.riotId.toLocaleLowerCase("de-DE") === riotId.toLocaleLowerCase("de-DE")
		);
		if (duplicateRiotId) {
			setMessage({
				tone: "error",
				text: `Diese Riot-ID ist bereits ${playerName(duplicateRiotId)} zugeordnet.`,
			});
			return;
		}

		const now = new Date().toISOString();
		const manualPlayer: RosterApplicant = {
			discordId,
			discordHandle: `@${discordUsername}`,
			discordUsername,
			displayName,
			riotId,
			puuid: `manual-${discordId}`,
			currentRank: null,
			manualRankOverride: null,
			mainRole: manualSubRole,
			preferredRoles: [manualSubRole],
			availableAllDates: false,
			notes: "Manuell durch die Turnierleitung ohne Website-Bewerbung eingetragen.",
			acceptedRules: false,
			acceptedDataStorage: false,
			createdAt: now,
			updatedAt: now,
			verified: false,
			source: "manual",
		};

		setState((previous) => {
			const assignments = new Map(previous.assignments);
			assignments.set(discordId, { teamKey, role: manualSubRole });
			const manualPlayers = new Map(previous.manualPlayers);
			manualPlayers.set(discordId, manualPlayer);
			return { ...previous, assignments, manualPlayers };
		});
		setManualSubOpen(false);
		setMessage({
			tone: "ok",
			text: `${displayName} wurde ohne Bewerbung als ${manualSubRole} vorgemerkt. Bitte den Entwurf speichern und später bewusst veröffentlichen.`,
		});
	}

	async function runAutoBalance() {
		setAutoConfirm(false);
		setAutoRunning(true);
		setMessage(null);
		setBalanceResult(null);
		// Late signups only fill gaps by hand, never through auto-balance.
		const verifiedApplicants = snapshot.applicants.filter((applicant) => applicant.verified && !applicant.late);
		const result = snakeFillAssignments(verifiedApplicants, snapshot.teams, {
			splitThreshold: splitThreshold / 100,
		});

		// Clear everything first.
		setState((prev) => ({
			...prev,
			assignments: new Map(allApplicants.map((a) => [a.discordId, { teamKey: "", role: null }])),
			captains: new Map([...prev.captains].map(([k]) => [k, null])),
		}));
		await new Promise((r) => setTimeout(r, 220));

		// Apply assignments one at a time with a small delay for visual rhythm.
		for (const a of result.assignments) {
			assignPlayer(a.discordId, a.teamKey, a.role);
			setPulseId(a.discordId);
			await new Promise((r) => setTimeout(r, 30));
		}
		setPulseId(null);
		setAutoRunning(false);
		setBalanceResult(result);

		const splitCount = result.splitGroups.length;
		const tooStrong = result.splitGroups.filter((g) => g.reason === "too_strong").length;
		const tooWeak = result.splitGroups.filter((g) => g.reason === "too_weak").length;

		setMessage({
			tone: "ok",
			text:
				`Auto-Balance hat ${result.assignments.length} Spieler auf ${snapshot.teams.length} Team(s) verteilt.` +
				(splitCount > 0
					? ` ${splitCount} Wunschgruppe(n) aufgeteilt` + (tooStrong > 0 ? ` (${tooStrong} zu stark)` : "") + (tooWeak > 0 ? ` (${tooWeak} zu schwach)` : "") + "."
					: "Wunschgruppen wurden zusammengehalten.") +
				(result.imputedApplicants > 0 ? ` ${result.imputedApplicants} Spieler ohne verwertbaren Rang wurden neutral mit dem Bewerber-Median bewertet.` : "") +
				(result.highEloPreferredAssignments.length > 0
					? ` Achtung: ${result.highEloPreferredAssignments.length} Master+-Spieler wurden auf einer Main- oder Wunschrolle eingeplant.`
					: "") +
				"Prüfen und speichern, wenn alles passt.",
		});
	}

	const createTeam = useCallback(async (): Promise<boolean> => {
		const name = newTeamName.trim();
		if (!name) {
			setMessage({
				tone: "error",
				text: "Bitte einen Teamnamen eingeben.",
			});
			return false;
		}
		setCreating(true);
		setMessage(null);
		const response = await fetch("/api/tournament/teams", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				name,
			}),
		});
		setCreating(false);
		const json = await response.json().catch(() => null);
		if (!response.ok) {
			if (isAdminVersionConflict(response, json)) {
				showConflict(json);
				return false;
			}
			setMessage({
				tone: "error",
				text: json?.message ?? "Team konnte nicht erstellt werden.",
			});
			return false;
		}
		if (json?.key && json?.name) {
			setSnapshot((current) => ({
				...current,
				teams: [...current.teams, teamFromMutationResponse(json as TeamMutationResponse)],
			}));
			setState((current) => ({
				...current,
				captains: new Map(current.captains).set(json.key, null),
			}));
		}
		setNewTeamName("");
		setCreateOpen(false);
		const warnings = (json?.warnings as string[] | undefined) ?? [];
		if (json?.discordJob) setDiscordJob(json.discordJob as DiscordJobStatus);
		setMessage({
			tone: warnings.length > 0 ? "error" : "ok",
			text: [`Team "${json.name}" erstellt.`, json?.discordJob ? "Discord-Rolle und Channels werden im Hintergrund erstellt." : "", ...warnings].filter(Boolean).join(""),
		});
		router.refresh();
		return true;
	}, [newTeamName, router, showConflict]);

	const openEditTeam = useCallback((team: RosterTeam) => {
		setEditTeamTarget(team);
		setEditTeamName(team.name);
		setEditTeamTag(team.tag);
	}, []);

	const handleEditTeam = useCallback(
		(teamKey: string) => {
			const t = snapshot.teams.find((tm) => tm.key === teamKey);
			if (t) openEditTeam(t);
		},
		[snapshot.teams, openEditTeam]
	);

	const updateTeam = useCallback(async (): Promise<boolean> => {
		if (!editTeamTarget) return true;
		const name = editTeamName.trim();
		if (!name) {
			setMessage({
				tone: "error",
				text: "Bitte einen Teamnamen eingeben.",
			});
			return false;
		}
		setEditingTeam(true);
		setMessage(null);
		const response = await fetch("/api/tournament/teams", {
			method: "PATCH",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				key: editTeamTarget.key,
				name,
				...(editTeamTag.trim() && editTeamTag.trim().toUpperCase() !== editTeamTarget.tag ? { tag: editTeamTag.trim() } : {}),
			}),
		});
		setEditingTeam(false);
		const json = await response.json().catch(() => null);
		if (!response.ok) {
			if (isAdminVersionConflict(response, json)) {
				showConflict(json);
				return false;
			}
			setMessage({
				tone: "error",
				text: json?.message ?? "Team konnte nicht aktualisiert werden.",
			});
			return false;
		}
		const oldKey = editTeamTarget.key;
		if (json?.key && json?.name) {
			const nextKey = String(json.key);
			setSnapshot((current) => ({
				...current,
				teams: current.teams.map((team) =>
					team.key === oldKey
						? {
								...team,
								key: nextKey,
								name: String(json.name),
								tag: json.tag ? String(json.tag) : team.tag,
							}
						: team
				),
			}));
			if (nextKey !== oldKey) {
				setState((current) => {
					const assignments = new Map(current.assignments);
					for (const [discordId, assignment] of assignments) {
						if (assignment.teamKey === oldKey) {
							assignments.set(discordId, { ...assignment, teamKey: nextKey });
						}
					}
					const captains = new Map(current.captains);
					const captain = captains.get(oldKey) ?? null;
					captains.delete(oldKey);
					captains.set(nextKey, captain);
					return { ...current, assignments, captains };
				});
			}
		}
		setEditTeamTarget(null);
		const updateWarnings = (json?.warnings as string[] | undefined) ?? [];
		if (json?.discordJob) setDiscordJob(json.discordJob as DiscordJobStatus);
		setMessage({
			tone: updateWarnings.length > 0 ? "error" : "ok",
			text: [`Team "${json.name}" aktualisiert.`, json?.discordJob ? "Discord-Ressourcen werden im Hintergrund umbenannt." : "", ...updateWarnings].filter(Boolean).join(""),
		});
		router.refresh();
		return true;
	}, [editTeamTarget, editTeamName, editTeamTag, router, showConflict]);

	async function performDeleteTeam() {
		if (!deleteTeamTarget) return;
		const team = deleteTeamTarget;
		setDeleteTeamTarget(null);
		setDeletingTeam(true);
		setMessage(null);
		const response = await fetch(`/api/tournament/teams?key=${encodeURIComponent(team.key)}`, { method: "DELETE" });
		setDeletingTeam(false);
		const json = await response.json().catch(() => null);
		if (!response.ok) {
			if (isAdminVersionConflict(response, json)) {
				showConflict(json);
				return;
			}
			setMessage({
				tone: "error",
				text: json?.message ?? "Team konnte nicht gelöscht werden.",
			});
			return;
		}
		// Locally drop any assignments / captain that referenced this team — otherwise
		// they'd silently linger in component state until the next manual refresh.
		setState((prev) => {
			const nextAssignments = new Map(prev.assignments);
			for (const [discordId, assignment] of prev.assignments) {
				if (assignment.teamKey === team.key) {
					nextAssignments.set(discordId, { teamKey: "", role: null });
				}
			}
			const nextCaptains = new Map(prev.captains);
			nextCaptains.delete(team.key);
			return { ...prev, assignments: nextAssignments, captains: nextCaptains };
		});
		setSnapshot((current) => ({
			...current,
			teams: current.teams.filter((entry) => entry.key !== team.key),
		}));
		const warnings = (json?.warnings as string[] | undefined) ?? [];
		if (json?.discordJob) setDiscordJob(json.discordJob as DiscordJobStatus);
		setMessage({
			tone: warnings.length > 0 ? "error" : "ok",
			text: [`Team "${team.name}" gelöscht.`, json?.discordJob ? "Discord-Rolle und Channels werden im Hintergrund entfernt." : "", ...warnings].filter(Boolean).join(""),
		});
		router.refresh();
	}

	async function seedTestData() {
		setTestDataAction(null);
		setSeeding(true);
		setMessage(null);
		const response = await fetch("/api/tournament/test-data", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ count: 40, confirmation: "TESTDATEN ANLEGEN" }),
		});
		setSeeding(false);
		const json = await response.json().catch(() => null);
		if (!response.ok) {
			if (isAdminVersionConflict(response, json)) {
				showConflict(json);
				return;
			}
			setMessage({
				tone: "error",
				text: json?.message ?? "Test-Daten konnten nicht angelegt werden.",
			});
			return;
		}
		window.location.reload();
	}

	async function clearTestData() {
		setTestDataAction(null);
		setClearing(true);
		setMessage(null);
		const response = await fetch("/api/tournament/test-data", {
			method: "DELETE",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ confirmation: "TESTDATEN LÖSCHEN" }),
		});
		setClearing(false);
		const json = await response.json().catch(() => null);
		if (!response.ok) {
			if (isAdminVersionConflict(response, json)) {
				showConflict(json);
				return;
			}
			setMessage({
				tone: "error",
				text: json?.message ?? "Test-Daten konnten nicht gelöscht werden.",
			});
			return;
		}
		window.location.reload();
	}

	const save = useCallback(async (): Promise<boolean> => {
		const stateBeingSaved = currentRosterState;
		setSaving(true);
		setMessage(null);
		const teamPlayers: Record<string, Array<{ discordId: string; role: PlayerRole | null }>> = {};
		for (const team of snapshot.teams) {
			teamPlayers[team.key] = [];
		}
		for (const [discordId, assignment] of state.assignments) {
			if (!assignment.teamKey) continue;
			teamPlayers[assignment.teamKey]?.push({
				discordId,
				role: assignment.role,
			});
		}
		const captains: Record<string, string | null> = {};
		for (const [teamKey, captainId] of state.captains) {
			captains[teamKey] = captainId;
		}
		const manualPlayers = Object.fromEntries(
			[...state.manualPlayers.entries()].map(([discordId, player]) => [
				discordId,
				{
					discordUsername: player.discordUsername ?? player.discordHandle,
					displayName: player.displayName,
					riotId: player.riotId,
				},
			])
		);
		const response = await fetch("/api/tournament/roster", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				teamPlayers,
				captains,
				manualPlayers,
			}),
		});
		setSaving(false);
		const json = await response.json().catch(() => null);
		if (!response.ok) {
			if (isAdminVersionConflict(response, json)) {
				showConflict(json);
				return false;
			}
			const errs = (json?.errors as string[] | undefined) ?? [json?.message ?? "Save failed."];
			setMessage({ tone: "error", text: errs.join("·") });
			return false;
		}
		setSavedRosterState(stateBeingSaved);
		setSnapshot((current) => ({
			...current,
			publication: {
				...current.publication,
				draftUpdatedAt: new Date().toISOString(),
				hasUnpublishedChanges: !current.testModeActive,
			},
		}));
		const warnings = (json?.warnings as string[] | undefined) ?? [];
		setDiscordJob(null);
		setMessage({
			tone: warnings.length > 0 ? "error" : "ok",
			text:
				`Privater Roster-Entwurf gespeichert · ${json.applied} Spieler in ${json.teamsUpdated} Team(s). Noch nicht veröffentlicht.` +
				(warnings.length > 0 ? ` Hinweis: ${warnings.join(" · ")}` : ""),
		});
		return true;
	}, [currentRosterState, state, snapshot.teams, showConflict, setSavedRosterState]);

	const publish = useCallback(
		async (repairDiscordRoles = false) => {
			if (rosterDirty) {
				setMessage({ tone: "error", text: "Speichere deine Roster-Änderungen zuerst, bevor du veröffentlichst." });
				return;
			}
			setPublishing(true);
			setMessage(null);
			const response = await fetch("/api/tournament/roster/publish", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ repairDiscordRoles }),
			});
			const json = await response.json().catch(() => null);
			setPublishing(false);
			if (!response.ok) {
				setMessage({ tone: "error", text: json?.message ?? "Roster konnte nicht veröffentlicht werden." });
				return;
			}
			const discordJobId = typeof json?.discordJobId === "string" ? json.discordJobId : null;
			if (discordJobId) {
				setDiscordJob({
					id: discordJobId,
					title: repairDiscordRoles ? "Discord-Rollen reparieren" : "Roster veröffentlichen",
					status: "queued",
					total: 0,
					completed: 0,
					failed: 0,
					warnings: [],
				});
			}
			setSnapshot((current) => ({
				...current,
				publication: {
					publishedAt: json?.publishedAt ?? current.publication.publishedAt,
					draftUpdatedAt: null,
					hasUnpublishedChanges: false,
				},
			}));
			setMessage({
				tone: (json?.warnings?.length ?? 0) > 0 ? "error" : "ok",
				text: repairDiscordRoles
					? discordJobId
						? "Die Reparatur der veröffentlichten Discord-Rollen wurde eingeplant."
						: "Alle veröffentlichten Discord-Rollen waren bereits korrekt."
					: json?.published
						? `Roster veröffentlicht · ${json.players} Spieler · ${json.dmQueued} Discord-DMs eingeplant${json.dmOptedOut ? ` · ${json.dmOptedOut} abgewählt` : ""}.`
						: "Seit der letzten Veröffentlichung gibt es keine Änderungen.",
			});
			router.refresh();
		},
		[rosterDirty, router]
	);

	const refreshWelcomePosts = useCallback(async () => {
		setPublishing(true);
		setMessage(null);
		const response = await fetch("/api/tournament/roster/publish", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ refreshWelcomePosts: true }),
		});
		const json = await response.json().catch(() => null);
		setPublishing(false);
		if (!response.ok) {
			setMessage({ tone: "error", text: json?.message ?? "Begrüßungen konnten nicht aktualisiert werden." });
			return;
		}
		if (typeof json?.discordJobId === "string") {
			setDiscordJob({ id: json.discordJobId, title: "Team-Begrüßungen aktualisieren", status: "queued", total: 0, completed: 0, failed: 0, warnings: [] });
		}
		setMessage({ tone: "ok", text: json?.discordJobId ? "Die Begrüßungen in den Teamchannels werden aktualisiert." : "Keine Teamchannels zum Aktualisieren gefunden." });
	}, []);

	useUnsavedChanges({
		dirty: rosterDirty,
		label: "Roster-Zuweisungen",
		save,
	});
	useUnsavedChanges({
		dirty: createTeamDirty,
		label: "Neues Team",
		save: createTeam,
	});
	useUnsavedChanges({
		dirty: editTeamDirty,
		label: `Team: ${editTeamTarget?.name ?? ""}`,
		save: updateTeam,
	});

	return (
		<div className="grid gap-5 xl:grid-cols-[23rem_minmax(0,1fr)]">
			{snapshot.testModeActive ? (
				<div className="rounded-[16px] border border-[color-mix(in_srgb,var(--amber)_35%,transparent)] px-5 py-4 xl:col-span-2">
					<div className="text-xs font-semibold text-[var(--muted)]">Temporärer Testmodus aktiv</div>
					<p className="mt-1 text-sm font-medium leading-6 text-[var(--text)]">
						Du arbeitest gerade mit {plannedTeamCount} vollständigen Dummy-Teams passend zu den Turniereinstellungen. Roster-Saves verändern nur die Testdaten und lösen
						keine Discord-Synchronisation aus. Mit „Testmodus beenden“ wird der zuvor gesicherte echte Roster exakt wiederhergestellt.
					</p>
				</div>
			) : null}
			<aside className="flex flex-col overflow-hidden rounded-[16px] border border-[var(--line)] bg-[var(--admin-surface)] xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:self-start">
				<div className="flex items-baseline justify-between gap-3 border-b border-[var(--line)] px-4 py-4">
					<div>
						<div className="text-xs text-[var(--muted)]">Spieler-Pool</div>
						<h2 className="mt-0.5 text-lg font-semibold text-[var(--text)]">Nicht zugewiesen</h2>
					</div>
					<div className="text-right">
						<div className="font-mono text-lg font-medium tabular-nums text-[var(--text)]">{unassigned.length}</div>
						<div
							className="text-xs text-[var(--muted)]"
							title={`Interner Vergleichswert: ${applicantEloSummary.average?.toLocaleString("de-DE") ?? "keine Wertung"} · ${applicantEloSummary.rated}/${applicantEloSummary.total} gewertet`}
						>
							Ø {formatRankScore(applicantEloSummary.average)}
						</div>
					</div>
				</div>
				<div className="grid gap-2 px-4 pt-4">
					<label className="flex h-9 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--admin-inset)] px-3 text-[var(--muted)] transition-colors focus-within:border-[var(--accent)]">
						<SearchIcon />
						<span className="sr-only">Spieler-Pool durchsuchen</span>
						<input
							type="search"
							name="pool-search"
							autoComplete="off"
							spellCheck={false}
							value={poolQuery}
							onChange={(event) => setPoolQuery(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === "Escape") setPoolQuery("");
							}}
							placeholder="Name, Riot-ID, Rolle, Gruppe…"
							className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text)] outline-none placeholder:text-[var(--muted)]"
						/>
						{poolQuery ? (
							<span className="shrink-0 font-mono text-xs tabular-nums">
								{visibleUnassigned.length}/{unassigned.length}
							</span>
						) : null}
					</label>
					<div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--line)] bg-[var(--admin-inset)] p-1" role="group" aria-label="Sortierung">
						{SORT_OPTIONS.map((opt) => {
							const active = sortMode === opt.value;
							return (
								<button
									key={opt.value}
									type="button"
									onClick={() => setSortMode(opt.value)}
									title={opt.title}
									aria-pressed={active}
									className={`rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
										active
											? "bg-[var(--admin-step)] text-[var(--text)] shadow-[inset_0_0_0_1px_var(--line-strong)]"
											: "text-[var(--muted)] hover:text-[var(--text)]"
									}`}
								>
									{opt.label}
								</button>
							);
						})}
					</div>
				</div>
				<div className="themed-scrollbar mx-2 mb-2 mt-3 grid min-h-0 flex-1 content-start gap-2 overflow-y-auto px-2 pb-2">
					{unassigned.length === 0 ? (
						<div className="rounded-xl border border-[var(--line)] bg-[var(--admin-inset)] p-3 text-xs text-[var(--muted)]">
							Alle verfügbaren Spieler sind zugewiesen
						</div>
					) : visibleUnassigned.length === 0 ? (
						<div className="rounded-xl border border-[var(--line)] bg-[var(--admin-inset)] p-3 text-xs text-[var(--muted)]">Kein Treffer für „{poolQuery.trim()}“</div>
					) : (
						visibleUnassigned.map((a) => (
							<ApplicantCard
								key={a.discordId}
								applicant={a}
								compact
								isEditing={editingRankId === a.discordId}
								editingTier={editingRankTier}
								editingDivision={editingRankDivision}
								editingLp={editingRankLp}
								onStartEdit={() => {
									setEditingRankId(a.discordId);
									const override = a.manualRankOverride ?? "";
									if (!override || override === "Unranked") {
										setEditingRankTier("");
										setEditingRankDivision("");
										setEditingRankLp("");
									} else {
										const apexMatch = override.match(/^(Master|Grandmaster|Challenger)\s*(?:\((\d+)\s*LP\))?/i);
										if (apexMatch) {
											setEditingRankTier(apexMatch[1]);
											setEditingRankDivision("");
											setEditingRankLp(apexMatch[2] ?? "");
										} else {
											const divMatch = override.match(/^(\w+)\s+(IV|III|II|I)/i);
											if (divMatch) {
												setEditingRankTier(divMatch[1]);
												setEditingRankDivision(divMatch[2]);
												setEditingRankLp("");
											} else {
												setEditingRankTier(override);
												setEditingRankDivision("");
												setEditingRankLp("");
											}
										}
									}
								}}
								onTierChange={(tier) => {
									setEditingRankTier(tier);
								}}
								onDivisionChange={(division) => {
									setEditingRankDivision(division);
								}}
								onLpChange={(lp) => {
									setEditingRankLp(lp);
								}}
								onSaveRank={(rankStr) => {
									setEditingRankId(null);
									saveRankOverride(a, rankStr);
								}}
							/>
						))
					)}
				</div>
			</aside>

			<main className="grid min-w-0 content-start gap-5">
				<section className="overflow-hidden rounded-[16px] border border-[var(--line)] bg-[var(--admin-step)]">
					<div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
						<div>
							<div className="text-xs font-semibold text-[var(--muted)]">Roster-Steuerung</div>
							<div className="mt-1 text-xs font-medium text-[var(--muted)]">
								{snapshot.teams.length} Teams · {allApplicants.length} Spieler verfügbar
							</div>
						</div>
						<div className="flex flex-wrap items-center justify-end gap-2">
							{message ? (
								<div
									role="status"
									className={`rounded-xl border px-3 py-1.5 text-xs ${
										message.tone === "ok"
											? "border-[var(--line-strong)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-[var(--accent)]"
											: "border-[color-mix(in_srgb,var(--danger)_40%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]"
									}`}
								>
									{message.text}
								</div>
							) : null}
							{discordJob ? (
								<div
									className={`rounded-xl border px-3 py-1.5 text-xs ${
										discordJob.status === "failed"
											? "border-[color-mix(in_srgb,var(--danger)_40%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]"
											: discordJob.status === "completed"
												? "border-[var(--line-strong)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-[var(--accent)]"
												: "border-[var(--line)] bg-[var(--admin-step)] text-[var(--text)]"
									}`}
								>
									<span className="font-semibold">{discordJob.title}</span>
									<span className="ml-2 tabular-nums">
										{discordJob.completed}/{discordJob.total || "?"}
									</span>
									{discordJob.current ? <span className="ml-2 text-[var(--muted)]">{discordJob.current}</span> : null}
									{discordJob.failed > 0 ? <span className="ml-2 text-[var(--danger)]">{discordJob.failed} Fehler</span> : null}
								</div>
							) : null}
						</div>
					</div>

					<div className="grid gap-3 p-4 xl:grid-cols-[0.9fr_1.25fr_auto]">
						<div className="rounded-[12px] border border-[var(--line)] bg-[var(--admin-inset)] p-3">
							<div className="mb-3 text-xs font-semibold text-[var(--muted)]">Teams verwalten</div>
							<div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
								<button
									type="button"
									onClick={() => setCreateOpen(true)}
									disabled={creating || autoRunning}
									title="Neues Team mit Discord-Rolle und privaten Channels anlegen"
									className="rounded-xl border border-[var(--line)] bg-[var(--admin-step)] px-3 py-2.5 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--line-strong)] hover:bg-[var(--admin-step)] hover:text-[var(--text)] disabled:opacity-45"
								>
									+ Team anlegen
								</button>
								<button
									type="button"
									onClick={() => openManualSubstituteDialog()}
									disabled={saving || autoRunning || snapshot.teams.length === 0}
									title="Einen Ersatzspieler ohne Website-Bewerbung manuell eintragen"
									className="rounded-xl border border-[var(--line)] bg-[var(--admin-step)] px-3 py-2.5 text-xs font-semibold text-[var(--text)] transition hover:border-[color-mix(in_srgb,var(--amber)_35%,transparent)] hover:bg-[color-mix(in_srgb,var(--amber)_10%,transparent)] hover:text-[var(--amber)] disabled:opacity-45"
								>
									+ Ersatzspieler
								</button>
							</div>
						</div>

						<div className="rounded-[12px] border border-[var(--line)] bg-[var(--admin-step)] p-3">
							<div className="mb-3 text-xs font-semibold text-[var(--muted)]">Teams ausgleichen</div>
							<div className="flex flex-wrap items-center gap-2">
								<div className="flex min-h-10 flex-1 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--admin-inset)] px-3 py-2">
									<label
										htmlFor="split-threshold"
										className="text-xs font-semibold text-[var(--accent)] whitespace-nowrap"
										title="Maximale gewünschte Team-Abweichung. Wunschgruppen werden erst getrennt, wenn gemeinsames Platzieren deutlich unfair wäre oder Rollen stark kollidieren."
									>
										Fairness-Schwelle
									</label>
									<input
										id="split-threshold"
										type="range"
										min={10}
										max={35}
										step={1}
										value={splitThreshold}
										onChange={(event) => setSplitThreshold(Number(event.target.value))}
										disabled={autoRunning}
										className="h-1 w-16 cursor-pointer accent-[var(--accent)]"
									/>
									<span className="min-w-[2.5rem] text-center text-xs font-semibold tabular-nums text-[var(--accent)]">{splitThreshold}%</span>
								</div>
								<button
									type="button"
									onClick={() => setAutoConfirm(true)}
									disabled={autoRunning || saving}
									className="min-h-10 rounded-xl border border-[var(--line)] bg-[var(--admin-step)] px-4 py-2 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--line-strong)] hover:bg-[var(--admin-step)] disabled:opacity-45"
								>
									{autoRunning ? "Auto-Balance läuft…" : "Auto-Balance"}
								</button>
							</div>
						</div>

						<div className="grid min-w-64 gap-2">
							<button
								type="button"
								onClick={() => void save()}
								disabled={saving || publishing || autoRunning || !rosterDirty}
								className={`min-h-12 rounded-[12px] border px-6 py-3 text-sm font-semibold transition-colors ${
									rosterDirty || saving
										? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent)] hover:bg-[color-mix(in_srgb,var(--accent)_22%,transparent)]"
										: "border-[var(--line)] text-[var(--muted)]"
								}`}
							>
								{saving ? "Speichern…" : rosterDirty ? "Entwurf speichern" : "Keine ungespeicherten Änderungen"}
							</button>
							<button
								type="button"
								onClick={() => void publish(false)}
								disabled={saving || publishing || autoRunning || rosterDirty || !snapshot.publication.hasUnpublishedChanges || snapshot.testModeActive}
								title={rosterDirty ? "Speichere den Entwurf zuerst." : "Macht Teams öffentlich, synchronisiert Discord-Rollen und sendet aktivierte DMs."}
								className="bg-[var(--accent)] min-h-14 rounded-[12px] px-6 py-3 text-xs font-semibold text-[var(--on-accent)] transition disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40"
							>
								{publishing ? "Wird veröffentlicht…" : "Teams veröffentlichen"}
							</button>
							<p className="text-center text-xs font-medium leading-4 text-[var(--muted)]">
								{snapshot.publication.hasUnpublishedChanges
									? "Privater Entwurf wartet auf Veröffentlichung."
									: snapshot.publication.publishedAt
										? `Zuletzt veröffentlicht: ${new Date(snapshot.publication.publishedAt).toLocaleString("de-DE", { timeZone: "Europe/Berlin" })}`
										: "Noch kein Roster veröffentlicht."}
							</p>
						</div>
					</div>

					<details className="border-t border-[var(--line)] bg-[var(--admin-inset)] px-4 py-3">
						<summary className="cursor-pointer select-none text-xs font-semibold text-[var(--muted)] transition hover:text-[var(--text)]">
							Wartung & Testwerkzeuge
						</summary>
						<div className="mt-3 flex flex-wrap gap-2">
							<button
								type="button"
								onClick={() => void publish(true)}
								disabled={saving || publishing || autoRunning || rosterDirty}
								title="Repariert fehlende Turnier-, Team- und Captain-Rollen für das aktuelle Roster. Nur benutzen, wenn Discord-Rollen fehlen."
								className="rounded-xl border border-[color-mix(in_srgb,var(--amber)_35%,transparent)] bg-[color-mix(in_srgb,var(--amber)_10%,transparent)] px-3 py-2 text-xs font-semibold text-[var(--amber)] transition hover:border-[color-mix(in_srgb,var(--amber)_35%,transparent)] hover:text-[var(--amber)] disabled:opacity-45"
							>
								Discord-Rollen reparieren
							</button>
							<button
								type="button"
								onClick={() => void refreshWelcomePosts()}
								disabled={publishing || !snapshot.publication.publishedAt}
								title="Bearbeitet die Begrüßung in jedem Teamchannel: aktueller Captain, Teamtag und Termine. Postet nichts Neues und pingt niemanden."
								className="rounded-xl border border-[var(--line)] bg-[var(--admin-step)] px-3 py-2 text-xs font-semibold text-[var(--muted)] transition hover:border-[var(--line-strong)] hover:text-[var(--text)] disabled:opacity-45"
							>
								Team-Begrüßungen aktualisieren
							</button>
							<button
								type="button"
								onClick={() => setTestDataAction("seed")}
								disabled={seeding || autoRunning || snapshot.testModeActive}
								title={`Echten Roster sichern und temporär durch ${plannedTeamCount} vollständige Dummy-Teams ersetzen`}
								className="rounded-xl border border-[var(--line)] bg-[var(--admin-step)] px-3 py-2 text-xs font-semibold text-[var(--muted)] transition hover:border-[var(--line-strong)] hover:text-[var(--text)] disabled:opacity-45"
							>
								{seeding ? "Wird vorbereitet…" : snapshot.testModeActive ? "Testmodus aktiv" : "+ Testdaten"}
							</button>
							<button
								type="button"
								onClick={() => setTestDataAction("clear")}
								disabled={clearing || autoRunning}
								title="Testdaten entfernen und den zuvor gesicherten echten Roster wiederherstellen"
								className="rounded-xl border border-[color-mix(in_srgb,var(--danger)_40%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-xs font-semibold text-[var(--muted)] transition hover:border-[color-mix(in_srgb,var(--danger)_40%,transparent)] hover:bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] hover:text-[var(--danger)] disabled:opacity-45"
							>
								{clearing ? "Wird wiederhergestellt…" : snapshot.testModeActive ? "Testmodus beenden" : "Testdaten bereinigen"}
							</button>
						</div>
					</details>
				</section>

				{balanceResult && balanceResult.teamStrengths.length > 0 ? (
					<section className="rounded-[16px] border border-[var(--line)] bg-[var(--admin-step)] p-4">
						<div className="flex flex-wrap items-start justify-between gap-3">
							<div>
								<div className="text-xs font-semibold text-[var(--muted)]">Balance-Übersicht</div>
								<p className="mt-1 text-xs leading-5 text-[var(--muted)]">Durchschnittlicher Spielerskill: {Math.round(balanceResult.overallAverage)}</p>
							</div>
							{(() => {
								const strengths = balanceResult.teamStrengths.map((t) => t.strength).filter((s) => s > 0);
								if (strengths.length < 2) return null;
								const max = Math.max(...strengths);
								const min = Math.min(...strengths);
								const teamAverage = strengths.reduce((a, b) => a + b, 0) / strengths.length;
								const spread = teamAverage > 0 ? Math.round(((max - min) / teamAverage) * 100) : 0;
								return (
									<span
										className={`rounded-full border px-3 py-1 text-xs font-semibold ${
											spread <= 15
												? "border-[var(--line-strong)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-[var(--accent)]"
												: spread <= 30
													? "border-[color-mix(in_srgb,var(--amber)_35%,transparent)] bg-[color-mix(in_srgb,var(--amber)_10%,transparent)] text-[var(--amber)]"
													: "border-[color-mix(in_srgb,var(--danger)_40%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]"
										}`}
										title="Prozentuale Abweichung zwischen stärkstem und schwächstem Team"
									>
										Spread: {spread}%
									</span>
								);
							})()}
						</div>
						{balanceResult.imputedApplicants > 0 ? (
							<div className="mt-3 rounded-xl border border-[color-mix(in_srgb,var(--amber)_35%,transparent)] bg-[color-mix(in_srgb,var(--amber)_10%,transparent)] px-3 py-2 text-xs font-medium leading-5 text-[var(--muted)]">
								{balanceResult.imputedApplicants} Spieler ohne verwertbaren Solo/Duo-Rang wurden für die Balance mit dem Median aller gewerteten Bewerber berechnet.
								Diese Spieler bitte manuell prüfen.
							</div>
						) : null}
						{balanceResult.highEloPreferredAssignments.length > 0 ? (
							<div className="mt-3 rounded-[12px] border border-[color-mix(in_srgb,var(--amber)_35%,transparent)] p-4">
								<div className="flex items-center gap-2">
									<span className="grid size-7 place-items-center rounded-lg bg-[var(--amber)] text-sm font-semibold text-[var(--on-accent)]">!</span>
									<div>
										<div className="text-xs font-semibold text-[var(--amber)]">Master+ auf Komfortrolle</div>
										<div className="mt-0.5 text-xs font-medium text-[var(--muted)]">
											Kann trotz rechnerisch ähnlicher Elo einen überproportionalen Einfluss auf Matches haben.
										</div>
									</div>
								</div>
								<div className="mt-3 grid gap-2 sm:grid-cols-2">
									{balanceResult.highEloPreferredAssignments.map((entry) => (
										<div
											key={entry.discordId}
											className="rounded-xl border border-[color-mix(in_srgb,var(--amber)_35%,transparent)] bg-[var(--admin-inset)] px-3 py-2"
										>
											<div className="font-semibold text-[var(--amber)]">{playerName(applicantById.get(entry.discordId), entry.displayName)}</div>
											<div className="mt-0.5 text-xs font-medium text-[var(--muted)]">
												{teamByKey.get(entry.teamKey)?.name ?? entry.teamKey} · {entry.role} · {entry.rank}
											</div>
										</div>
									))}
								</div>
							</div>
						) : null}
						<div
							className="mt-3 grid gap-2"
							style={{
								gridTemplateColumns: `repeat(${Math.min(balanceResult.teamStrengths.length, 8)}, minmax(0, 1fr))`,
							}}
						>
							{(() => {
								const strengths = balanceResult.teamStrengths.map((t) => t.strength).filter((s) => s > 0);
								const teamAverage = strengths.length > 0 ? strengths.reduce((a, b) => a + b, 0) / strengths.length : 0;
								return balanceResult.teamStrengths.map(({ teamKey, strength }) => {
									const team = teamByKey.get(teamKey);
									const barHeight = teamAverage > 0 ? Math.round((strength / teamAverage) * 100) : 0;
									return (
										<div key={teamKey} className="flex flex-col items-center gap-1">
											<div className="relative h-16 w-full overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--admin-step)]">
												<div
													className="absolute bottom-0 left-0 right-0 rounded-md bg-[color-mix(in_srgb,var(--accent)_35%,transparent)] transition-[height] duration-500"
													style={{ height: `${Math.min(barHeight, 150)}%` }}
												/>
												<span className="absolute inset-0 flex items-center justify-center text-xs font-semibold tabular-nums text-[var(--text)]">
													{Math.round(strength)}
												</span>
											</div>
											<span className="text-xs font-medium text-[var(--muted)] truncate max-w-full">{team?.name ?? teamKey}</span>
										</div>
									);
								});
							})()}
						</div>
						{balanceResult.splitGroups.length > 0 ? (
							<div className="mt-3 rounded-xl border border-[color-mix(in_srgb,var(--amber)_35%,transparent)] bg-[color-mix(in_srgb,var(--amber)_10%,transparent)] p-3">
								<div className="text-xs font-semibold text-[var(--amber)]">Aufgeteilte Wunschgruppen</div>
								<div className="mt-2 space-y-1.5">
									{balanceResult.splitGroups.map((group) => (
										<div key={group.code} className="text-xs leading-4 text-[var(--muted)]">
											<span className="font-medium text-[var(--amber)]">{group.code}</span>
											{group.reason === "role_conflict" || group.reason === "capacity" ? (
												<>
													{"—"}
													{group.reason === "role_conflict" ? "wegen Rollen-Konflikten" : "wegen Team-Kapazität"}
													{`. ${group.kept.length} zusammengehalten, ${group.moved.length} verschoben.`}
												</>
											) : group.reason === "too_strong" ? (
												<>
													{"— Gruppendurchschnitt"}
													<span className="font-medium">{Math.round(group.groupAverage)}</span>
													{"ist"}
													<span className="font-medium">{Math.round(group.deviation * 100)}%</span>
													{"über Gesamtdurchschnitt"}
													<span className="font-medium">{Math.round(group.overallAverage)}</span>
													{` (zu stark). ${group.kept.length} zusammengehalten, ${group.moved.length} verschoben.`}
												</>
											) : (
												<>
													{"— Gruppendurchschnitt"}
													<span className="font-medium">{Math.round(group.groupAverage)}</span>
													{"ist"}
													<span className="font-medium">{Math.round(group.deviation * 100)}%</span>
													{"unter Gesamtdurchschnitt"}
													<span className="font-medium">{Math.round(group.overallAverage)}</span>
													{` (zu schwach). ${group.kept.length} zusammengehalten, ${group.moved.length} verschoben.`}
												</>
											)}
										</div>
									))}
								</div>
							</div>
						) : null}
					</section>
				) : null}

				{preferenceGroups.length > 0 ? (
					<section className="rounded-[16px] border border-[var(--line)] bg-[var(--admin-step)] p-4">
						<div className="flex flex-wrap items-start justify-between gap-3">
							<div>
								<div className="text-xs font-semibold text-[var(--muted)]">Wunschgruppen</div>
								<p className="mt-1 text-xs leading-5 text-[var(--muted)]">Gemeinsame Einteilung ist ein Wunsch und keine Garantie.</p>
							</div>
							<span className="rounded-full border border-[var(--line)] bg-[var(--admin-step)] px-3 py-1 text-xs font-semibold text-[var(--muted)]">
								{preferenceGroups.length} Wunschgruppen
							</span>
						</div>
						<div className="mt-4 grid gap-2 md:grid-cols-5">
							<GroupSummaryTile label="Komplett zusammen" value={preferenceGroupSummary.together} tone="ok" />
							<GroupSummaryTile label="Teilweise zusammen" value={preferenceGroupSummary.partial} tone="warn" />
							<GroupSummaryTile label="Getrennt" value={preferenceGroupSummary.split} tone="danger" />
							<GroupSummaryTile label="Noch offen" value={preferenceGroupSummary.open} tone="neutral" />
							<GroupSummaryTile label="Mit Wunschgruppe" value={`${preferenceGroupSummary.membersTogether}/${preferenceGroupSummary.totalMembers}`} tone="info" />
						</div>
						<div className="mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
							{preferenceGroups.map(({ code, members }) => {
								const assignedTeamKeys = new Set(
									members.map((member) => state.assignments.get(member.discordId)?.teamKey).filter((teamKey): teamKey is string => Boolean(teamKey))
								);
								const placement =
									assignedTeamKeys.size === 0
										? "Noch nicht zugewiesen"
										: assignedTeamKeys.size === 1
											? `Gemeinsam: ${teamByKey.get([...assignedTeamKeys][0])?.name ?? [...assignedTeamKeys][0]}`
											: `Auf ${assignedTeamKeys.size} Teams verteilt`;
								const groupSummary = preferenceGroupSummary.rows.find((row) => row.code === code);

								return (
									<div key={code} className="rounded-[12px] border border-[var(--line)] bg-[var(--admin-inset)] p-3">
										<div className="flex items-center justify-between gap-3">
											<PreferenceGroupBadge code={code} />
											<span className="text-xs font-semibold text-[var(--muted)]">
												{groupSummary?.largestTogether ?? 0}/{members.length} zusammen
											</span>
										</div>
										<div className="mt-2 text-xs font-medium text-[var(--muted)]">{placement}</div>
										<div className="mt-2 flex flex-wrap gap-1">
											{members.map((member) => (
												<span
													key={member.discordId}
													className="rounded-lg border border-[var(--line)] bg-[var(--admin-step)] px-2 py-1 text-xs font-medium text-[var(--muted)]"
												>
													{playerName(member)}
												</span>
											))}
										</div>
									</div>
								);
							})}
						</div>
					</section>
				) : null}
				{usesGroups && snapshot.teams.length > 0 ? (
					<GroupAssignmentBoard
						key={`${groupCount}-${plannedTeamCount}-${slotLayout?.kind}`}
						teams={snapshot.teams}
						groupCount={groupCount}
						plannedTeamCount={plannedTeamCount}
						onSaved={markStagePlanDirty}
						kind={slotLayout?.kind}
						excludedTeamKeys={excludedTeamKeys}
						teamStrength={teamStrength}
						title={slotLayout?.kind === "seed-list" ? "Setzliste festlegen" : dayOneFormat === "gsl" ? "GSL-Gruppen besetzen" : undefined}
						description={
							slotLayout?.kind === "seed-list"
								? dayOneFormat === "none"
									? "Seed #1 steht ganz oben. Ohne Vorrunde ist diese Liste direkt die Playoff-Setzliste."
									: "Seed #1 steht ganz oben. Runde 1 der Swiss Stage paart #1 mit dem besten Team der unteren Hälfte und so weiter."
								: dayOneFormat === "gsl"
									? "Je vier Teams pro Gruppe: Seed 1 spielt gegen Seed 4, Seed 2 gegen Seed 3. Platz 1 und 2 jeder Gruppe erreichen die Playoffs."
									: undefined
						}
					/>
				) : (dayOneFormat === "swiss" || dayOneFormat === "swiss-elimination") && snapshot.teams.length > 0 ? (
					<section id="stage-seeding" className="scroll-mt-24 overflow-hidden rounded-[16px] border border-[var(--line)] bg-[var(--admin-step)] p-5">
						<div className="text-xs font-semibold text-[var(--muted)]">Tag 1 · Swiss Stage</div>
						<h2 className="mt-1 text-xl font-semibold text-[var(--text)]">Kein manuelles Seeding nötig</h2>
						<p className="mt-2 max-w-3xl text-xs leading-6 text-[var(--muted)]">
							Die erste Runde wird im Live-Cockpit zufällig gezogen. Weitere Runden losen nur Teams mit gleicher Bilanz gegeneinander und vermeiden Wiederholungen.
							Die endgültige Seed-Reihenfolge entsteht automatisch aus den abgeschlossenen Swiss-Ergebnissen.
						</p>
					</section>
				) : null}

				{snapshot.teams.length > 0 ? (
					<div className="flex items-center gap-3 pt-1">
						<div className="text-xs font-medium text-[var(--muted)]">Team-Workbench</div>
						<div className="h-px flex-1 bg-[var(--line)]" />
						<button
							type="button"
							onClick={() => setCollapsedTeams(collapsedTeams.size === snapshot.teams.length ? new Set() : new Set(snapshot.teams.map((team) => team.key)))}
							className="rounded-lg px-2 py-1 text-xs font-medium text-[var(--muted)] transition-colors hover:text-[var(--text)]"
						>
							{collapsedTeams.size === snapshot.teams.length ? "Alle ausklappen" : "Alle einklappen"}
						</button>
					</div>
				) : null}
				<div className="grid items-start gap-4 lg:grid-cols-2">
					{snapshot.teams.map((team) => (
						<TeamCard
							key={team.key}
							team={team}
							playersByRole={playersByTeamRole.get(team.key) ?? new Map()}
							applicantById={applicantById}
							captainId={state.captains.get(team.key) ?? null}
							pulsingId={pulseId}
							deletingThisTeam={deletingTeam && deleteTeamTarget?.key === team.key}
							collapsed={collapsedTeams.has(team.key)}
							onToggleCollapsed={toggleTeamCollapsed}
							onAssignClick={handleAssignClick}
							onUnassign={unassignPlayer}
							onSetRole={setRole}
							onToggleCaptain={toggleCaptain}
							onAddManualSubstitute={openManualSubstituteDialog}
							onEditTeam={handleEditTeam}
							onDeleteTeam={handleDeleteTeam}
						/>
					))}
				</div>
			</main>

			{picker ? (
				<Picker
					teamName={teamByKey.get(picker.teamKey)?.name ?? picker.teamKey}
					role={picker.role}
					candidates={unassigned}
					teamGroupCodes={pickerGroupCodes}
					onCancel={() => setPicker(null)}
					onPick={(discordId) => {
						assignPlayer(discordId, picker.teamKey, picker.role);
						setPicker(null);
					}}
				/>
			) : null}

			{manualSubOpen ? (
				<div role="dialog" aria-modal="true" aria-labelledby="manual-player-title" className="fixed inset-0 z-50 grid place-items-center px-5">
					<button type="button" aria-label="Schließen" onClick={() => setManualSubOpen(false)} className="absolute inset-0 bg-[var(--admin-inset)]" />
					<div className="bg-[var(--admin-surface)] relative w-full max-w-lg rounded-[16px] border border-[color-mix(in_srgb,var(--amber)_35%,transparent)] p-6">
						<div className="text-xs font-semibold text-[var(--amber)]">Manueller Roster-Eintrag</div>
						<h2 id="manual-player-title" className="mt-2 text-2xl font-semibold text-[var(--text)]">
							Spieler manuell eintragen
						</h2>
						<p className="mt-2 text-sm leading-6 text-[var(--muted)]">
							Diese Person kann einen aktiven Slot oder einen Substitute-Slot erhalten, bekommt beim Veröffentlichen die Discord-Rollen und bleibt sichtbar als nicht
							verifiziert markiert.
						</p>

						<div className="mt-5 grid gap-3">
							<label className="grid gap-1.5">
								<span className="text-xs font-semibold text-[var(--muted)]">Team</span>
								<ThemedSelect
									value={manualSubTeamKey}
									onChange={setManualSubTeamKey}
									ariaLabel="Team für den Ersatzspieler"
									options={snapshot.teams.map((team) => ({ value: team.key, label: team.name }))}
								/>
							</label>
							<label className="grid gap-1.5">
								<span className="text-xs font-semibold text-[var(--muted)]">Roster-Rolle</span>
								<ThemedSelect
									value={manualSubRole}
									onChange={(value) => setManualSubRole(value as PlayerRole)}
									ariaLabel="Roster-Rolle des manuellen Spielers"
									options={ALL_ROLES.map((role) => ({ value: role, label: role === "Sub" ? "Substitute" : role }))}
								/>
								<span className="text-xs leading-4 text-[var(--muted)]">Für ein vollständiges Team zählen alle Rollen außer „Sub“ als aktive Spieler.</span>
							</label>
							<div className="grid gap-3 sm:grid-cols-2">
								<label className="grid gap-1.5">
									<span className="text-xs font-semibold text-[var(--muted)]">Discord-ID</span>
									<input
										name="discord-id"
										autoComplete="off"
										spellCheck={false}
										value={manualSubDiscordId}
										onChange={(event) => setManualSubDiscordId(event.target.value)}
										inputMode="numeric"
										placeholder="337568120028004362…"
										className="rounded-xl border border-[var(--line)] bg-[var(--admin-inset)] px-3 py-2.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--accent)]"
									/>
								</label>
								<label className="grid gap-1.5">
									<span className="text-xs font-semibold text-[var(--muted)]">Discord-Benutzername</span>
									<input
										name="discord-username"
										autoComplete="off"
										spellCheck={false}
										value={manualSubDiscordUsername}
										onChange={(event) => setManualSubDiscordUsername(event.target.value)}
										placeholder="lethalfluff…"
										className="rounded-xl border border-[var(--line)] bg-[var(--admin-inset)] px-3 py-2.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--accent)]"
									/>
								</label>
							</div>
							<label className="grid gap-1.5">
								<span className="text-xs font-semibold text-[var(--muted)]">Gewünschter Discord-Nickname</span>
								<input
									name="discord-nickname"
									autoComplete="off"
									value={manualSubDisplayName}
									onChange={(event) => setManualSubDisplayName(event.target.value)}
									maxLength={32}
									placeholder="So soll die Person heißen…"
									className="rounded-xl border border-[var(--line)] bg-[var(--admin-inset)] px-3 py-2.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--accent)]"
								/>
								<span className="text-xs leading-4 text-[var(--muted)]">
									Wird für „Nickname | Riot-ID“ verwendet und muss nicht dem Discord- oder Riot-Namen entsprechen.
								</span>
							</label>
							<label className="grid gap-1.5">
								<span className="text-xs font-semibold text-[var(--muted)]">Riot-ID</span>
								<input
									name="riot-id"
									autoComplete="off"
									spellCheck={false}
									value={manualSubRiotId}
									onChange={(event) => setManualSubRiotId(event.target.value)}
									placeholder="LethalFluff#poof…"
									className="rounded-xl border border-[var(--line)] bg-[var(--admin-inset)] px-3 py-2.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--accent)]"
								/>
							</label>
						</div>

						<div className="mt-6 flex flex-wrap justify-end gap-2">
							<button
								type="button"
								onClick={() => setManualSubOpen(false)}
								className="rounded-xl border border-[var(--line)] bg-[var(--admin-step)] px-4 py-2.5 text-xs font-semibold text-[var(--text)]"
							>
								Abbrechen
							</button>
							<button type="button" onClick={addManualSubstitute} className="bg-[var(--accent)] rounded-xl px-4 py-2.5 text-xs font-semibold text-[var(--on-accent)]">
								Manuell hinzufügen
							</button>
						</div>
					</div>
				</div>
			) : null}

			<ConfirmDialog
				open={!!deleteTeamTarget}
				title="Team wirklich löschen?"
				description={
					<>
						<strong className="text-[var(--text)]">{deleteTeamTarget?.name}</strong> wird aus dem Bot entfernt. Alle Spieler dieses Teams fallen zurück in „Nicht
						zugewiesen“. Gespeicherte Match-Scores bleiben — sie referenzieren das Team aber ggf. ins Leere. Diese Aktion lässt sich nicht rückgängig machen.
					</>
				}
				confirmLabel="Ja, löschen"
				cancelLabel="Abbrechen"
				tone="danger"
				onConfirm={performDeleteTeam}
				onCancel={() => setDeleteTeamTarget(null)}
			/>

			<ConfirmDialog
				open={autoConfirm}
				title="Roster automatisch ausbalancieren?"
				description={
					<>
						Das löscht jede aktuelle Zuweisung und verteilt nach Rang neu. Wunschgruppen werden zusammengehalten, sofern ihr gemeinsamer Skill nicht zu stark vom
						Gesamtdurchschnitt abweicht. Wunschrollen werden nach ihrer angegebenen Reihenfolge gewichtet: Wunsch #1 zählt deutlich stärker als #2, #3 usw.{""}
						<strong className="text-[var(--text)]">Captains werden zurückgesetzt.</strong> Du kannst danach manuell anpassen, bevor du speicherst.
					</>
				}
				confirmLabel="Teams ausbalancieren"
				cancelLabel="Abbrechen"
				onConfirm={runAutoBalance}
				onCancel={() => setAutoConfirm(false)}
			/>

			<ConfirmDialog
				open={testDataAction === "seed"}
				title="Testdaten wirklich anlegen?"
				description={
					<>
						Der aktuelle echte Roster sowie Match-, Draft-, Swiss- und Ultimate-Bravery-Daten werden unverändert gesichert. Danach übernehmen
						<strong className="text-[var(--text)]"> acht vollständige 5er-Teams</strong> und 40 Test-Bewerbungen. Damit kannst du Auto-Balance und den gesamten
						Turnierablauf testen. Roster-Saves bleiben währenddessen rein in MongoDB; Discord-Rollen und Channels werden nicht verändert.
					</>
				}
				confirmLabel="Testdaten anlegen"
				cancelLabel="Abbrechen"
				onConfirm={() => void seedTestData()}
				onCancel={() => setTestDataAction(null)}
			/>

			<ConfirmDialog
				open={testDataAction === "clear"}
				title={snapshot.testModeActive ? "Testmodus beenden?" : "Testdaten wirklich löschen?"}
				description={
					<>
						Die Dummy-Teams und Test-Bewerbungen werden entfernt. Anschließend werden der zuvor gespeicherte echte Roster sowie Match-, Draft-, Swiss- und
						Ultimate-Bravery-Daten exakt wiederhergestellt. Es werden dabei keine Discord-Jobs ausgelöst.
					</>
				}
				confirmLabel={snapshot.testModeActive ? "Testmodus beenden" : "Testdaten bereinigen"}
				cancelLabel="Abbrechen"
				tone="danger"
				onConfirm={() => void clearTestData()}
				onCancel={() => setTestDataAction(null)}
			/>

			{createOpen ? (
				<div role="dialog" aria-modal="true" aria-labelledby="create-team-title" className="fixed inset-0 z-50 grid place-items-center px-5">
					<button type="button" aria-label="Schließen" onClick={() => setCreateOpen(false)} className="absolute inset-0 bg-[var(--admin-inset)]" />
					<div className="bg-[var(--admin-surface)] relative w-full max-w-md rounded-[16px] border border-[var(--line)] p-5">
						<div className="text-xs font-semibold text-[var(--accent)]">Neues Team</div>
						<h2 id="create-team-title" className="mt-2 text-lg font-semibold text-[var(--text)]">
							Team anlegen
						</h2>
						<p className="mt-1 text-xs text-[var(--muted)]">
							Das Team wird gespeichert. Discord-Rolle sowie privater Text- und Voice-Channel werden anschließend automatisch über die Job-Queue erstellt.
						</p>

						<div className="mt-4 grid gap-3">
							<label className="grid gap-1">
								<span className="text-xs font-semibold text-[var(--muted)]">Teamname</span>
								<input
									name="team-name"
									autoComplete="off"
									value={newTeamName}
									onChange={(e) => setNewTeamName(e.target.value)}
									placeholder="z. B. Sprout Squad…"
									className="rounded-xl border border-[var(--line)] bg-[var(--admin-inset)] px-3 py-2 text-sm text-[var(--text)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--accent)]"
								/>
							</label>

							<div className="rounded-xl border border-[var(--line)] bg-[var(--admin-step)] px-3 py-3 text-xs leading-5 text-[var(--muted)]">
								Teams werden immer neutral angelegt. Falls eine Gruppenphase gewählt ist, erfolgt die Einteilung anschließend gesammelt im Gruppenplaner des
								Roster-Builders.
							</div>
						</div>

						<div className="mt-5 flex justify-end gap-2">
							<button
								type="button"
								onClick={() => setCreateOpen(false)}
								className="rounded-xl border border-[var(--line)] bg-[var(--admin-step)] px-4 py-2 text-xs font-semibold text-[var(--text)]"
							>
								Abbrechen
							</button>
							<button
								type="button"
								onClick={createTeam}
								disabled={creating || !newTeamName.trim()}
								className="bg-[var(--accent)] rounded-xl px-4 py-2 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-60"
							>
								{creating ? "Wird erstellt…" : "Team erstellen"}
							</button>
						</div>
					</div>
				</div>
			) : null}

			{editTeamTarget ? (
				<div role="dialog" aria-modal="true" aria-labelledby="edit-team-title" className="fixed inset-0 z-50 grid place-items-center px-5">
					<button type="button" aria-label="Schließen" onClick={() => setEditTeamTarget(null)} className="absolute inset-0 bg-[var(--admin-inset)]" />
					<div className="bg-[var(--admin-surface)] relative w-full max-w-md rounded-[16px] border border-[var(--line)] p-5">
						<div className="text-xs font-semibold text-[var(--accent)]">Team bearbeiten</div>
						<h2 id="edit-team-title" className="mt-2 text-lg font-semibold text-[var(--text)]">
							{editTeamTarget.name}
						</h2>
						<p className="mt-1 text-xs text-[var(--muted)]">
							Ändert Teamnamen, Teamtag und die zugehörigen Discord-Ressourcen. Gruppe und Seed werden zentral im Gruppenplaner verwaltet.
						</p>

						<div className="mt-4 grid gap-3">
							<label className="grid gap-1">
								<span className="text-xs font-semibold text-[var(--muted)]">Teamname</span>
								<input
									name="team-name"
									autoComplete="off"
									value={editTeamName}
									onChange={(e) => setEditTeamName(e.target.value)}
									className="rounded-xl border border-[var(--line)] bg-[var(--admin-inset)] px-3 py-2 text-sm text-[var(--text)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--accent)]"
								/>
							</label>
							<label className="grid gap-1">
								<span className="text-xs font-semibold text-[var(--muted)]">Teamtag</span>
								<input
									name="team-tag"
									autoComplete="off"
									spellCheck={false}
									maxLength={5}
									value={editTeamTag}
									onChange={(e) => setEditTeamTag(e.target.value.toUpperCase())}
									className="rounded-xl border border-[var(--line)] bg-[var(--admin-inset)] px-3 py-2 font-mono text-sm text-[var(--text)] uppercase outline-none placeholder:text-[var(--muted)] focus:border-[var(--accent)]"
								/>
								<span className="text-xs text-[var(--muted)]">2 bis 5 Zeichen, A–Z und 0–9. Muss sich von allen anderen Teams unterscheiden.</span>
							</label>
						</div>

						<div className="mt-5 flex justify-end gap-2">
							<button
								type="button"
								onClick={() => setEditTeamTarget(null)}
								className="rounded-xl border border-[var(--line)] bg-[var(--admin-step)] px-4 py-2 text-xs font-semibold text-[var(--text)]"
							>
								Abbrechen
							</button>
							<button
								type="button"
								onClick={updateTeam}
								disabled={editingTeam || !editTeamName.trim()}
								className="bg-[var(--accent)] rounded-xl px-4 py-2 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-60"
							>
								{editingTeam ? "Speichert…" : "Team speichern"}
							</button>
						</div>
					</div>
				</div>
			) : null}

			{/* One-shot pulse animation when the auto-fill highlights a new assignment */}
			<style>{`
 @keyframes roster-row-pop {
 0% { background-color: color-mix(in srgb, var(--accent) 22%, transparent); }
 100% { background-color: transparent; }
 }
 .roster-row-pulse {
 animation: roster-row-pop 800ms ease-out;
 }
`}</style>
		</div>
	);
}

const TeamCard = memo(function TeamCard({
	team,
	playersByRole,
	applicantById,
	captainId,
	pulsingId,
	deletingThisTeam,
	collapsed,
	onToggleCollapsed,
	onAssignClick,
	onUnassign,
	onSetRole,
	onToggleCaptain,
	onAddManualSubstitute,
	onEditTeam,
	onDeleteTeam,
}: {
	team: RosterTeam;
	playersByRole: Map<PlayerRole, string[]>;
	applicantById: Map<string, RosterApplicant>;
	captainId: string | null;
	pulsingId: string | null;
	deletingThisTeam: boolean;
	collapsed: boolean;
	onToggleCollapsed: (teamKey: string) => void;
	onAssignClick: (teamKey: string, role: PlayerRole) => void;
	onUnassign: (discordId: string) => void;
	onSetRole: (discordId: string, role: PlayerRole) => void;
	onToggleCaptain: (teamKey: string, discordId: string) => void;
	onAddManualSubstitute: (teamKey: string) => void;
	onEditTeam: (teamKey: string) => void;
	onDeleteTeam: (teamKey: string) => void;
}) {
	const ratedStarterScores = ROLES.flatMap((role) =>
		(playersByRole.get(role) ?? []).map((discordId) => {
			const applicant = applicantById.get(discordId);
			return parseRank(applicant?.manualRankOverride || applicant?.currentRank);
		})
	).filter((score) => score > 0);
	const averageElo = ratedStarterScores.length > 0 ? Math.round(ratedStarterScores.reduce((total, score) => total + score, 0) / ratedStarterScores.length) : null;
	const filledStarters = ROLES.filter((role) => (playersByRole.get(role) ?? []).length > 0).length;

	return (
		<article className="rounded-[16px] border border-[var(--line)] bg-[var(--admin-step)]">
			<header className="flex items-center gap-2 p-3 pl-4">
				<button
					type="button"
					onClick={() => onToggleCollapsed(team.key)}
					aria-expanded={!collapsed}
					aria-controls={`team-body-${team.key}`}
					className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left"
				>
					<span className={`shrink-0 text-[var(--muted)] transition-transform ${collapsed ? "-rotate-90" : ""}`}>
						<ChevronDownIcon />
					</span>
					<span className="min-w-0 flex-1">
						<span className="block truncate text-base font-semibold text-[var(--text)]">{team.name}</span>
						<span
							className="block truncate text-xs text-[var(--muted)]"
							title={`Interner Vergleichswert: ${averageElo?.toLocaleString("de-DE") ?? "keine Wertung"} · ${ratedStarterScores.length}/5 gewertet`}
						>
							<span className="tabular-nums">{filledStarters}/5</span> Spieler · Ø <span className="text-[var(--text)]">{formatRankScore(averageElo)}</span>
							{team.group ? ` · Gruppe ${team.group}` : ""}
							{team.seed ? ` · Seed ${team.seed}` : ""}
						</span>
					</span>
				</button>
				<div className="flex shrink-0 items-center gap-1">
					<button
						type="button"
						onClick={() => onEditTeam(team.key)}
						title="Team bearbeiten"
						aria-label={`${team.name} bearbeiten`}
						className="grid size-8 place-items-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--admin-inset)] hover:text-[var(--text)]"
					>
						<PencilIcon />
					</button>
					<button
						type="button"
						onClick={() => onDeleteTeam(team.key)}
						disabled={deletingThisTeam}
						title="Team löschen"
						aria-label={`${team.name} löschen`}
						className="grid size-8 place-items-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--admin-inset)] hover:text-[var(--danger)] disabled:opacity-50"
					>
						<CloseIcon />
					</button>
				</div>
			</header>

			<div id={`team-body-${team.key}`} hidden={collapsed} className="grid gap-2 border-t border-[var(--line)] p-3">
				{ROLES.map((role) => {
					const slots = playersByRole.get(role) ?? [];
					if (slots.length === 0) {
						return (
							<button
								key={role}
								type="button"
								onClick={() => onAssignClick(team.key, role)}
								className="flex w-full items-center justify-between rounded-xl border border-dashed border-[var(--line)] bg-[var(--admin-inset)] px-3 py-2 text-left text-xs font-medium text-[var(--muted)] transition hover:border-[var(--line-strong)] hover:text-[var(--accent)]"
							>
								<span className="font-semibold text-[var(--muted)]">{role}</span>
								<span>+ Zuweisen</span>
							</button>
						);
					}
					return slots.map((discordId) => {
						const applicant = applicantById.get(discordId);
						return (
							<PlayerRow
								key={`${role}-${discordId}`}
								discordId={discordId}
								applicant={applicant}
								role={role}
								isCaptain={captainId === discordId}
								pulsing={pulsingId === discordId}
								teamKey={team.key}
								onUnassign={onUnassign}
								onSetRole={onSetRole}
								onToggleCaptain={onToggleCaptain}
							/>
						);
					});
				})}

				<button
					type="button"
					onClick={() => onAssignClick(team.key, "Sub")}
					className="flex w-full items-center justify-between rounded-xl border border-dashed border-[var(--line-strong)] bg-transparent px-3 py-2 text-left text-xs font-medium text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--text)]"
				>
					<span className="font-semibold text-[var(--muted)]">Substitute</span>
					<span>+ Hinzufügen</span>
				</button>
				<button
					type="button"
					onClick={() => onAddManualSubstitute(team.key)}
					className="flex w-full items-center justify-between rounded-xl border border-dashed border-[var(--line-strong)] bg-transparent px-3 py-2 text-left text-xs font-medium text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--text)]"
				>
					<span className="font-semibold">Ohne Bewerbung</span>
					<span>+ Manuell</span>
				</button>

				{/* Fill / Sub buckets (shown only if used) */}
				{(["Fill", "Sub"] as PlayerRole[]).map((role) => {
					const slots = playersByRole.get(role) ?? [];
					if (slots.length === 0) return null;
					return slots.map((discordId) => {
						const applicant = applicantById.get(discordId);
						return (
							<PlayerRow
								key={`${role}-${discordId}`}
								discordId={discordId}
								applicant={applicant}
								role={role}
								isCaptain={captainId === discordId}
								pulsing={pulsingId === discordId}
								teamKey={team.key}
								onUnassign={onUnassign}
								onSetRole={onSetRole}
								onToggleCaptain={onToggleCaptain}
							/>
						);
					});
				})}
			</div>
		</article>
	);
});

const PlayerRow = memo(function PlayerRow({
	discordId,
	applicant,
	role,
	isCaptain,
	pulsing,
	teamKey,
	onUnassign,
	onSetRole,
	onToggleCaptain,
}: {
	discordId: string;
	applicant: RosterApplicant | undefined;
	role: PlayerRole;
	isCaptain: boolean;
	pulsing?: boolean;
	teamKey: string;
	onUnassign: (discordId: string) => void;
	onSetRole: (discordId: string, role: PlayerRole) => void;
	onToggleCaptain: (teamKey: string, discordId: string) => void;
}) {
	const playerLabel = playerName(applicant, discordId);
	const masterPlusOnRequestedRole = Boolean(applicant && isMasterPlusOnRequestedRole(applicant, role));
	const rank = applicant?.manualRankOverride || applicant?.currentRank;
	const rolePreferenceIndex = applicant?.preferredRoles.findIndex((entry) => normalizeRoleName(entry) === role) ?? -1;

	return (
		<div
			className={`grid gap-2 rounded-xl border px-3 py-2.5 ${
				masterPlusOnRequestedRole
					? "border-[color-mix(in_srgb,var(--amber)_35%,transparent)] bg-[var(--admin-inset)]"
					: isCaptain
						? "border-[var(--line-strong)] bg-[var(--admin-inset)]"
						: "border-[var(--line)] bg-[var(--admin-inset)]"
			} ${pulsing ? "roster-row-pulse" : ""}`}
		>
			<div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3">
				<div className="min-w-0">
					<div className="flex min-w-0 items-center gap-2">
						<span className="truncate text-sm font-medium text-[var(--text)]" title={playerLabel}>
							{playerLabel}
						</span>
						{isCaptain ? <span className="shrink-0 text-xs font-medium text-[var(--accent)]">Captain</span> : null}
					</div>
					<div className="mt-0.5 truncate text-xs text-[var(--muted)]" title={[applicant?.riotId, rank, applicant?.preferenceGroupCode].filter(Boolean).join(" · ")}>
						{applicant?.riotId ?? "Keine Riot-ID"}
						{applicant?.playingAccountApproved ? <span className="text-[var(--accent)]"> · Orga-Freigabe</span> : null}
						{rank ? ` · ${rank}` : ""}
						{applicant?.preferenceGroupCode ? <span className="font-mono"> · {applicant.preferenceGroupCode}</span> : null}
					</div>
				</div>
				<div className="grid justify-items-end gap-0.5 text-xs">
					<span className={rolePreferenceIndex >= 0 ? "font-medium text-[var(--text)]" : "text-[var(--muted)]"}>
						{rolePreferenceIndex >= 0 ? `Wunsch #${rolePreferenceIndex + 1}` : ROLES.includes(role) ? "Kein Wunsch" : role}
					</span>
					{masterPlusOnRequestedRole ? (
						<span className="text-[var(--amber)]" title="Master+ auf Main- oder Wunschrolle: manuell auf Teamfairness prüfen">
							Master+ Komfort
						</span>
					) : applicant?.source === "manual" ? (
						<span className="text-[var(--amber)]">Ohne Bewerbung</span>
					) : applicant?.verified === false ? (
						<span className="text-[var(--amber)]">Nicht verifiziert</span>
					) : null}
				</div>
			</div>

			<div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
				<ThemedSelect
					value={role}
					onChange={(value) => onSetRole(discordId, value as PlayerRole)}
					ariaLabel={`Rolle von ${playerName(applicant, discordId)}`}
					compact
					className="font-medium text-[var(--text)]"
					options={ALL_ROLES.map((entry) => ({ value: entry, label: entry }))}
				/>
				<div className="flex shrink-0 items-center gap-1">
					{applicant?.riotId ? (
						<a
							href={opggUrl(applicant.scoutRiotId || applicant.riotId)}
							target="_blank"
							rel="noreferrer"
							title={`${applicant.riotId} auf OP.GG öffnen`}
							className="inline-flex h-8 items-center rounded-lg px-2 text-xs font-medium text-[var(--muted)] transition-colors hover:bg-[var(--admin-step)] hover:text-[var(--text)]"
						>
							OP.GG
						</a>
					) : null}
					{applicant?.verified !== false ? (
						<button
							type="button"
							onClick={() => onToggleCaptain(teamKey, discordId)}
							title={isCaptain ? "Captain entfernen" : "Zum Captain machen"}
							aria-label={isCaptain ? "Captain entfernen" : "Zum Captain machen"}
							aria-pressed={isCaptain}
							className={`grid size-8 place-items-center rounded-lg transition-colors hover:bg-[var(--admin-step)] ${isCaptain ? "text-[var(--accent)]" : "text-[var(--muted)] hover:text-[var(--text)]"}`}
						>
							<StarIcon filled={isCaptain} />
						</button>
					) : null}
					<button
						type="button"
						onClick={() => onUnassign(discordId)}
						title="Vom Team entfernen"
						aria-label={`${playerLabel} vom Team entfernen`}
						className="grid size-8 place-items-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--admin-step)] hover:text-[var(--danger)]"
					>
						<CloseIcon />
					</button>
				</div>
			</div>
			{applicant ? <ApplicationDetails applicant={applicant} compact /> : null}
		</div>
	);
});

function isMasterPlusOnRequestedRole(applicant: RosterApplicant, role: PlayerRole) {
	if (!ROLES.includes(role)) return false;
	const rank = applicant.manualRankOverride || applicant.currentRank;
	if (!rank || parseRank(rank) < 2800) return false;
	const mainRole = applicant.mainRole ? normalizeRoleName(applicant.mainRole) : null;
	const preferredRoles = applicant.preferredRoles.map(normalizeRoleName);
	return mainRole === role || preferredRoles.includes(role);
}

const RANK_TIERS = ["Iron", "Bronze", "Silver", "Gold", "Platinum", "Emerald", "Diamond", "Master", "Grandmaster", "Challenger"] as const;
const RANK_DIVISIONS = ["IV", "III", "II", "I"] as const;
const APEX_TIERS = new Set(["Master", "Grandmaster", "Challenger"]);

function formatRankString(tier: string, division?: string, lp?: number): string | null {
	if (!tier) return null;
	if (APEX_TIERS.has(tier)) {
		return lp && lp > 0 ? `${tier} (${lp} LP)` : tier;
	}
	return division ? `${tier} ${division}` : tier;
}

function ApplicantCard({
	applicant,
	isEditing,
	editingTier,
	editingDivision,
	editingLp,
	onStartEdit,
	onTierChange,
	onDivisionChange,
	onLpChange,
	onSaveRank,
}: {
	applicant: RosterApplicant;
	compact?: boolean;
	isEditing: boolean;
	editingTier: string;
	editingDivision: string;
	editingLp: string;
	onStartEdit: () => void;
	onTierChange: (tier: string) => void;
	onDivisionChange: (division: string) => void;
	onLpChange: (lp: string) => void;
	onSaveRank: (rankStr: string | null) => void;
}) {
	const effectiveRank = applicant.manualRankOverride || applicant.currentRank;
	const hasOverride = Boolean(applicant.manualRankOverride);

	return (
		<div className="rounded-xl border border-[var(--line)] bg-[var(--admin-inset)] px-3 py-2.5">
			<div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2">
				<div className="min-w-0">
					<div className="truncate text-sm font-medium text-[var(--text)]">{playerName(applicant)}</div>
					<div className="mt-0.5 truncate text-xs text-[var(--muted)]">
						{applicant.riotId}
						{applicant.playingAccountApproved ? <span className="text-[var(--accent)]"> · Orga-Freigabe</span> : null}
						{applicant.preferenceGroupCode ? (
							<span className="font-mono" title="Unverbindliche Wunschgruppe">
								{" "}
								· {applicant.preferenceGroupCode}
							</span>
						) : null}
						{applicant.verified === false ? <span className="text-[var(--amber)]"> · Nicht verifiziert</span> : null}
						{applicant.late ? (
							<span className="text-[var(--amber)]" title="Nach Bewerbungsschluss eingegangen, nur Ersatzplatz garantiert">
								{" "}
								· Nachmeldung
							</span>
						) : null}
					</div>
				</div>
				<a
					href={opggUrl(applicant.scoutRiotId || applicant.riotId)}
					target="_blank"
					rel="noreferrer"
					className="inline-flex h-7 items-center rounded-lg px-2 text-xs font-medium text-[var(--muted)] transition-colors hover:bg-[var(--admin-step)] hover:text-[var(--text)]"
				>
					OP.GG
				</a>
			</div>
			<div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
				{isEditing ? (
					<div className="flex items-center gap-1">
						<ThemedSelect
							value={editingTier}
							onChange={(val) => {
								if (val === "__reset__") {
									onSaveRank(null);
									return;
								}
								onTierChange(val);
								if (APEX_TIERS.has(val)) {
									onDivisionChange("");
								} else {
									onLpChange("");
								}
							}}
							ariaLabel={`Rang-Tier von ${playerName(applicant)}`}
							compact
							className="font-medium text-[var(--accent)]"
							options={[{ value: "__reset__", label: "Auto (Riot)" }, { value: "", label: "Unranked" }, ...RANK_TIERS.map((tier) => ({ value: tier, label: tier }))]}
						/>
						{editingTier && !APEX_TIERS.has(editingTier) ? (
							<ThemedSelect
								value={editingDivision}
								onChange={(value) => {
									onDivisionChange(value);
									onSaveRank(formatRankString(editingTier, value));
								}}
								ariaLabel={`Rang-Division von ${playerName(applicant)}`}
								compact
								className="font-medium text-[var(--accent)]"
								options={RANK_DIVISIONS.map((division) => ({ value: division, label: division }))}
							/>
						) : null}
						{editingTier && APEX_TIERS.has(editingTier) ? (
							<>
								<ThemedNumberInput
									min={0}
									max={999}
									value={editingLp}
									onChange={onLpChange}
									onKeyDown={(event) => {
										if (event.key === "Enter" || event.key === "Escape") {
											onSaveRank(formatRankString(editingTier, undefined, Number(event.currentTarget.value) || undefined));
										}
									}}
									placeholder="LP…"
									ariaLabel={`LP von ${playerName(applicant)}`}
									compact
									className="w-28"
								/>
								<button
									type="button"
									aria-label={`Rang von ${playerName(applicant)} speichern`}
									onClick={() => onSaveRank(formatRankString(editingTier, undefined, editingLp ? Number(editingLp) : undefined))}
									className="rounded-lg border border-[var(--line-strong)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-1.5 py-0.5 text-xs font-medium text-[var(--accent)] transition hover:border-[var(--accent)]"
								>
									✓
								</button>
							</>
						) : null}
						{!editingTier ? (
							<button
								type="button"
								aria-label={`Rang von ${playerName(applicant)} auf Auto (Riot) zurücksetzen`}
								onClick={() => onSaveRank(null)}
								className="rounded-lg border border-[var(--line-strong)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-1.5 py-0.5 text-xs font-medium text-[var(--accent)] transition hover:border-[var(--accent)]"
							>
								✓
							</button>
						) : null}
					</div>
				) : effectiveRank ? (
					<button
						type="button"
						onClick={onStartEdit}
						title={hasOverride ? `Überschrieben: ${applicant.manualRankOverride} (Klicken zum Ändern)` : "Klicken zum Überschreiben"}
						className={`rounded-full border px-2 py-0.5 text-xs font-medium transition ${
							hasOverride
								? "border-[color-mix(in_srgb,var(--amber)_35%,transparent)] bg-[color-mix(in_srgb,var(--amber)_10%,transparent)] text-[var(--amber)] hover:border-[color-mix(in_srgb,var(--amber)_35%,transparent)]"
								: "border-[var(--line-strong)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-[var(--accent)] hover:border-[var(--line-strong)]"
						}`}
					>
						{hasOverride ? "★" : ""}
						{effectiveRank}
					</button>
				) : (
					<button
						type="button"
						onClick={onStartEdit}
						className="rounded-full border border-dashed border-[var(--line)] bg-[var(--admin-step)] px-2 py-0.5 text-xs text-[var(--muted)] transition hover:border-[var(--line-strong)]"
					>
						Rang eintragen
					</button>
				)}
				{applicant.preferredRoles.length > 0 ? (
					<span className="min-w-0 text-xs text-[var(--muted)]">
						{applicant.preferredRoles.map((entry, index) => (
							<span key={entry} className={index === 0 ? "text-[var(--text)]" : undefined}>
								{index > 0 ? " · " : ""}
								<span className="tabular-nums">{index + 1}</span> {entry}
							</span>
						))}
					</span>
				) : applicant.mainRole ? (
					<span className="text-xs text-[var(--muted)]">Main {applicant.mainRole}</span>
				) : null}
			</div>
			<ApplicationDetails applicant={applicant} />
		</div>
	);
}

const dateFormatter = new Intl.DateTimeFormat("de-DE", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Europe/Berlin",
});

function ApplicationDetails({ applicant, compact = false }: { applicant: RosterApplicant; compact?: boolean }) {
	if (applicant.source === "manual") {
		return (
			<div className={`${compact ? "mt-0" : "mt-3"} rounded-xl border border-[var(--line)] bg-[var(--admin-step)] px-3 py-2 text-xs leading-5 text-[var(--muted)]`}>
				{applicant.verified
					? "Manuell ohne Bewerbung eingetragen. Der Riot-Account ist verifiziert."
					: "Manuell ohne Bewerbung eingetragen. Discord- und Riot-Konto wurden nicht über die Website verifiziert."}
			</div>
		);
	}

	const submittedAt = dateFormatter.format(new Date(applicant.createdAt));

	return (
		<details className={`${compact ? "mt-0" : "mt-3"} rounded-xl border border-[var(--line)] bg-[var(--admin-step)]`}>
			<summary className="cursor-pointer list-none px-3 py-2 text-xs font-semibold text-[var(--muted)] transition hover:text-[var(--text)]">Bewerbung ansehen</summary>
			<div className="grid gap-2 border-t border-[var(--line)] px-3 py-3 text-xs">
				<ApplicationDetailRow label="Anzeigename" value={applicant.displayName} />
				<ApplicationDetailRow
					label="Rollen"
					value={
						[
							applicant.mainRole ? `Main: ${applicant.mainRole}` : "",
							applicant.preferredRoles.length > 0 ? `Wünsche: ${applicant.preferredRoles.map((role, index) => `#${index + 1} ${role}`).join(", ")}` : "",
						]
							.filter(Boolean)
							.join("·") || "Keine Angaben"
					}
				/>
				<ApplicationDetailRow label="Termine" value={applicant.availableAllDates ? "Für beide Tage bestätigt" : "Nicht bestätigt"} />
				{applicant.hasCompetitiveExperience ? (
					<div>
						<div className="font-semibold text-[var(--muted)]">Competitive-Erfahrung</div>
						<p className="mt-1 max-h-28 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-[var(--line)] bg-[var(--admin-inset)] p-2 leading-5 text-[var(--muted)]">
							{applicant.competitiveExperience || "Keine Beschreibung hinterlegt."}
						</p>
					</div>
				) : null}
				<ApplicationDetailRow label="Eingegangen" value={`${submittedAt} Uhr`} />
				<ApplicationDetailRow
					label="Zustimmungen"
					value={applicant.acceptedRules && applicant.acceptedDataStorage ? "Regeln und Datenspeicherung bestätigt" : "Unvollständig"}
				/>
				<div>
					<div className="font-semibold text-[var(--muted)]">Notiz</div>
					<p className="mt-1 max-h-28 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[var(--line)] bg-[var(--admin-inset)] p-2 leading-5 text-[var(--muted)]">
						{applicant.notes || "Keine Notiz hinterlegt."}
					</p>
				</div>
			</div>
		</details>
	);
}

function ApplicationDetailRow({ label, value }: { label: string; value: string }) {
	return (
		<div className="grid gap-1 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
			<span className="font-semibold text-[var(--muted)]">{label}</span>
			<span className="min-w-0 break-words text-[var(--muted)]">{value}</span>
		</div>
	);
}

function GroupSummaryTile({ label, value, tone }: { label: string; value: number | string; tone: "ok" | "warn" | "danger" | "neutral" | "info" }) {
	const valueTone = {
		ok: "text-[var(--accent)]",
		warn: "text-[var(--amber)]",
		danger: "text-[var(--danger)]",
		neutral: "text-[var(--muted)]",
		info: "text-[var(--text)]",
	} as const;
	return (
		<div className="rounded-xl border border-[var(--line)] bg-[var(--admin-inset)] px-3 py-2">
			<div className={`text-lg font-medium tabular-nums ${value === 0 ? "text-[var(--muted)]" : valueTone[tone]}`}>{value}</div>
			<div className="mt-0.5 text-xs text-[var(--muted)]">{label}</div>
		</div>
	);
}

function rankScore(applicant: RosterApplicant) {
	return parseRank(applicant.manualRankOverride || applicant.currentRank);
}

function Picker({
	teamName,
	role,
	candidates,
	teamGroupCodes,
	onCancel,
	onPick,
}: {
	teamName: string;
	role: PlayerRole;
	candidates: RosterApplicant[];
	/** Wish-group codes of players already on this team. Their missing members are listed first. */
	teamGroupCodes: Set<string>;
	onCancel: () => void;
	onPick: (discordId: string) => void;
}) {
	// Order: wish group already on this team, then the wish rank for this role, then rank (highest first).
	const decorated = useMemo(
		() =>
			candidates
				.map((applicant) => ({
					applicant,
					groupMate: Boolean(applicant.preferenceGroupCode && teamGroupCodes.has(applicant.preferenceGroupCode)),
					priority: applicant.preferredRoles.findIndex((entry) => normalizeRoleName(entry) === role),
					score: rankScore(applicant),
				}))
				.sort((a, b) => {
					if (a.groupMate !== b.groupMate) return a.groupMate ? -1 : 1;
					const aPriority = a.priority < 0 ? Number.MAX_SAFE_INTEGER : a.priority;
					const bPriority = b.priority < 0 ? Number.MAX_SAFE_INTEGER : b.priority;
					if (aPriority !== bPriority) return aPriority - bPriority;
					if (a.score !== b.score) return b.score - a.score;
					return playerName(a.applicant).localeCompare(playerName(b.applicant), "de");
				}),
		[candidates, role, teamGroupCodes]
	);

	return (
		<div role="dialog" aria-modal="true" aria-labelledby="team-dialog-title" className="fixed inset-0 z-50 grid place-items-center px-5">
			<button type="button" aria-label="Schließen" onClick={onCancel} className="absolute inset-0 bg-black/60" />
			<div className="relative w-full max-w-md rounded-[16px] border border-[var(--line)] bg-[var(--admin-surface)] p-5">
				<div className="text-xs font-medium text-[var(--muted)]">Zuweisen · {role}</div>
				<h2 id="team-dialog-title" className="mt-1 text-lg font-semibold text-[var(--text)]">
					{teamName}
				</h2>
				<p className="mt-1 text-xs text-[var(--muted)]">Wunschgruppe im Team zuerst, dann Wunschrang für {role}, dann Rang</p>

				<div className="themed-scrollbar mt-4 max-h-[60vh] overflow-y-auto pr-1">
					{decorated.length === 0 ? (
						<div className="rounded-xl border border-[var(--line)] bg-[var(--admin-inset)] p-4 text-sm text-[var(--muted)]">Keine verfügbaren Spieler mehr</div>
					) : (
						<div className="grid gap-1.5">
							{decorated.map(({ applicant, priority, groupMate }) => {
								const rank = applicant.manualRankOverride || applicant.currentRank;
								return (
									<button
										key={applicant.discordId}
										type="button"
										onClick={() => onPick(applicant.discordId)}
										className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors hover:border-[var(--line-strong)] focus-visible:border-[var(--accent)] ${
											groupMate ? "border-[var(--line-strong)] bg-[var(--admin-step)]" : "border-[var(--line)] bg-[var(--admin-inset)]"
										}`}
									>
										<span className="min-w-0">
											<span className="block truncate text-sm font-medium text-[var(--text)]">{playerName(applicant)}</span>
											<span className="block truncate text-xs text-[var(--muted)]">
												{applicant.riotId}
												{rank ? ` · ${rank}` : ""}
												{applicant.preferenceGroupCode ? <span className="font-mono"> · {applicant.preferenceGroupCode}</span> : null}
											</span>
										</span>
										<span className="grid justify-items-end gap-0.5 text-xs">
											{groupMate ? <span className="font-medium text-[var(--accent)]">Wunschgruppe</span> : null}
											<span className={priority >= 0 ? "font-medium text-[var(--text)]" : "text-[var(--muted)]"}>
												{priority >= 0 ? `Wunsch #${priority + 1}` : "Kein Wunsch"}
											</span>
										</span>
									</button>
								);
							})}
						</div>
					)}
				</div>

				<div className="mt-4 flex justify-end">
					<button
						type="button"
						onClick={onCancel}
						className="rounded-xl border border-[var(--line)] bg-[var(--admin-step)] px-4 py-2 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--line-strong)]"
					>
						Abbrechen
					</button>
				</div>
			</div>
		</div>
	);
}

function PreferenceGroupBadge({ code }: { code: string }) {
	return (
		<span title="Unverbindliche Wunschgruppe" className="inline-flex items-center rounded-md border border-[var(--line)] px-1.5 py-px font-mono text-xs text-[var(--muted)]">
			{code}
		</span>
	);
}
