//! Key pictures as small SVG files.

use crate::api::{Failure, Game, State, TEST_OK};

const DARK: &str = "#0c1a12";
const LIME: &str = "#b7ee58";
const WHITE: &str = "#f2f7f0";
const MUTED: &str = "#9db3a3";
const AMBER: &str = "#f2c14e";

/// `notice` replaces the normal content for a moment, e.g. "Nicht live".
pub fn key(action: &str, game: &str, state: &Result<State, Failure>, notice: Option<&str>, busy: bool) -> String {
    let state = match (notice, state) {
        (Some(text), _) => return svg(DARK, &centered(text, if text == TEST_OK { LIME } else { AMBER })),
        (None, Err(failure)) => return svg(DARK, &centered(failure.text(), MUTED)),
        (None, Ok(state)) => state,
    };
    if action == "timer" {
        let (word, hint) = match state.status.as_str() {
            "running" => ("Läuft", "Pause"),
            "paused" => ("Pause", "Weiter"),
            "finished" => ("Fertig", ""),
            "gave-up" => ("Aus", ""),
            _ => ("Start", ""),
        };
        let color = if state.status == "running" { LIME } else { WHITE };
        return svg(DARK, &(line(word, 78, 40, color, busy) + &line(hint, 118, 22, MUTED, busy)));
    }
    let Some(entry) = state.game(game) else {
        if !state.needs_game() {
            return svg(DARK, &centered("Alles geschafft", MUTED));
        }
        return match action {
            "plus" | "current" => svg(DARK, &(line("Kein Spiel", 64, 24, WHITE, busy) + &line("wählen ›", 104, 24, LIME, busy))),
            "minus" => svg(DARK, &line("Zurück", 82, 32, WHITE, busy)),
            _ => svg(DARK, &centered("Kein Spiel", MUTED)),
        };
    };
    if action == "current" {
        return current(entry, game.is_empty(), state.current == entry.id, busy);
    }
    let title = wrap(&entry.title, 12, 2);
    let (background, main, side) = if entry.done && action == "plus" { (LIME, DARK, DARK) } else { (DARK, WHITE, MUTED) };
    let mut body = String::new();
    for (index, text) in title.iter().enumerate() {
        body += &line(text, 28 + index as u32 * 22, 20, side, busy);
    }
    body += &match action {
        "plus" if entry.done => line("Fertig", 104, 34, main, busy),
        "plus" if entry.counter => line(&format!("{}/{}", entry.count, entry.target), 112, 46, LIME, busy),
        "plus" => line("Offen", 104, 34, main, busy),
        "minus" => line(if entry.counter { "−1" } else { "Zurück" }, 108, if entry.counter { 46 } else { 32 }, main, busy),
        _ => line("Reset", 98, 34, main, busy) + &line("halten", 126, 20, MUTED, busy),
    };
    svg(background, &body)
}

/// Game key. `switches`: goes to the next open game, otherwise it always chooses its own game.
fn current(entry: &Game, switches: bool, active: bool, busy: bool) -> String {
    let marked = active && !switches;
    let (background, main, side) = if marked { (LIME, DARK, DARK) } else { (DARK, WHITE, LIME) };
    let title = wrap(&entry.title, 11, 2);
    let mut body = if active { line("Wir spielen", 28, 18, if marked { DARK } else { MUTED }, busy) } else { String::new() };
    let top = if title.len() == 1 { 78 } else { 66 };
    for (index, text) in title.iter().enumerate() {
        body += &line(text, top + index as u32 * 26, 24, main, busy);
    }
    let hint = match (switches, active, entry.done) {
        (true, ..) => "wechseln ›",
        (_, true, _) => "",
        (.., true) => "Fertig",
        _ => "auswählen",
    };
    body += &line(hint, 128, 20, side, busy);
    svg(background, &body)
}

fn centered(text: &str, color: &str) -> String {
    let lines = wrap(text, 11, 3);
    let top = 80 - (lines.len() as u32 - 1) * 14;
    lines.iter().enumerate().map(|(index, text)| line(text, top + index as u32 * 28, 24, color, false)).collect()
}

/// One centered line. Long words get smaller instead of running over the edge.
fn line(text: &str, y: u32, size: u32, color: &str, faded: bool) -> String {
    let fitting = 200 / text.chars().count().max(1) as u32;
    let size = size.min(fitting.max(12));
    let opacity = if faded { 0.45 } else { 1.0 };
    let text = text.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;");
    format!("<text x=\"72\" y=\"{y}\" font-family=\"Segoe UI, Arial\" font-weight=\"600\" font-size=\"{size}\" fill=\"{color}\" fill-opacity=\"{opacity}\" text-anchor=\"middle\">{text}</text>")
}

fn wrap(text: &str, width: usize, max: usize) -> Vec<String> {
    let mut lines: Vec<String> = Vec::new();
    for word in text.split_whitespace() {
        match lines.last_mut() {
            Some(last) if last.chars().count() + 1 + word.chars().count() <= width => {
                last.push(' ');
                last.push_str(word);
            }
            _ => lines.push(word.to_string()),
        }
    }
    if lines.len() > max {
        lines.truncate(max);
        lines[max - 1].push('…');
    }
    if lines.is_empty() { vec![String::new()] } else { lines }
}

fn svg(background: &str, body: &str) -> String {
    let source = format!("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"144\" height=\"144\" viewBox=\"0 0 144 144\"><rect width=\"144\" height=\"144\" fill=\"{background}\"/>{body}</svg>");
    format!("data:image/svg+xml;base64,{}", base64(source.as_bytes()))
}

fn base64(bytes: &[u8]) -> String {
    const SET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let value = (u32::from(chunk[0]) << 16) | (u32::from(*chunk.get(1).unwrap_or(&0)) << 8) | u32::from(*chunk.get(2).unwrap_or(&0));
        for index in 0..4 {
            let used = index <= chunk.len();
            out.push(if used { SET[(value >> (18 - 6 * index)) as usize & 63] as char } else { '=' });
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_base64() {
        assert_eq!(base64(b"M"), "TQ==");
        assert_eq!(base64(b"Ma"), "TWE=");
        assert_eq!(base64("Läuft".as_bytes()), "TMOkdWZ0");
    }

    #[test]
    fn wraps_long_titles() {
        assert_eq!(wrap("League of Legends Duo Queue", 12, 2), ["League of", "Legends Duo…"]);
        assert_eq!(wrap("", 12, 2), [""]);
    }
}
