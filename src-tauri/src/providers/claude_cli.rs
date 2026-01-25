use async_trait::async_trait;
use std::process::Stdio;
use std::path::PathBuf;
use tauri::{Emitter, Window};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;

use super::{InvokeConfig, InvokeResult, ModelProvider, SessionContext};

pub struct ClaudeCliProvider {
    executable_path: String,
}

impl ClaudeCliProvider {
    pub fn new(executable_path: String) -> Self {
        Self { executable_path }
    }

    /// Resolve the executable path, checking common locations if just a command name
    fn get_path(&self) -> String {
        let path = self.executable_path.clone();

        // If it's already an absolute path or contains path separators, use as-is
        if path.contains('/') || path.contains('\\') {
            #[cfg(target_os = "windows")]
            {
                if !path.ends_with(".exe") {
                    return format!("{}.exe", path);
                }
            }
            return path;
        }

        // For bare command names like "claude", try to find the actual path
        // This is needed because bundled apps don't inherit the user's shell PATH
        if let Some(resolved) = Self::find_executable(&path) {
            return resolved;
        }

        // Fallback to the original path
        #[cfg(target_os = "windows")]
        {
            if !path.ends_with(".exe") {
                return format!("{}.exe", path);
            }
        }
        path
    }

    /// Find an executable by checking common installation locations
    fn find_executable(name: &str) -> Option<String> {
        let home = dirs::home_dir()?;

        // Common locations where CLI tools are installed
        let search_paths: Vec<PathBuf> = vec![
            home.join(".local/bin"),           // Linux/macOS local bin
            home.join(".cargo/bin"),           // Rust tools
            home.join("bin"),                  // User bin
            PathBuf::from("/usr/local/bin"),   // System local bin
            PathBuf::from("/opt/homebrew/bin"), // Homebrew on Apple Silicon
            PathBuf::from("/usr/bin"),         // System bin
            #[cfg(target_os = "macos")]
            home.join("Library/Application Support/Claude/bin"), // Claude app location
        ];

        for dir in search_paths {
            let candidate = dir.join(name);
            if candidate.exists() && candidate.is_file() {
                return candidate.to_str().map(|s| s.to_string());
            }
        }

        None
    }

    /// Get extended PATH including common tool locations
    fn get_extended_path() -> String {
        let mut paths: Vec<String> = Vec::new();

        if let Some(home) = dirs::home_dir() {
            paths.push(home.join(".local/bin").to_string_lossy().to_string());
            paths.push(home.join(".cargo/bin").to_string_lossy().to_string());
            paths.push(home.join("bin").to_string_lossy().to_string());
        }

        paths.push("/usr/local/bin".to_string());
        paths.push("/opt/homebrew/bin".to_string());
        paths.push("/usr/bin".to_string());
        paths.push("/bin".to_string());

        // Append existing PATH
        if let Ok(existing) = std::env::var("PATH") {
            paths.push(existing);
        }

        paths.join(":")
    }
}

#[async_trait]
impl ModelProvider for ClaudeCliProvider {
    fn provider_type(&self) -> &'static str {
        "claude-cli"
    }

    fn supports_native_sessions(&self) -> bool {
        true // Claude CLI supports --session-id
    }

    async fn test_connection(&self) -> Result<String, String> {
        let output = Command::new(self.get_path())
            .arg("--version")
            .env("PATH", Self::get_extended_path())
            .output()
            .await
            .map_err(|e| format!("Failed to run claude: {}", e))?;

        if output.status.success() {
            let version = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if version.is_empty() {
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
                Err("Claude CLI returned non-zero exit code".to_string())
            } else {
                Err(format!("Claude CLI error: {}", error))
            }
        }
    }

    async fn invoke(
        &self,
        config: InvokeConfig,
        window: &Window,
        event_name: &str,
    ) -> Result<InvokeResult, String> {
        let session_id = config
            .session_context
            .session_id
            .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());

        let mut cmd = Command::new(self.get_path());
        cmd.arg("--print")
            .arg("--dangerously-skip-permissions")
            .arg("--session-id")
            .arg(&session_id)
            .env("PATH", Self::get_extended_path())
            .current_dir(&config.working_directory)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        cmd.arg(&config.prompt);

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Failed to spawn claude: {}", e))?;

        let stdout = child.stdout.take().ok_or("Failed to capture stdout")?;
        let stderr = child.stderr.take();

        let mut reader = BufReader::new(stdout).lines();
        let mut output = String::new();

        // Stream stdout to frontend
        while let Some(line) = reader.next_line().await.map_err(|e| e.to_string())? {
            output.push_str(&line);
            output.push('\n');
            let _ = window.emit(event_name, &line);
        }

        // Also capture stderr
        if let Some(stderr) = stderr {
            let mut stderr_reader = BufReader::new(stderr).lines();
            while let Some(line) = stderr_reader.next_line().await.map_err(|e| e.to_string())? {
                let _ = window.emit(event_name, &format!("[stderr] {}", line));
            }
        }

        let status = child.wait().await.map_err(|e| e.to_string())?;

        Ok(InvokeResult {
            success: status.success(),
            output,
            session_context: SessionContext {
                session_id: Some(session_id),
                messages: vec![],
                is_initialized: true,
            },
        })
    }
}
