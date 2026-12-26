# Stream Deck plugin for the Win Challenge

Windows only, written in Rust. Players download it from `/winchallenge/control` and paste a personal key once.

- `src/main.rs`: connection to the Stream Deck app, `src/api.rs`: website, `src/draw.rs`: key pictures.
- The key lives in the plugin's global settings and is only sent to `https://lauchgruen.de`. The website stores its hash.
- A press is never repeated automatically, because it could count twice. After an unclear answer the plugin reads the state again.
- The website is asked every 5 seconds while a key is visible, otherwise not at all.

Release: raise the version in `Cargo.toml` and `manifest.json`, then run `./build.sh` in Git Bash. It writes the package to `public/winchallenge/`.

The exe is not signed. Some virus scanners remove unknown unsigned programs; do not strip it or drop the product information in `build.rs`, that made it worse.
