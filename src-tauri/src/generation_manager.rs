use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tauri::Emitter;
use tokio::sync::{mpsc, Mutex, RwLock};
use tokio::task::JoinHandle;

use crate::providers::{InvokeConfig, ModelProvider, SessionContext};

/// Status of a generation task
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TaskStatus {
    Pending,
    Running,
    Completed,
    Failed,
    Cancelled,
}

/// A generation task
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerationTask {
    pub id: String,
    pub project_slug: String,
    pub frame_id: String,
    pub prompt: String,
    pub status: TaskStatus,
    pub created_at: DateTime<Utc>,
    pub started_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub error: Option<String>,
    pub output: Option<String>,
}

/// Event payload for generation progress
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerationProgressEvent {
    pub task_id: String,
    pub project_slug: String,
    pub frame_id: String,
    pub output: String,
}

/// Event payload for generation completion
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerationCompleteEvent {
    pub task_id: String,
    pub project_slug: String,
    pub frame_id: String,
    pub success: bool,
    pub error: Option<String>,
    pub output: Option<String>,
}

/// Event payload for task queued
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerationQueuedEvent {
    pub task_id: String,
    pub project_slug: String,
    pub frame_id: String,
    pub prompt: String,
}

/// Event payload for task started
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerationStartedEvent {
    pub task_id: String,
    pub project_slug: String,
    pub frame_id: String,
}

/// Internal state for a running task
struct RunningTask {
    handle: JoinHandle<()>,
    cancel_tx: mpsc::Sender<()>,
}

/// Configuration needed to invoke a provider
#[derive(Clone)]
pub struct GenerationConfig {
    pub project_dir: std::path::PathBuf,
    pub frame_dir: std::path::PathBuf,
    pub frame_name: String,
    pub frame_width: u64,
    pub frame_height: u64,
    pub system_prompt: String,
    pub session_context: SessionContext,
    pub is_first_message: bool,
    pub session_key: String,
}

/// The generation manager that handles background task execution
pub struct GenerationManager {
    /// All tasks (active and completed)
    tasks: Arc<RwLock<HashMap<String, GenerationTask>>>,
    /// Currently running task handles
    running_tasks: Arc<Mutex<HashMap<String, RunningTask>>>,
    /// Maximum concurrent generations per project
    max_concurrent: usize,
    /// Session storage (shared with other modules)
    pub sessions: Arc<Mutex<HashMap<String, SessionContext>>>,
}

impl GenerationManager {
    pub fn new(sessions: Arc<Mutex<HashMap<String, SessionContext>>>) -> Self {
        Self {
            tasks: Arc::new(RwLock::new(HashMap::new())),
            running_tasks: Arc::new(Mutex::new(HashMap::new())),
            max_concurrent: 3,
            sessions,
        }
    }

    /// Queue a new generation task
    /// Returns the task ID immediately
    pub async fn queue_generation(
        &self,
        project_slug: String,
        frame_id: String,
        prompt: String,
    ) -> String {
        let task_id = uuid::Uuid::new_v4().to_string();
        let task = GenerationTask {
            id: task_id.clone(),
            project_slug,
            frame_id,
            prompt,
            status: TaskStatus::Pending,
            created_at: Utc::now(),
            started_at: None,
            completed_at: None,
            error: None,
            output: None,
        };

        {
            let mut tasks = self.tasks.write().await;
            tasks.insert(task_id.clone(), task);
        }

        task_id
    }

