use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use tauri::Window;

/// Represents a conversation message for API providers
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConversationMessage {
    pub role: String,      // "user", "assistant", "system"
    pub content: String,
}

/// Session context for maintaining conversation state
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct SessionContext {
    /// For CLI providers: the session ID
    pub session_id: Option<String>,
    /// For API providers: conversation history
    pub messages: Vec<ConversationMessage>,
    /// Whether this session has been initialized (first message sent)
    pub is_initialized: bool,
}

/// Result of model invocation
#[derive(Debug)]
pub struct InvokeResult {
    pub success: bool,
    pub output: String,
    pub session_context: SessionContext,
}

/// Configuration passed to providers for invocation
#[derive(Debug, Clone)]
pub struct InvokeConfig {
    pub prompt: String,
    pub system_prompt: Option<String>,
    pub working_directory: String,
    pub session_context: SessionContext,
}

/// Trait defining the interface for all model providers
#[async_trait]
pub trait ModelProvider: Send + Sync {
    /// Get the provider type identifier
    fn provider_type(&self) -> &'static str;

    /// Test the provider connection/configuration
    async fn test_connection(&self) -> Result<String, String>;

    /// Invoke the model with the given configuration
    /// Emits streaming output via window events
    async fn invoke(
        &self,
        config: InvokeConfig,
        window: &Window,
        event_name: &str,
    ) -> Result<InvokeResult, String>;

    /// Check if this provider supports native session management (e.g., CLI session-id)
    fn supports_native_sessions(&self) -> bool;
}
