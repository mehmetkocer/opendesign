use chrono::{DateTime, Utc};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

use super::settings::get_base_dir;

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PromptHistoryEntry {
    pub id: String,
    pub prompt: String,
    pub timestamp: i64,
    pub success: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Position {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum DeviceType {
    Mobile,
    Tablet,
    Laptop,
    Desktop,
    Custom,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Frame {
    pub id: String,
    pub name: String,
    pub device_type: DeviceType,
    pub width: u32,
    pub height: u32,
    pub default_width: u32,
    pub default_height: u32,
    pub position: Position,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

fn get_projects_base_dir() -> PathBuf {
    get_base_dir().join("projects")
}

fn get_device_dimensions(device_type: &DeviceType) -> (u32, u32) {
    match device_type {
        DeviceType::Mobile => (375, 812),
        DeviceType::Tablet => (768, 1024),
        DeviceType::Laptop => (1280, 800),
        DeviceType::Desktop => (1920, 1080),
        DeviceType::Custom => (800, 600),
    }
}

#[tauri::command]
pub fn list_frames(project_slug: String) -> Result<Vec<Frame>, String> {
    let frames_dir = get_projects_base_dir().join(&project_slug).join("frames");

    if !frames_dir.exists() {
        return Ok(vec![]);
    }

    let mut frames = Vec::new();

    for entry in fs::read_dir(&frames_dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();

        if path.is_dir() {
            let frame_file = path.join("frame.json");
            if frame_file.exists() {
                let content = fs::read_to_string(&frame_file).map_err(|e| e.to_string())?;
                let frame: Frame = serde_json::from_str(&content).map_err(|e| e.to_string())?;
                frames.push(frame);
            }
        }
    }

    frames.sort_by(|a, b| a.created_at.cmp(&b.created_at));
    Ok(frames)
}

#[tauri::command]
pub fn create_frame(
    project_slug: String,
    name: String,
    device_type: DeviceType,
    position_x: f64,
    position_y: f64,
) -> Result<Frame, String> {
    let frames_dir = get_projects_base_dir().join(&project_slug).join("frames");
    fs::create_dir_all(&frames_dir).map_err(|e| e.to_string())?;

    let id = Uuid::new_v4().to_string();
    let frame_dir = frames_dir.join(&id);
    fs::create_dir_all(&frame_dir).map_err(|e| e.to_string())?;

    let (width, height) = get_device_dimensions(&device_type);
    let now = Utc::now();

    let frame = Frame {
        id: id.clone(),
        name,
        device_type,
        width,
        height,
        default_width: width,
        default_height: height,
        position: Position { x: position_x, y: position_y },
        created_at: now,
        updated_at: now,
    };

    let frame_json = serde_json::to_string_pretty(&frame).map_err(|e| e.to_string())?;
    fs::write(frame_dir.join("frame.json"), frame_json).map_err(|e| e.to_string())?;

    // Create default HTML
    let default_html = r#"<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="stylesheet" href="../../global.css">
  <link rel="stylesheet" href="style.css">
  <title>Frame</title>
</head>
<body>
  <div class="container">
    <h1>New Frame</h1>
    <p>Right-click to start designing with Claude</p>
  </div>
</body>
</html>"#;
    fs::write(frame_dir.join("index.html"), default_html).map_err(|e| e.to_string())?;

    // Create default CSS
    let default_css = r#".container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  padding: 20px;
  text-align: center;
}

h1 {
  font-size: 24px;
  margin-bottom: 8px;
}

p {
  color: var(--color-text-muted);
}
"#;
    fs::write(frame_dir.join("style.css"), default_css).map_err(|e| e.to_string())?;

    Ok(frame)
}

#[tauri::command]
pub fn get_frame(project_slug: String, frame_id: String) -> Result<Frame, String> {
    let frame_file = get_projects_base_dir()
        .join(&project_slug)
        .join("frames")
        .join(&frame_id)
        .join("frame.json");

    if !frame_file.exists() {
        return Err(format!("Frame '{}' not found", frame_id));
    }

    let content = fs::read_to_string(&frame_file).map_err(|e| e.to_string())?;
    let frame: Frame = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    Ok(frame)
}

#[tauri::command]
pub fn update_frame(
    project_slug: String,
    frame_id: String,
    name: Option<String>,
    width: Option<u32>,
    height: Option<u32>,
    position_x: Option<f64>,
    position_y: Option<f64>,
) -> Result<Frame, String> {
    let frame_dir = get_projects_base_dir()
        .join(&project_slug)
        .join("frames")
        .join(&frame_id);
    let frame_file = frame_dir.join("frame.json");

    if !frame_file.exists() {
        return Err(format!("Frame '{}' not found", frame_id));
    }

    let content = fs::read_to_string(&frame_file).map_err(|e| e.to_string())?;
    let mut frame: Frame = serde_json::from_str(&content).map_err(|e| e.to_string())?;

    if let Some(n) = name {
        frame.name = n;
    }
    if let Some(w) = width {
        frame.width = w;
    }
    if let Some(h) = height {
        frame.height = h;
    }
    if let Some(x) = position_x {
        frame.position.x = x;
    }
    if let Some(y) = position_y {
        frame.position.y = y;
    }
    frame.updated_at = Utc::now();

    let frame_json = serde_json::to_string_pretty(&frame).map_err(|e| e.to_string())?;
    fs::write(&frame_file, frame_json).map_err(|e| e.to_string())?;

    Ok(frame)
}

#[tauri::command]
pub fn delete_frame(project_slug: String, frame_id: String) -> Result<(), String> {
    let frame_dir = get_projects_base_dir()
        .join(&project_slug)
        .join("frames")
        .join(&frame_id);

    if !frame_dir.exists() {
        return Err(format!("Frame '{}' not found", frame_id));
    }

    fs::remove_dir_all(&frame_dir).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_frame_html(project_slug: String, frame_id: String) -> Result<String, String> {
    let project_dir = get_projects_base_dir().join(&project_slug);
    let frame_dir = project_dir.join("frames").join(&frame_id);
    let html_file = frame_dir.join("index.html");

    let mut html = fs::read_to_string(&html_file).map_err(|e| e.to_string())?;

    // Read global CSS
    let global_css_file = project_dir.join("global.css");
    let global_css = fs::read_to_string(&global_css_file).unwrap_or_default();

    // Read frame CSS
    let frame_css_file = frame_dir.join("style.css");
    let frame_css = fs::read_to_string(&frame_css_file).unwrap_or_default();

    // Replace link tags with inline styles
    // Remove the global.css link
    html = html.replace(
        r#"<link rel="stylesheet" href="../../global.css">"#,
        &format!("<style>\n{}\n</style>", global_css),
    );
    // Also handle single quotes
    html = html.replace(
        r#"<link rel='stylesheet' href='../../global.css'>"#,
        &format!("<style>\n{}\n</style>", global_css),
    );

    // Replace the style.css link
    html = html.replace(
        r#"<link rel="stylesheet" href="style.css">"#,
        &format!("<style>\n{}\n</style>", frame_css),
    );
    // Also handle single quotes
    html = html.replace(
        r#"<link rel='stylesheet' href='style.css'>"#,
        &format!("<style>\n{}\n</style>", frame_css),
    );

    // Resolve component imports
    html = resolve_component_imports(&html, &project_dir);

    Ok(html)
}

#[tauri::command]
pub fn save_frame_html(project_slug: String, frame_id: String, content: String) -> Result<(), String> {
    let html_file = get_projects_base_dir()
        .join(&project_slug)
        .join("frames")
        .join(&frame_id)
        .join("index.html");

    fs::write(&html_file, content).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_frame_css(project_slug: String, frame_id: String) -> Result<String, String> {
    let css_file = get_projects_base_dir()
        .join(&project_slug)
        .join("frames")
        .join(&frame_id)
        .join("style.css");

    fs::read_to_string(&css_file).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_frame_css(project_slug: String, frame_id: String, content: String) -> Result<(), String> {
    let css_file = get_projects_base_dir()
        .join(&project_slug)
        .join("frames")
        .join(&frame_id)
        .join("style.css");

    fs::write(&css_file, content).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_global_css(project_slug: String) -> Result<String, String> {
    let css_file = get_projects_base_dir()
        .join(&project_slug)
        .join("global.css");

    fs::read_to_string(&css_file).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_global_css(project_slug: String, content: String) -> Result<(), String> {
    let css_file = get_projects_base_dir()
        .join(&project_slug)
        .join("global.css");

    fs::write(&css_file, content).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_raw_frame_html(project_slug: String, frame_id: String) -> Result<String, String> {
    let html_file = get_projects_base_dir()
        .join(&project_slug)
        .join("frames")
        .join(&frame_id)
        .join("index.html");

    fs::read_to_string(&html_file).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn replace_element_with_import(
    project_slug: String,
    frame_id: String,
    element_html: String,
    component_slug: String,
) -> Result<String, String> {
    let frame_dir = get_projects_base_dir()
        .join(&project_slug)
        .join("frames")
        .join(&frame_id);

    let html_file = frame_dir.join("index.html");
    let css_file = frame_dir.join("style.css");

    // Read current HTML
    let mut html = fs::read_to_string(&html_file).map_err(|e| e.to_string())?;

    // Check if element exists in HTML
    if !html.contains(&element_html) {
        return Err("Element not found in frame HTML".to_string());
    }

    // Create import comment
    let import_comment = format!("<!-- @import:{} -->", component_slug);

    // Replace element with import
    html = html.replace(&element_html, &import_comment);

    // Add component declaration to head if not present
    let component_declaration = format!("<!-- @component:{} -->", component_slug);
    if !html.contains(&component_declaration) {
        // Insert before </head>
        html = html.replace("</head>", &format!("  {}\n</head>", component_declaration));
    }

    // Save updated HTML
    fs::write(&html_file, &html).map_err(|e| e.to_string())?;

    // Read current CSS and remove the component styles if they exist
    // (the styles are now in the component file)
    let css = fs::read_to_string(&css_file).unwrap_or_default();

    // For now, we'll keep the CSS as is - the component CSS is separate
    // In a more advanced version, we could try to identify and remove the element's CSS

    Ok(html)
}

/// Resolves component imports in HTML content
///
/// Handles two types of imports:
/// 1. `<!-- @component:name -->` in head - collects CSS from component
/// 2. `<!-- @import:name -->` in body - replaces with component HTML
fn resolve_component_imports(html: &str, project_dir: &Path) -> String {
    let mut result = html.to_string();
    let components_dir = project_dir.join("components");

    if !components_dir.exists() {
        return result;
    }

    // Collect CSS from @component declarations in head
    let component_pattern = Regex::new(r"<!--\s*@component:([a-zA-Z0-9-_]+)\s*-->").unwrap();
    let mut collected_css = String::new();

    for cap in component_pattern.captures_iter(&result.clone()) {
        let component_slug = &cap[1];
        let style_path = components_dir.join(component_slug).join("style.css");

        if let Ok(css) = fs::read_to_string(&style_path) {
            collected_css.push_str(&format!("/* Component: {} */\n{}\n\n", component_slug, css));
        }
    }

    // Remove @component declarations
    result = component_pattern.replace_all(&result, "").to_string();

    // Inject collected CSS before </head> if we have any
    if !collected_css.is_empty() {
        let style_tag = format!("<style>\n/* Imported Components */\n{}</style>\n</head>", collected_css);
        result = result.replace("</head>", &style_tag);
    }

    // Replace @import declarations with component HTML
    let import_pattern = Regex::new(r"<!--\s*@import:([a-zA-Z0-9-_]+)\s*-->").unwrap();

    // We need to do this iteratively since each replacement changes the string
    loop {
        let result_clone = result.clone();
        if let Some(cap) = import_pattern.captures(&result_clone) {
            let full_match = &cap[0];
            let component_slug = &cap[1];
            let template_path = components_dir.join(component_slug).join("template.html");

            let replacement = if let Ok(template) = fs::read_to_string(&template_path) {
                format!("<!-- component:{} -->\n{}\n<!-- /component:{} -->",
                    component_slug, template.trim(), component_slug)
            } else {
                format!("<!-- component:{} not found -->", component_slug)
            };

            result = result.replacen(full_match, &replacement, 1);
        } else {
            break;
        }
    }

    result
}

#[tauri::command]
pub fn get_prompt_history(project_slug: String, frame_id: String) -> Result<Vec<PromptHistoryEntry>, String> {
    let prompts_file = get_projects_base_dir()
        .join(&project_slug)
        .join("frames")
        .join(&frame_id)
        .join("prompts.json");

    if !prompts_file.exists() {
        return Ok(vec![]);
    }

    let content = fs::read_to_string(&prompts_file).map_err(|e| e.to_string())?;
    let history: Vec<PromptHistoryEntry> = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    Ok(history)
}

#[tauri::command]
pub fn add_prompt_history(
    project_slug: String,
    frame_id: String,
    prompt: String,
    success: bool,
) -> Result<PromptHistoryEntry, String> {
    let frame_dir = get_projects_base_dir()
        .join(&project_slug)
        .join("frames")
        .join(&frame_id);
    let prompts_file = frame_dir.join("prompts.json");

    // Load existing history
    let mut history: Vec<PromptHistoryEntry> = if prompts_file.exists() {
        let content = fs::read_to_string(&prompts_file).map_err(|e| e.to_string())?;
        serde_json::from_str(&content).unwrap_or_default()
    } else {
        vec![]
    };

    // Create new entry
    let entry = PromptHistoryEntry {
        id: Uuid::new_v4().to_string(),
        prompt,
        timestamp: Utc::now().timestamp_millis(),
        success,
    };

    // Add to history
    history.push(entry.clone());

    // Save history
    let json = serde_json::to_string_pretty(&history).map_err(|e| e.to_string())?;
    fs::write(&prompts_file, json).map_err(|e| e.to_string())?;

    Ok(entry)
}
