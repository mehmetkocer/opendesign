mod commands;

use commands::{brainstorm, claude, component, frame, project, settings};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_window_state::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            // Project commands
            project::get_projects_dir,
            project::list_projects,
            project::list_projects_with_errors,
            project::create_project,
            project::get_project,
            project::update_project,
            project::delete_project,
            // Frame commands
            frame::list_frames,
            frame::create_frame,
            frame::get_frame,
            frame::update_frame,
            frame::delete_frame,
            frame::get_frame_html,
            frame::save_frame_html,
            frame::get_frame_css,
            frame::save_frame_css,
            frame::get_global_css,
            frame::save_global_css,
            frame::get_raw_frame_html,
            frame::replace_element_with_import,
            frame::get_prompt_history,
            frame::add_prompt_history,
            // Claude commands
            claude::invoke_claude,
            claude::get_session_id,
            claude::get_system_prompt,
            claude::get_structured_prompt,
            claude::reset_session,
            claude::is_session_initialized,
            claude::get_active_session_count,
            // Settings commands
            settings::get_settings,
            settings::save_settings,
            settings::test_claude_connection,
            // Component commands
            component::list_components,
            component::get_component,
            component::create_component,
            component::update_component,
            component::delete_component,
            component::get_component_usage,
            // Brainstorm commands
            brainstorm::get_brainstorm_data,
            brainstorm::save_brainstorm_data,
            brainstorm::invoke_claude_brainstorm,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
