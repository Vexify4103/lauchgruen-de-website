//! Requests to the website, one after the other, so presses arrive in the order they were made.

use serde_json::{Value, json};
use std::sync::mpsc::{Receiver, Sender};
use std::time::Duration;
use ureq::Agent;
use ureq::tls::{RootCerts, TlsConfig, TlsProvider};

const SITE: &str = "https://lauchgruen.de";

pub enum Job {
    Poll { key: String },
    Press { key: String, context: String, action: String, game: String },
}

pub struct Reply {
    /// The key that was pressed; None for a poll.
    pub context: Option<String>,
    pub key: String,
    pub result: Result<State, Failure>,
}

/// Shown on the key after a successful key test.
pub const TEST_OK: &str = "Test klappt";

#[derive(PartialEq, Clone, Debug)]
pub enum Failure {
    NoKey,
    Loading,
    BadKey,
    Offline,
    /// The website said no, with its error code.
    Refused(String),
}

impl Failure {
    /// Short enough for two lines on a key.
    pub fn text(&self) -> &'static str {
        match self {
            Failure::NoKey => "Schlüssel fehlt",
            Failure::Loading => "Lade …",
            Failure::BadKey => "Schlüssel ungültig",
            Failure::Offline => "Keine Antwort",
            Failure::Refused(code) => match code.as_str() {
                "not-live" => "Nicht live",
                "too-early" => "Noch nicht gestartet",
                "already-started" => "Läuft schon",
                "not-running" => "Timer läuft nicht",
                "needs-partner" => "Partner fehlt",
                "not-in-team" => "Kein Team",
                "no-challenge" | "ended" => "Challenge beendet",
                "no-game" => "Spiel wählen",
                "unknown-game" => "Spiel fehlt",
                "already-done" => "Schon geschafft",
                "finished" => "Schon fertig",
                "wrong-type" => "Kein Zähler",
                "busy" => "Nochmal drücken",
                _ => "Geht nicht",
            },
        }
    }
}

#[derive(PartialEq, Clone, Debug)]
pub struct Game {
    pub id: String,
    pub title: String,
    pub counter: bool,
    pub count: u64,
    pub target: u64,
    pub done: bool,
}

#[derive(PartialEq, Clone, Debug)]
pub struct State {
    pub team: String,
    pub status: String,
    pub current: String,
    pub games: Vec<Game>,
    /// This press was caught by the key test on the website and did not count.
    pub test: bool,
}

impl State {
    pub fn parse(value: &Value) -> Option<State> {
        let text = |value: &Value, name: &str| value[name].as_str().unwrap_or_default().to_string();
        let games = value["games"].as_array()?;
        Some(State {
            test: value["test"].as_bool().unwrap_or(false),
            team: text(value, "team"),
            status: text(value, "status"),
            current: text(value, "currentGameId"),
            games: games
                .iter()
                .map(|game| Game {
                    id: text(game, "id"),
                    title: text(game, "title"),
                    counter: game["counter"].as_bool().unwrap_or(false),
                    count: game["count"].as_u64().unwrap_or(0),
                    target: game["target"].as_u64().unwrap_or(1),
                    done: game["done"].as_bool().unwrap_or(false),
                })
                .collect(),
        })
    }

    /// The team plays, but has not said which game.
    pub fn needs_game(&self) -> bool {
        self.current.is_empty() && self.games.iter().any(|game| !game.done)
    }

    /// The chosen game, or the current one when none is chosen.
    pub fn game(&self, id: &str) -> Option<&Game> {
        let id = if id.is_empty() { &self.current } else { id };
        self.games.iter().find(|game| game.id == id)
    }
}

/// Exactly `http://127.0.0.1:<port>`, so nothing behind the port can name another host.
fn is_local(url: &str) -> bool {
    url.strip_prefix("http://127.0.0.1:").is_some_and(|port| !port.is_empty() && port.bytes().all(|byte| byte.is_ascii_digit()))
}

/// The key must only ever go to the website. Tests may point the plugin at this computer.
fn site() -> String {
    std::env::var("LAUCHGRUEN_DECK_TEST_URL").ok().filter(|url| is_local(url)).unwrap_or_else(|| SITE.to_string())
}

pub fn run(jobs: Receiver<Job>, replies: Sender<Reply>) {
    let agent: Agent = Agent::config_builder()
        .http_status_as_error(false)
        .max_redirects(0)
        .timeout_global(Some(Duration::from_secs(8)))
        .user_agent(concat!("lauchgruen-deck/", env!("CARGO_PKG_VERSION")))
        .tls_config(TlsConfig::builder().provider(TlsProvider::NativeTls).root_certs(RootCerts::PlatformVerifier).build())
        .build()
        .into();
    let url = format!("{}/api/winchallenge/deck", site());
    for job in jobs {
        let reply = match job {
            Job::Poll { key } => {
                let sent = agent.get(&url).header("Authorization", format!("Bearer {key}")).call();
                Reply { context: None, key, result: read(sent) }
            }
            Job::Press { key, context, action, game } => {
                let mut body = json!({ "action": action });
                if !game.is_empty() {
                    body["gameId"] = game.into();
                }
                let sent = agent.post(&url).header("Authorization", format!("Bearer {key}")).content_type("application/json").send(body.to_string());
                Reply { context: Some(context), key, result: read(sent) }
            }
        };
        if replies.send(reply).is_err() {
            return;
        }
    }
}

fn read(sent: Result<ureq::http::Response<ureq::Body>, ureq::Error>) -> Result<State, Failure> {
    let mut response = sent.map_err(|_| Failure::Offline)?;
    let status = response.status().as_u16();
    let text = response.body_mut().with_config().limit(200_000).read_to_string().map_err(|_| Failure::Offline)?;
    let value: Value = serde_json::from_str(&text).map_err(|_| Failure::Offline)?;
    match status {
        200 => State::parse(&value).ok_or(Failure::Offline),
        401 => Err(Failure::BadKey),
        400..=499 => Err(Failure::Refused(value["error"]["code"].as_str().unwrap_or_default().to_string())),
        _ => Err(Failure::Offline),
    }
}

#[cfg(test)]
mod tests {
    use super::is_local;

    #[test]
    fn test_address_stays_on_this_computer() {
        assert!(is_local("http://127.0.0.1:3102"));
        assert!(!is_local("http://127.0.0.1:1@evil.example"));
        assert!(!is_local("http://127.0.0.1:"));
        assert!(!is_local("https://evil.example"));
    }
}
