use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::PathBuf;
use tauri::Emitter;
use uuid::Uuid;

use super::settings::{create_provider, get_base_dir, get_settings};
use crate::providers::{InvokeConfig, SessionContext};

fn get_projects_base_dir() -> PathBuf {
    get_base_dir().join("projects")
}

// ==========================================
// Style Control Data Types
// ==========================================

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ExtractedColorUsage {
    pub primary: Vec<String>,
    pub secondary: Vec<String>,
    pub background: Vec<String>,
    pub text: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FontSizeUsage {
    pub value: String,
    pub usage: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ExtractedTypography {
    pub font_families: Vec<String>,
    pub font_sizes: Vec<FontSizeUsage>,
    pub font_weights: Vec<String>,
    pub line_heights: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ExtractedSpacing {
    pub padding: Vec<String>,
    pub margin: Vec<String>,
    pub gaps: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ExtractedCorners {
    pub border_radius: Vec<String>,
    pub default_radius: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PersistentElement {
    pub r#type: String, // header, footer, nav, sidebar
    pub html: String,
    pub css: String,
    pub source_frame_id: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct StyleControl {
    pub id: String,
    pub name: String,
    pub description: String,
    pub colors: ExtractedColorUsage,
    pub typography: ExtractedTypography,
    pub spacing: ExtractedSpacing,
    pub corners: ExtractedCorners,
    pub alignment: Vec<String>,
    pub shadows: Vec<String>,
    pub persistent_elements: Vec<PersistentElement>,
    pub prompt_instructions: String,
    pub css_variables: String,
    pub source_frame_ids: Vec<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct StyleControlData {
    pub styles: Vec<StyleControl>,
    pub selected_style_id: Option<String>,
}

impl Default for StyleControlData {
    fn default() -> Self {
        Self {
            styles: vec![],
            selected_style_id: None,
        }
    }
}

// ==========================================
// CSS Parsing Utilities
// ==========================================

fn extract_css_values(css: &str, property: &str) -> Vec<String> {
    let pattern = format!(r"{}:\s*([^;}}]+)", regex::escape(property));
    let re = Regex::new(&pattern).unwrap();
    let mut values: HashSet<String> = HashSet::new();

    for cap in re.captures_iter(css) {
        if let Some(value) = cap.get(1) {
            let v = value.as_str().trim().to_string();
            if !v.is_empty() && v != "inherit" && v != "initial" && v != "unset" {
                values.insert(v);
            }
        }
    }

    values.into_iter().collect()
}

fn extract_colors_from_css(css: &str) -> Vec<String> {
    let mut colors: HashSet<String> = HashSet::new();

    // Match hex colors
    let hex_re = Regex::new(r"#[0-9A-Fa-f]{3,8}\b").unwrap();
    for cap in hex_re.find_iter(css) {
        colors.insert(cap.as_str().to_uppercase());
    }

    // Match rgb/rgba colors
    let rgb_re = Regex::new(r"rgba?\([^)]+\)").unwrap();
    for cap in rgb_re.find_iter(css) {
        colors.insert(cap.as_str().to_string());
    }

    // Match hsl/hsla colors
    let hsl_re = Regex::new(r"hsla?\([^)]+\)").unwrap();
    for cap in hsl_re.find_iter(css) {
        colors.insert(cap.as_str().to_string());
    }

    colors.into_iter().collect()
}

fn categorize_colors(colors: &[String]) -> ExtractedColorUsage {
    // Simple heuristic categorization - Claude will refine this
    let mut primary = Vec::new();
    let mut secondary = Vec::new();
    let mut background = Vec::new();
    let mut text = Vec::new();

    for color in colors {
        let lower = color.to_lowercase();
        // Very simple heuristics - we'll let Claude refine
        if lower.contains("fff") || lower.contains("white") || lower == "#ffffff" {
            background.push(color.clone());
        } else if lower.contains("000") || lower.contains("111") || lower.contains("222") {
            text.push(color.clone());
        } else if primary.len() < 2 {
            primary.push(color.clone());
        } else {
            secondary.push(color.clone());
        }
    }

    ExtractedColorUsage {
        primary,
        secondary,
        background,
        text,
    }
}

fn extract_persistent_elements(html: &str, css: &str, frame_id: &str) -> Vec<PersistentElement> {
    let mut elements = Vec::new();

    // Look for header elements
    let header_re = Regex::new(r"<header[^>]*>[\s\S]*?</header>").unwrap();
    if let Some(cap) = header_re.find(html) {
        elements.push(PersistentElement {
            r#type: "header".to_string(),
            html: cap.as_str().to_string(),
            css: extract_related_css(css, "header"),
            source_frame_id: frame_id.to_string(),
        });
    }

    // Look for footer elements
    let footer_re = Regex::new(r"<footer[^>]*>[\s\S]*?</footer>").unwrap();
    if let Some(cap) = footer_re.find(html) {
        elements.push(PersistentElement {
            r#type: "footer".to_string(),
            html: cap.as_str().to_string(),
            css: extract_related_css(css, "footer"),
            source_frame_id: frame_id.to_string(),
        });
    }

    // Look for nav elements
    let nav_re = Regex::new(r"<nav[^>]*>[\s\S]*?</nav>").unwrap();
    if let Some(cap) = nav_re.find(html) {
        elements.push(PersistentElement {
            r#type: "nav".to_string(),
            html: cap.as_str().to_string(),
            css: extract_related_css(css, "nav"),
            source_frame_id: frame_id.to_string(),
        });
    }

    // Look for aside/sidebar elements
    let aside_re = Regex::new(r"<aside[^>]*>[\s\S]*?</aside>").unwrap();
    if let Some(cap) = aside_re.find(html) {
        elements.push(PersistentElement {
            r#type: "sidebar".to_string(),
            html: cap.as_str().to_string(),
            css: extract_related_css(css, "aside"),
            source_frame_id: frame_id.to_string(),
        });
    }

    // Also look for class-based patterns
    let sidebar_class_re = Regex::new(r#"<div[^>]*class="[^"]*sidebar[^"]*"[^>]*>[\s\S]*?</div>"#).unwrap();
    if let Some(cap) = sidebar_class_re.find(html) {
        if !elements.iter().any(|e| e.r#type == "sidebar") {
            elements.push(PersistentElement {
                r#type: "sidebar".to_string(),
                html: cap.as_str().to_string(),
                css: extract_related_css(css, "sidebar"),
                source_frame_id: frame_id.to_string(),
            });
        }
    }

    elements
}

fn extract_related_css(css: &str, element_type: &str) -> String {
    let mut related_rules = Vec::new();

    // Match rules that contain the element type
    let rule_re = Regex::new(r"([^{}]+)\{([^{}]+)\}").unwrap();
    for cap in rule_re.captures_iter(css) {
        if let (Some(selector), Some(rules)) = (cap.get(1), cap.get(2)) {
            let sel = selector.as_str().trim().to_lowercase();
            if sel.contains(element_type) {
                related_rules.push(format!("{} {{ {} }}", selector.as_str().trim(), rules.as_str().trim()));
            }
        }
    }

    related_rules.join("\n\n")
}

fn find_most_common(values: &[String]) -> String {
    if values.is_empty() {
        return "0".to_string();
    }

    let mut counts: HashMap<&String, usize> = HashMap::new();
    for v in values {
        *counts.entry(v).or_insert(0) += 1;
    }

    counts
        .into_iter()
        .max_by_key(|(_, count)| *count)
        .map(|(v, _)| v.clone())
        .unwrap_or_else(|| values[0].clone())
}

// ==========================================
// Commands
// ==========================================

#[tauri::command]
pub fn get_style_controls(project_slug: String) -> Result<Option<StyleControlData>, String> {
    let style_file = get_projects_base_dir()
        .join(&project_slug)
        .join("style-controls.json");

    if !style_file.exists() {
        return Ok(None);
    }

    let content = fs::read_to_string(&style_file).map_err(|e| e.to_string())?;
    let data: StyleControlData = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    Ok(Some(data))
}

#[tauri::command]
pub fn save_style_controls(project_slug: String, data: StyleControlData) -> Result<(), String> {
    let project_dir = get_projects_base_dir().join(&project_slug);

    if !project_dir.exists() {
        return Err(format!("Project '{}' not found", project_slug));
    }

    let style_file = project_dir.join("style-controls.json");
    let json = serde_json::to_string_pretty(&data).map_err(|e| e.to_string())?;
    fs::write(&style_file, json).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn extract_style_from_frames(
    project_slug: String,
    frame_ids: Vec<String>,
    window: tauri::Window,
) -> Result<StyleControl, String> {
    let _ = window.emit("style-extraction-progress", "Starting style extraction...");

    let project_dir = get_projects_base_dir().join(&project_slug);
    let frames_dir = project_dir.join("frames");

    if !frames_dir.exists() {
        return Err("Frames directory not found".to_string());
    }

    // Collect HTML and CSS from all selected frames
    let mut all_html = String::new();
    let mut all_css = String::new();
    let mut all_persistent_elements: Vec<PersistentElement> = Vec::new();

    for frame_id in &frame_ids {
        let frame_dir = frames_dir.join(frame_id);
        let html_path = frame_dir.join("index.html");
        let css_path = frame_dir.join("style.css");

        if html_path.exists() {
            let html = fs::read_to_string(&html_path).map_err(|e| e.to_string())?;
            all_html.push_str(&html);
            all_html.push_str("\n\n");

            // Extract persistent elements from HTML
            if css_path.exists() {
                let css = fs::read_to_string(&css_path).map_err(|e| e.to_string())?;
                let elements = extract_persistent_elements(&html, &css, frame_id);
                all_persistent_elements.extend(elements);
            }
        }

        if css_path.exists() {
            let css = fs::read_to_string(&css_path).map_err(|e| e.to_string())?;
            all_css.push_str(&css);
            all_css.push_str("\n\n");
        }
    }

    let _ = window.emit("style-extraction-progress", "Parsing CSS patterns...");

    // Extract CSS patterns
    let colors = extract_colors_from_css(&all_css);
    let categorized_colors = categorize_colors(&colors);

    let font_families = extract_css_values(&all_css, "font-family");
    let font_sizes = extract_css_values(&all_css, "font-size");
    let font_weights = extract_css_values(&all_css, "font-weight");
    let line_heights = extract_css_values(&all_css, "line-height");

    let padding = extract_css_values(&all_css, "padding");
    let margin = extract_css_values(&all_css, "margin");
    let gaps = extract_css_values(&all_css, "gap");

    let border_radius = extract_css_values(&all_css, "border-radius");
    let default_radius = find_most_common(&border_radius);

    let shadows = extract_css_values(&all_css, "box-shadow");

    // Extract alignment patterns
    let justify_content = extract_css_values(&all_css, "justify-content");
    let align_items = extract_css_values(&all_css, "align-items");
    let text_align = extract_css_values(&all_css, "text-align");
    let mut alignment: Vec<String> = Vec::new();
    alignment.extend(justify_content);
    alignment.extend(align_items);
    alignment.extend(text_align);

    // Convert font sizes to structured format
    let font_sizes_structured: Vec<FontSizeUsage> = font_sizes
        .into_iter()
        .map(|v| FontSizeUsage {
            value: v,
            usage: "general".to_string(),
        })
        .collect();

    let _ = window.emit("style-extraction-progress", "Generating style instructions with AI...");

    // Generate natural language description using Claude
    let (prompt_instructions, css_variables, description) =
        generate_style_description(&project_slug, &all_html, &all_css, &categorized_colors, &window).await?;

    let now = chrono::Utc::now().to_rfc3339();

    Ok(StyleControl {
        id: Uuid::new_v4().to_string(),
        name: "Style".to_string(), // Will be overwritten by frontend
        description,
        colors: categorized_colors,
        typography: ExtractedTypography {
            font_families,
            font_sizes: font_sizes_structured,
            font_weights,
            line_heights,
        },
        spacing: ExtractedSpacing {
            padding,
            margin,
            gaps,
        },
        corners: ExtractedCorners {
            border_radius,
            default_radius,
        },
        alignment,
        shadows,
        persistent_elements: all_persistent_elements,
        prompt_instructions,
        css_variables,
        source_frame_ids: frame_ids,
        created_at: now.clone(),
        updated_at: now,
    })
}

async fn generate_style_description(
    project_slug: &str,
    html: &str,
    css: &str,
    colors: &ExtractedColorUsage,
    window: &tauri::Window,
) -> Result<(String, String, String), String> {
    let settings = get_settings()?;
    let provider = create_provider(&settings.default_provider, &settings.providers);

    let prompt = format!(
        r##"# Task: Analyze Design Style and Generate Style Guide

You are analyzing the HTML and CSS from design frames to extract a consistent style guide.

## HTML Content (truncated for context)
```html
{}
```

## CSS Content (truncated for context)
```css
{}
```

## Detected Colors
- Primary colors: {:?}
- Secondary colors: {:?}
- Background colors: {:?}
- Text colors: {:?}

## Instructions
Based on this code, provide:

1. **Description**: A 1-2 sentence description of the overall design style
2. **Prompt Instructions**: Clear instructions for an AI to replicate this style when generating new pages. Include specific guidance about:
   - Corner radius patterns (rounded, sharp, etc.)
   - Spacing philosophy (tight, generous padding)
   - Color usage guidelines
   - Typography approach
   - Layout patterns observed
   - Any unique design elements

3. **CSS Variables**: A CSS custom properties block that captures the design system

## Output Format
Respond ONLY with valid JSON, no other text:
{{
  "description": "Brief style description",
  "promptInstructions": "Detailed instructions for replicating this style...",
  "cssVariables": ":root {{ --primary: #xxx; --radius: Xpx; ... }}"
}}
"##,
        &html[..html.len().min(4000)],
        &css[..css.len().min(4000)],
        colors.primary,
        colors.secondary,
        colors.background,
        colors.text,
    );

    let project_dir = get_projects_base_dir().join(project_slug);

    let session_context = SessionContext {
        session_id: Some(Uuid::new_v4().to_string()),
        messages: Vec::new(),
        is_initialized: false,
    };

    let config = InvokeConfig {
        prompt,
        system_prompt: None,
        working_directory: project_dir.to_string_lossy().to_string(),
        session_context,
    };

    let result = provider
        .invoke(config, window, "style-extraction-progress")
        .await?;

    // Parse the JSON response
    let json_output = extract_json_from_output(&result.output);

    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct StyleResponse {
        description: String,
        prompt_instructions: String,
        css_variables: String,
    }

    let response: StyleResponse = serde_json::from_str(&json_output).map_err(|e| {
        format!(
            "Failed to parse AI response: {}. Output was: {}",
            e, json_output
        )
    })?;

    Ok((
        response.prompt_instructions,
        response.css_variables,
        response.description,
    ))
}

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

    // Try to find JSON object
    if let Some(start) = trimmed.find('{') {
        if let Some(end) = trimmed.rfind('}') {
            return trimmed[start..=end].to_string();
        }
    }

    trimmed.to_string()
}
