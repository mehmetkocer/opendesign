import { useState, useEffect } from "react";
import {
  X,
  Save,
  Settings,
  Terminal,
  ZoomIn,
  CheckCircle,
  XCircle,
  Loader2,
  Palette,
} from "lucide-react";
import { useSettingsStore } from "../stores/settingsStore";
import type { Theme } from "../types";

const THEMES: { value: Theme; label: string; description: string }[] = [
  { value: "classical", label: "Classical", description: "Dark blue theme" },
  { value: "light", label: "Light", description: "Bright and clean" },
  { value: "dark", label: "Dark", description: "Neutral dark gray" },
  { value: "darker", label: "Darker", description: "Near black theme" },
];

interface SystemSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SystemSettingsModal({
  isOpen,
  onClose,
}: SystemSettingsModalProps) {
  const { settings, updateSettings, testClaudePath, applyTheme } = useSettingsStore();

  const [defaultZoom, setDefaultZoom] = useState(settings.defaultZoom);
  const [claudePath, setClaudePath] = useState(settings.claudeCliPath);
  const [theme, setTheme] = useState<Theme>(settings.theme);
  const [isSaving, setIsSaving] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDefaultZoom(settings.defaultZoom);
      setClaudePath(settings.claudeCliPath);
      setTheme(settings.theme);
      setTestResult(null);
    }
  }, [isOpen, settings]);

  const handleThemeChange = (newTheme: Theme) => {
    setTheme(newTheme);
    // Apply theme immediately for preview
    applyTheme(newTheme);
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const version = await testClaudePath(claudePath);
      setTestResult({ success: true, message: `Connected: ${version}` });
    } catch (error) {
      setTestResult({ success: false, message: String(error) });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await updateSettings({
        defaultZoom,
        claudeCliPath: claudePath,
        theme,
      });
      onClose();
    } catch (error) {
      console.error("Failed to save settings:", error);
      // Revert theme on error
      applyTheme(settings.theme);
    } finally {
      setIsSaving(false);
    }
  };

  const handleClose = () => {
    // Revert to saved theme if user cancels
    applyTheme(settings.theme);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-surface rounded-lg w-full max-w-md shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-theme-border">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-accent" />
            <h2 className="font-semibold text-text-primary">System Settings</h2>
          </div>
          <button
            onClick={handleClose}
            className="p-1 text-text-secondary hover:text-text-primary transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-6">
          {/* Theme Selection */}
          <div>
            <label className="flex items-center gap-2 text-sm text-text-secondary mb-2">
              <Palette className="w-4 h-4" />
              Theme
            </label>
            <div className="grid grid-cols-2 gap-2">
              {THEMES.map((t) => (
                <button
                  key={t.value}
                  onClick={() => handleThemeChange(t.value)}
                  className={`p-3 rounded-lg border transition-colors text-left ${
                    theme === t.value
                      ? "border-accent bg-accent/10"
                      : "border-theme-border hover:border-text-muted"
                  }`}
                >
                  <span className={`block text-sm font-medium ${
                    theme === t.value ? "text-accent" : "text-text-primary"
                  }`}>
                    {t.label}
                  </span>
                  <span className="block text-xs text-text-muted mt-0.5">
                    {t.description}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Default Zoom */}
          <div>
            <label className="flex items-center gap-2 text-sm text-text-secondary mb-2">
              <ZoomIn className="w-4 h-4" />
              Default Zoom Level
            </label>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min="10"
                max="100"
                value={defaultZoom * 100}
                onChange={(e) => setDefaultZoom(Number(e.target.value) / 100)}
                className="flex-1 h-2 bg-canvas-bg rounded-lg appearance-none cursor-pointer accent-accent"
              />
              <span className="text-text-primary font-mono w-12 text-right">
                {Math.round(defaultZoom * 100)}%
              </span>
            </div>
            <p className="mt-1 text-xs text-text-muted">
              Applied when opening a project (10% - 100%)
            </p>
          </div>

          {/* Claude CLI Path */}
          <div>
            <label className="flex items-center gap-2 text-sm text-text-secondary mb-2">
              <Terminal className="w-4 h-4" />
              Claude CLI Path
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={claudePath}
                onChange={(e) => {
                  setClaudePath(e.target.value);
                  setTestResult(null);
                }}
                className="flex-1 bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary font-mono text-sm focus:outline-none focus:border-accent"
                placeholder="claude"
              />
              <button
                onClick={handleTestConnection}
                disabled={isTesting || !claudePath.trim()}
                className="px-3 py-2 bg-surface-hover hover:bg-surface-active text-text-primary rounded transition-colors disabled:opacity-50 flex items-center gap-1"
              >
                {isTesting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  "Test"
                )}
              </button>
            </div>
            {testResult && (
              <div
                className={`mt-2 flex items-center gap-2 text-xs ${
                  testResult.success ? "text-green-400" : "text-red-400"
                }`}
              >
                {testResult.success ? (
                  <CheckCircle className="w-3 h-3" />
                ) : (
                  <XCircle className="w-3 h-3" />
                )}
                <span className="truncate">{testResult.message}</span>
              </div>
            )}
            <p className="mt-1 text-xs text-text-muted">
              Path to Claude CLI executable (e.g., "claude" if in PATH, or full
              path like "/usr/local/bin/claude" on macOS/Linux or
              "C:\Users\You\AppData\Local\Programs\claude\claude.exe" on Windows)
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 px-4 py-3 border-t border-theme-border">
          <button
            onClick={handleClose}
            className="px-4 py-2 text-text-secondary hover:text-text-primary transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-2 px-4 py-2 bg-accent hover:bg-accent-hover text-white rounded disabled:opacity-50 transition-colors"
          >
            <Save className="w-4 h-4" />
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
