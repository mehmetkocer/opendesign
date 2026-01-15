import { create } from "zustand";
import type { AppSettings, Theme, ModelProviderType } from "../types";
import * as api from "../lib/tauri";

interface SettingsStore {
  settings: AppSettings;
  isLoading: boolean;
  isLoaded: boolean;
  error: string | null;

  loadSettings: () => Promise<void>;
  updateSettings: (settings: Partial<AppSettings>) => Promise<void>;
  testClaudePath: (path: string) => Promise<string>;
  testProvider: (providerType: ModelProviderType) => Promise<string>;
  applyTheme: (theme: Theme) => void;
}

const DEFAULT_SETTINGS: AppSettings = {
  defaultZoom: 0.7,
  theme: "classical",
  defaultProvider: "claude-cli",
  providers: {
    claudeCli: {
      enabled: true,
      executablePath: "claude",
    },
    geminiCli: {
      enabled: false,
      executablePath: "gemini",
    },
    openrouter: {
      enabled: false,
      apiKey: "",
      model: "anthropic/claude-sonnet-4.5",
    },
    lmstudio: {
      enabled: false,
      endpoint: "http://localhost:1234/v1",
    },
  },
};

// Migrate legacy settings to new format
const migrateSettings = (settings: AppSettings): AppSettings => {
  // If legacy claudeCliPath is set and providers doesn't exist or is from default
  if (settings.claudeCliPath && (!settings.providers || !settings.defaultProvider)) {
    return {
      ...DEFAULT_SETTINGS,
      ...settings,
      defaultProvider: "claude-cli",
      providers: {
        ...DEFAULT_SETTINGS.providers,
        claudeCli: {
          ...DEFAULT_SETTINGS.providers.claudeCli,
          executablePath: settings.claudeCliPath,
        },
      },
      claudeCliPath: undefined,
    };
  }
  // Ensure all required fields exist
  return {
    ...DEFAULT_SETTINGS,
    ...settings,
    providers: {
      ...DEFAULT_SETTINGS.providers,
      ...settings.providers,
    },
  };
};

const THEME_STORAGE_KEY = "opendesign-theme";

// Apply theme to document and save to localStorage for instant load on restart
const applyThemeToDocument = (theme: Theme) => {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(THEME_STORAGE_KEY, theme);
};

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  isLoading: false,
  isLoaded: false,
  error: null,

  loadSettings: async () => {
    set({ isLoading: true, error: null });
    try {
      const rawSettings = await api.getSettings();
      // Get theme from localStorage as fallback (for instant load support)
      const localTheme = localStorage.getItem(THEME_STORAGE_KEY) as Theme | null;
      // Migrate legacy settings and ensure all fields exist
      const migratedSettings = migrateSettings(rawSettings);
      const settingsWithTheme = {
        ...migratedSettings,
        theme: migratedSettings.theme || localTheme || DEFAULT_SETTINGS.theme,
      };
      applyThemeToDocument(settingsWithTheme.theme);
      set({ settings: settingsWithTheme, isLoading: false, isLoaded: true });
    } catch (error) {
      console.error("Failed to load settings:", error);
      // On error, try to use localStorage theme
      const localTheme = localStorage.getItem(THEME_STORAGE_KEY) as Theme | null;
      const fallbackTheme = localTheme || DEFAULT_SETTINGS.theme;
      applyThemeToDocument(fallbackTheme);
      set({ error: String(error), isLoading: false, isLoaded: true });
    }
  },

  updateSettings: async (updates) => {
    const { settings } = get();
    const newSettings = { ...settings, ...updates };
    set({ isLoading: true, error: null });
    try {
      await api.saveSettings(newSettings);
      // Apply theme if it was updated
      if (updates.theme) {
        applyThemeToDocument(updates.theme);
      }
      set({ settings: newSettings, isLoading: false });
    } catch (error) {
      console.error("Failed to save settings:", error);
      set({ error: String(error), isLoading: false });
      throw error;
    }
  },

  testClaudePath: async (path) => {
    return api.testClaudeConnection(path);
  },

  testProvider: async (providerType: ModelProviderType) => {
    return api.testProviderConnection(providerType);
  },

  applyTheme: (theme: Theme) => {
    applyThemeToDocument(theme);
  },
}));
