import type { Metadata } from "next";
import { listTournamentArchives, type TournamentArchive } from "@/lib/tournament-next";
import { getTournamentSettings } from "@/lib/tournament-settings";
import { formatTournamentDay, tournamentModeLabel } from "@/lib/tournament-presentation";
import { PageIntro, EmptyState } from "@/components/site/PageIntro";
import { TournamentLink as Link } from "../TournamentLink";

export const metadata: Metadata = {
	title: "Turniere & Hall of Fame",
	description: "Alle Lauchgruen Community-Turniere: das aktuelle Turnier, vergangene Sieger, Teams und Brackets.",
};

export default async function TournamentListPage() {
	const [settings, archives] = await Promise.all([getTournamentSettings(), listTournamentArchives()]);
	const active = settings.activeTournament;
	const activeArchived = archives.some((archive) => archive.id === active.id);
	const start = formatTournamentDay(settings.structure.startAt);

	return (
		<div className="inner-page">
			<section className="page-section page-hero compact-bottom">
				<PageIntro kicker="Community-Turniere" title="Finde dein nächstes Bracket." compact={false}>
					Jedes Lauchgruen-Turnier lebt hier, von der Anmeldung bis zum Grand Final. Abgeschlossene Turniere bleiben mit Teams, Stage und Bracket im Archiv.
				</PageIntro>
			</section>
			<section className="page-section compact-top">
				{activeArchived ? null : (
					<>
						<h2 className="filter-label">Aktuell</h2>
						<div className="tournament-list">
							<Link className="tournament-card" href="/tournament">
								<div className="tournament-card-copy">
									<span>{tournamentModeLabel(active.mode).label}</span>
									<h3>{active.name}</h3>
									<p>{active.season}</p>
								</div>
								<div className="tournament-card-meta">
									<strong>{start ?? "Termin folgt"}</strong>
									<b>Turnier ansehen</b>
								</div>
							</Link>
						</div>
					</>
				)}

				<h2 className={`filter-label ${activeArchived ? "" : "past"}`}>Hall of Fame</h2>
				{archives.length === 0 ? (
					<EmptyState title="Noch keine abgeschlossenen Turniere.">Der erste Eintrag wartet auf den Champion von {active.name}.</EmptyState>
				) : (
					<div className="tournament-list">
						{archives.map((archive) => (
							<ArchiveCard key={archive.id} archive={archive} />
						))}
					</div>
				)}
			</section>
		</div>
	);
}

function ArchiveCard({ archive }: { archive: TournamentArchive }) {
	const body = (
		<>
			<div className="tournament-card-copy">
				<span>Champion von {archive.title}</span>
				<h3>{archive.championTeam}</h3>
				<p>
					{archive.championRoster.join(", ")}
					{archive.finalistTeam ? `. Finale gegen ${archive.finalistTeam}.` : ""}
				</p>
				{archive.note ? <p className="mt-2 text-sm">{archive.note}</p> : null}
			</div>
			<div className="tournament-card-meta">
				<strong>{archive.dateLabel}</strong>
				<small>{archive.format}</small>
				<b>{archive.snapshot ? "Archiv ansehen" : null}</b>
			</div>
		</>
	);
	return archive.snapshot ? (
		<Link className="tournament-card" href={`/tournament/archive/${archive.id}`}>
			{body}
		</Link>
	) : (
		<article className="tournament-card">{body}</article>
	);
}
