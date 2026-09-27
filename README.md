# KitsunePetApp

KitsunePetApp is an early-stage Windows desktop habit reminder with a pixel-art kitsune companion that displays habit-related animations and messages.

## Features

- Separate desktop-pet and management windows, with tray controls.
- Repeating interval and scheduled habits, with configurable reminder types and custom messages.
- Reminder animations, personality-based messages, and a configurable synthesized sound.
- Do Not Disturb, always-on-top, and saved pet positioning.
- First-run name and greeting, plus Spanish and English interface text.
- Preferences and habits persist locally in the Tauri WebView's browser storage.

## Screenshots

Screenshots can be added here after the interface is ready to share.

## Tech stack

Tauri 2, Rust, React, TypeScript, and Vite.

## Requirements

Install Node.js with npm, Rust, and the Windows build prerequisites required by Tauri 2. See the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for current platform instructions.

## Development

From the repository directory:

```powershell
npm ci
npm run tauri:dev
```

`npm run dev` starts only the Vite frontend; use `npm run tauri:dev` to run the desktop app against the current source tree.

## Checks and build

```powershell
npm run typecheck
npm test
npm run build
```

`npm run build` builds the frontend. The Tauri CLI build is available as `npm run tauri -- build`; native bundling is currently disabled in `src-tauri/tauri.conf.json`.

## Project structure

- `src/` — React UI, habit/reminder logic, and pet behavior.
- `src-tauri/` — Rust application entry point, Tauri configuration, capabilities, and platform icons.
- `assets/` — pet sprites, UI images, and source/generated art.
- `scripts/`, `tools/`, and `tests/` — asset utilities and habit tests.

## Data and privacy

The app stores habits, the chosen name, language, personality, notification preferences, and pet position in the Tauri WebView's local storage. The app's runtime frontend and Rust code do not make external network requests. The optional `npm run assets:pet -- master` utility can call the OpenAI Images API when the reference image is absent; it requires `OPENAI_API_KEY` in the process environment and sends an image-generation prompt. Do not place a real key in frontend code or commit it.

## Security

The frontend has no exposed custom Rust commands. Tauri window/event permissions and the content security policy should be reviewed again before distributing a public build. Report security issues privately to the project maintainer rather than including credentials in an issue.

## License and asset provenance

No software license is currently provided. Licensing and provenance for the pet artwork, UI images, and application icons have not been established here; review those assets before redistribution. Do not assume source-code licensing determines artwork rights.

## Status

This is an actively developed prototype and is not presented as production-ready.
