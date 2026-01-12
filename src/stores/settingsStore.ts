import { create } from "zustand";
import type { AppSettings, Theme } from "../types";
import * as api from "../lib/tauri";

interface SettingsStore {
  settings: AppSettings;
  isLoading: boolean;
  isLoaded: boolean;
  error: string | null;

  loadSettings: () => Promise<void>;
  updateSettings: (settings: Partial<AppSettings>) => Promise<void>;
  testClaudePath: (path: string) => Promise<string>;
  applyTheme: (theme: Theme) => void;
}

const DEFAULT_SETTINGS: AppSettings = {
  defaultZoom: 0.7,
  claudeCliPath: "claude",
  theme: "classical",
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
      const settings = await api.getSettings();
      // Get theme from localStorage as fallback (for instant load support)
      const localTheme = localStorage.getItem(THEME_STORAGE_KEY) as Theme | null;
      // Ensure theme has a default value for backward compatibility
      const settingsWithTheme = {
        ...DEFAULT_SETTINGS,
        ...settings,
        theme: settings.theme || localTheme || DEFAULT_SETTINGS.theme,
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

  applyTheme: (theme: Theme) => {
    applyThemeToDocument(theme);
  },
}));
