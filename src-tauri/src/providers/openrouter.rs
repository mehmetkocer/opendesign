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

pub struct OpenRouterProvider {
    api_key: String,
    model: String,
    client: Client,
}

impl OpenRouterProvider {
    pub fn new(api_key: String, model: String) -> Self {
        Self {
            api_key,
            model,
            client: Client::new(),
        }
    }
}

#[async_trait]
impl ModelProvider for OpenRouterProvider {
    fn provider_type(&self) -> &'static str {
        "openrouter"
    }

    fn supports_native_sessions(&self) -> bool {
        false // Must maintain conversation history manually
    }

    async fn test_connection(&self) -> Result<String, String> {
        if self.api_key.is_empty() {
            return Err("API key is not configured".to_string());
        }

        // Make a simple models list request to verify API key
        let resp = self
            .client
            .get("https://openrouter.ai/api/v1/models")
            .header("Authorization", format!("Bearer {}", self.api_key))
            .send()
            .await
            .map_err(|e| format!("Request failed: {}", e))?;

        if resp.status().is_success() {
            Ok(format!("Connected to OpenRouter (model: {})", self.model))
        } else {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            Err(format!("API error ({}): {}", status, body))
        }
    }

    async fn invoke(
        &self,
        config: InvokeConfig,
        window: &Window,
        event_name: &str,
    ) -> Result<InvokeResult, String> {
        if self.api_key.is_empty() {
            return Err("OpenRouter API key is not configured".to_string());
        }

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

        let request = ChatRequest {
            model: self.model.clone(),
            messages: messages.clone(),
            stream: true,
        };

        let resp = self
            .client
            .post("https://openrouter.ai/api/v1/chat/completions")
            .header("Authorization", format!("Bearer {}", self.api_key))
            .header("HTTP-Referer", "https://opendesign.app")
            .header("X-Title", "OpenDesign")
            .header("Content-Type", "application/json")
            .json(&request)
            .send()
            .await
            .map_err(|e| format!("Request failed: {}", e))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            return Err(format!("API error ({}): {}", status, body));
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
