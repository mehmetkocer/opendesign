import { useState, useEffect, useRef } from "react";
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
  Cpu,
  Globe,
  Server,
  ChevronDown,
  ChevronRight,
  Key,
  Check,
  RefreshCw,
  Gem,
} from "lucide-react";
import { useSettingsStore } from "../stores/settingsStore";
import type { Theme, ModelProviderType, AppSettings, OpenRouterModel } from "../types";

const THEMES: { value: Theme; label: string; description: string }[] = [
  { value: "classical", label: "Classical", description: "Dark blue theme" },
  { value: "light", label: "Light", description: "Bright and clean" },
  { value: "dark", label: "Dark", description: "Neutral dark gray" },
  { value: "darker", label: "Darker", description: "Near black theme" },
];

const PROVIDER_OPTIONS: { value: ModelProviderType; label: string; icon: React.ReactNode }[] = [
  { value: "claude-cli", label: "Claude CLI", icon: <Terminal className="w-4 h-4" /> },
  { value: "gemini-cli", label: "Gemini CLI", icon: <Terminal className="w-4 h-4" /> },
  { value: "openrouter", label: "OpenRouter API", icon: <Globe className="w-4 h-4" /> },
  { value: "lmstudio", label: "LM Studio (Local)", icon: <Server className="w-4 h-4" /> },
];

type TabType = "general" | "providers";

interface SystemSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface TestResult {
  success: boolean;
  message: string;
}

