use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::Once;
use tokio::process::Command;

use crate::providers::{
    ClaudeCliProvider, GeminiCliProvider, LMStudioProvider, ModelProvider, OpenRouterProvider,
};

// Ensure migration runs only once per app session
static MIGRATION_INIT: Once = Once::new();

// ============================================================================
// Model Provider Types
// ============================================================================

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq, Default)]
#[serde(rename_all = "kebab-case")]
pub enum ModelProviderType {
    #[default]
    ClaudeCli,
    GeminiCli,
    Openrouter,
    Lmstudio,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CliProviderConfig {
    pub enabled: bool,
    pub executable_path: String,
}

impl Default for CliProviderConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            executable_path: "claude".to_string(),
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct OpenRouterConfig {
    pub enabled: bool,
    pub api_key: String,
    pub model: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub custom_model: Option<String>,
}

impl Default for OpenRouterConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            api_key: String::new(),
            model: "anthropic/claude-3.5-sonnet".to_string(),
            custom_model: None,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct LMStudioConfig {
    pub enabled: bool,
    pub endpoint: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
}

impl Default for LMStudioConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            endpoint: "http://localhost:1234/v1".to_string(),
            model: None,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProviderSettings {
    pub claude_cli: CliProviderConfig,
    pub gemini_cli: CliProviderConfig,
    pub openrouter: OpenRouterConfig,
    pub lmstudio: LMStudioConfig,
}

impl Default for ProviderSettings {
    fn default() -> Self {
        Self {
            claude_cli: CliProviderConfig {
                enabled: true,
                executable_path: "claude".to_string(),
            },
            gemini_cli: CliProviderConfig {
                enabled: false,
                executable_path: "gemini".to_string(),
            },
            openrouter: OpenRouterConfig::default(),
            lmstudio: LMStudioConfig::default(),
        }
    }
}

// ============================================================================
// App Settings
// ============================================================================

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub default_zoom: f64,
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default)]
    pub default_provider: ModelProviderType,
    #[serde(default)]
    pub providers: ProviderSettings,
    // Legacy field for backward compatibility (will be migrated)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub claude_cli_path: Option<String>,
}

fn default_theme() -> String {
    "classical".to_string()
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            default_zoom: 0.7,
            theme: default_theme(),
            default_provider: ModelProviderType::ClaudeCli,
            providers: ProviderSettings::default(),
            claude_cli_path: None,
        }
    }
}

/// Migrate legacy settings format to new format
fn migrate_settings(mut settings: AppSettings) -> AppSettings {
    // If legacy claude_cli_path is set, migrate it to the new structure
    if let Some(legacy_path) = settings.claude_cli_path.take() {
        settings.providers.claude_cli.executable_path = legacy_path;
    }
    settings
}

/// Get the legacy base directory (pre-migration location)
/// This was ~/.opendesign on all platforms
fn get_legacy_base_dir() -> Option<PathBuf> {
    dirs::home_dir().map(|home| home.join(".opendesign"))
}