    /// Start executing a pending task
    pub async fn start_task(
        &self,
        task_id: String,
        provider: Arc<Box<dyn ModelProvider>>,
        config: GenerationConfig,
        window: tauri::Window,
    ) -> Result<(), String> {
        // Update task status to running
        {
            let mut tasks = self.tasks.write().await;
            if let Some(task) = tasks.get_mut(&task_id) {
                if task.status != TaskStatus::Pending {
                    return Err("Task is not in pending state".to_string());
                }
                task.status = TaskStatus::Running;
                task.started_at = Some(Utc::now());
            } else {
                return Err("Task not found".to_string());
            }
        }

        // Create cancellation channel
        let (cancel_tx, mut cancel_rx) = mpsc::channel::<()>(1);

        // Clone references for the spawned task
        let tasks_ref = self.tasks.clone();
        let running_tasks_ref = self.running_tasks.clone();
        let sessions_ref = self.sessions.clone();
        let task_id_clone = task_id.clone();

        // Get task info for events
        let (project_slug, frame_id) = {
            let tasks = self.tasks.read().await;
            let task = tasks.get(&task_id).unwrap();
            (task.project_slug.clone(), task.frame_id.clone())
        };

        // Emit started event
        let _ = window.emit(
            "generation-started",
            GenerationStartedEvent {
                task_id: task_id.clone(),
                project_slug: project_slug.clone(),
                frame_id: frame_id.clone(),
            },
        );

        // Spawn the generation task
        let handle = tokio::spawn(async move {
            // Build the invoke config
            let (final_prompt, final_system_prompt) = if provider.supports_native_sessions() {
                if config.is_first_message {
                    let user_prompt = build_user_prompt(
                        &config.frame_name,
                        config.frame_width,
                        config.frame_height,
                        &config.frame_dir,
                        &tasks_ref.read().await.get(&task_id_clone).unwrap().prompt,
                    );
                    let combined = format!("{}\n\n---\n\n{}", config.system_prompt, user_prompt);
                    (combined, None)
                } else {
                    let user_prompt = build_user_prompt(
                        &config.frame_name,
                        config.frame_width,
                        config.frame_height,
                        &config.frame_dir,
                        &tasks_ref.read().await.get(&task_id_clone).unwrap().prompt,
                    );
                    (user_prompt, None)
                }
            } else {
                let user_prompt = build_user_prompt(
                    &config.frame_name,
                    config.frame_width,
                    config.frame_height,
                    &config.frame_dir,
                    &tasks_ref.read().await.get(&task_id_clone).unwrap().prompt,
                );
                (user_prompt, Some(config.system_prompt.clone()))
            };

            let invoke_config = InvokeConfig {
                prompt: final_prompt,
                system_prompt: final_system_prompt,
                working_directory: config.frame_dir.to_string_lossy().to_string(),
                session_context: config.session_context.clone(),
            };

            // Run the provider invocation with cancellation support
            tokio::select! {
                result = provider.invoke(invoke_config, &window, "generation-progress") => {
                    match result {
                        Ok(invoke_result) => {
                            // Update session context
                            {
                                let mut sessions = sessions_ref.lock().await;
                                sessions.insert(config.session_key.clone(), invoke_result.session_context.clone());
                            }

                            // Update task as completed
                            {
                                let mut tasks = tasks_ref.write().await;
                                if let Some(task) = tasks.get_mut(&task_id_clone) {
                                    task.status = if invoke_result.success {
                                        TaskStatus::Completed
                                    } else {
                                        TaskStatus::Failed
                                    };
                                    task.completed_at = Some(Utc::now());
                                    task.output = Some(invoke_result.output.clone());
                                    if !invoke_result.success {
                                        task.error = Some("Provider returned failure".to_string());
                                    }
                                }
                            }

                            // Emit completion event
                            let _ = window.emit(
                                "generation-complete",
                                GenerationCompleteEvent {
                                    task_id: task_id_clone.clone(),
                                    project_slug: project_slug.clone(),
                                    frame_id: frame_id.clone(),
                                    success: invoke_result.success,
                                    error: None,
                                    output: Some(invoke_result.output),
                                },
                            );
                        }
                        Err(e) => {
                            // Update task as failed
                            {
                                let mut tasks = tasks_ref.write().await;
                                if let Some(task) = tasks.get_mut(&task_id_clone) {
                                    task.status = TaskStatus::Failed;
                                    task.completed_at = Some(Utc::now());
                                    task.error = Some(e.clone());
                                }
                            }

                            // Emit completion event with error
                            let _ = window.emit(
                                "generation-complete",
                                GenerationCompleteEvent {
                                    task_id: task_id_clone.clone(),
                                    project_slug: project_slug.clone(),
                                    frame_id: frame_id.clone(),
                                    success: false,
                                    error: Some(e),
                                    output: None,
                                },
                            );
                        }
                    }
                }
                _ = cancel_rx.recv() => {
                    // Task was cancelled
                    {
                        let mut tasks = tasks_ref.write().await;
                        if let Some(task) = tasks.get_mut(&task_id_clone) {
                            task.status = TaskStatus::Cancelled;
                            task.completed_at = Some(Utc::now());
                        }
                    }

                    // Emit cancellation event
                    let _ = window.emit(
                        "generation-complete",
                        GenerationCompleteEvent {
                            task_id: task_id_clone.clone(),
                            project_slug: project_slug.clone(),
                            frame_id: frame_id.clone(),
                            success: false,
                            error: Some("Cancelled by user".to_string()),
                            output: None,
                        },
                    );
                }
            }

            // Remove from running tasks
            {
                let mut running = running_tasks_ref.lock().await;
                running.remove(&task_id_clone);
            }
        });

        // Store the running task
        {
            let mut running = self.running_tasks.lock().await;
            running.insert(task_id, RunningTask { handle, cancel_tx });
        }

        Ok(())
    }

