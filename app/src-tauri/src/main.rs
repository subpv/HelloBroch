#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// Die Desktop-App ist nur ein Fenster: beim Start lädt sie die Oberfläche vom eigenen HelloBroch-Server
// (siehe app/src/main.tsx), damit sie mit jedem Server-Update automatisch aktuell ist.
fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("HelloBroch konnte nicht starten");
}
