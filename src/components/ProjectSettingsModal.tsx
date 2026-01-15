import { useState, useEffect } from "react";
import { X, Save, Palette, Type, FileText, Bot, RefreshCw, ToggleLeft, ToggleRight } from "lucide-react";
import type { Project, DesignPreferences, ViewMode, StructuredPrompt } from "../types";
import { VIEW_MODE_DIMENSIONS } from "../types";
import { useProjectStore } from "../stores/projectStore";
import * as api from "../lib/tauri";

// Colors for different prompt sections
const SEGMENT_COLORS: Record<string, { bg: string; border: string; label: string }> = {
  general: { bg: "bg-blue-500/10", border: "border-blue-500/30", label: "text-blue-300" },
  design: { bg: "bg-purple-500/10", border: "border-purple-500/30", label: "text-purple-300" },
  css: { bg: "bg-green-500/10", border: "border-green-500/30", label: "text-green-300" },
  system: { bg: "bg-orange-500/10", border: "border-orange-500/30", label: "text-orange-300" },
};

const VIEW_PRESETS: { type: ViewMode; name: string }[] = [
  { type: "mobile", name: "Mobile" },
  { type: "tablet", name: "Tablet" },
  { type: "desktop", name: "Desktop" },
];

interface ProjectSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project;
}

const COLOR_PRESETS = [
  { name: "Blue", value: "#3B82F6" },
  { name: "Purple", value: "#8B5CF6" },
  { name: "Pink", value: "#EC4899" },
  { name: "Red", value: "#EF4444" },
  { name: "Orange", value: "#F97316" },
  { name: "Green", value: "#22C55E" },
  { name: "Teal", value: "#14B8A6" },
];

const FONT_PRESETS = ["Inter", "Roboto", "Open Sans", "Lato", "Poppins", "Montserrat"];

