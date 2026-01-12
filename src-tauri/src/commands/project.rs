use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use uuid::Uuid;

use super::settings::get_base_dir;

fn default_notes() -> String {
    String::new()
}

fn default_view() -> String {
    "desktop".to_string()
}

fn default_application_type() -> String {
    "web".to_string()
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DesignPreferences {
    pub color_scheme: Option<String>,
    pub primary_color: Option<String>,
    pub font_family: Option<String>,
    #[serde(default = "default_notes")]
    pub notes: String,
    #[serde(default = "default_view")]
    pub default_view: String,
    #[serde(default = "default_application_type")]
    pub application_type: String,
    // Toggles for including optional sections in system prompt
    #[serde(default = "default_true")]
    pub include_general_prompt: bool,
    #[serde(default = "default_true")]
    pub include_design_prompt: bool,
    #[serde(default = "default_true")]
    pub include_global_css: bool,
}

impl Default for DesignPreferences {
    fn default() -> Self {
        Self {
            color_scheme: None,
            primary_color: None,
            font_family: None,
            notes: String::new(),
            default_view: "desktop".to_string(),
            application_type: "web".to_string(),
            include_general_prompt: true,
            include_design_prompt: true,
            include_global_css: true,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub name: String,
    pub slug: String,
    pub description: String,
    pub design_preferences: DesignPreferences,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

fn get_projects_base_dir() -> PathBuf {
    get_base_dir().join("projects")
}

fn slugify(name: &str) -> String {
    name.to_lowercase()
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .split('-')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("-")
}

#[tauri::command]
pub fn get_projects_dir() -> Result<String, String> {
    let dir = get_projects_base_dir();
    Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
pub fn list_projects() -> Result<Vec<Project>, String> {
    let projects_dir = get_projects_base_dir();

    if !projects_dir.exists() {
        fs::create_dir_all(&projects_dir).map_err(|e| e.to_string())?;
        return Ok(vec![]);
    }

    let mut projects = Vec::new();
    let mut load_errors: Vec<String> = Vec::new();

    let entries = match fs::read_dir(&projects_dir) {
        Ok(entries) => entries,
        Err(e) => {
            eprintln!("[OpenDesign] Failed to read projects directory {:?}: {}", projects_dir, e);
            return Err(format!("Failed to read projects directory: {}", e));
        }
    };

    for entry in entries {
        let entry = match entry {
            Ok(e) => e,
            Err(e) => {
                eprintln!("[OpenDesign] Failed to read directory entry: {}", e);
                load_errors.push(format!("Directory entry error: {}", e));
                continue;
            }
        };

        let path = entry.path();

        if path.is_dir() {
            let project_file = path.join("project.json");
            if project_file.exists() {
                match load_project_from_file(&project_file) {
                    Ok(project) => {
                        projects.push(project);
                    }
                    Err(e) => {
                        let dir_name = path.file_name()
                            .map(|n| n.to_string_lossy().to_string())
                            .unwrap_or_else(|| "unknown".to_string());
                        eprintln!("[OpenDesign] Failed to load project '{}': {}", dir_name, e);
                        load_errors.push(format!("Project '{}': {}", dir_name, e));
                        // Continue loading other projects - don't fail entirely
                    }
                }
            }
        }
    }

    // Log summary if there were any errors (helps debugging in release builds)
    if !load_errors.is_empty() {
        eprintln!(
            "[OpenDesign] Loaded {} projects successfully, {} failed to load",
            projects.len(),
            load_errors.len()
        );
        for error in &load_errors {
            eprintln!("[OpenDesign]   - {}", error);
        }
    }

    projects.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    Ok(projects)
}

/// Load a single project from its project.json file with detailed error handling
fn load_project_from_file(project_file: &PathBuf) -> Result<Project, String> {
    let content = fs::read_to_string(project_file)
        .map_err(|e| format!("Failed to read file: {}", e))?;

    let project: Project = serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse JSON: {}", e))?;

    Ok(project)
}

/// Response containing both projects and any loading errors
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProjectListResponse {
    pub projects: Vec<Project>,
    pub load_errors: Vec<ProjectLoadError>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProjectLoadError {
    pub project_dir: String,
    pub error: String,
}

/// List all projects with detailed error information for debugging
/// Use this instead of list_projects when you need to know about failed loads
#[tauri::command]
pub fn list_projects_with_errors() -> Result<ProjectListResponse, String> {
    let projects_dir = get_projects_base_dir();

    if !projects_dir.exists() {
        fs::create_dir_all(&projects_dir).map_err(|e| e.to_string())?;
        return Ok(ProjectListResponse {
            projects: vec![],
            load_errors: vec![],
        });
    }

    let mut projects = Vec::new();
    let mut load_errors: Vec<ProjectLoadError> = Vec::new();

    let entries = match fs::read_dir(&projects_dir) {
        Ok(entries) => entries,
        Err(e) => {
            eprintln!("[OpenDesign] Failed to read projects directory {:?}: {}", projects_dir, e);
            return Err(format!("Failed to read projects directory: {}", e));
        }
    };

    for entry in entries {
        let entry = match entry {
            Ok(e) => e,
            Err(e) => {
                eprintln!("[OpenDesign] Failed to read directory entry: {}", e);
                load_errors.push(ProjectLoadError {
                    project_dir: "unknown".to_string(),
                    error: format!("Directory entry error: {}", e),
                });
                continue;
            }
        };

        let path = entry.path();
        let dir_name = path.file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "unknown".to_string());

        if path.is_dir() {
            let project_file = path.join("project.json");
            if project_file.exists() {
                match load_project_from_file(&project_file) {
                    Ok(project) => {
                        projects.push(project);
                    }
                    Err(e) => {
                        eprintln!("[OpenDesign] Failed to load project '{}': {}", dir_name, e);
                        load_errors.push(ProjectLoadError {
                            project_dir: dir_name,
                            error: e,
                        });
                    }
                }
            }
        }
    }

    projects.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    Ok(ProjectListResponse {
        projects,
        load_errors,
    })
}

#[tauri::command]
pub fn create_project(name: String, description: String) -> Result<Project, String> {
    let projects_dir = get_projects_base_dir();
    fs::create_dir_all(&projects_dir).map_err(|e| e.to_string())?;

    let slug = slugify(&name);
    let project_dir = projects_dir.join(&slug);

    if project_dir.exists() {
        return Err(format!("Project '{}' already exists", name));
    }

    fs::create_dir_all(&project_dir).map_err(|e| e.to_string())?;
    fs::create_dir_all(project_dir.join("frames")).map_err(|e| e.to_string())?;
    fs::create_dir_all(project_dir.join("components")).map_err(|e| e.to_string())?;

    let now = Utc::now();
    let project = Project {
        id: Uuid::new_v4().to_string(),
        name,
        slug: slug.clone(),
        description,
        design_preferences: DesignPreferences::default(),
        created_at: now,
        updated_at: now,
    };

    let project_json = serde_json::to_string_pretty(&project).map_err(|e| e.to_string())?;
    fs::write(project_dir.join("project.json"), project_json).map_err(|e| e.to_string())?;

    // Create default global.css
    let global_css = r#":root {
  --color-primary: #3B82F6;
  --color-secondary: #6366F1;
  --color-background: #FFFFFF;
  --color-surface: #F3F4F6;
  --color-text: #1F2937;
  --color-text-muted: #6B7280;
  --font-family: 'Inter', system-ui, sans-serif;
  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-lg: 16px;
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: var(--font-family);
  color: var(--color-text);
  background: var(--color-background);
  line-height: 1.5;
}
"#;
    fs::write(project_dir.join("global.css"), global_css).map_err(|e| e.to_string())?;

    Ok(project)
}

#[tauri::command]
pub fn get_project(slug: String) -> Result<Project, String> {
    let project_file = get_projects_base_dir().join(&slug).join("project.json");

    if !project_file.exists() {
        return Err(format!("Project '{}' not found", slug));
    }

    let content = fs::read_to_string(&project_file).map_err(|e| e.to_string())?;
    let project: Project = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    Ok(project)
}

#[tauri::command]
pub fn update_project(slug: String, name: Option<String>, description: Option<String>, design_preferences: Option<DesignPreferences>) -> Result<Project, String> {
    let project_dir = get_projects_base_dir().join(&slug);
    let project_file = project_dir.join("project.json");

    if !project_file.exists() {
        return Err(format!("Project '{}' not found", slug));
    }

    let content = fs::read_to_string(&project_file).map_err(|e| e.to_string())?;
    let mut project: Project = serde_json::from_str(&content).map_err(|e| e.to_string())?;

    if let Some(n) = name {
        project.name = n;
    }
    if let Some(d) = description {
        project.description = d;
    }
    if let Some(dp) = design_preferences {
        project.design_preferences = dp;
    }
    project.updated_at = Utc::now();

    let project_json = serde_json::to_string_pretty(&project).map_err(|e| e.to_string())?;
    fs::write(&project_file, project_json).map_err(|e| e.to_string())?;

    Ok(project)
}

#[tauri::command]
pub fn delete_project(slug: String) -> Result<(), String> {
    let project_dir = get_projects_base_dir().join(&slug);

    if !project_dir.exists() {
        return Err(format!("Project '{}' not found", slug));
    }

    fs::remove_dir_all(&project_dir).map_err(|e| e.to_string())?;
    Ok(())
}
