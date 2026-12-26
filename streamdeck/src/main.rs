//! Stream Deck plugin for the Lauchgruen Win Challenge.
//!
//! One thread talks to the Stream Deck app, one to the website. Both sleep while nothing happens, and the website is
//! only asked while at least one key is visible. A button press is never repeated on its own, because it could count twice.
#![windows_subsystem = "windows"]

mod api;
mod draw;

use api::{Failure, Job, Reply, State};
use serde_json::{Value, json};
use std::collections::{HashMap, HashSet};
use std::io::ErrorKind;
use std::net::TcpStream;
use std::sync::mpsc::{Receiver, Sender, channel};
use std::time::{Duration, Instant};
use tungstenite::{Error, Message, WebSocket};

const POLL: Duration = Duration::from_secs(5);
const POLL_AFTER_ERROR: Duration = Duration::from_secs(20);
const HOLD: Duration = Duration::from_millis(700);
const NOTICE: Duration = Duration::from_millis(2500);

struct Key {
    action: String,
    /// Empty: the game the team plays right now.
    game: String,
    pressed: Option<Instant>,
    busy: bool,
    notice: Option<(&'static str, Instant)>,
    image: String,
}

struct Plugin {
    socket: WebSocket<TcpStream>,
    jobs: Sender<Job>,
    replies: Receiver<Reply>,
    keys: HashMap<String, Key>,
    /// Keys whose settings page is open: context and action id.
    inspectors: HashMap<String, String>,
    api_key: String,
    state: Result<State, Failure>,
    polling: bool,
    next_poll: Instant,
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let arg = |name: &str| args.iter().position(|entry| entry == name).and_then(|at| args.get(at + 1)).cloned();
    let (Some(port), Some(uuid), Some(event)) = (arg("-port"), arg("-pluginUUID"), arg("-registerEvent")) else {
        return;
    };
    let Ok(stream) = TcpStream::connect(format!("127.0.0.1:{port}")) else { return };
    let Ok((socket, _)) = tungstenite::client(format!("ws://127.0.0.1:{port}"), stream) else { return };
    let (jobs, inbox) = channel();
    let (outbox, replies) = channel();
    std::thread::spawn(move || api::run(inbox, outbox));

    let mut plugin = Plugin {
        socket,
        jobs,
        replies,
        keys: HashMap::new(),
        inspectors: HashMap::new(),
        api_key: String::new(),
        state: Err(Failure::NoKey),
        polling: false,
        next_poll: Instant::now(),
    };
    if plugin.send(json!({ "event": event, "uuid": uuid })) && plugin.send(json!({ "event": "getGlobalSettings", "context": uuid })) {
        plugin.run();
    }
}

impl Plugin {
    fn send(&mut self, message: Value) -> bool {
        self.socket.send(Message::text(message.to_string())).is_ok()
    }

    /// Runs until the Stream Deck app closes the connection.
    fn run(&mut self) {
        loop {
            if self.socket.get_ref().set_read_timeout(self.wait()).is_err() {
                return;
            }
            match self.socket.read() {
                Ok(Message::Text(text)) => {
                    if let Ok(event) = serde_json::from_str::<Value>(&text) {
                        self.on_event(&event);
                    }
                }
                Ok(Message::Close(_)) => return,
                Ok(_) => {}
                Err(Error::Io(error)) if matches!(error.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) => {}
                Err(_) => return,
            }
            while let Ok(reply) = self.replies.try_recv() {
                self.on_reply(reply);
            }
            self.on_time();
            self.redraw();
        }
    }

    /// How long to sleep for the next event. No visible key: until something happens.
    fn wait(&self) -> Option<Duration> {
        if self.polling || self.keys.values().any(|key| key.busy || key.pressed.is_some()) {
            return Some(Duration::from_millis(40));
        }
        if self.keys.is_empty() {
            return None;
        }
        let notice = self.keys.values().any(|key| key.notice.is_some());
        Some(Duration::from_millis(if notice { 250 } else { 1000 }))
    }

    fn on_event(&mut self, event: &Value) {
        let text = |path: &str| event.pointer(path).and_then(Value::as_str).unwrap_or_default().to_string();
        let context = text("/context");
        match text("/event").as_str() {
            "willAppear" => {
                let action = text("/action").rsplit('.').next().unwrap_or_default().to_string();
                let key = Key { action, game: text("/payload/settings/game"), pressed: None, busy: false, notice: None, image: String::new() };
                if self.keys.insert(context, key).is_none() && self.keys.len() == 1 {
                    self.next_poll = Instant::now();
                }
            }
            "willDisappear" => {
                self.keys.remove(&context);
            }
            "didReceiveSettings" => {
                if let Some(key) = self.keys.get_mut(&context) {
                    key.game = text("/payload/settings/game");
                }
            }
            "didReceiveGlobalSettings" => {
                let api_key = text("/payload/settings/key").trim().to_string();
                if api_key != self.api_key {
                    self.state = Err(if api_key.is_empty() { Failure::NoKey } else { Failure::Loading });
                    self.api_key = api_key;
                    self.next_poll = Instant::now();
                    self.update_inspectors();
                }
            }
            "keyDown" => {
                if let Some(key) = self.keys.get_mut(&context) {
                    key.pressed = Some(Instant::now());
                }
                if self.keys.get(&context).is_some_and(|key| key.action != "reset") {
                    self.press(&context);
                }
            }
            "keyUp" => {
                if let Some(key) = self.keys.get_mut(&context) {
                    // A short tap must not throw away an attempt.
                    if key.pressed.take().is_some() && key.action == "reset" && !key.busy {
                        key.notice = Some(("Taste halten", Instant::now()));
                    }
                }
            }
            "propertyInspectorDidAppear" => {
                self.inspectors.insert(context, text("/action"));
                self.update_inspectors();
            }
            "propertyInspectorDidDisappear" => {
                self.inspectors.remove(&context);
            }
            "sendToPlugin" => self.update_inspectors(),
            _ => {}
        }
    }

