import { invoke } from "@tauri-apps/api/core";

// Platform detection - check if running on macOS
export function isMacOS(): boolean {
  // Check navigator.platform first (more reliable)
  if (typeof navigator !== 'undefined') {
    const platform = navigator.platform?.toLowerCase() || '';
    if (platform.includes('mac')) return true;

    // Fallback to userAgent for newer browsers
    const userAgent = navigator.userAgent?.toLowerCase() || '';
    if (userAgent.includes('macintosh') || userAgent.includes('mac os')) return true;
  }
  return false;
}

import type {
  Project,
  Frame,
  DeviceType,
  ClaudeResponse,
  DesignPreferences,
  AppSettings,
  Component,
  StructuredPrompt,
  BrainstormData,
  BrainstormConfig,
  DesignLanguage,
  ModelProviderType,
  GenerationTask,
  StyleControl,
  StyleControlData,
} from "../types";

// Project commands
export async function getProjectsDir(): Promise<string> {
  return invoke("get_projects_dir");
}

export async function listProjects(): Promise<Project[]> {
  return invoke("list_projects");
}

export interface ProjectLoadError {
  projectDir: string;
  error: string;
}

export interface ProjectListResponse {
  projects: Project[];
  loadErrors: ProjectLoadError[];
}

export async function listProjectsWithErrors(): Promise<ProjectListResponse> {
  return invoke("list_projects_with_errors");
}

export async function createProject(
  name: string,
  description: string
): Promise<Project> {
  return invoke("create_project", { name, description });
}

export async function getProject(slug: string): Promise<Project> {
  return invoke("get_project", { slug });
}

export async function updateProject(
  slug: string,
  updates: {
    name?: string;
    description?: string;
    designPreferences?: DesignPreferences;
  }
): Promise<Project> {
  return invoke("update_project", {
    slug,
    name: updates.name,
    description: updates.description,
    designPreferences: updates.designPreferences,
  });
}

export async function deleteProject(slug: string): Promise<void> {
  return invoke("delete_project", { slug });
}

// Frame commands
export async function listFrames(projectSlug: string): Promise<Frame[]> {
  return invoke("list_frames", { projectSlug });
}

export async function createFrame(
  projectSlug: string,
  name: string,
  deviceType: DeviceType,
  positionX: number,
  positionY: number
): Promise<Frame> {
  return invoke("create_frame", {
    projectSlug,
    name,
    deviceType,
    positionX,
    positionY,
  });
}

export async function getFrame(
  projectSlug: string,
  frameId: string
): Promise<Frame> {
  return invoke("get_frame", { projectSlug, frameId });
}

export async function updateFrame(
  projectSlug: string,
  frameId: string,
  updates: {
    name?: string;
    width?: number;
    height?: number;
    positionX?: number;
    positionY?: number;
  }
): Promise<Frame> {
  return invoke("update_frame", {
    projectSlug,
    frameId,
    name: updates.name,
    width: updates.width,
    height: updates.height,
    positionX: updates.positionX,
    positionY: updates.positionY,
  });
}

export async function deleteFrame(
  projectSlug: string,
  frameId: string
): Promise<void> {
  return invoke("delete_frame", { projectSlug, frameId });
}

export async function getFrameHtml(
  projectSlug: string,
  frameId: string
): Promise<string> {
  return invoke("get_frame_html", { projectSlug, frameId });
}

export async function saveFrameHtml(
  projectSlug: string,
  frameId: string,
  content: string
): Promise<void> {
  return invoke("save_frame_html", { projectSlug, frameId, content });
}

export async function getFrameCss(
  projectSlug: string,
  frameId: string
): Promise<string> {
  return invoke("get_frame_css", { projectSlug, frameId });
}

export async function saveFrameCss(
  projectSlug: string,
  frameId: string,
  content: string
): Promise<void> {
  return invoke("save_frame_css", { projectSlug, frameId, content });
}

export async function getGlobalCss(projectSlug: string): Promise<string> {
  return invoke("get_global_css", { projectSlug });
}

export async function saveGlobalCss(
  projectSlug: string,
  content: string
): Promise<void> {
  return invoke("save_global_css", { projectSlug, content });
}

export async function getRawFrameHtml(
  projectSlug: string,
  frameId: string
): Promise<string> {
  return invoke("get_raw_frame_html", { projectSlug, frameId });
}

export async function replaceElementWithImport(
  projectSlug: string,
  frameId: string,
  elementHtml: string,
  componentSlug: string
): Promise<string> {
  return invoke("replace_element_with_import", {
    projectSlug,
    frameId,
    elementHtml,
    componentSlug,
  });
}

export interface PromptHistoryEntry {
  id: string;
  prompt: string;
  timestamp: number;
  success: boolean;
}

export async function getPromptHistory(
  projectSlug: string,
  frameId: string
): Promise<PromptHistoryEntry[]> {
  return invoke("get_prompt_history", { projectSlug, frameId });
}

export async function addPromptHistory(
  projectSlug: string,
  frameId: string,
  prompt: string,
  success: boolean
): Promise<PromptHistoryEntry> {
  return invoke("add_prompt_history", { projectSlug, frameId, prompt, success });
}

// Claude commands
export async function invokeClaude(
  projectSlug: string,
  frameId: string,
  prompt: string
): Promise<ClaudeResponse> {
  return invoke("invoke_claude", { projectSlug, frameId, prompt });
}