export default function ProjectSettingsModal({
  isOpen,
  onClose,
  project,
}: ProjectSettingsModalProps) {
  const { updateProject } = useProjectStore();
  const [activeTab, setActiveTab] = useState<"general" | "design" | "css" | "claude">("general");
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [preferences, setPreferences] = useState<DesignPreferences>({
    ...project.designPreferences,
    includeGeneralPrompt: project.designPreferences.includeGeneralPrompt ?? true,
    includeDesignPrompt: project.designPreferences.includeDesignPrompt ?? true,
    includeGlobalCss: project.designPreferences.includeGlobalCss ?? true,
    useOnlyProjectPrompt: project.designPreferences.useOnlyProjectPrompt ?? false,
  });
  const [globalCss, setGlobalCss] = useState("");
  const [structuredPrompt, setStructuredPrompt] = useState<StructuredPrompt | null>(null);
  const [activeSessionCount, setActiveSessionCount] = useState(0);
  const [isResettingSession, setIsResettingSession] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName(project.name);
      setDescription(project.description);
      setPreferences({
        ...project.designPreferences,
        includeGeneralPrompt: project.designPreferences.includeGeneralPrompt ?? true,
        includeDesignPrompt: project.designPreferences.includeDesignPrompt ?? true,
        includeGlobalCss: project.designPreferences.includeGlobalCss ?? true,
        useOnlyProjectPrompt: project.designPreferences.useOnlyProjectPrompt ?? false,
      });
      loadGlobalCss();
      loadClaudeInfo();
    }
  }, [isOpen, project]);

  const loadGlobalCss = async () => {
    try {
      const css = await api.getGlobalCss(project.slug);
      setGlobalCss(css);
    } catch (error) {
      console.error("Failed to load global CSS:", error);
    }
  };

  const loadClaudeInfo = async () => {
    try {
      const [prompt, sessionCount] = await Promise.all([
        api.getStructuredPrompt(project.slug),
        api.getActiveSessionCount(project.slug),
      ]);
      setStructuredPrompt(prompt);
      setActiveSessionCount(sessionCount);
    } catch (error) {
      console.error("Failed to load Claude info:", error);
    }
  };

  const handleResetSession = async () => {
    setIsResettingSession(true);
    try {
      // Reset all frame sessions for this project
      await api.resetSession(project.slug);
      setActiveSessionCount(0);
    } catch (error) {
      console.error("Failed to reset sessions:", error);
    } finally {
      setIsResettingSession(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await updateProject(project.slug, {
        name,
        description,
        designPreferences: preferences,
      });
      await api.saveGlobalCss(project.slug, globalCss);
      onClose();
    } catch (error) {
      console.error("Failed to save settings:", error);
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-surface rounded-lg w-full max-w-2xl shadow-xl flex flex-col max-h-[80vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-theme-border">
          <h2 className="font-semibold text-text-primary">Project Settings</h2>
          <button
            onClick={onClose}
            className="p-1 text-text-muted hover:text-text-primary transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-theme-border">
          <button
            onClick={() => setActiveTab("general")}
            className={`flex items-center gap-2 px-4 py-2 text-sm transition-colors ${
              activeTab === "general"
                ? "text-text-primary border-b-2 border-accent"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            <FileText className="w-4 h-4" />
            General
          </button>
          <button
            onClick={() => setActiveTab("design")}
            className={`flex items-center gap-2 px-4 py-2 text-sm transition-colors ${
              activeTab === "design"
                ? "text-text-primary border-b-2 border-accent"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            <Palette className="w-4 h-4" />
            Design
          </button>
          <button
            onClick={() => setActiveTab("css")}
            className={`flex items-center gap-2 px-4 py-2 text-sm transition-colors ${
              activeTab === "css"
                ? "text-text-primary border-b-2 border-accent"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            <Type className="w-4 h-4" />
            Global CSS
          </button>
          <button
            onClick={() => setActiveTab("claude")}
            className={`flex items-center gap-2 px-4 py-2 text-sm transition-colors ${
              activeTab === "claude"
                ? "text-text-primary border-b-2 border-accent"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            <Bot className="w-4 h-4" />
            Claude
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-4">
          {activeTab === "general" && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-text-secondary mb-1">
                  Project Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-sm text-text-secondary mb-1">
                  Description
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary focus:outline-none focus:border-accent resize-none"
                  rows={4}
                  placeholder="Describe your project idea and goals..."
                />
              </div>
            </div>
          )}

          {activeTab === "design" && (
            <div className="space-y-6">
              {/* Application Type */}
              <div>
                <label className="block text-sm text-text-secondary mb-2">
                  Application Type
                </label>
                <div className="flex gap-2">
                  <button
                    onClick={() =>
                      setPreferences({ ...preferences, applicationType: "web" })
                    }
                    className={`flex-1 py-2 px-4 rounded border transition-colors ${
                      preferences.applicationType === "web"
                        ? "border-accent bg-accent/20 text-text-primary"
                        : "border-theme-border bg-surface/50 text-text-secondary"
                    }`}
                  >
                    Web
                  </button>
                  <button
                    onClick={() =>
                      setPreferences({ ...preferences, applicationType: "mobile" })
                    }
                    className={`flex-1 py-2 px-4 rounded border transition-colors ${
                      preferences.applicationType === "mobile"
                        ? "border-accent bg-accent/20 text-text-primary"
                        : "border-theme-border bg-surface/50 text-text-secondary"
                    }`}
                  >
                    Mobile
                  </button>
                </div>
                <p className="mt-1 text-xs text-text-muted">
                  Affects how Claude approaches the design (responsive web vs native mobile patterns).
                </p>
              </div>

              {/* Default View */}
              <div>
                <label className="block text-sm text-text-secondary mb-2">
                  Default View
                </label>
                <div className="flex gap-2">
                  {VIEW_PRESETS.map((preset) => (
                    <button
                      key={preset.type}
                      onClick={() =>
                        setPreferences({ ...preferences, defaultView: preset.type })
                      }
                      className={`flex-1 py-2 px-3 rounded border transition-colors ${
                        preferences.defaultView === preset.type
                          ? "border-accent bg-accent/20 text-text-primary"
                          : "border-theme-border bg-surface/50 text-text-secondary"
                      }`}
                    >
                      <div className="text-sm font-medium">{preset.name}</div>
                      <div className="text-xs text-text-muted">
                        {VIEW_MODE_DIMENSIONS[preset.type].width}px
                      </div>
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-text-muted">
                  Default viewport size for new frames.
                </p>
              </div>

              {/* Color Scheme */}
              <div>
                <label className="block text-sm text-text-secondary mb-2">
                  Color Scheme
                </label>
                <div className="flex gap-2">
                  <button
                    onClick={() =>
                      setPreferences({ ...preferences, colorScheme: "light" })
                    }
                    className={`flex-1 py-2 px-4 rounded border transition-colors ${
                      preferences.colorScheme === "light"
                        ? "border-accent bg-white text-gray-900"
                        : "border-theme-border bg-white/10 text-text-secondary"
                    }`}
                  >
                    Light
                  </button>
                  <button
                    onClick={() =>
                      setPreferences({ ...preferences, colorScheme: "dark" })
                    }
                    className={`flex-1 py-2 px-4 rounded border transition-colors ${
                      preferences.colorScheme === "dark"
                        ? "border-accent bg-gray-900 text-text-primary"
                        : "border-theme-border bg-gray-900/50 text-text-secondary"
                    }`}
                  >
                    Dark
                  </button>
                  <button
                    onClick={() =>
                      setPreferences({ ...preferences, colorScheme: null })
                    }
                    className={`flex-1 py-2 px-4 rounded border transition-colors ${
                      preferences.colorScheme === null
                        ? "border-accent border-dashed bg-transparent text-text-primary"
                        : "border-theme-border border-dashed bg-transparent text-text-muted"
                    }`}
                  >
                    Not set
                  </button>
                </div>
              </div>

              {/* Primary Color */}
              <div>
                <label className="block text-sm text-text-secondary mb-2">
                  Primary Color
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() =>
                      setPreferences({ ...preferences, primaryColor: null })
                    }
                    className={`w-10 h-10 rounded-lg border-2 border-dashed flex items-center justify-center transition-transform ${
                      preferences.primaryColor === null
                        ? "border-accent text-accent scale-110"
                        : "border-gray-500 text-text-muted hover:scale-105"
                    }`}
                    title="Not set"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  {COLOR_PRESETS.map((color) => (
                    <button
                      key={color.value}
                      onClick={() =>
                        setPreferences({ ...preferences, primaryColor: color.value })
                      }
                      className={`w-10 h-10 rounded-lg transition-transform ${
                        preferences.primaryColor === color.value
                          ? "ring-2 ring-white ring-offset-2 ring-offset-surface scale-110"
                          : "hover:scale-105"
                      }`}
                      style={{ backgroundColor: color.value }}
                      title={color.name}
                    />
                  ))}
                  <input
                    type="color"
                    value={preferences.primaryColor ?? "#6366f1"}
                    onChange={(e) =>
                      setPreferences({ ...preferences, primaryColor: e.target.value })
                    }
                    className="w-10 h-10 rounded-lg cursor-pointer"
                    title="Custom color"
                  />
                </div>
              </div>

              {/* Font Family */}
              <div>
                <label className="block text-sm text-text-secondary mb-2">
                  Font Family
                </label>
                <select
                  value={preferences.fontFamily ?? ""}
                  onChange={(e) =>
                    setPreferences({ ...preferences, fontFamily: e.target.value || null })
                  }
                  className="w-full bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary focus:outline-none focus:border-accent"
                >
                  <option value="">Not set</option>
                  {FONT_PRESETS.map((font) => (
                    <option key={font} value={font}>
                      {font}
                    </option>
                  ))}
                </select>
              </div>

              {/* Design Notes */}
              <div>
                <label className="block text-sm text-text-secondary mb-1">
                  Design Notes
                </label>
                <textarea
                  value={preferences.notes}
                  onChange={(e) =>
                    setPreferences({ ...preferences, notes: e.target.value })
                  }
                  className="w-full bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary focus:outline-none focus:border-accent resize-none"
                  rows={3}
                  placeholder="E.g., 'Clean, minimal design. Use soft shadows and rounded corners.'"
                />
                <p className="mt-1 text-xs text-text-muted">
                  These notes will be shared with Claude to guide design decisions.
                </p>
              </div>
            </div>
          )}

          {activeTab === "css" && (
            <div>
              <p className="text-sm text-text-muted mb-3">
                Define global CSS variables and styles that will be available in all
                frames. Claude will use these variables when generating designs.
              </p>
              <textarea
                value={globalCss}
                onChange={(e) => setGlobalCss(e.target.value)}
                className="w-full h-80 bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary font-mono text-sm focus:outline-none focus:border-accent resize-none"
                placeholder=":root {
  --color-primary: #3B82F6;
  /* Add more variables... */
}"
              />
            </div>
          )}

          {activeTab === "claude" && (
            <div className="space-y-4">
              {/* Session Status */}
              <div className="flex items-center justify-between p-3 bg-canvas-bg rounded-lg border border-theme-border">
                <div>
                  <h4 className="text-sm font-medium text-text-primary">Frame Sessions</h4>
                  <p className="text-xs text-text-muted mt-1">
                    {activeSessionCount > 0
                      ? `${activeSessionCount} active frame session${activeSessionCount > 1 ? 's' : ''}. Each frame maintains its own conversation context.`
                      : "No active sessions. System prompt will be sent on first request to each frame."}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      activeSessionCount > 0 ? "bg-green-500" : "bg-gray-500"
                    }`}
                  />
                  {activeSessionCount > 0 && (
                    <button
                      onClick={handleResetSession}
                      disabled={isResettingSession}
                      className="flex items-center gap-1 px-2 py-1 text-xs text-text-muted hover:text-text-primary bg-surface-hover hover:bg-surface-hover rounded transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${isResettingSession ? "animate-spin" : ""}`} />
                      Reset All
                    </button>
                  )}
                </div>
              </div>

              {/* Prompt Section Toggles */}
              <div className="p-3 bg-canvas-bg rounded-lg border border-theme-border">
                <h4 className="text-sm font-medium text-text-primary mb-3">Include in System Prompt</h4>
                <p className="text-xs text-text-muted mb-3">
                  Toggle which optional sections to include when sending the system prompt to Claude.
                </p>
                <div className="space-y-2">
                  {/* General Toggle */}
                  <button
                    onClick={() => setPreferences({ ...preferences, includeGeneralPrompt: !preferences.includeGeneralPrompt })}
                    className="w-full flex items-center justify-between p-2 rounded hover:bg-surface-hover/50 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`w-3 h-3 rounded ${SEGMENT_COLORS.general.bg} ${SEGMENT_COLORS.general.border} border`} />
                      <span className="text-sm text-text-secondary">General (Project Context)</span>
                    </div>
                    {preferences.includeGeneralPrompt ? (
                      <ToggleRight className="w-5 h-5 text-blue-400" />
                    ) : (
                      <ToggleLeft className="w-5 h-5 text-text-muted" />
                    )}
                  </button>
                  {/* Design Toggle */}
                  <button
                    onClick={() => setPreferences({ ...preferences, includeDesignPrompt: !preferences.includeDesignPrompt })}
                    className="w-full flex items-center justify-between p-2 rounded hover:bg-surface-hover/50 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`w-3 h-3 rounded ${SEGMENT_COLORS.design.bg} ${SEGMENT_COLORS.design.border} border`} />
                      <span className="text-sm text-text-secondary">Design (Preferences & App Type)</span>
                    </div>
                    {preferences.includeDesignPrompt ? (
                      <ToggleRight className="w-5 h-5 text-purple-400" />
                    ) : (
                      <ToggleLeft className="w-5 h-5 text-text-muted" />
                    )}
                  </button>
                  {/* CSS Toggle */}
                  <button
                    onClick={() => setPreferences({ ...preferences, includeGlobalCss: !preferences.includeGlobalCss })}
                    className="w-full flex items-center justify-between p-2 rounded hover:bg-surface-hover/50 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`w-3 h-3 rounded ${SEGMENT_COLORS.css.bg} ${SEGMENT_COLORS.css.border} border`} />
                      <span className="text-sm text-text-secondary">Global CSS Variables</span>
                    </div>
                    {preferences.includeGlobalCss ? (
                      <ToggleRight className="w-5 h-5 text-green-400" />
                    ) : (
                      <ToggleLeft className="w-5 h-5 text-text-muted" />
                    )}
                  </button>
                  {/* System (always on) */}
                  <div className="w-full flex items-center justify-between p-2 rounded opacity-60">
                    <div className="flex items-center gap-2">
                      <span className={`w-3 h-3 rounded ${SEGMENT_COLORS.system.bg} ${SEGMENT_COLORS.system.border} border`} />
                      <span className="text-sm text-text-secondary">System (Rules & Capabilities)</span>
                    </div>
                    <ToggleRight className="w-5 h-5 text-orange-400" />
                  </div>
                </div>
              </div>

              {/* System Prompt with Color-coded Segments */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm text-text-secondary">
                    System Prompt Preview
                  </label>
                  <span className="text-xs text-text-muted">
                    Generated from project settings
                  </span>
                </div>
                <p className="text-xs text-text-muted mb-2">
                  This prompt is automatically generated from your project settings and sent to Claude
                  at the start of each session. Sections are color-coded by type.
                </p>

                {/* Color-coded segments display */}
                <div className="bg-canvas-bg border border-theme-border rounded overflow-hidden max-h-80 overflow-y-auto">
                  {/* Header (always shown) */}
                  <div className="p-3 border-b border-theme-border">
                    <pre className="text-xs text-text-secondary font-mono whitespace-pre-wrap">
                      # OpenDesign - UI Mockup Designer{"\n\n"}You are a UI/UX designer assistant working within OpenDesign, an open-source design tool. Your ONLY job is to create and modify HTML/CSS mockup designs for UI frames.
                    </pre>
                  </div>

                  {/* Segments */}
                  {structuredPrompt?.segments.map((segment, index) => {
                    const colors = SEGMENT_COLORS[segment.segmentType] || SEGMENT_COLORS.system;
                    const isIncluded = segment.segmentType === 'system' || segment.included;

                    return (
                      <div
                        key={index}
                        className={`p-3 border-b border-theme-border last:border-b-0 ${colors.bg} ${!isIncluded ? 'opacity-40' : ''}`}
                      >
                        <div className="flex items-center gap-2 mb-2">
                          <span className={`text-xs font-medium ${colors.label}`}>
                            {segment.label}
                          </span>
                          {!isIncluded && (
                            <span className="text-xs text-text-muted">(excluded)</span>
                          )}
                        </div>
                        <pre className="text-xs text-text-secondary font-mono whitespace-pre-wrap">
                          {segment.content}
                        </pre>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Info */}
              <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg">
                <h4 className="text-sm font-medium text-blue-300">How Claude Integration Works</h4>
                <ul className="mt-2 text-xs text-blue-200/80 space-y-1">
                  <li>• Each frame has its own Claude session with separate conversation history</li>
                  <li>• The system prompt is sent on first request to each frame</li>
                  <li>• Right-click a frame to continue its conversation context</li>
                  <li>• Claude can only edit HTML/CSS files within your project</li>
                  <li>• Reset All clears sessions for all frames in this project</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 px-4 py-3 border-t border-theme-border">
          <button
            onClick={onClose}
            className="px-4 py-2 text-text-secondary hover:text-text-primary transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-2 px-4 py-2 bg-accent hover:bg-accent-hover text-text-primary rounded disabled:opacity-50 transition-colors"
          >
            <Save className="w-4 h-4" />
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}
