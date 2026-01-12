use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::Once;
use tokio::process::Command;

// Ensure migration runs only once per app session
static MIGRATION_INIT: Once = Once::new();

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub default_zoom: f64,
    pub claude_cli_path: String,
    #[serde(default = "default_theme")]
    pub theme: String,
}

fn default_theme() -> String {
    "classical".to_string()
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            default_zoom: 0.7, // 70% as specified
            claude_cli_path: "claude".to_string(),
            theme: default_theme(),
        }
    }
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
    Ok(settings)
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
        Ok(settings) => settings.claude_cli_path,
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
