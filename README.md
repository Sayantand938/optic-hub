# Optic Hub

An offline desktop app for running an optical shop: customers and their prescriptions, orders and invoices,
an order book, appointments, consultants, staff and a lens catalogue.

Built with **Tauri 2** (Rust) + **React 19** + **TypeScript**, with records kept in a local **SQLite** database.
No server, no login and no internet needed. It is a desktop app, not a PWA: there is no service worker or web manifest.

## Getting started

Requires Node 20.19+ (or 22.12+) and Rust (stable). On Linux, also the
[Tauri system packages](https://v2.tauri.app/start/prerequisites/#linux) (`libwebkit2gtk-4.1-dev` and others).

    npm install
    npm run app:dev      # the desktop app, with hot reload
    npm run app:build    # installers in src-tauri/target/release/bundle/

    npm run dev          # the same screens in a browser at http://localhost:1420 (records in localStorage)
    npm test             # unit tests of the business rules
    npm run check        # layer boundaries + type check

## Where the records live

| Running as      | Storage                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------- |
| Desktop app     | `optic-hub.db` (SQLite, WAL mode) in the app data folder, e.g. `~/.local/share/com.optichub.app/` on Linux, `%APPDATA%\com.optichub.app\` on Windows, `~/Library/Application Support/com.optichub.app/` on macOS |
| Browser (dev)   | `localStorage`, in the same format older versions used                                    |

- Each collection (customers, orders…) is a table of JSON documents keyed by id; settings and device preferences
  are in a key-value table. Only the records that changed are written, in one transaction.
- **Automatic backups**: on start, once a day, a consistent copy is written to `backups/` next to the database;
  the last 14 are kept. Settings › Data has *Back up now* and *Show in folder*.
- **Portable backups**: Settings › Data › *Export backup* / *Import backup* (JSON; works between the desktop app and the browser).
- The first time the desktop app starts, records left by the browser version in the same webview are brought across;
  otherwise it starts with sample data (clear it from Settings › Delete all records).

## How the code is organised

```
src/
  api.ts        ← the single entry point. The screens use nothing else.
  core/         business rules and the records (pure TypeScript, unit tested)
  backend/      storage (SQLite through Tauri, or the browser's) and the machine: dialogs, files, print, clipboard, links
  ui/           the screens, components, theme, toasts and dialogs
  types.ts, utils.ts   shared by every layer
src-tauri/      the desktop shell (Rust): SQLite store (db.rs), commands and plugins (lib.rs), config and permissions
```

`src/api.ts` gives the screens:

- `api.customers`, `api.orders`, `api.appointments`, … — every read and change of the records. Each call is async
  and passes plain data, like a Tauri command; changes are on disk before the call returns, then `onChange` listeners run.
- `api.system` — dialogs, backup files, printing, the clipboard and links (`tel:`, `mailto:`, WhatsApp), using
  Tauri's plugins in the app and the browser's own versions otherwise.
- `api.database` — where the records are, and backups.
- `api.prefs` — per-device preferences (theme, print size).

`npm run check` (and so `npm run build` and CI) fails if a screen imports `src/core` or `src/backend`, talks to
Tauri, or uses browser storage, dialogs, printing or the clipboard directly.

## Keyboard shortcuts

| Keys               | Does                        |
| ------------------ | --------------------------- |
| Ctrl/⌘ + N         | New order                   |
| Ctrl/⌘ + K, or /   | Search the list on screen   |
| Ctrl/⌘ + ,         | Settings                    |
| Alt + 1 … 9        | Jump to a section           |

## CI/CD (GitHub Actions)

- **CI** (`.github/workflows/ci.yml`), on every push and pull request: boundary + type check, unit tests and the web
  build; `cargo fmt`, `clippy -D warnings` and `cargo test` for the Rust side. On pushes to `main`, installers are
  also built for Linux, Windows and macOS and kept as workflow artifacts.
- **Release** (`.github/workflows/release.yml`): push a tag matching the version, e.g.

      npm version 1.2.0 --no-git-tag-version   # also update src-tauri/Cargo.toml's version
      git commit -am "Release 1.2.0" && git tag v1.2.0 && git push --tags

  builds installers (`.msi`/`.exe`, `.dmg` for Apple silicon and Intel, `.deb`/`.rpm`/`.AppImage`) and attaches
  them to a **draft** GitHub release to review and publish.
- **Dependabot** keeps npm, Cargo and Actions dependencies up to date weekly.

Installers are not code-signed; add signing certificates as repository secrets when you have them
(see [Tauri's distribution guides](https://v2.tauri.app/distribute/)).

## App icon

The source is `app-icon/icon.svg`. After changing it, render a 1024×1024 PNG to `app-icon/icon.png` and run
`npx tauri icon app-icon/icon.png -o src-tauri/icons`.
