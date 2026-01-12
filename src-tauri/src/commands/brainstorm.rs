use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::process::Stdio;
use tauri::Emitter;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;

use super::settings::{get_base_dir, get_claude_cli_path};

fn get_projects_base_dir() -> PathBuf {
    get_base_dir().join("projects")
}

// ==========================================
// Brainstorm Data Types
// ==========================================

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ColorPalette {
    pub primary: String,
    pub secondary: String,
    pub accent: String,
    pub background: String,
    pub surface: String,
    pub text: String,
    pub text_muted: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Typography {
    pub heading_font: String,
    pub body_font: String,
    pub scale: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DesignLanguage {
    pub id: String,
    pub name: String,
    pub description: String,
    pub aesthetic: String,
    pub color_palette: ColorPalette,
    pub typography: Typography,
    pub spacing: String,
    pub border_radius: String,
    pub shadows: String,
    pub design_notes: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PagePrompt {
    pub id: String,
    pub name: String,
    pub slug: String,
    pub description: String,
    pub prompt_text: String,
    pub page_type: String,
    pub design_language_id: Option<String>,
    pub is_generated: bool,
    pub is_edited: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BrainstormConfig {
    pub alternatives_count: u8,
    pub app_type: String,
    pub reserved_aesthetics: Vec<String>,
    pub about_project: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BrainstormData {
    pub config: Option<BrainstormConfig>,
    pub design_languages: Vec<DesignLanguage>,
    pub selected_design_language_id: Option<String>,
    pub page_prompts: Vec<PagePrompt>,
    pub suggested_pages: Vec<String>,
    pub last_generated_at: Option<String>,
}

impl Default for BrainstormData {
    fn default() -> Self {
        Self {
            config: None,
            design_languages: vec![],
            selected_design_language_id: None,
            page_prompts: vec![],
            suggested_pages: vec![],
            last_generated_at: None,
        }
    }
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClaudeResponse {
    pub success: bool,
    pub output: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrainstormContext {
    pub config: Option<BrainstormConfig>,
    pub design_language: Option<DesignLanguage>,
    pub page_name: Option<String>,
    pub existing_prompt: Option<String>,
    pub refinement_request: Option<String>,
}

// ==========================================
// Commands
// ==========================================

#[tauri::command]
pub fn get_brainstorm_data(project_slug: String) -> Result<Option<BrainstormData>, String> {
    let brainstorm_file = get_projects_base_dir()
        .join(&project_slug)
        .join("brainstorm.json");

    if !brainstorm_file.exists() {
        return Ok(None);
    }

    let content = fs::read_to_string(&brainstorm_file).map_err(|e| e.to_string())?;
    let data: BrainstormData = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    Ok(Some(data))
}

#[tauri::command]
pub fn save_brainstorm_data(project_slug: String, data: BrainstormData) -> Result<(), String> {
    let project_dir = get_projects_base_dir().join(&project_slug);

    if !project_dir.exists() {
        return Err(format!("Project '{}' not found", project_slug));
    }

    let brainstorm_file = project_dir.join("brainstorm.json");
    let json = serde_json::to_string_pretty(&data).map_err(|e| e.to_string())?;
    fs::write(&brainstorm_file, json).map_err(|e| e.to_string())?;
    Ok(())
}

fn generate_design_languages_prompt(config: &BrainstormConfig, project_name: &str, project_description: &str) -> String {
    let aesthetics_list = config.reserved_aesthetics.join(", ");

    let about_context = if let Some(ref about) = config.about_project {
        if !about.is_empty() {
            format!("\n- **About:** {}", about)
        } else {
            String::new()
        }
    } else {
        String::new()
    };

    format!(
        r##"# Task: Generate Design Language Alternatives

You are a UI/UX design consultant helping create design language alternatives for a project.

## Project Context
- **Name:** {project_name}
- **Description:** {project_description}
- **Application Type:** {app_type}{about_context}

## Configuration
- **Number of Alternatives:** {count}
- **Reserved Aesthetics:** {aesthetics_list} (use these as starting points for each alternative)

## Instructions
Generate exactly {count} distinct design language alternative(s). Each should be cohesive, unique, and based on one of the reserved aesthetics.

For each alternative, provide:
1. A memorable name (2-3 words)
2. A brief description (1-2 sentences)
3. The aesthetic it's based on
4. Color palette (7 colors as hex values)
5. Typography recommendations
6. Spacing philosophy
7. Border radius style
8. Shadow style
9. Design notes (key principles)

## Output Format
Respond ONLY with a valid JSON array, no other text:
[
  {{
    "name": "Clean Minimal",
    "description": "A clean and focused design with ample whitespace",
    "aesthetic": "minimalist",
    "colorPalette": {{
      "primary": "#3B82F6",
      "secondary": "#6366F1",
      "accent": "#F59E0B",
      "background": "#FFFFFF",
      "surface": "#F9FAFB",
      "text": "#111827",
      "textMuted": "#6B7280"
    }},
    "typography": {{
      "headingFont": "Inter",
      "bodyFont": "Inter",
      "scale": "default"
    }},
    "spacing": "relaxed",
    "borderRadius": "medium",
    "shadows": "subtle",
    "designNotes": "Focus on content with minimal distractions. Use whitespace generously."
  }}
]"##,
        project_name = project_name,
        project_description = project_description,
        app_type = config.app_type,
        about_context = about_context,
        count = config.alternatives_count,
        aesthetics_list = aesthetics_list,
    )
}

fn generate_page_suggestions_prompt(config: &BrainstormConfig, design_language: Option<&DesignLanguage>, project_name: &str, project_description: &str) -> String {
    let design_context = if let Some(dl) = design_language {
        format!("\n## Selected Design Language\n- **Name:** {}\n- **Aesthetic:** {}\n- **Description:** {}", dl.name, dl.aesthetic, dl.description)
    } else {
        String::new()
    };

    let about_context = if let Some(ref about) = config.about_project {
        if !about.is_empty() {
            format!("\n## About the Project\n{}", about)
        } else {
            String::new()
        }
    } else {
        String::new()
    };

    format!(
        r#"# Task: Analyze and Suggest Pages for Application

You are a product designer analyzing what pages are needed for this application.

## Project Context
- **Name:** {project_name}
- **Description:** {project_description}
- **Application Type:** {app_type}
{about_context}
{design_context}

## Instructions

First, think through the application requirements:

1. **Core Purpose**: What is the main goal of this application? What problem does it solve?

2. **User Journeys**: Consider the key user flows:
   - How do users discover and enter the app?
   - What are the main tasks users need to accomplish?
   - What secondary features support the core experience?
   - How do users manage their account and preferences?

3. **Feature Analysis**: Based on the app type ({app_type}) and description, identify:
   - Essential pages that every user will need
   - Feature-specific pages for core functionality
   - Supporting pages (settings, help, legal, etc.)
   - Any unique pages specific to this application's domain

4. **Completeness Check**: Ensure you haven't missed:
   - Authentication flows (if applicable)
   - Error/empty states
   - Onboarding (if needed)
   - Admin or management pages (if applicable)

After analyzing, provide a comprehensive list of ALL pages this application needs.
- A simple app might need 5-8 pages
- A moderate app might need 10-15 pages
- A complex app might need 15-25+ pages

Do not artificially limit or pad the list. Include exactly what's needed - no more, no less.

## Output Format
Respond ONLY with a valid JSON object containing your analysis summary and the complete page list:
{{
  "analysis": "Brief 1-2 sentence summary of the app's scope and complexity",
  "pages": [
    "Landing Page",
    "Sign In",
    "Dashboard",
    ... all necessary pages
  ]
}}"#,
        app_type = config.app_type,
        project_name = project_name,
        project_description = project_description,
        about_context = about_context,
        design_context = design_context,
    )
}

fn generate_page_prompt_prompt(config: &BrainstormConfig, design_language: Option<&DesignLanguage>, page_name: &str, project_name: &str, project_description: &str) -> String {
    let design_context = if let Some(dl) = design_language {
        format!(
            r#"
## Design Language
- **Name:** {}
- **Aesthetic:** {}
- **Description:** {}
- **Colors:** Primary: {}, Secondary: {}, Accent: {}, Background: {}, Surface: {}, Text: {}, Text Muted: {}
- **Typography:** Heading: {}, Body: {}, Scale: {}
- **Spacing:** {}
- **Border Radius:** {}
- **Shadows:** {}
- **Notes:** {}"#,
            dl.name, dl.aesthetic, dl.description,
            dl.color_palette.primary, dl.color_palette.secondary, dl.color_palette.accent,
            dl.color_palette.background, dl.color_palette.surface, dl.color_palette.text, dl.color_palette.text_muted,
            dl.typography.heading_font, dl.typography.body_font, dl.typography.scale,
            dl.spacing, dl.border_radius, dl.shadows, dl.design_notes
        )
    } else {
        String::new()
    };

    let about_context = if let Some(ref about) = config.about_project {
        if !about.is_empty() {
            format!("\n- **About:** {}", about)
        } else {
            String::new()
        }
    } else {
        String::new()
    };

    format!(
        r#"# Task: Generate Design Prompt for Page

Create a detailed design prompt for the "{page_name}" page of this application.

## Project Context
- **Name:** {project_name}
- **Description:** {project_description}
- **Application Type:** {app_type}{about_context}
{design_context}

## Instructions
Generate a comprehensive prompt that another AI (Claude) will use to create the HTML/CSS mockup.
The prompt should:
1. Describe the purpose and user goals for this page
2. List key components/sections needed
3. Reference the design language (colors, typography, spacing)
4. Suggest layout approach
5. Include any specific UI patterns appropriate for the page type

Be detailed and specific so the design can be implemented directly.

## Output Format
Respond ONLY with a valid JSON object, no other text:
{{
  "name": "{page_name}",
  "slug": "page-slug",
  "description": "Brief description of the page purpose",
  "pageType": "landing|auth|dashboard|form|list|detail|settings|error|other",
  "promptText": "Full detailed prompt text for Claude to create the page design..."
}}"#,
        page_name = page_name,
        project_name = project_name,
        project_description = project_description,
        app_type = config.app_type,
        about_context = about_context,
        design_context = design_context,
    )
}

fn generate_refine_prompt_prompt(existing_prompt: &str, refinement_request: &str) -> String {
    format!(
        r#"# Task: Refine Design Prompt

The user wants to modify the following page prompt.

## Current Prompt
{existing_prompt}

## User's Refinement Request
{refinement_request}

## Instructions
Update the prompt based on the user's request while maintaining:
1. The overall structure and purpose
2. Design language consistency
3. Appropriate level of detail

## Output Format
Respond ONLY with a valid JSON object, no other text:
{{
  "promptText": "Updated full prompt text..."
}}"#,
        existing_prompt = existing_prompt,
        refinement_request = refinement_request,
    )
}

#[tauri::command]
pub async fn invoke_claude_brainstorm(
    project_slug: String,
    brainstorm_type: String,
    context: BrainstormContext,
    window: tauri::Window,
) -> Result<ClaudeResponse, String> {
    let project_dir = get_projects_base_dir().join(&project_slug);

    // Read project info for context
    let project_json = fs::read_to_string(project_dir.join("project.json"))
        .map_err(|e| e.to_string())?;
    let project: serde_json::Value = serde_json::from_str(&project_json)
        .map_err(|e| e.to_string())?;

    let project_name = project["name"].as_str().unwrap_or("Untitled");
    let project_description = project["description"].as_str().unwrap_or("");

    // Build the appropriate prompt based on brainstorm_type
    let prompt = match brainstorm_type.as_str() {
        "design_languages" => {
            let config = context.config.ok_or("Config required for design_languages")?;
            generate_design_languages_prompt(&config, project_name, project_description)
        }
        "page_suggestions" => {
            let config = context.config.ok_or("Config required for page_suggestions")?;
            generate_page_suggestions_prompt(&config, context.design_language.as_ref(), project_name, project_description)
        }
        "page_prompt" => {
            let config = context.config.ok_or("Config required for page_prompt")?;
            let page_name = context.page_name.ok_or("Page name required for page_prompt")?;
            generate_page_prompt_prompt(&config, context.design_language.as_ref(), &page_name, project_name, project_description)
        }
        "refine_prompt" => {
            let existing = context.existing_prompt.ok_or("Existing prompt required for refine_prompt")?;
            let refinement = context.refinement_request.ok_or("Refinement request required for refine_prompt")?;
            generate_refine_prompt_prompt(&existing, &refinement)
        }
        _ => return Err(format!("Unknown brainstorm type: {}", brainstorm_type)),
    };

    // Log for debugging
    let _ = window.emit("claude-brainstorm-output", &format!("[Brainstorm] Type: {}", brainstorm_type));
    let _ = window.emit("claude-brainstorm-output", "[Brainstorm] Starting Claude...");

    // Spawn claude CLI process
    let claude_path = get_claude_cli_path();
    let mut cmd = Command::new(&claude_path);
    cmd.arg("--print")
        .arg("--output-format").arg("text")
        .current_dir(&project_dir)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    // Add the prompt
    cmd.arg(&prompt);

    let mut child = cmd.spawn()
        .map_err(|e| format!("Failed to spawn claude: {}", e))?;

    let stdout = child.stdout.take().ok_or("Failed to capture stdout")?;
    let stderr = child.stderr.take();

    let mut reader = BufReader::new(stdout).lines();
    let mut output = String::new();

    // Stream stdout
    while let Some(line) = reader.next_line().await.map_err(|e| e.to_string())? {
        output.push_str(&line);
        output.push('\n');
        let _ = window.emit("claude-brainstorm-output", &line);
    }

    // Also capture stderr for debugging
    if let Some(stderr) = stderr {
        let mut stderr_reader = BufReader::new(stderr).lines();
        while let Some(line) = stderr_reader.next_line().await.map_err(|e| e.to_string())? {
            let _ = window.emit("claude-brainstorm-output", &format!("[stderr] {}", line));
        }
    }

    let status = child.wait().await.map_err(|e| e.to_string())?;

    // Try to extract JSON from the output
    let json_output = extract_json_from_output(&output);

    Ok(ClaudeResponse {
        success: status.success(),
        output: json_output,
    })
}

/// Extract JSON from Claude's output, handling markdown code blocks
fn extract_json_from_output(output: &str) -> String {
    let trimmed = output.trim();

    // Check if output is wrapped in markdown code block
    if trimmed.starts_with("```json") {
        if let Some(end) = trimmed.rfind("```") {
            let start = "```json".len();
            if end > start {
                return trimmed[start..end].trim().to_string();
            }
        }
    } else if trimmed.starts_with("```") {
        if let Some(end) = trimmed.rfind("```") {
            let start = trimmed.find('\n').unwrap_or(3) + 1;
            if end > start {
                return trimmed[start..end].trim().to_string();
            }
        }
    }

    // Try to find JSON array or object
    if let Some(start) = trimmed.find('[') {
        if let Some(end) = trimmed.rfind(']') {
            return trimmed[start..=end].to_string();
        }
    }

    if let Some(start) = trimmed.find('{') {
        if let Some(end) = trimmed.rfind('}') {
            return trimmed[start..=end].to_string();
        }
    }

    // Return as-is if no JSON found
    trimmed.to_string()
}