/// Migrate data from legacy location (~/.opendesign) to new location (~/.config/opendesign)
/// This runs once per app session and handles:
/// - Moving projects directory
/// - Moving settings.json
/// - Preserving the legacy directory as a backup marker
fn migrate_legacy_data() {
    let legacy_dir = match get_legacy_base_dir() {
        Some(dir) => dir,
        None => return,
    };

    // Check if legacy directory exists
    if !legacy_dir.exists() {
        return;
    }

    let new_dir = dirs::config_dir()
        .expect("Could not find config directory")
        .join("opendesign");

    eprintln!("[OpenDesign] Checking for legacy data migration...");
    eprintln!("[OpenDesign]   Legacy dir: {:?}", legacy_dir);
    eprintln!("[OpenDesign]   New dir: {:?}", new_dir);

    // Ensure new directory exists
    if let Err(e) = fs::create_dir_all(&new_dir) {
        eprintln!("[OpenDesign] Failed to create new directory: {}", e);
        return;
    }

    // Migrate projects directory
    let legacy_projects = legacy_dir.join("projects");
    let new_projects = new_dir.join("projects");

    if legacy_projects.exists() && legacy_projects.is_dir() {
        if !new_projects.exists() {
            // Move entire projects directory
            eprintln!("[OpenDesign] Migrating projects from {:?} to {:?}", legacy_projects, new_projects);
            match fs::rename(&legacy_projects, &new_projects) {
                Ok(_) => {
                    eprintln!("[OpenDesign] Successfully migrated projects directory");
                }
                Err(e) => {
                    // rename might fail across filesystems, try copy instead
                    eprintln!("[OpenDesign] Rename failed ({}), trying copy...", e);
                    if let Err(copy_err) = copy_dir_recursive(&legacy_projects, &new_projects) {
                        eprintln!("[OpenDesign] Failed to copy projects: {}", copy_err);
                    } else {
                        eprintln!("[OpenDesign] Successfully copied projects directory");
                        // Don't delete legacy - keep as backup
                    }
                }
            }
        } else {
            // New projects dir exists, migrate individual projects that don't exist in new location
            eprintln!("[OpenDesign] New projects directory exists, checking for missing projects...");
            if let Ok(entries) = fs::read_dir(&legacy_projects) {
                for entry in entries.flatten() {
                    let entry_path = entry.path();
                    if entry_path.is_dir() {
                        let project_name = entry.file_name();
                        let new_project_path = new_projects.join(&project_name);
                        if !new_project_path.exists() {
                            eprintln!("[OpenDesign] Migrating project: {:?}", project_name);
                            if let Err(e) = fs::rename(&entry_path, &new_project_path) {
                                eprintln!("[OpenDesign] Failed to move project {:?}: {}", project_name, e);
                                // Try copy
                                if let Err(copy_err) = copy_dir_recursive(&entry_path, &new_project_path) {
                                    eprintln!("[OpenDesign] Failed to copy project {:?}: {}", project_name, copy_err);
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // Migrate settings.json if it exists in legacy location but not in new
    let legacy_settings = legacy_dir.join("settings.json");
    let new_settings = new_dir.join("settings.json");

    if legacy_settings.exists() && !new_settings.exists() {
        eprintln!("[OpenDesign] Migrating settings.json");
        if let Err(e) = fs::copy(&legacy_settings, &new_settings) {
            eprintln!("[OpenDesign] Failed to migrate settings: {}", e);
        }
    }

    eprintln!("[OpenDesign] Migration check complete");
}

/// Recursively copy a directory
fn copy_dir_recursive(src: &PathBuf, dst: &PathBuf) -> std::io::Result<()> {
    fs::create_dir_all(dst)?;
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let src_path = entry.path();
        let dst_path = dst.join(entry.file_name());

        if src_path.is_dir() {
            copy_dir_recursive(&src_path, &dst_path)?;
        } else {
            fs::copy(&src_path, &dst_path)?;
        }
    }
    Ok(())
}

/// Get the base directory for OpenDesign data.
/// Uses platform-appropriate config directories:
/// - Linux: ~/.config/opendesign
/// - macOS: ~/Library/Application Support/opendesign
/// - Windows: C:\Users\<User>\AppData\Roaming\opendesign
///
/// On first call, also performs migration from legacy location if needed.
pub fn get_base_dir() -> PathBuf {
    // Run migration once per session
    MIGRATION_INIT.call_once(|| {
        migrate_legacy_data();
    });

    dirs::config_dir()
        .expect("Could not find config directory")
        .join("opendesign")
}

fn get_settings_path() -> PathBuf {
    get_base_dir().join("settings.json")
}

#[tauri::command]
pub fn get_settings() -> Result<AppSettings, String> {
    let settings_path = get_settings_path();

    if !settings_path.exists() {
        // Return defaults if file doesn't exist
        return Ok(AppSettings::default());
    }

    let content = fs::read_to_string(&settings_path).map_err(|e| e.to_string())?;
    let settings: AppSettings = serde_json::from_str(&content).map_err(|e| e.to_string())?;

    // Apply migration for legacy settings
    Ok(migrate_settings(settings))
}

#[tauri::command]
pub fn save_settings(settings: AppSettings) -> Result<(), String> {
    let settings_path = get_settings_path();

    // Ensure parent directory exists
    if let Some(parent) = settings_path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let json = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    fs::write(&settings_path, json).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn test_claude_connection(claude_path: String) -> Result<String, String> {
    let output = Command::new(&claude_path)
        .arg("--version")
        .output()
        .await
        .map_err(|e| format!("Failed to run '{}': {}", claude_path, e))?;

    if output.status.success() {
        let version = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if version.is_empty() {
            // Some CLIs output version to stderr
            let stderr_version = String::from_utf8_lossy(&output.stderr).trim().to_string();
            if stderr_version.is_empty() {
                Ok("Claude CLI found (no version info)".to_string())
            } else {
                Ok(stderr_version)
            }
        } else {
            Ok(version)
        }
    } else {
        let error = String::from_utf8_lossy(&output.stderr).trim().to_string();
        if error.is_empty() {
            Err(format!("Claude CLI at '{}' returned non-zero exit code", claude_path))
        } else {
            Err(format!("Claude CLI error: {}", error))
        }
    }
}

/// Helper function to get the configured Claude CLI path
/// This is used by claude.rs to get the configured path.
/// On Windows, automatically appends .exe if not present and the path
/// doesn't contain a path separator (indicating it's just the command name).
pub fn get_claude_cli_path() -> String {
    let path = match get_settings() {
        Ok(settings) => settings.providers.claude_cli.executable_path,
        Err(_) => "claude".to_string(),
    };

    // On Windows, append .exe if needed for bare command names
    #[cfg(target_os = "windows")]
    {
        if !path.contains('\\') && !path.contains('/') && !path.ends_with(".exe") {
            return format!("{}.exe", path);
        }
    }

    path
}

// ============================================================================
// Provider Factory and Test Commands
// ============================================================================

/// Create a provider instance based on the provider type and settings
pub fn create_provider(
    provider_type: &ModelProviderType,
    settings: &ProviderSettings,
) -> Box<dyn ModelProvider> {
    match provider_type {
        ModelProviderType::ClaudeCli => {
            Box::new(ClaudeCliProvider::new(
                settings.claude_cli.executable_path.clone(),
            ))
        }
        ModelProviderType::GeminiCli => {
            Box::new(GeminiCliProvider::new(
                settings.gemini_cli.executable_path.clone(),
            ))
        }
        ModelProviderType::Openrouter => {
            let model = if settings.openrouter.model == "custom" {
                settings
                    .openrouter
                    .custom_model
                    .clone()
                    .unwrap_or_else(|| settings.openrouter.model.clone())
            } else {
                settings.openrouter.model.clone()
            };
            Box::new(OpenRouterProvider::new(
                settings.openrouter.api_key.clone(),
                model,
            ))
        }
        ModelProviderType::Lmstudio => {
            Box::new(LMStudioProvider::new(
                settings.lmstudio.endpoint.clone(),
                settings.lmstudio.model.clone(),
            ))
        }
    }
}

/// Get the current default provider instance
pub fn get_default_provider() -> Result<Box<dyn ModelProvider>, String> {
    let settings = get_settings()?;
    Ok(create_provider(&settings.default_provider, &settings.providers))
}

#[tauri::command]
pub async fn test_provider_connection(provider_type: ModelProviderType) -> Result<String, String> {
    let settings = get_settings()?;
    let provider = create_provider(&provider_type, &settings.providers);
    provider.test_connection().await
}
