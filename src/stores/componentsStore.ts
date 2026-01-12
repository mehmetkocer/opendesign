import { create } from "zustand";
import type { Component } from "../types";
import * as api from "../lib/tauri";

interface ComponentsStore {
  // State
  components: Component[];
  isLoading: boolean;
  error: string | null;

  // Actions
  loadComponents: (projectSlug: string) => Promise<void>;
  createComponent: (
    projectSlug: string,
    name: string,
    description: string,
    templateHtml: string,
    styleCss: string,
    sourceFrameId: string | null,
    sourceSelector: string | null,
    tags: string[]
  ) => Promise<Component>;
  updateComponent: (
    projectSlug: string,
    componentSlug: string,
    updates: {
      name?: string;
      description?: string;
      templateHtml?: string;
      styleCss?: string;
      tags?: string[];
    }
  ) => Promise<void>;
  deleteComponent: (projectSlug: string, componentSlug: string) => Promise<void>;
  clearError: () => void;
}

export const useComponentsStore = create<ComponentsStore>((set) => ({
  components: [],
  isLoading: false,
  error: null,

  loadComponents: async (projectSlug) => {
    set({ isLoading: true, error: null });
    try {
      const components = await api.listComponents(projectSlug);
      set({ components, isLoading: false });
    } catch (error) {
      set({ error: String(error), isLoading: false });
    }
  },

  createComponent: async (
    projectSlug,
    name,
    description,
    templateHtml,
    styleCss,
    sourceFrameId,
    sourceSelector,
    tags
  ) => {
    set({ isLoading: true, error: null });
    try {
      const component = await api.createComponent(
        projectSlug,
        name,
        description,
        templateHtml,
        styleCss,
        sourceFrameId,
        sourceSelector,
        tags
      );
      set((state) => ({
        components: [...state.components, component].sort((a, b) =>
          a.name.localeCompare(b.name)
        ),
        isLoading: false,
      }));
      return component;
    } catch (error) {
      set({ error: String(error), isLoading: false });
      throw error;
    }
  },

  updateComponent: async (projectSlug, componentSlug, updates) => {
    set({ isLoading: true, error: null });
    try {
      const component = await api.updateComponent(projectSlug, componentSlug, updates);
      set((state) => ({
        components: state.components
          .map((c) => (c.slug === componentSlug ? component : c))
          .sort((a, b) => a.name.localeCompare(b.name)),
        isLoading: false,
      }));
    } catch (error) {
      set({ error: String(error), isLoading: false });
      throw error;
    }
  },

  deleteComponent: async (projectSlug, componentSlug) => {
    set({ isLoading: true, error: null });
    try {
      await api.deleteComponent(projectSlug, componentSlug);
      set((state) => ({
        components: state.components.filter((c) => c.slug !== componentSlug),
        isLoading: false,
      }));
    } catch (error) {
      set({ error: String(error), isLoading: false });
      throw error;
    }
  },

  clearError: () => {
    set({ error: null });
  },
}));
