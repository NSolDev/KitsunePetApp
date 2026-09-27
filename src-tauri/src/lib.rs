use tauri::{
  menu::{MenuBuilder, MenuItemBuilder},
  tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
  Manager, WindowEvent, Emitter,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .setup(|app| {
      let open = MenuItemBuilder::with_id("open", "Open KitsunePetApp").build(app)?;
      let toggle = MenuItemBuilder::with_id("toggle-pet", "Hide Pet").build(app)?;
      let dnd = MenuItemBuilder::with_id("dnd", "Do Not Disturb").build(app)?;
      let exit = MenuItemBuilder::with_id("exit", "Exit").build(app)?;
      let menu = MenuBuilder::new(app).items(&[&open, &toggle, &dnd]).separator().item(&exit).build()?;
      let toggle_menu=toggle.clone();
      let mut tray=TrayIconBuilder::new();
      if let Some(icon)=app.default_window_icon() { tray=tray.icon(icon.clone()); }
      tray.menu(&menu).on_menu_event(move |app, event| match event.id().as_ref() {
        "open" => { if let Some(w) = app.get_webview_window("main") { let _=w.show(); let _=w.unminimize(); let _=w.set_focus(); } }
        "toggle-pet" => { if let Some(w) = app.get_webview_window("pet") { if w.is_visible().unwrap_or(false) { let _=w.hide(); let _=toggle_menu.set_text("Show Pet"); } else { let _=w.show(); let _=toggle_menu.set_text("Hide Pet"); } } }
        "dnd" => { if let Some(w) = app.get_webview_window("main") { let _=w.emit("tray-dnd-toggle", ()); } }
        "exit" => { app.exit(0); }
        _ => {}
      }).on_tray_icon_event(|tray, event| {
        if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
          if let Some(w) = tray.app_handle().get_webview_window("main") { let _=w.show(); let _=w.unminimize(); let _=w.set_focus(); }
        }
      }).build(app)?;
      if let Some(main)=app.get_webview_window("main") { let _=main.hide(); }
      Ok(())
    })
    .on_window_event(|window, event| {
      if window.label()=="main" { if let WindowEvent::CloseRequested { api, .. } = event { api.prevent_close(); let _=window.hide(); } }
    })
    .run(tauri::generate_context!()).expect("error while running KitsunePetApp");
}