    /// Cancel a running or pending task
    pub async fn cancel_task(&self, task_id: &str) -> Result<(), String> {
        // Check if task exists and is cancellable
        {
            let tasks = self.tasks.read().await;
            if let Some(task) = tasks.get(task_id) {
                match task.status {
                    TaskStatus::Pending | TaskStatus::Running => {}
                    _ => return Err("Task cannot be cancelled".to_string()),
                }
            } else {
                return Err("Task not found".to_string());
            }
        }

        // If pending, just mark as cancelled
        {
            let mut tasks = self.tasks.write().await;
            if let Some(task) = tasks.get_mut(task_id) {
                if task.status == TaskStatus::Pending {
                    task.status = TaskStatus::Cancelled;
                    task.completed_at = Some(Utc::now());
                    return Ok(());
                }
            }
        }

        // If running, send cancel signal
        {
            let running = self.running_tasks.lock().await;
            if let Some(running_task) = running.get(task_id) {
                let _ = running_task.cancel_tx.send(()).await;
            }
        }

        Ok(())
    }

    /// Get the status of a task
    pub async fn get_task(&self, task_id: &str) -> Option<GenerationTask> {
        let tasks = self.tasks.read().await;
        tasks.get(task_id).cloned()
    }

    /// Get all tasks for a project, optionally filtered by frame
    pub async fn get_project_tasks(
        &self,
        project_slug: &str,
        frame_id: Option<&str>,
    ) -> Vec<GenerationTask> {
        let tasks = self.tasks.read().await;
        tasks
            .values()
            .filter(|t| {
                t.project_slug == project_slug
                    && frame_id.map(|fid| t.frame_id == fid).unwrap_or(true)
            })
            .cloned()
            .collect()
    }

    /// Get active (pending or running) tasks for a frame
    pub async fn get_active_frame_tasks(
        &self,
        project_slug: &str,
        frame_id: &str,
    ) -> Vec<GenerationTask> {
        let tasks = self.tasks.read().await;
        tasks
            .values()
            .filter(|t| {
                t.project_slug == project_slug
                    && t.frame_id == frame_id
                    && matches!(t.status, TaskStatus::Pending | TaskStatus::Running)
            })
            .cloned()
            .collect()
    }

    /// Get count of running tasks for a project
    pub async fn get_running_count(&self, project_slug: &str) -> usize {
        let tasks = self.tasks.read().await;
        tasks
            .values()
            .filter(|t| t.project_slug == project_slug && t.status == TaskStatus::Running)
            .count()
    }

    /// Check if we can start a new task (under concurrent limit)
    pub async fn can_start_new(&self, project_slug: &str) -> bool {
        self.get_running_count(project_slug).await < self.max_concurrent
    }

    /// Cleanup old completed tasks (keep last N)
    pub async fn cleanup_old_tasks(&self, keep_count: usize) {
        let mut tasks = self.tasks.write().await;

        // Get completed/failed/cancelled tasks sorted by completion time
        let mut completed: Vec<_> = tasks
            .values()
            .filter(|t| {
                matches!(
                    t.status,
                    TaskStatus::Completed | TaskStatus::Failed | TaskStatus::Cancelled
                )
            })
            .cloned()
            .collect();

        completed.sort_by(|a, b| b.completed_at.cmp(&a.completed_at));

        // Remove old tasks beyond keep_count
        if completed.len() > keep_count {
            for task in completed.into_iter().skip(keep_count) {
                tasks.remove(&task.id);
            }
        }
    }
}

/// Build the user prompt for a frame generation
fn build_user_prompt(
    frame_name: &str,
    frame_width: u64,
    frame_height: u64,
    frame_dir: &std::path::Path,
    prompt: &str,
) -> String {
    let normalized_frame_dir = frame_dir.display().to_string().replace('\\', "/");
    format!(
        r#"## Current Task
**Frame:** {frame_name}
**Dimensions:** {frame_width}px × {frame_height}px
**Frame Directory:** {frame_dir}

**Files to edit:**
- `{frame_dir}/index.html`
- `{frame_dir}/style.css`

**User Request:** {prompt}"#,
        frame_name = frame_name,
        frame_width = frame_width,
        frame_height = frame_height,
        frame_dir = normalized_frame_dir,
        prompt = prompt,
    )
}