export default function SystemSettingsModal({
  isOpen,
  onClose,
}: SystemSettingsModalProps) {
  const { settings, updateSettings, testProvider, applyTheme } = useSettingsStore();

  const [activeTab, setActiveTab] = useState<TabType>("general");
  const [localSettings, setLocalSettings] = useState<AppSettings>(settings);
  const [isSaving, setIsSaving] = useState(false);

  // Test results for each provider
  const [testResults, setTestResults] = useState<Record<ModelProviderType, TestResult | null>>({
    "claude-cli": null,
    "gemini-cli": null,
    "openrouter": null,
    "lmstudio": null,
  });
  const [testingProvider, setTestingProvider] = useState<ModelProviderType | null>(null);

  // Expanded state for provider sections
  const [expandedProviders, setExpandedProviders] = useState<Record<ModelProviderType, boolean>>({
    "claude-cli": true,
    "gemini-cli": false,
    "openrouter": false,
    "lmstudio": false,
  });

  // OpenRouter models state
  const [openRouterModels, setOpenRouterModels] = useState<OpenRouterModel[]>([
    { value: "custom", label: "Custom Model...", isFree: false },
  ]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);

  // Track if modal was previously open to detect open/close transitions
  const wasOpenRef = useRef(false);

  // Fetch OpenRouter models
  const fetchOpenRouterModels = async () => {
    setIsLoadingModels(true);
    setModelsError(null);
    try {
      const response = await fetch("https://openrouter.ai/api/v1/models");
      if (!response.ok) {
        throw new Error(`Failed to fetch models: ${response.status}`);
      }
      const data = await response.json();

      // Process all models
      const models: OpenRouterModel[] = data.data
        .map((model: { id: string; name: string; pricing?: { prompt?: string; completion?: string } }) => {
          const promptPrice = parseFloat(model.pricing?.prompt || "1");
          const completionPrice = parseFloat(model.pricing?.completion || "1");
          const isFree = promptPrice === 0 && completionPrice === 0;
          return {
            value: model.id,
            label: model.name || model.id,
            isFree,
          };
        });

      // Add custom option at the end
      models.push({ value: "custom", label: "Custom Model...", isFree: false });

      setOpenRouterModels(models);
    } catch (error) {
      console.error("Failed to fetch OpenRouter models:", error);
      setModelsError(String(error));
      // On error, user can still use "Custom Model..." option
    } finally {
      setIsLoadingModels(false);
    }
  };

  useEffect(() => {
    // Only reset state when modal opens (transition from closed to open)
    if (isOpen && !wasOpenRef.current) {
      setLocalSettings(settings);
      setTestResults({
        "claude-cli": null,
        "gemini-cli": null,
        "openrouter": null,
        "lmstudio": null,
      });
      // Expand the current default provider
      setExpandedProviders({
        "claude-cli": settings.defaultProvider === "claude-cli",
        "gemini-cli": settings.defaultProvider === "gemini-cli",
        "openrouter": settings.defaultProvider === "openrouter",
        "lmstudio": settings.defaultProvider === "lmstudio",
      });
      // Fetch OpenRouter models
      fetchOpenRouterModels();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, settings]);

  const handleThemeChange = (newTheme: Theme) => {
    setLocalSettings(prev => ({ ...prev, theme: newTheme }));
    applyTheme(newTheme);
  };

  const handleTestProvider = async (providerType: ModelProviderType) => {
    setTestingProvider(providerType);
    setTestResults(prev => ({ ...prev, [providerType]: null }));

    // First save current settings so the backend has the latest config
    try {
      await updateSettings(localSettings);
    } catch {
      // Ignore save errors for testing
    }

    try {
      const result = await testProvider(providerType);
      setTestResults(prev => ({ ...prev, [providerType]: { success: true, message: result } }));
    } catch (error) {
      setTestResults(prev => ({ ...prev, [providerType]: { success: false, message: String(error) } }));
    } finally {
      setTestingProvider(null);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await updateSettings(localSettings);
      onClose();
    } catch (error) {
      console.error("Failed to save settings:", error);
      applyTheme(settings.theme);
    } finally {
      setIsSaving(false);
    }
  };

  const handleClose = () => {
    applyTheme(settings.theme);
    onClose();
  };

  const toggleProviderExpanded = (provider: ModelProviderType) => {
    setExpandedProviders(prev => ({ ...prev, [provider]: !prev[provider] }));
  };

  const updateProviderSetting = (
    provider: "claudeCli" | "geminiCli" | "openrouter" | "lmstudio",
    key: string,
    value: string | boolean
  ) => {
    setLocalSettings(prev => ({
      ...prev,
      providers: {
        ...prev.providers,
        [provider]: {
          ...prev.providers[provider],
          [key]: value,
        },
      },
    }));
    // Clear test result when settings change
    const providerTypeMap: Record<string, ModelProviderType> = {
      claudeCli: "claude-cli",
      geminiCli: "gemini-cli",
      openrouter: "openrouter",
      lmstudio: "lmstudio",
    };
    setTestResults(prev => ({ ...prev, [providerTypeMap[provider]]: null }));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-surface rounded-lg w-full max-w-lg shadow-xl max-h-[90vh] flex flex-col">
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

        {/* Tabs */}
        <div className="flex border-b border-theme-border">
          <button
            onClick={() => setActiveTab("general")}
            className={`flex-1 px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "general"
                ? "text-accent border-b-2 border-accent"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            General
          </button>
          <button
            onClick={() => setActiveTab("providers")}
            className={`flex-1 px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "providers"
                ? "text-accent border-b-2 border-accent"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            <span className="flex items-center justify-center gap-1">
              <Cpu className="w-4 h-4" />
              AI Providers
            </span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {activeTab === "general" && (
            <>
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
                        localSettings.theme === t.value
                          ? "border-accent bg-accent/10"
                          : "border-theme-border hover:border-text-muted"
                      }`}
                    >
                      <span className={`block text-sm font-medium ${
                        localSettings.theme === t.value ? "text-accent" : "text-text-primary"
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
                    value={localSettings.defaultZoom * 100}
                    onChange={(e) => setLocalSettings(prev => ({ ...prev, defaultZoom: Number(e.target.value) / 100 }))}
                    className="flex-1 h-2 bg-canvas-bg rounded-lg appearance-none cursor-pointer accent-accent"
                  />
                  <span className="text-text-primary font-mono w-12 text-right">
                    {Math.round(localSettings.defaultZoom * 100)}%
                  </span>
                </div>
                <p className="mt-1 text-xs text-text-muted">
                  Applied when opening a project (10% - 100%)
                </p>
              </div>
            </>
          )}

          {activeTab === "providers" && (
            <>
              {/* Default Provider Selection */}
              <div>
                <label className="flex items-center gap-2 text-sm text-text-secondary mb-2">
                  <Cpu className="w-4 h-4" />
                  Default AI Provider
                </label>
                <CustomSelect
                  value={localSettings.defaultProvider}
                  onChange={(value) => setLocalSettings(prev => ({ ...prev, defaultProvider: value as ModelProviderType }))}
                  options={PROVIDER_OPTIONS.map(p => ({ value: p.value, label: p.label }))}
                />
                <p className="mt-1 text-xs text-text-muted">
                  Select the AI provider to use for design generation
                </p>
              </div>

              {/* Provider Configurations */}
              <div className="space-y-3">
                {/* Claude CLI */}
                <ProviderSection
                  title="Claude CLI"
                  icon={<Terminal className="w-4 h-4" />}
                  isExpanded={expandedProviders["claude-cli"]}
                  onToggle={() => toggleProviderExpanded("claude-cli")}
                  isDefault={localSettings.defaultProvider === "claude-cli"}
                >
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs text-text-muted mb-1">Executable Path</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={localSettings.providers.claudeCli.executablePath}
                          onChange={(e) => updateProviderSetting("claudeCli", "executablePath", e.target.value)}
                          className="flex-1 bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary font-mono text-sm focus:outline-none focus:border-accent"
                          placeholder="claude"
                        />
                        <TestButton
                          onClick={() => handleTestProvider("claude-cli")}
                          isLoading={testingProvider === "claude-cli"}
                          disabled={!localSettings.providers.claudeCli.executablePath.trim()}
                        />
                      </div>
                    </div>
                    <TestResultDisplay result={testResults["claude-cli"]} />
                    <p className="text-xs text-text-muted">
                      Path to Claude CLI (e.g., "claude" or full path)
                    </p>
                  </div>
                </ProviderSection>

                {/* Gemini CLI */}
                <ProviderSection
                  title="Gemini CLI"
                  icon={<Terminal className="w-4 h-4" />}
                  isExpanded={expandedProviders["gemini-cli"]}
                  onToggle={() => toggleProviderExpanded("gemini-cli")}
                  isDefault={localSettings.defaultProvider === "gemini-cli"}
                >
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs text-text-muted mb-1">Executable Path</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={localSettings.providers.geminiCli.executablePath}
                          onChange={(e) => updateProviderSetting("geminiCli", "executablePath", e.target.value)}
                          className="flex-1 bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary font-mono text-sm focus:outline-none focus:border-accent"
                          placeholder="gemini"
                        />
                        <TestButton
                          onClick={() => handleTestProvider("gemini-cli")}
                          isLoading={testingProvider === "gemini-cli"}
                          disabled={!localSettings.providers.geminiCli.executablePath.trim()}
                        />
                      </div>
                    </div>
                    <TestResultDisplay result={testResults["gemini-cli"]} />
                    <p className="text-xs text-text-muted">
                      Path to Gemini CLI (e.g., "gemini" or full path)
                    </p>
                  </div>
                </ProviderSection>

                {/* OpenRouter */}
                <ProviderSection
                  title="OpenRouter API"
                  icon={<Globe className="w-4 h-4" />}
                  isExpanded={expandedProviders["openrouter"]}
                  onToggle={() => toggleProviderExpanded("openrouter")}
                  isDefault={localSettings.defaultProvider === "openrouter"}
                >
                  <div className="space-y-3">
                    <div>
                      <label className="flex items-center gap-1 text-xs text-text-muted mb-1">
                        <Key className="w-3 h-3" />
                        API Key
                      </label>
                      <input
                        type="password"
                        value={localSettings.providers.openrouter.apiKey}
                        onChange={(e) => updateProviderSetting("openrouter", "apiKey", e.target.value)}
                        className="w-full bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary font-mono text-sm focus:outline-none focus:border-accent"
                        placeholder="sk-or-..."
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs text-text-muted">Model</label>
                        <button
                          type="button"
                          onClick={fetchOpenRouterModels}
                          disabled={isLoadingModels}
                          className="flex items-center gap-1 text-xs text-text-muted hover:text-accent transition-colors disabled:opacity-50"
                          title="Refresh models list"
                        >
                          <RefreshCw className={`w-3 h-3 ${isLoadingModels ? "animate-spin" : ""}`} />
                          Refresh
                        </button>
                      </div>
                      <ModelSelect
                        value={localSettings.providers.openrouter.model}
                        onChange={(value) => updateProviderSetting("openrouter", "model", value)}
                        options={openRouterModels}
                        isLoading={isLoadingModels}
                      />
                      {modelsError && (
                        <p className="mt-1 text-xs text-red-400">
                          Failed to load models. Use "Custom Model..." to enter model ID manually.
                        </p>
                      )}
                    </div>
                    {localSettings.providers.openrouter.model === "custom" && (
                      <div>
                        <label className="block text-xs text-text-muted mb-1">Custom Model ID</label>
                        <input
                          type="text"
                          value={localSettings.providers.openrouter.customModel || ""}
                          onChange={(e) => updateProviderSetting("openrouter", "customModel", e.target.value)}
                          className="w-full bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary font-mono text-sm focus:outline-none focus:border-accent"
                          placeholder="provider/model-name"
                        />
                      </div>
                    )}
                    <div className="flex justify-end">
                      <TestButton
                        onClick={() => handleTestProvider("openrouter")}
                        isLoading={testingProvider === "openrouter"}
                        disabled={!localSettings.providers.openrouter.apiKey.trim()}
                      />
                    </div>
                    <TestResultDisplay result={testResults["openrouter"]} />
                    <p className="text-xs text-text-muted">
                      Get your API key from{" "}
                      <a
                        href="https://openrouter.ai/keys"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent hover:underline"
                      >
                        openrouter.ai/keys
                      </a>
                    </p>
                  </div>
                </ProviderSection>

                {/* LM Studio */}
                <ProviderSection
                  title="LM Studio (Local)"
                  icon={<Server className="w-4 h-4" />}
                  isExpanded={expandedProviders["lmstudio"]}
                  onToggle={() => toggleProviderExpanded("lmstudio")}
                  isDefault={localSettings.defaultProvider === "lmstudio"}
                >
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs text-text-muted mb-1">API Endpoint</label>
                      <input
                        type="text"
                        value={localSettings.providers.lmstudio.endpoint}
                        onChange={(e) => updateProviderSetting("lmstudio", "endpoint", e.target.value)}
                        className="w-full bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary font-mono text-sm focus:outline-none focus:border-accent"
                        placeholder="http://localhost:1234/v1"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-text-muted mb-1">Model Name (Optional)</label>
                      <input
                        type="text"
                        value={localSettings.providers.lmstudio.model || ""}
                        onChange={(e) => updateProviderSetting("lmstudio", "model", e.target.value)}
                        className="w-full bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary font-mono text-sm focus:outline-none focus:border-accent"
                        placeholder="Leave empty to use loaded model"
                      />
                    </div>
                    <div className="flex justify-end">
                      <TestButton
                        onClick={() => handleTestProvider("lmstudio")}
                        isLoading={testingProvider === "lmstudio"}
                        disabled={!localSettings.providers.lmstudio.endpoint.trim()}
                      />
                    </div>
                    <TestResultDisplay result={testResults["lmstudio"]} />
                    <p className="text-xs text-text-muted">
                      Start LM Studio and enable the local server (OpenAI-compatible API)
                    </p>
                  </div>
                </ProviderSection>
              </div>
            </>
          )}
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

// Helper Components

interface ProviderSectionProps {
  title: string;
  icon: React.ReactNode;
  isExpanded: boolean;
  onToggle: () => void;
  isDefault: boolean;
  children: React.ReactNode;
}

function ProviderSection({ title, icon, isExpanded, onToggle, isDefault, children }: ProviderSectionProps) {
  return (
    <div className="border border-theme-border rounded-lg">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between px-3 py-2 bg-surface-hover hover:bg-surface-active transition-colors rounded-t-lg"
      >
        <div className="flex items-center gap-2">
          {icon}
          <span className="text-sm font-medium text-text-primary">{title}</span>
          {isDefault && (
            <span className="text-xs bg-accent/20 text-accent px-2 py-0.5 rounded">
              Default
            </span>
          )}
        </div>
        {isExpanded ? (
          <ChevronDown className="w-4 h-4 text-text-muted" />
        ) : (
          <ChevronRight className="w-4 h-4 text-text-muted" />
        )}
      </button>
      {isExpanded && (
        <div className="px-3 py-3 border-t border-theme-border">
          {children}
        </div>
      )}
    </div>
  );
}

interface TestButtonProps {
  onClick: () => void;
  isLoading: boolean;
  disabled?: boolean;
}

function TestButton({ onClick, isLoading, disabled }: TestButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={isLoading || disabled}
      className="px-3 py-2 bg-surface-hover hover:bg-surface-active text-text-primary rounded transition-colors disabled:opacity-50 flex items-center gap-1 text-sm"
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : (
        "Test"
      )}
    </button>
  );
}

interface TestResultDisplayProps {
  result: TestResult | null;
}

function TestResultDisplay({ result }: TestResultDisplayProps) {
  if (!result) return null;

  return (
    <div
      className={`flex items-start gap-2 text-xs ${
        result.success ? "text-green-400" : "text-red-400"
      }`}
    >
      {result.success ? (
        <CheckCircle className="w-3 h-3 mt-0.5 flex-shrink-0" />
      ) : (
        <XCircle className="w-3 h-3 mt-0.5 flex-shrink-0" />
      )}
      <span className="break-all">{result.message}</span>
    </div>
  );
}

// Custom Select Component with proper dark theme support
interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}

function CustomSelect({ value, onChange, options }: CustomSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find(o => o.value === value);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary text-sm focus:outline-none focus:border-accent flex items-center justify-between"
      >
        <span>{selectedOption?.label || "Select..."}</span>
        <ChevronDown className={`w-4 h-4 text-text-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-surface border border-theme-border rounded-lg shadow-lg overflow-hidden">
          <div className="max-h-60 overflow-y-auto">
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onChange(option.value);
                  setIsOpen(false);
                }}
                className={`w-full px-3 py-2 text-left text-sm flex items-center justify-between transition-colors ${
                  option.value === value
                    ? "bg-accent/20 text-accent"
                    : "text-text-primary hover:bg-surface-hover"
                }`}
              >
                <span>{option.label}</span>
                {option.value === value && <Check className="w-4 h-4" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Model Select Component with free model indicator
interface ModelSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: OpenRouterModel[];
  isLoading?: boolean;
}

function ModelSelect({ value, onChange, options, isLoading }: ModelSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});

  const selectedOption = options.find(o => o.value === value);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Calculate dropdown position when opening
  useEffect(() => {
    if (isOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setDropdownStyle({
        position: 'fixed',
        top: rect.bottom + 4,
        left: rect.left,
        width: rect.width,
        zIndex: 9999,
      });
    }
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        disabled={isLoading}
        className="w-full bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary text-sm focus:outline-none focus:border-accent flex items-center justify-between disabled:opacity-50"
      >
        <span className="flex items-center gap-2 truncate">
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading models...
            </>
          ) : (
            <>
              {selectedOption?.isFree && (
                <Gem className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              )}
              <span className="truncate">{selectedOption?.label || "Select model..."}</span>
            </>
          )}
        </span>
        <ChevronDown className={`w-4 h-4 text-text-muted transition-transform flex-shrink-0 ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && !isLoading && (
        <div
          style={dropdownStyle}
          className="bg-surface border border-theme-border rounded-lg shadow-xl"
        >
          <div className="max-h-72 overflow-y-auto">
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onChange(option.value);
                  setIsOpen(false);
                }}
                className={`w-full px-3 py-2 text-left text-sm flex items-center gap-2 transition-colors ${
                  option.value === value
                    ? "bg-accent/20 text-accent"
                    : "text-text-primary hover:bg-surface-hover"
                }`}
              >
                {option.isFree ? (
                  <span title="Free model">
                    <Gem className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  </span>
                ) : (
                  <span className="w-4 flex-shrink-0" />
                )}
                <span className="truncate flex-1">{option.label}</span>
                {option.value === value && <Check className="w-4 h-4 flex-shrink-0" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