export async function getSessionId(
  projectSlug: string,
  frameId: string
): Promise<string | null> {
  return invoke("get_session_id", { projectSlug, frameId });
}

export async function getSystemPrompt(projectSlug: string): Promise<string> {
  return invoke("get_system_prompt", { projectSlug });
}

export async function getStructuredPrompt(projectSlug: string): Promise<StructuredPrompt> {
  return invoke("get_structured_prompt", { projectSlug });
}

export async function resetSession(projectSlug: string, frameId?: string): Promise<void> {
  return invoke("reset_session", { projectSlug, frameId });
}

export async function isSessionInitialized(projectSlug: string, frameId: string): Promise<boolean> {
  return invoke("is_session_initialized", { projectSlug, frameId });
}

export async function getActiveSessionCount(projectSlug: string): Promise<number> {
  return invoke("get_active_session_count", { projectSlug });
}

// Settings commands
export async function getSettings(): Promise<AppSettings> {
  return invoke("get_settings");
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  return invoke("save_settings", { settings });
}

export async function testClaudeConnection(claudePath: string): Promise<string> {
  return invoke("test_claude_connection", { claudePath });
}

export async function testProviderConnection(providerType: ModelProviderType): Promise<string> {
  return invoke("test_provider_connection", { providerType });
}

// Component commands
export async function listComponents(projectSlug: string): Promise<Component[]> {
  return invoke("list_components", { projectSlug });
}

export async function getComponent(
  projectSlug: string,
  componentSlug: string
): Promise<Component> {
  return invoke("get_component", { projectSlug, componentSlug });
}

export async function createComponent(
  projectSlug: string,
  name: string,
  description: string,
  templateHtml: string,
  styleCss: string,
  sourceFrameId: string | null,
  sourceSelector: string | null,
  tags: string[]
): Promise<Component> {
  return invoke("create_component", {
    projectSlug,
    name,
    description,
    templateHtml,
    styleCss,
    sourceFrameId,
    sourceSelector,
    tags,
  });
}

export async function updateComponent(
  projectSlug: string,
  componentSlug: string,
  updates: {
    name?: string;
    description?: string;
    templateHtml?: string;
    styleCss?: string;
    tags?: string[];
  }
): Promise<Component> {
  return invoke("update_component", {
    projectSlug,
    componentSlug,
    name: updates.name,
    description: updates.description,
    templateHtml: updates.templateHtml,
    styleCss: updates.styleCss,
    tags: updates.tags,
  });
}

export async function deleteComponent(
  projectSlug: string,
  componentSlug: string
): Promise<void> {
  return invoke("delete_component", { projectSlug, componentSlug });
}

export async function getComponentUsage(
  projectSlug: string,
  componentSlug: string
): Promise<string[]> {
  return invoke("get_component_usage", { projectSlug, componentSlug });
}

// Brainstorm commands
export async function getBrainstormData(
  projectSlug: string
): Promise<BrainstormData | null> {
  return invoke("get_brainstorm_data", { projectSlug });
}

export async function saveBrainstormData(
  projectSlug: string,
  data: BrainstormData
): Promise<void> {
  return invoke("save_brainstorm_data", { projectSlug, data });
}

export interface BrainstormContext {
  config?: BrainstormConfig;
  designLanguage?: DesignLanguage;
  pageName?: string;
  existingPrompt?: string;
  refinementRequest?: string;
}

export async function invokeClaudeBrainstorm(
  projectSlug: string,
  brainstormType: 'design_languages' | 'page_suggestions' | 'page_prompt' | 'refine_prompt',
  context: BrainstormContext
): Promise<ClaudeResponse> {
  return invoke("invoke_claude_brainstorm", { projectSlug, brainstormType, context });
}

// Generation commands (background task management)
export async function queueFrameGeneration(
  projectSlug: string,
  frameId: string,
  prompt: string
): Promise<string> {
  return invoke("queue_frame_generation", { projectSlug, frameId, prompt });
}

export async function cancelGeneration(taskId: string): Promise<void> {
  return invoke("cancel_generation", { taskId });
}

export async function getGenerationStatus(
  taskId: string
): Promise<GenerationTask | null> {
  return invoke("get_generation_status", { taskId });
}

export async function getFrameGenerations(
  projectSlug: string,
  frameId?: string
): Promise<GenerationTask[]> {
  return invoke("get_frame_generations", { projectSlug, frameId });
}

export async function getActiveFrameTasks(
  projectSlug: string,
  frameId: string
): Promise<GenerationTask[]> {
  return invoke("get_active_frame_tasks", { projectSlug, frameId });
}

export async function canStartGeneration(projectSlug: string): Promise<boolean> {
  return invoke("can_start_generation", { projectSlug });
}

export async function getRunningGenerationCount(
  projectSlug: string
): Promise<number> {
  return invoke("get_running_generation_count", { projectSlug });
}

// Style Control commands
export async function getStyleControls(
  projectSlug: string
): Promise<StyleControlData | null> {
  return invoke("get_style_controls", { projectSlug });
}

export async function saveStyleControls(
  projectSlug: string,
  data: StyleControlData
): Promise<void> {
  return invoke("save_style_controls", { projectSlug, data });
}

export async function extractStyleFromFrames(
  projectSlug: string,
  frameIds: string[]
): Promise<StyleControl> {
  return invoke("extract_style_from_frames", { projectSlug, frameIds });
}
