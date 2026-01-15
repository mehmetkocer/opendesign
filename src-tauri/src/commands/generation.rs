use std::fs;
use std::sync::Arc;
use tauri::{Emitter, State};

use crate::generation_manager::{GenerationConfig, GenerationManager, GenerationTask, GenerationQueuedEvent};
use crate::providers::SessionContext;
use super::claude::{generate_structured_prompt, normalize_path_for_prompt};
use super::settings::{get_base_dir, get_settings, create_provider};

fn get_projects_base_dir() -> std::path::PathBuf {
    get_base_dir().join("projects")
}

/// Queue a new frame generation task
#[tauri::command]
pub async fn queue_frame_generation(
    project_slug: String,
    frame_id: String,
    prompt: String,
    state: State<'_, Arc<GenerationManager>>,
    window: tauri::Window,
) -> Result<String, String> {
    // Queue the task
    let task_id = state.queue_generation(
        project_slug.clone(),
        frame_id.clone(),
        prompt.clone(),
    ).await;

    // Emit queued event
    let _ = window.emit(
        "generation-queued",
        GenerationQueuedEvent {
            task_id: task_id.clone(),
            project_slug: project_slug.clone(),
            frame_id: frame_id.clone(),
            prompt: prompt.clone(),
        },
    );

    // Check if we can start immediately
    if state.can_start_new(&project_slug).await {
        // Prepare generation config
        let config = prepare_generation_config(
            &project_slug,
            &frame_id,
            &state,
        ).await?;

        // Get provider (wrap Box<dyn ModelProvider> in Arc)
        let settings = get_settings()?;
        let provider: Arc<Box<dyn crate::providers::ModelProvider>> =
            Arc::new(create_provider(&settings.default_provider, &settings.providers));

        // Start the task
        state.start_task(task_id.clone(), provider, config, window).await?;
    }

    Ok(task_id)
}

/// Prepare the generation configuration for a task
async fn prepare_generation_config(
    project_slug: &str,
    frame_id: &str,
    manager: &GenerationManager,
) -> Result<GenerationConfig, String> {
    let project_dir = get_projects_base_dir().join(project_slug);
    let frame_dir = project_dir.join("frames").join(frame_id);

    // Read project info
    let project_json = fs::read_to_string(project_dir.join("project.json"))
        .map_err(|e| e.to_string())?;
    let project: serde_json::Value = serde_json::from_str(&project_json)
        .map_err(|e| e.to_string())?;

    // Read global CSS
    let global_css = fs::read_to_string(project_dir.join("global.css"))
        .unwrap_or_default();

    // Read frame info
    let frame_json = fs::read_to_string(frame_dir.join("frame.json"))
        .map_err(|e| e.to_string())?;
    let frame: serde_json::Value = serde_json::from_str(&frame_json)
        .map_err(|e| e.to_string())?;

    let frame_name = frame["name"].as_str().unwrap_or("Untitled Frame").to_string();
    let frame_width = frame["width"].as_u64().unwrap_or(800);
    let frame_height = frame["height"].as_u64().unwrap_or(600);

    // Get session context
    let session_key = format!("{}:{}", project_slug, frame_id);
    let (session_context, is_first_message) = {
        let sessions = manager.sessions.lock().await;
        if let Some(ctx) = sessions.get(&session_key) {
            (ctx.clone(), !ctx.is_initialized)
        } else {
            (
                SessionContext {
                    session_id: Some(uuid::Uuid::new_v4().to_string()),
                    messages: Vec::new(),
                    is_initialized: false,
                },
                true,
            )
        }
    };

    // Get toggle settings
    let include_general = project["designPreferences"]["includeGeneralPrompt"]
        .as_bool()
        .unwrap_or(true);
    let include_design = project["designPreferences"]["includeDesignPrompt"]
        .as_bool()
        .unwrap_or(true);
    let include_css = project["designPreferences"]["includeGlobalCss"]
        .as_bool()
        .unwrap_or(true);

    // Generate system prompt
    let structured = generate_structured_prompt(
        project["name"].as_str().unwrap_or("Untitled"),
        project["description"].as_str().unwrap_or(""),
        project["designPreferences"]["colorScheme"].as_str(),
        project["designPreferences"]["primaryColor"].as_str(),
        project["designPreferences"]["fontFamily"].as_str(),
        project["designPreferences"]["notes"].as_str().unwrap_or(""),
        &global_css,
        &normalize_path_for_prompt(&project_dir),
        project["designPreferences"]["applicationType"].as_str().unwrap_or("web"),
        include_general,
        include_design,
        include_css,
    );

    Ok(GenerationConfig {
        project_dir,
        frame_dir,
        frame_name,
        frame_width,
        frame_height,
        system_prompt: structured.full_prompt,
        session_context,
        is_first_message,
        session_key,
    })
}

/// Cancel a running or pending generation task
#[tauri::command]
pub async fn cancel_generation(
    task_id: String,
    state: State<'_, Arc<GenerationManager>>,
) -> Result<(), String> {
    state.cancel_task(&task_id).await
}

/// Get the status of a generation task
#[tauri::command]
pub async fn get_generation_status(
    task_id: String,
    state: State<'_, Arc<GenerationManager>>,
) -> Result<Option<GenerationTask>, String> {
    Ok(state.get_task(&task_id).await)
}

/// Get all generation tasks for a project, optionally filtered by frame
#[tauri::command]
pub async fn get_frame_generations(
    project_slug: String,
    frame_id: Option<String>,
    state: State<'_, Arc<GenerationManager>>,
) -> Result<Vec<GenerationTask>, String> {
    Ok(state.get_project_tasks(&project_slug, frame_id.as_deref()).await)
}

/// Get active (pending/running) tasks for a specific frame
#[tauri::command]
pub async fn get_active_frame_tasks(
    project_slug: String,
    frame_id: String,
    state: State<'_, Arc<GenerationManager>>,
) -> Result<Vec<GenerationTask>, String> {
    Ok(state.get_active_frame_tasks(&project_slug, &frame_id).await)
}

/// Check if a new generation can be started (under concurrent limit)
#[tauri::command]
pub async fn can_start_generation(
    project_slug: String,
    state: State<'_, Arc<GenerationManager>>,
) -> Result<bool, String> {
    Ok(state.can_start_new(&project_slug).await)
}

/// Get count of running generations for a project
#[tauri::command]
pub async fn get_running_generation_count(
    project_slug: String,
    state: State<'_, Arc<GenerationManager>>,
) -> Result<usize, String> {
    Ok(state.get_running_count(&project_slug).await)
}
