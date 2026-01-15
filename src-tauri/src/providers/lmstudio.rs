use async_trait::async_trait;
use futures_util::StreamExt;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use tauri::{Emitter, Window};

use super::{ConversationMessage, InvokeConfig, InvokeResult, ModelProvider, SessionContext};

#[derive(Serialize)]
struct ChatRequest {
    model: String,
    messages: Vec<ChatMessage>,
    stream: bool,
}

#[derive(Serialize, Deserialize, Clone)]
struct ChatMessage {
    role: String,
    content: String,
}

#[derive(Deserialize)]
struct StreamChunk {
    choices: Vec<Choice>,
}

#[derive(Deserialize)]
struct Choice {
    delta: Delta,
}

#[derive(Deserialize)]
struct Delta {
    content: Option<String>,
}

#[derive(Deserialize)]
struct ModelsResponse {
    data: Vec<ModelInfo>,
}

#[derive(Deserialize)]
struct ModelInfo {
    id: String,
}

pub struct LMStudioProvider {
    endpoint: String,
    model: Option<String>,
    client: Client,
}

impl LMStudioProvider {
    pub fn new(endpoint: String, model: Option<String>) -> Self {
        // Ensure endpoint doesn't have trailing slash
        let endpoint = endpoint.trim_end_matches('/').to_string();
        Self {
            endpoint,
            model,
            client: Client::new(),
        }
    }

    fn get_completions_url(&self) -> String {
        format!("{}/chat/completions", self.endpoint)
    }

    fn get_models_url(&self) -> String {
        format!("{}/models", self.endpoint)
    }
}

#[async_trait]
impl ModelProvider for LMStudioProvider {
    fn provider_type(&self) -> &'static str {
        "lmstudio"
    }

    fn supports_native_sessions(&self) -> bool {
        false // Must maintain conversation history manually
    }

    async fn test_connection(&self) -> Result<String, String> {
        // Try to list models to verify connection
        let resp = self
            .client
            .get(self.get_models_url())
            .send()
            .await
            .map_err(|e| format!("Failed to connect to LM Studio: {}", e))?;

        if resp.status().is_success() {
            let models: ModelsResponse = resp
                .json()
                .await
                .map_err(|e| format!("Failed to parse response: {}", e))?;

            if models.data.is_empty() {
                Ok("Connected to LM Studio (no models loaded)".to_string())
            } else {
                let model_names: Vec<String> = models.data.iter().map(|m| m.id.clone()).collect();
                Ok(format!(
                    "Connected to LM Studio. Available models: {}",
                    model_names.join(", ")
                ))
            }
        } else {
            Err(format!(
                "LM Studio returned error: {}",
                resp.status()
            ))
        }
    }

    async fn invoke(
        &self,
        config: InvokeConfig,
        window: &Window,
        event_name: &str,
    ) -> Result<InvokeResult, String> {
        let mut messages: Vec<ChatMessage> = vec![];

        // Add system prompt if this is first message and system prompt is provided
        if let Some(system_prompt) = &config.system_prompt {
            if !config.session_context.is_initialized {
                messages.push(ChatMessage {
                    role: "system".to_string(),
                    content: system_prompt.clone(),
                });
            }
        }

        // Add conversation history
        for msg in &config.session_context.messages {
            messages.push(ChatMessage {
                role: msg.role.clone(),
                content: msg.content.clone(),
            });
        }

        // Add current user message
        messages.push(ChatMessage {
            role: "user".to_string(),
            content: config.prompt.clone(),
        });

        // Use configured model or default to empty string (LM Studio will use loaded model)
        let model = self.model.clone().unwrap_or_default();

        let request = ChatRequest {
            model,
            messages: messages.clone(),
            stream: true,
        };

        let resp = self
            .client
            .post(self.get_completions_url())
            .header("Content-Type", "application/json")
            .json(&request)
            .send()
            .await
            .map_err(|e| format!("Request failed: {}", e))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            return Err(format!("LM Studio error ({}): {}", status, body));
        }

        let mut output = String::new();
        let mut stream = resp.bytes_stream();
        let mut buffer = String::new();

        while let Some(chunk) = stream.next().await {
            let chunk = chunk.map_err(|e| e.to_string())?;
            let text = String::from_utf8_lossy(&chunk);
            buffer.push_str(&text);

            // Process complete lines from buffer
            while let Some(newline_pos) = buffer.find('\n') {
                let line = buffer[..newline_pos].to_string();
                buffer = buffer[newline_pos + 1..].to_string();

                // Parse SSE format
                if let Some(data) = line.strip_prefix("data: ") {
                    if data.trim() == "[DONE]" {
                        continue;
                    }
                    if let Ok(parsed) = serde_json::from_str::<StreamChunk>(data) {
                        for choice in parsed.choices {
                            if let Some(content) = choice.delta.content {
                                output.push_str(&content);
                                let _ = window.emit(event_name, &content);
                            }
                        }
                    }
                }
            }
        }

        // Process any remaining data in buffer
        for line in buffer.lines() {
            if let Some(data) = line.strip_prefix("data: ") {
                if data.trim() == "[DONE]" {
                    continue;
                }
                if let Ok(parsed) = serde_json::from_str::<StreamChunk>(data) {
                    for choice in parsed.choices {
                        if let Some(content) = choice.delta.content {
                            output.push_str(&content);
                            let _ = window.emit(event_name, &content);
                        }
                    }
                }
            }
        }

        // Update conversation history
        let mut new_messages: Vec<ConversationMessage> = config
            .session_context
            .messages
            .iter()
            .cloned()
            .collect();

        new_messages.push(ConversationMessage {
            role: "user".to_string(),
            content: config.prompt,
        });
        new_messages.push(ConversationMessage {
            role: "assistant".to_string(),
            content: output.clone(),
        });

        Ok(InvokeResult {
            success: true,
            output,
            session_context: SessionContext {
                session_id: None,
                messages: new_messages,
                is_initialized: true,
            },
        })
    }
}
