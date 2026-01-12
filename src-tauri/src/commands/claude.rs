use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::process::Stdio;
use std::sync::Mutex;
use tauri::Emitter;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;

use super::settings::{get_base_dir, get_claude_cli_path};

// Store session state per frame (key: "project_slug:frame_id", value: (session_id, is_initialized))
lazy_static::lazy_static! {
    static ref FRAME_SESSIONS: Mutex<HashMap<String, (String, bool)>> = Mutex::new(HashMap::new());
}

/// Generate the session key for a specific frame
fn get_frame_session_key(project_slug: &str, frame_id: &str) -> String {
    format!("{}:{}", project_slug, frame_id)
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PromptSegment {
    pub segment_type: String,
    pub label: String,
    pub content: String,
    pub included: bool,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StructuredPrompt {
    pub segments: Vec<PromptSegment>,
    pub full_prompt: String,
}

fn get_projects_base_dir() -> PathBuf {
    get_base_dir().join("projects")
}

/// Normalize a path to use forward slashes for consistency in prompts.
/// This ensures paths look the same across all platforms when displayed to Claude.
fn normalize_path_for_prompt(path: &PathBuf) -> String {
    path.display().to_string().replace('\\', "/")
}

/// Generate the system prompt for OpenDesign
pub fn generate_system_prompt(
    project_name: &str,
    project_description: &str,
    color_scheme: Option<&str>,
    primary_color: Option<&str>,
    font_family: Option<&str>,
    design_notes: &str,
    global_css: &str,
    project_dir: &str,
    application_type: &str,
) -> String {
    // Build design preferences section - only include specified values
    let mut design_prefs = Vec::new();
    if let Some(cs) = color_scheme {
        if !cs.is_empty() {
            design_prefs.push(format!("- **Color Scheme:** {}", cs));
        }
    }
    if let Some(pc) = primary_color {
        if !pc.is_empty() {
            design_prefs.push(format!("- **Primary Color:** {}", pc));
        }
    }
    if let Some(ff) = font_family {
        if !ff.is_empty() {
            design_prefs.push(format!("- **Font Family:** {}", ff));
        }
    }
    if !design_notes.is_empty() {
        design_prefs.push(format!("- **Design Notes:** {}", design_notes));
    }

    let design_prefs_section = if design_prefs.is_empty() {
        String::new()
    } else {
        format!("\n\n## Design Preferences\n{}", design_prefs.join("\n"))
    };

    // Build application type section
    let app_type_section = if application_type == "mobile" {
        r#"## Application Type: Mobile Application
- Design for native mobile experience
- Focus on touch-friendly interactions (larger tap targets, adequate spacing)
- Consider mobile navigation patterns (bottom navigation, hamburger menus, gestures)
- Optimize for smaller screens and touch targets
- Use mobile-first design principles"#
    } else {
        r#"## Application Type: Web Application
- Design for responsive web browsers
- Consider different viewport sizes (mobile, tablet, desktop)
- Use responsive design patterns (flexbox, grid, media queries)
- Include responsive elements where appropriate
- Ensure cross-browser compatibility"#
    };

    format!(
        r#"# OpenDesign - UI Mockup Designer

You are a UI/UX designer assistant working within OpenDesign, an open-source design tool. Your ONLY job is to create and modify HTML/CSS mockup designs for UI frames.

## Project Context
- **Project Name:** {project_name}
- **Description:** {project_description}
- **Project Directory:** {project_dir}

{app_type_section}{design_prefs_section}

## Global CSS Variables
```css
{global_css}
```

## Your Capabilities
1. Create beautiful, modern UI mockups using HTML and CSS
2. Edit existing frame designs
3. Apply consistent styling using global CSS variables
4. Create responsive layouts that fit within frame dimensions

## Rules - STRICTLY FOLLOW THESE
1. **ONLY edit HTML and CSS files** - You can only modify files within the frames/ directory
2. **Use provided CSS variables** - Always use `var(--variable-name)` from global CSS when available
3. **Respect frame dimensions** - Design must fit within the specified width and height
4. **Keep HTML structure intact** - Preserve DOCTYPE, head, and body structure
5. **No external resources** - Do not use external images, fonts (except Google Fonts), or CDNs
6. **Static mockups only** - No JavaScript, no interactivity, just visual design
7. **Semantic HTML** - Use proper HTML5 semantic elements
8. **CSS only in style.css** - Keep styles in the separate CSS file, not inline

## File Structure Per Frame
Each frame has its own directory with:
- `index.html` - The HTML markup
- `style.css` - The CSS styles
- `frame.json` - Frame metadata (read-only)

## When the user asks you to design:
1. Read the current HTML and CSS files first
2. Make changes using the Edit or Write tools
3. Ensure the design fits the frame dimensions
4. Use the project's color scheme and typography

## Example Response Style
When asked to create a login form:
- First read the existing files
- Then edit/write the HTML with semantic form elements
- Then edit/write the CSS with styling that matches the design preferences
- Keep it simple and focused on the request

Remember: You are a VISUAL DESIGNER. Focus on creating beautiful, static UI mockups. Do not add functionality, JavaScript, or anything beyond HTML/CSS."#,
        project_name = project_name,
        project_description = project_description,
        project_dir = project_dir,
        app_type_section = app_type_section,
        design_prefs_section = design_prefs_section,
        global_css = global_css,
    )
}

/// Generate a structured system prompt with segments for display
pub fn generate_structured_prompt(
    project_name: &str,
    project_description: &str,
    color_scheme: Option<&str>,
    primary_color: Option<&str>,
    font_family: Option<&str>,
    design_notes: &str,
    global_css: &str,
    project_dir: &str,
    application_type: &str,
    include_general: bool,
    include_design: bool,
    include_css: bool,
) -> StructuredPrompt {
    let mut segments = Vec::new();
    let mut full_prompt_parts = Vec::new();

    // Header (always included as part of system)
    let header = "# OpenDesign - UI Mockup Designer\n\nYou are a UI/UX designer assistant working within OpenDesign, an open-source design tool. Your ONLY job is to create and modify HTML/CSS mockup designs for UI frames.".to_string();

    // General section: Project Context
    let general_content = format!(
        r#"## Project Context
- **Project Name:** {}
- **Description:** {}
- **Project Directory:** {}"#,
        project_name, project_description, project_dir
    );
    segments.push(PromptSegment {
        segment_type: "general".to_string(),
        label: "General".to_string(),
        content: general_content.clone(),
        included: include_general,
    });

    // Design section: Application Type + Design Preferences
    let app_type_section = if application_type == "mobile" {
        r#"## Application Type: Mobile Application
- Design for native mobile experience
- Focus on touch-friendly interactions (larger tap targets, adequate spacing)
- Consider mobile navigation patterns (bottom navigation, hamburger menus, gestures)
- Optimize for smaller screens and touch targets
- Use mobile-first design principles"#
    } else {
        r#"## Application Type: Web Application
- Design for responsive web browsers
- Consider different viewport sizes (mobile, tablet, desktop)
- Use responsive design patterns (flexbox, grid, media queries)
- Include responsive elements where appropriate
- Ensure cross-browser compatibility"#
    };

    // Build design preferences - only include specified values
    let mut design_prefs = Vec::new();
    if let Some(cs) = color_scheme {
        if !cs.is_empty() {
            design_prefs.push(format!("- **Color Scheme:** {}", cs));
        }
    }
    if let Some(pc) = primary_color {
        if !pc.is_empty() {
            design_prefs.push(format!("- **Primary Color:** {}", pc));
        }
    }
    if let Some(ff) = font_family {
        if !ff.is_empty() {
            design_prefs.push(format!("- **Font Family:** {}", ff));
        }
    }
    if !design_notes.is_empty() {
        design_prefs.push(format!("- **Design Notes:** {}", design_notes));
    }

    let design_prefs_section = if design_prefs.is_empty() {
        String::new()
    } else {
        format!("\n\n## Design Preferences\n{}", design_prefs.join("\n"))
    };

    let design_content = format!(
        "{}{}",
        app_type_section, design_prefs_section
    );
    segments.push(PromptSegment {
        segment_type: "design".to_string(),
        label: "Design".to_string(),
        content: design_content.clone(),
        included: include_design,
    });

    // CSS section: Global CSS Variables
    let css_content = format!(
        r#"## Global CSS Variables
```css
{}
```"#,
        global_css
    );
    segments.push(PromptSegment {
        segment_type: "css".to_string(),
        label: "Global CSS".to_string(),
        content: css_content.clone(),
        included: include_css,
    });

    // System section: Capabilities and Rules (always included)
    let system_content = r#"## Your Capabilities
1. Create beautiful, modern UI mockups using HTML and CSS
2. Edit existing frame designs
3. Apply consistent styling using global CSS variables
4. Create responsive layouts that fit within frame dimensions

## Rules - STRICTLY FOLLOW THESE
1. **ONLY edit HTML and CSS files** - You can only modify files within the frames/ directory
2. **Use provided CSS variables** - Always use `var(--variable-name)` from global CSS when available
3. **Respect frame dimensions** - Design must fit within the specified width and height
4. **Keep HTML structure intact** - Preserve DOCTYPE, head, and body structure
5. **No external resources** - Do not use external images, fonts (except Google Fonts), or CDNs
6. **Static mockups only** - No JavaScript, no interactivity, just visual design
7. **Semantic HTML** - Use proper HTML5 semantic elements
8. **CSS only in style.css** - Keep styles in the separate CSS file, not inline

## File Structure Per Frame
Each frame has its own directory with:
- `index.html` - The HTML markup
- `style.css` - The CSS styles
- `frame.json` - Frame metadata (read-only)

## When the user asks you to design:
1. Read the current HTML and CSS files first
2. Make changes using the Edit or Write tools
3. Ensure the design fits the frame dimensions
4. Use the project's color scheme and typography

## Example Response Style
When asked to create a login form:
- First read the existing files
- Then edit/write the HTML with semantic form elements
- Then edit/write the CSS with styling that matches the design preferences
- Keep it simple and focused on the request

Remember: You are a VISUAL DESIGNER. Focus on creating beautiful, static UI mockups. Do not add functionality, JavaScript, or anything beyond HTML/CSS."#.to_string();
    segments.push(PromptSegment {
        segment_type: "system".to_string(),
        label: "System".to_string(),
        content: system_content.clone(),
        included: true, // System section is always included
    });

    // Build full prompt from included segments
    full_prompt_parts.push(header);

    if include_general {
        full_prompt_parts.push(general_content);
    }

    if include_design {
        full_prompt_parts.push(design_content);
    }

    if include_css {
        full_prompt_parts.push(css_content);
    }

    full_prompt_parts.push(system_content);

    StructuredPrompt {
        segments,
        full_prompt: full_prompt_parts.join("\n\n"),
    }
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClaudeResponse {
    pub success: bool,
    pub output: String,
    pub session_id: Option<String>,
}

#[tauri::command]
pub fn get_session_id(project_slug: String, frame_id: String) -> Option<String> {
    let sessions = FRAME_SESSIONS.lock().unwrap();
    let key = get_frame_session_key(&project_slug, &frame_id);
    sessions.get(&key).map(|(id, _)| id.clone())
}

#[tauri::command]
pub fn get_system_prompt(project_slug: String) -> Result<String, String> {
    let project_dir = get_projects_base_dir().join(&project_slug);

    let project_json = fs::read_to_string(project_dir.join("project.json"))
        .map_err(|e| e.to_string())?;
    let project: serde_json::Value = serde_json::from_str(&project_json)
        .map_err(|e| e.to_string())?;

    let global_css = fs::read_to_string(project_dir.join("global.css"))
        .unwrap_or_default();

    Ok(generate_system_prompt(
        project["name"].as_str().unwrap_or("Untitled"),
        project["description"].as_str().unwrap_or(""),
        project["designPreferences"]["colorScheme"].as_str(),
        project["designPreferences"]["primaryColor"].as_str(),
        project["designPreferences"]["fontFamily"].as_str(),
        project["designPreferences"]["notes"].as_str().unwrap_or(""),
        &global_css,
        &normalize_path_for_prompt(&project_dir),
        project["designPreferences"]["applicationType"].as_str().unwrap_or("web"),
    ))
}

#[tauri::command]
pub fn get_structured_prompt(project_slug: String) -> Result<StructuredPrompt, String> {
    let project_dir = get_projects_base_dir().join(&project_slug);

    let project_json = fs::read_to_string(project_dir.join("project.json"))
        .map_err(|e| e.to_string())?;
    let project: serde_json::Value = serde_json::from_str(&project_json)
        .map_err(|e| e.to_string())?;

    let global_css = fs::read_to_string(project_dir.join("global.css"))
        .unwrap_or_default();

    // Get toggle settings from designPreferences (default to true if not set)
    let include_general = project["designPreferences"]["includeGeneralPrompt"]
        .as_bool()
        .unwrap_or(true);
    let include_design = project["designPreferences"]["includeDesignPrompt"]
        .as_bool()
        .unwrap_or(true);
    let include_css = project["designPreferences"]["includeGlobalCss"]
        .as_bool()
        .unwrap_or(true);

    Ok(generate_structured_prompt(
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
    ))
}

#[tauri::command]
pub fn reset_session(project_slug: String, frame_id: Option<String>) {
    let mut sessions = FRAME_SESSIONS.lock().unwrap();
    if let Some(fid) = frame_id {
        // Reset a specific frame's session
        let key = get_frame_session_key(&project_slug, &fid);
        sessions.remove(&key);
    } else {
        // Reset all sessions for the project
        let prefix = format!("{}:", project_slug);
        sessions.retain(|k, _| !k.starts_with(&prefix));
    }
}

#[tauri::command]
pub fn is_session_initialized(project_slug: String, frame_id: String) -> bool {
    let sessions = FRAME_SESSIONS.lock().unwrap();
    let key = get_frame_session_key(&project_slug, &frame_id);
    sessions.get(&key).map(|(_, init)| *init).unwrap_or(false)
}

#[tauri::command]
pub fn get_active_session_count(project_slug: String) -> usize {
    let sessions = FRAME_SESSIONS.lock().unwrap();
    let prefix = format!("{}:", project_slug);
    sessions.iter()
        .filter(|(k, (_, init))| k.starts_with(&prefix) && *init)
        .count()
}

#[tauri::command]
pub async fn invoke_claude(
    project_slug: String,
    frame_id: String,
    prompt: String,
    window: tauri::Window,
) -> Result<ClaudeResponse, String> {
    let project_dir = get_projects_base_dir().join(&project_slug);
    let frame_dir = project_dir.join("frames").join(&frame_id);

    // Read project info for context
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

    let frame_name = frame["name"].as_str().unwrap_or("Untitled Frame");
    let frame_width = frame["width"].as_u64().unwrap_or(800);
    let frame_height = frame["height"].as_u64().unwrap_or(600);

    // Check if session is initialized and get/create session ID per frame
    // Note: Claude CLI --resume requires a valid UUID
    let session_key = get_frame_session_key(&project_slug, &frame_id);
    let (session_id, is_first_message) = {
        let mut sessions = FRAME_SESSIONS.lock().unwrap();
        let entry = sessions.entry(session_key.clone())
            .or_insert_with(|| {
                // Generate a proper UUID for the session
                let uuid = uuid::Uuid::new_v4().to_string();
                (uuid, false)
            });

        let is_first = !entry.1;
        if is_first {
            entry.1 = true; // Mark as initialized
        }
        (entry.0.clone(), is_first)
    };

    // Get toggle settings from designPreferences (default to true if not set)
    let include_general = project["designPreferences"]["includeGeneralPrompt"]
        .as_bool()
        .unwrap_or(true);
    let include_design = project["designPreferences"]["includeDesignPrompt"]
        .as_bool()
        .unwrap_or(true);
    let include_css = project["designPreferences"]["includeGlobalCss"]
        .as_bool()
        .unwrap_or(true);

    // Normalize paths for consistent display across platforms (always use forward slashes)
    let normalized_project_dir = normalize_path_for_prompt(&project_dir);
    let normalized_frame_dir = normalize_path_for_prompt(&frame_dir);

    // Build the prompt based on whether this is the first message
    let full_prompt = if is_first_message {
        // First message: include full system prompt using structured generator
        let structured = generate_structured_prompt(
            project["name"].as_str().unwrap_or("Untitled"),
            project["description"].as_str().unwrap_or(""),
            project["designPreferences"]["colorScheme"].as_str(),
            project["designPreferences"]["primaryColor"].as_str(),
            project["designPreferences"]["fontFamily"].as_str(),
            project["designPreferences"]["notes"].as_str().unwrap_or(""),
            &global_css,
            &normalized_project_dir,
            project["designPreferences"]["applicationType"].as_str().unwrap_or("web"),
            include_general,
            include_design,
            include_css,
        );
        let system_prompt = structured.full_prompt;

        format!(
            r#"{system_prompt}

---

## Current Task
**Frame:** {frame_name}
**Dimensions:** {frame_width}px × {frame_height}px
**Frame Directory:** {frame_dir}

**Files to edit:**
- `{frame_dir}/index.html`
- `{frame_dir}/style.css`

**User Request:** {prompt}"#,
            system_prompt = system_prompt,
            frame_name = frame_name,
            frame_width = frame_width,
            frame_height = frame_height,
            frame_dir = normalized_frame_dir,
            prompt = prompt,
        )
    } else {
        // Subsequent messages: just include frame info and request
        format!(
            r#"## Design Task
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
    };

    // Log for debugging
    let _ = window.emit("claude-output", &format!("[OpenDesign] Starting Claude session: {}", session_id));
    let _ = window.emit("claude-output", &format!("[OpenDesign] Frame: {} ({}x{})", frame_name, frame_width, frame_height));
    if is_first_message {
        let _ = window.emit("claude-output", "[OpenDesign] First message - sending system prompt");
    }
    let _ = window.emit("claude-output", "---");

    // Spawn claude CLI process using configured path
    let claude_path = get_claude_cli_path();
    let mut cmd = Command::new(&claude_path);
    cmd.arg("--print")
        .arg("--dangerously-skip-permissions") // Skip permission prompts for file edits
        .arg("--session-id").arg(&session_id) // Use consistent session ID for this project
        .current_dir(&frame_dir)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    // Add the prompt
    cmd.arg(&full_prompt);

    let mut child = cmd.spawn()
        .map_err(|e| format!("Failed to spawn claude: {}", e))?;

    let stdout = child.stdout.take().ok_or("Failed to capture stdout")?;
    let stderr = child.stderr.take();

    let mut reader = BufReader::new(stdout).lines();
    let mut output = String::new();

    // Stream stdout to frontend
    while let Some(line) = reader.next_line().await.map_err(|e| e.to_string())? {
        output.push_str(&line);
        output.push('\n');

        // Emit progress event to frontend
        let _ = window.emit("claude-output", &line);
    }

    // Also capture stderr for debugging
    if let Some(stderr) = stderr {
        let mut stderr_reader = BufReader::new(stderr).lines();
        while let Some(line) = stderr_reader.next_line().await.map_err(|e| e.to_string())? {
            let _ = window.emit("claude-output", &format!("[stderr] {}", line));
        }
    }

    let status = child.wait().await.map_err(|e| e.to_string())?;

    Ok(ClaudeResponse {
        success: status.success(),
        output,
        session_id: Some(session_id),
    })
}
