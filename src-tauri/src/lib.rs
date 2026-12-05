//! Optic Hub's desktop shell.
//!
//! The app's screens and business rules are the web front end (src/), which reaches this side only through
//! src/api.ts. This side gives it what a browser can't: the SQLite file the records live in, automatic
//! backups, native dialogs, files, the clipboard, printing and links to other apps.

mod db;

use db::{Db, Info, Op};
use std::sync::Mutex;
use tauri::ipc::Response;
use tauri::{Manager, State, WebviewWindow};

struct Store(Mutex<Db>);

fn lock<'a>(store: &'a State<Store>) -> Result<std::sync::MutexGuard<'a, Db>, String> {
    store
        .0
        .lock()
        .map_err(|_| "The database is unavailable. Restart the app.".to_string())
}

/// Every stored record, in one reply (see `Db::load` for the shape).
#[tauri::command]
fn db_load(store: State<Store>) -> Result<Response, String> {
    Ok(Response::new(lock(&store)?.load()?))
}

/// Store a batch of changes in one transaction.
#[tauri::command]
fn db_apply(store: State<Store>, ops: Vec<Op>) -> Result<(), String> {
    lock(&store)?.apply(&ops)
}

/// Where the database is, how big it is, and the backups kept beside it.
#[tauri::command]
fn db_info(store: State<Store>) -> Result<Info, String> {
    lock(&store)?.info()
}

/// A backup made now, on request. Returns its path.
#[tauri::command]
fn db_backup(store: State<Store>, stamp: String) -> Result<String, String> {
    let stamp: String = stamp
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-')
        .collect();
    Ok(lock(&store)?
        .backup(&format!("manual-{stamp}"))?
        .to_string_lossy()
        .into_owned())
}

/// Print the page on show (the invoice) with the system's print dialog.
#[tauri::command]
fn print_page(window: WebviewWindow) -> Result<(), String> {
    window.print().map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        // A second copy of the app would write to the same database: bring the open window forward instead.
        builder = builder
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.unminimize();
                    let _ = w.show();
                    let _ = w.set_focus();
                }
            }))
            .plugin(
                tauri_plugin_window_state::Builder::new()
                    // The window is shown by the front end once its first screen is ready, to avoid a blank flash.
                    .with_state_flags(
                        tauri_plugin_window_state::StateFlags::all()
                            & !tauri_plugin_window_state::StateFlags::VISIBLE,
                    )
                    .build(),
            );
    }

    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            let db = Db::open(&dir.join("optic-hub.db"))?;
            if let Err(e) = db.daily_backup() {
                eprintln!("Daily backup failed: {e}");
            }
            app.manage(Store(Mutex::new(db)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            db_load, db_apply, db_info, db_backup, print_page
        ])
        .run(tauri::generate_context!())
        .expect("error while running Optic Hub");
}
