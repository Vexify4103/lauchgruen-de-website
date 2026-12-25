"use client";

import { useEffect, useState, type ReactNode } from "react";
import { goalProgress } from "@/lib/community-overlay-goal";
import type { OverlayDisplayMode } from "@/lib/community-overlay-config";
import { Emblem, Games, Icon, LpChange, Name, OverlayStyles, RankText, Score, overlayStyle, rankTier, scoreLabel, type PartProps as Props } from "./parts";

/** Wappen, Wappen kompakt, Session-Karte and Leiste: one set of parts in four arrangements. */
export function CrestOverlay({ data, config, still = false }: Props & { still?: boolean }) {
	const tier = rankTier(data);
	const className = { crest: "crest-card", "crest-compact": "crest-stack", score: "crest-session", strip: "crest-strip" }[config.style as "crest"];
	const modes = <Modes data={data} config={config} still={still} />;

	return (
		<>
			<OverlayStyles />
			<div className={`cro ${className}`} data-flip={config.flip} data-plain={!config.showBackground || config.backgroundOpacity < 40} style={overlayStyle(data, config)}>
				{config.style === "crest" ? (
					<>
						<Emblem data={data} tier={tier} animate={config.animateCrest && !still} />
						<div className="cro-main">
							<div className="cro-bar cro-panel">
								<div className="cro-id">
									<Name data={data} config={config} />
									{modes}
								</div>
								{config.showScore ? (
									<div className="cro-score">
										<Score data={data} />
										<ScoreNote data={data} config={config} />
									</div>
								) : null}
							</div>
							{config.showHistory ? <Games data={data} config={config} perRow={8} size={34} /> : null}
						</div>
					</>
				) : config.style === "crest-compact" ? (
					<>
						<Emblem data={data} tier={tier} animate={config.animateCrest && !still} />
						<div className="cro-panel">
							<Name data={data} config={config} />
							{modes}
							{config.showScore ? (
								<div className="cro-score">
									<Score data={data} />
									<ScoreNote data={data} config={config} />
								</div>
							) : null}
							{config.showHistory ? <Games data={data} config={config} perRow={5} size={34} /> : null}
						</div>
					</>
				) : config.style === "score" ? (
					<div className="cro-panel">
						<div className="cro-top">
							<Score data={data} />
							<LpChange data={data} config={config} />
						</div>
						<div className="cro-label cro-soft">{scoreLabel(data, config)}</div>
						<div className="cro-foot">
							<Name data={data} config={config} />
							{modes}
							{config.showHistory ? <Games data={data} config={config} perRow={5} size={34} /> : null}
						</div>
					</div>
				) : (
					<div className="cro-panel">
						<Icon data={data} size={38} ring />
						<Name data={data} config={config} />
						{modes}
						{config.showScore ? (
							<div className="cro-score">
								<Score data={data} />
								<LpChange data={data} config={config} />
							</div>
						) : null}
						{config.showHistory ? <Games data={data} config={config} perRow={5} size={32} maxRows={1} /> : null}
					</div>
				)}
			</div>
		</>
	);
}

function Modes({ data, config, still }: Props & { still: boolean }) {
	const [step, setStep] = useState(0);
	const modes = data.rank ? config.displayModes : (["rank"] as OverlayDisplayMode[]);
	const rotates = !still && modes.length > 1;

	useEffect(() => {
		if (!rotates) return;
		const interval = window.setInterval(() => setStep((current) => current + 1), config.rotationSeconds * 1000);
		return () => window.clearInterval(interval);
	}, [config.rotationSeconds, rotates]);

	const active = rotates ? step % modes.length : 0;
	return (
		<div className="cro-modes">
			{modes.map((mode, index) => (
				<div key={mode} data-on={index === active} aria-hidden={index !== active}>
					<ModeLine mode={mode} data={data} config={config} />
				</div>
			))}
		</div>
	);
}

function ModeLine({ mode, data, config }: Props & { mode: OverlayDisplayMode }): ReactNode {
	const { rank } = data;
	if (!rank) return <RankText rank={null} />;
	if (mode === "winrate")
		return (
			<>
				<span className="cro-num">{rank.winRate} %</span>
				<span className="cro-goal-label cro-soft">
					{rank.wins}W {rank.losses}L
				</span>
			</>
		);
	if (mode === "goal") {
		const goal = goalProgress(rank, config, data.apexGoals);
		return (
			<>
				<span className="cro-goal">
					<i style={{ width: `${goal.percent}%` }} />
				</span>
				<span className="cro-goal-label">{goal.targetLabel.replace(" · 0 LP", "")}</span>
			</>
		);
	}
	return <RankText rank={rank} />;
}

/** One small line under the score: the LP change when it is known, otherwise what the score counts. */
function ScoreNote({ data, config }: Props) {
	return config.showLp && data.lpDeltaAvailable ? <LpChange data={data} config={config} /> : <span className="cro-label cro-soft">{scoreLabel(data, config)}</span>;
}
