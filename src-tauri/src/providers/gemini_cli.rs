use async_trait::async_trait;
use std::path::PathBuf;
use std::process::Stdio;
use tauri::{Emitter, Window};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;

use super::{InvokeConfig, InvokeResult, ModelProvider, SessionContext};

pub struct GeminiCliProvider {
    executable_path: String,
}

impl GeminiCliProvider {
    pub fn new(executable_path: String) -> Self {
        Self { executable_path }
    }

    /// Resolve the executable path, checking common locations if just a command name
    fn get_path(&self) -> String {
        let path = self.executable_path.clone();

        if path.contains('/') || path.contains('\\') {
            #[cfg(target_os = "windows")]
            {
                if !path.ends_with(".exe") {
                    return format!("{}.exe", path);
                }
            }
            return path;
        }

        if let Some(resolved) = Self::find_executable(&path) {
            return resolved;
        }

        #[cfg(target_os = "windows")]
        {
            if !path.ends_with(".exe") {
                return format!("{}.exe", path);
            }
        }
        path
    }

    fn find_executable(name: &str) -> Option<String> {
        let home = dirs::home_dir()?;
        let search_paths: Vec<PathBuf> = vec![
            home.join(".local/bin"),
            home.join(".cargo/bin"),
            home.join("bin"),
            PathBuf::from("/usr/local/bin"),
            PathBuf::from("/opt/homebrew/bin"),
            PathBuf::from("/usr/bin"),
        ];

        for dir in search_paths {
            let candidate = dir.join(name);
            if candidate.exists() && candidate.is_file() {
                return candidate.to_str().map(|s| s.to_string());
            }
        }
        None
    }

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
        if let Ok(existing) = std::env::var("PATH") {
            paths.push(existing);
        }
        paths.join(":")
    }
}

#[async_trait]
impl ModelProvider for GeminiCliProvider {
    fn provider_type(&self) -> &'static str {
        "gemini-cli"
    }

    fn supports_native_sessions(&self) -> bool {
        // Gemini CLI uses --resume with "latest" or index, not UUID-based sessions
        // We'll treat each frame as independent for now (no session continuity)
        // Set to false so system prompt is always passed separately
        false
    }

    async fn test_connection(&self) -> Result<String, String> {
        let output = Command::new(self.get_path())
            .arg("--version")
            .env("PATH", Self::get_extended_path())
            .output()
            .await
            .map_err(|e| format!("Failed to run gemini: {}", e))?;

        if output.status.success() {
            let version = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if version.is_empty() {
                let stderr_version = String::from_utf8_lossy(&output.stderr).trim().to_string();
                if stderr_version.is_empty() {
                    Ok("Gemini CLI found (no version info)".to_string())
                } else {
                    Ok(stderr_version)
                }
            } else {
                Ok(version)
            }
        } else {
            let error = String::from_utf8_lossy(&output.stderr).trim().to_string();
            if error.is_empty() {
                Err("Gemini CLI returned non-zero exit code".to_string())
            } else {
                Err(format!("Gemini CLI error: {}", error))
            }
        }
    }

    async fn invoke(
        &self,
        config: InvokeConfig,
        window: &Window,
        event_name: &str,
    ) -> Result<InvokeResult, String> {
        let mut cmd = Command::new(self.get_path());

        // Gemini CLI syntax:
        // gemini [query..] - positional prompt
        // -o, --output-format text|json|stream-json
        // -s, --sandbox - run in sandbox mode
        // --yolo or --approval-mode yolo - auto-approve all actions
        // -r, --resume latest|<index> - resume previous session

        // Build the full prompt (include system prompt if provided)
        let full_prompt = if let Some(ref system_prompt) = config.system_prompt {
            format!("{}\n\n---\n\n{}", system_prompt, config.prompt)
        } else {
            config.prompt.clone()
        };

        cmd.arg("-o").arg("text")           // Output format: text
            .arg("-s")                       // Sandbox mode
            .arg("--yolo")                   // Auto-approve all actions
            .env("PATH", Self::get_extended_path())
            .current_dir(&config.working_directory)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        // Add the prompt as positional argument
        cmd.arg(&full_prompt);

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Failed to spawn gemini: {}", e))?;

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
                session_id: None, // Gemini doesn't use UUID-based sessions
                messages: vec![],
                is_initialized: true,
            },
        })
    }
}
