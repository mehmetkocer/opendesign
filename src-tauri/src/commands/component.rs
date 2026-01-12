use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use uuid::Uuid;

use super::settings::get_base_dir;

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ComponentPreview {
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Component {
    pub id: String,
    pub name: String,
    pub slug: String,
    pub description: String,
    pub source_frame_id: Option<String>,
    pub source_selector: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub template_html: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub style_css: Option<String>,
    pub tags: Vec<String>,
    pub preview: ComponentPreview,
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
pub fn list_components(project_slug: String) -> Result<Vec<Component>, String> {
    let components_dir = get_projects_base_dir()
        .join(&project_slug)
        .join("components");

    if !components_dir.exists() {
        return Ok(vec![]);
    }

    let mut components = Vec::new();

    for entry in fs::read_dir(&components_dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();

        if path.is_dir() {
            let component_file = path.join("component.json");
            if component_file.exists() {
                let content = fs::read_to_string(&component_file).map_err(|e| e.to_string())?;
                let mut component: Component =
                    serde_json::from_str(&content).map_err(|e| e.to_string())?;

                // Load template and style content
                let template_path = path.join("template.html");
                let style_path = path.join("style.css");

                component.template_html = fs::read_to_string(&template_path).ok();
                component.style_css = fs::read_to_string(&style_path).ok();

                components.push(component);
            }
        }
    }

    components.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(components)
}

#[tauri::command]
pub fn get_component(project_slug: String, component_slug: String) -> Result<Component, String> {
    let component_dir = get_projects_base_dir()
        .join(&project_slug)
        .join("components")
        .join(&component_slug);

    let component_file = component_dir.join("component.json");

    if !component_file.exists() {
        return Err(format!("Component '{}' not found", component_slug));
    }

    let content = fs::read_to_string(&component_file).map_err(|e| e.to_string())?;
    let mut component: Component = serde_json::from_str(&content).map_err(|e| e.to_string())?;

    component.template_html = fs::read_to_string(component_dir.join("template.html")).ok();
    component.style_css = fs::read_to_string(component_dir.join("style.css")).ok();

    Ok(component)
}

#[tauri::command]
pub fn create_component(
    project_slug: String,
    name: String,
    description: String,
    template_html: String,
    style_css: String,
    source_frame_id: Option<String>,
    source_selector: Option<String>,
    tags: Vec<String>,
) -> Result<Component, String> {
    let components_dir = get_projects_base_dir()
        .join(&project_slug)
        .join("components");

    fs::create_dir_all(&components_dir).map_err(|e| e.to_string())?;

    let slug = slugify(&name);
    let component_dir = components_dir.join(&slug);

    if component_dir.exists() {
        return Err(format!("Component '{}' already exists", name));
    }

    fs::create_dir_all(&component_dir).map_err(|e| e.to_string())?;

    let now = Utc::now();
    let component = Component {
        id: Uuid::new_v4().to_string(),
        name: name.clone(),
        slug: slug.clone(),
        description,
        source_frame_id,
        source_selector,
        template_html: Some(template_html.clone()),
        style_css: Some(style_css.clone()),
        tags,
        preview: ComponentPreview {
            width: 320,
            height: 200,
        },
        created_at: now,
        updated_at: now,
    };

    // Save metadata (without template_html and style_css to avoid duplication)
    let mut metadata = component.clone();
    metadata.template_html = None;
    metadata.style_css = None;
    let component_json = serde_json::to_string_pretty(&metadata).map_err(|e| e.to_string())?;
    fs::write(component_dir.join("component.json"), component_json).map_err(|e| e.to_string())?;

    // Save template
    fs::write(component_dir.join("template.html"), &template_html).map_err(|e| e.to_string())?;

    // Save styles
    fs::write(component_dir.join("style.css"), &style_css).map_err(|e| e.to_string())?;

    Ok(component)
}

#[tauri::command]
pub fn update_component(
    project_slug: String,
    component_slug: String,
    name: Option<String>,
    description: Option<String>,
    template_html: Option<String>,
    style_css: Option<String>,
    tags: Option<Vec<String>>,
) -> Result<Component, String> {
    let component_dir = get_projects_base_dir()
        .join(&project_slug)
        .join("components")
        .join(&component_slug);

    let component_file = component_dir.join("component.json");

    if !component_file.exists() {
        return Err(format!("Component '{}' not found", component_slug));
    }

    let content = fs::read_to_string(&component_file).map_err(|e| e.to_string())?;
    let mut component: Component = serde_json::from_str(&content).map_err(|e| e.to_string())?;

    if let Some(n) = name {
        component.name = n;
    }
    if let Some(d) = description {
        component.description = d;
    }
    if let Some(t) = tags {
        component.tags = t;
    }
    component.updated_at = Utc::now();

    // Update files if provided
    if let Some(html) = template_html {
        component.template_html = Some(html.clone());
        fs::write(component_dir.join("template.html"), html).map_err(|e| e.to_string())?;
    } else {
        component.template_html = fs::read_to_string(component_dir.join("template.html")).ok();
    }

    if let Some(css) = style_css {
        component.style_css = Some(css.clone());
        fs::write(component_dir.join("style.css"), css).map_err(|e| e.to_string())?;
    } else {
        component.style_css = fs::read_to_string(component_dir.join("style.css")).ok();
    }

    // Save metadata
    let mut metadata = component.clone();
    metadata.template_html = None;
    metadata.style_css = None;
    let component_json = serde_json::to_string_pretty(&metadata).map_err(|e| e.to_string())?;
    fs::write(&component_file, component_json).map_err(|e| e.to_string())?;

    Ok(component)
}

#[tauri::command]
pub fn delete_component(project_slug: String, component_slug: String) -> Result<(), String> {
    let component_dir = get_projects_base_dir()
        .join(&project_slug)
        .join("components")
        .join(&component_slug);

    if !component_dir.exists() {
        return Err(format!("Component '{}' not found", component_slug));
    }

    fs::remove_dir_all(&component_dir).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_component_usage(project_slug: String, component_slug: String) -> Result<Vec<String>, String> {
    let frames_dir = get_projects_base_dir()
        .join(&project_slug)
        .join("frames");

    if !frames_dir.exists() {
        return Ok(vec![]);
    }

    let mut using_frames = Vec::new();
    let import_pattern = format!("@import:{}", component_slug);
    let component_pattern = format!("@component:{}", component_slug);

    for entry in fs::read_dir(&frames_dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();

        if path.is_dir() {
            let html_file = path.join("index.html");
            if html_file.exists() {
                let content = fs::read_to_string(&html_file).map_err(|e| e.to_string())?;
                if content.contains(&import_pattern) || content.contains(&component_pattern) {
                    // Get frame name from frame.json
                    let frame_file = path.join("frame.json");
                    if frame_file.exists() {
                        if let Ok(frame_content) = fs::read_to_string(&frame_file) {
                            if let Ok(frame) = serde_json::from_str::<serde_json::Value>(&frame_content) {
                                if let Some(name) = frame.get("name").and_then(|n| n.as_str()) {
                                    using_frames.push(name.to_string());
                                    continue;
                                }
                            }
                        }
                    }
                    // Fallback to folder name if we can't get frame name
                    if let Some(folder_name) = path.file_name().and_then(|n| n.to_str()) {
                        using_frames.push(folder_name.to_string());
                    }
                }
            }
        }
    }

    Ok(using_frames)
}
