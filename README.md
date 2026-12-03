# optic-hub-test

Test repository.


## Optical Shop Manager

Vite + React + TypeScript. Requires Node 20.19+ or 22.12+.

    npm install
    npm run dev       # http://localhost:5173
    npm run build     # type check and production build in dist/

### Pages
- **Dashboard**: month sales, orders and average order vs last month, balance to collect, sales chart (7/30/90 days),
  order status, order board (send to lab → ready → delivered), revenue by consultant, best sellers
- **Customers**: salutation, name, gender, age group, two phone numbers, email, city, and a full prescription
  (distance, near, ADD and contact lens rows per eye, with VA and PD)
- **Orders**: items, discount, tax, amount paid, status, prescription, printable invoice
- **Consultants**: the same contact details plus role (optometrist or ophthalmologist), fee, available days
- **Settings**: shop details, currency, tax, backup export/import, reset

Lists are searchable cards with a ⋮ menu for edit and delete. The layout works from 320px phones up to desktops,
with a light and a dark theme.

### Data
Everything is saved in the browser's localStorage. There is no server or login,
so data is not shared between computers. The app starts with made-up sample data;
clear it from Settings > Delete all records.

### How the code is split
- `src/core/`: the business rules and the stored records (numbering, order checks, prescriptions
  following the latest order, migrations of old data, backups). For the desktop app this part
  becomes the Rust core.
- `src/api.ts`: the only way into the core. Every function is async and passes plain data, in the same
  shape as a Tauri command, under the same command names (`save_order`, `delete_customer`…).
  To use a Rust core, change `call()` in this file to `invoke()` from `@tauri-apps/api/core`.
  Inside the Tauri app it already sends each call to the Rust core with `invoke()`; in a browser it
  runs the TypeScript core.
- `src/platform.ts`: questions and messages, backup files, printing and the clipboard. Each function
  notes the Tauri plugin that replaces it.
- Everything else is the UI. It shows what the API returns and asks the API for every change.
  `npm run build` fails if any UI file imports from `src/core`, touches the stored records, or uses
  browser dialogs, file downloads, printing or the clipboard directly.

#### Moving to Tauri
1. Add Tauri (`npm create tauri-app` in this folder, or `npx tauri init`), pointing it at Vite's `dist`.
2. Write the Rust core: one `#[tauri::command]` per function in `src/core/commands.ts`, same name and
   argument names, returning `Result<T, String>`. The records go in a file or SQLite instead of localStorage.
3. Fill in `src/platform.ts` with the Tauri dialog, fs and clipboard plugins.
The UI and `src/api.ts` need no other change.