    fn press(&mut self, context: &str) {
        let Some(key) = self.keys.get_mut(context) else { return };
        if key.busy {
            return;
        }
        if self.api_key.is_empty() {
            key.notice = Some(("Schlüssel fehlt", Instant::now()));
            return;
        }
        key.busy = true;
        key.notice = None;
        // Nothing to count yet: the win key chooses the next open game first, so nobody needs a second key for that.
        let choose = key.action == "plus" && key.game.is_empty() && self.state.as_ref().is_ok_and(|state| state.needs_game());
        let action = if choose { "pick".to_string() } else { key.action.clone() };
        let job = Job::Press { key: self.api_key.clone(), context: context.to_string(), action, game: key.game.clone() };
        let _ = self.jobs.send(job);
    }

    fn on_reply(&mut self, mut reply: Reply) {
        let tested = reply.result.as_mut().is_ok_and(|state| std::mem::take(&mut state.test));
        if reply.context.is_none() {
            self.polling = false;
        }
        if let Some(key) = reply.context.as_ref().and_then(|context| self.keys.get_mut(context)) {
            key.busy = false;
            if let Err(failure) = &reply.result {
                key.notice = Some((failure.text(), Instant::now()));
            } else if tested {
                key.notice = Some((api::TEST_OK, Instant::now()));
            }
        }
        // The key was replaced while the request was running: its answer belongs to another player.
        if reply.key != self.api_key {
            self.next_poll = Instant::now();
            return;
        }
        let failed = reply.result.is_err();
        match reply.result {
            // The website refused this press, but the last known state is still right.
            Err(Failure::Refused(_)) if reply.context.is_some() => {}
            // No answer to a press: it may have counted, so look instead of pressing again.
            Err(_) if reply.context.is_some() => self.next_poll = Instant::now(),
            result => {
                let changed = self.state != result;
                self.state = result;
                self.next_poll = Instant::now() + if failed { POLL_AFTER_ERROR } else { POLL };
                if changed {
                    self.update_inspectors();
                }
            }
        }
    }

    fn on_time(&mut self) {
        let now = Instant::now();
        let held: Vec<String> = self
            .keys
            .iter()
            .filter(|(_, key)| key.action == "reset" && !key.busy && key.pressed.is_some_and(|since| now - since >= HOLD))
            .map(|(context, _)| context.clone())
            .collect();
        for context in held {
            if let Some(key) = self.keys.get_mut(&context) {
                key.pressed = None;
            }
            self.press(&context);
        }
        for key in self.keys.values_mut() {
            if key.notice.is_some_and(|(_, since)| now - since >= NOTICE) {
                key.notice = None;
            }
        }
        if !self.polling && !self.keys.is_empty() && !self.api_key.is_empty() && now >= self.next_poll {
            self.polling = true;
            let _ = self.jobs.send(Job::Poll { key: self.api_key.clone() });
        }
    }

    /// Sends a new picture only where something changed.
    fn redraw(&mut self) {
        let mut messages = Vec::new();
        for (context, key) in &mut self.keys {
            let image = draw::key(&key.action, &key.game, &self.state, key.notice.map(|(text, _)| text), key.busy);
            if image != key.image {
                messages.push(json!({ "event": "setImage", "context": context, "payload": { "image": image, "target": 0 } }));
                key.image = image;
            }
        }
        for message in messages {
            self.send(message);
        }
    }

    /// The settings page cannot ask the website itself, so it gets the game list from here.
    fn update_inspectors(&mut self) {
        let payload = match &self.state {
            Ok(state) => json!({ "team": state.team, "games": state.games.iter().map(|game| json!({ "id": game.id, "title": game.title })).collect::<Vec<_>>() }),
            Err(failure) => json!({ "error": failure.text(), "games": [] }),
        };
        let open: HashSet<(String, String)> = self.inspectors.iter().map(|(context, action)| (context.clone(), action.clone())).collect();
        for (context, action) in open {
            self.send(json!({ "event": "sendToPropertyInspector", "context": context, "action": action, "payload": payload }));
        }
    }
}
