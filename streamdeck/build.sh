#!/bin/sh
# Builds the plugin and puts the package where the website serves it. Run from Git Bash on Windows.
# Raise the version in Cargo.toml and manifest.json first, otherwise Stream Deck does not offer the update.
set -e
cd "$(dirname "$0")"
plugin=de.lauchgruen.winchallenge
cargo test
# Keep the folder names of the building computer out of the public file. 0x1f separates the flags.
separator=$(printf '\037')
home=$(cygpath -w "$HOME")
export CARGO_ENCODED_RUSTFLAGS="--remap-path-prefix=$home=home${separator}--remap-path-prefix=$(cygpath -w "$PWD")=plugin${separator}-Clink-arg=/PDBALTPATH:%_PDB%"
cargo build --release
if grep -aqiF "$(basename "$HOME")" target/release/lauchgruen-deck.exe; then
	echo "The exe still contains the user name." >&2
	exit 1
fi
cp target/release/lauchgruen-deck.exe "$plugin.sdPlugin/"
npx --yes @elgato/cli@1.10.8 pack "$plugin.sdPlugin" --output dist --force
cp "dist/$plugin.streamDeckPlugin" ../public/winchallenge/lauchgruen-win-challenge.streamDeckPlugin
