import { create } from "zustand";
import type { StyleControl, StyleControlData } from "../types";
import * as api from "../lib/tauri";

interface StyleControlStore {
  // State
  data: StyleControlData | null;
  isLoading: boolean;
  isExtracting: boolean;
  error: string | null;

  // Selection mode state
  isSelectionMode: boolean;
  selectedFrameIds: string[];
  maxSelections: number;

  // Data actions
  loadStyleControls: (projectSlug: string) => Promise<void>;
  saveStyleControls: (projectSlug: string) => Promise<void>;

  // Selection mode actions
  enterSelectionMode: () => void;
  exitSelectionMode: () => void;
  toggleFrameSelection: (frameId: string) => void;
  clearSelections: () => void;

  // Style CRUD
  createStyleFromSelection: (projectSlug: string, name?: string) => Promise<StyleControl | null>;
  updateStyle: (id: string, updates: Partial<StyleControl>) => void;
  deleteStyle: (id: string) => void;
  renameStyle: (id: string, newName: string) => void;
  selectStyle: (id: string | null) => void;

  // Helpers
  getNextStyleNumber: () => number;
  getSelectedStyle: () => StyleControl | null;
  clearError: () => void;
}

const createEmptyStyleControlData = (): StyleControlData => ({
  styles: [],
  selectedStyleId: null,
});

export const useStyleControlStore = create<StyleControlStore>((set, get) => ({
  data: null,
  isLoading: false,
  isExtracting: false,
  error: null,
  isSelectionMode: false,
  selectedFrameIds: [],
  maxSelections: 3,

  loadStyleControls: async (projectSlug) => {
    set({ isLoading: true, error: null });
    try {
      const data = await api.getStyleControls(projectSlug);
      set({ data: data || createEmptyStyleControlData(), isLoading: false });
    } catch (error) {
      console.error("Failed to load style controls:", error);
      set({
        data: createEmptyStyleControlData(),
        isLoading: false,
        error: error instanceof Error ? error.message : "Failed to load style controls"
      });
    }
  },

  saveStyleControls: async (projectSlug) => {
    const { data } = get();
    if (!data) return;

    try {
      await api.saveStyleControls(projectSlug, data);
    } catch (error) {
      console.error("Failed to save style controls:", error);
      set({ error: error instanceof Error ? error.message : "Failed to save style controls" });
    }
  },

  enterSelectionMode: () => {
    set({ isSelectionMode: true, selectedFrameIds: [] });
  },

  exitSelectionMode: () => {
    set({ isSelectionMode: false, selectedFrameIds: [] });
  },

  toggleFrameSelection: (frameId) => {
    const { selectedFrameIds, maxSelections } = get();

    if (selectedFrameIds.includes(frameId)) {
      // Deselect
      set({ selectedFrameIds: selectedFrameIds.filter(id => id !== frameId) });
    } else if (selectedFrameIds.length < maxSelections) {
      // Select (if under limit)
      set({ selectedFrameIds: [...selectedFrameIds, frameId] });
    }
    // If at max selections, don't add more
  },

  clearSelections: () => {
    set({ selectedFrameIds: [] });
  },

  createStyleFromSelection: async (projectSlug, name) => {
    const { selectedFrameIds, data, getNextStyleNumber } = get();

    if (selectedFrameIds.length === 0) {
      set({ error: "No frames selected" });
      return null;
    }

    set({ isExtracting: true, error: null });

    try {
      // Call backend to extract style from frames
      const extractedStyle = await api.extractStyleFromFrames(projectSlug, selectedFrameIds);

      // Generate name if not provided
      const styleName = name || `Style ${getNextStyleNumber()}`;

      // Create the style with the name
      const newStyle: StyleControl = {
        ...extractedStyle,
        name: styleName,
      };

      // Add to data
      const currentData = data || createEmptyStyleControlData();
      const updatedData: StyleControlData = {
        styles: [...currentData.styles, newStyle],
        selectedStyleId: newStyle.id, // Auto-select the new style
      };

      set({
        data: updatedData,
        isExtracting: false,
        isSelectionMode: false,
        selectedFrameIds: [],
      });

      // Save to disk
      await api.saveStyleControls(projectSlug, updatedData);

      return newStyle;
    } catch (error) {
      console.error("Failed to extract style:", error);
      set({
        isExtracting: false,
        error: error instanceof Error ? error.message : "Failed to extract style"
      });
      return null;
    }
  },

  updateStyle: (id, updates) => {
    set((state) => {
      if (!state.data) return state;

      return {
        data: {
          ...state.data,
          styles: state.data.styles.map(style =>
            style.id === id
              ? { ...style, ...updates, updatedAt: new Date().toISOString() }
              : style
          ),
        },
      };
    });
  },

  deleteStyle: (id) => {
    set((state) => {
      if (!state.data) return state;

      const updatedStyles = state.data.styles.filter(style => style.id !== id);
      const newSelectedId = state.data.selectedStyleId === id
        ? (updatedStyles.length > 0 ? updatedStyles[0].id : null)
        : state.data.selectedStyleId;

      return {
        data: {
          styles: updatedStyles,
          selectedStyleId: newSelectedId,
        },
      };
    });
  },

  renameStyle: (id, newName) => {
    set((state) => {
      if (!state.data) return state;

      return {
        data: {
          ...state.data,
          styles: state.data.styles.map(style =>
            style.id === id
              ? { ...style, name: newName, updatedAt: new Date().toISOString() }
              : style
          ),
        },
      };
    });
  },

  selectStyle: (id) => {
    set((state) => {
      if (!state.data) return state;

      return {
        data: {
          ...state.data,
          selectedStyleId: id,
        },
      };
    });
  },

  getNextStyleNumber: () => {
    const { data } = get();
    if (!data || data.styles.length === 0) return 1;

    // Find the highest number used in style names matching "Style N" pattern
    const styleNumbers = data.styles
      .map(style => {
        const match = style.name.match(/^Style (\d+)$/);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter(n => n > 0);

    return styleNumbers.length > 0 ? Math.max(...styleNumbers) + 1 : 1;
  },

  getSelectedStyle: () => {
    const { data } = get();
    if (!data || !data.selectedStyleId) return null;
    return data.styles.find(style => style.id === data.selectedStyleId) || null;
  },

  clearError: () => {
    set({ error: null });
  },
}));
