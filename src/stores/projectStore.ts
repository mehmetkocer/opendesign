import { create } from "zustand";
import type { Project, Frame } from "../types";
import * as api from "../lib/tauri";
import type { ProjectLoadError } from "../lib/tauri";

interface ProjectStore {
  // State
  projects: Project[];
  projectLoadErrors: ProjectLoadError[];
  currentProject: Project | null;
  frames: Frame[];
  selectedFrameId: string | null;
  isLoading: boolean;
  error: string | null;

  // Project actions
  loadProjects: () => Promise<void>;
  dismissLoadErrors: () => void;
  createProject: (name: string, description: string) => Promise<Project>;
  openProject: (slug: string) => Promise<void>;
  updateProject: (
    slug: string,
    updates: Partial<Pick<Project, "name" | "description" | "designPreferences">>
  ) => Promise<void>;
  deleteProject: (slug: string) => Promise<void>;
  closeProject: () => void;

  // Frame actions
  loadFrames: () => Promise<void>;
  createFrame: (
    name: string,
    deviceType: Frame["deviceType"],
    x: number,
    y: number
  ) => Promise<Frame>;
  updateFrame: (
    frameId: string,
    updates: Partial<Pick<Frame, "name" | "width" | "height"> & { positionX?: number; positionY?: number }>
  ) => Promise<void>;
  updateFramePositions: (
    positions: Array<{ frameId: string; x: number; y: number }>
  ) => Promise<void>;
  deleteFrame: (frameId: string) => Promise<void>;
  selectFrame: (frameId: string | null) => void;

  // Error handling
  clearError: () => void;
}

export const useProjectStore = create<ProjectStore>((set, get) => ({
  projects: [],
  projectLoadErrors: [],
  currentProject: null,
  frames: [],
  selectedFrameId: null,
  isLoading: false,
  error: null,

  loadProjects: async () => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.listProjectsWithErrors();
      set({
        projects: response.projects,
        projectLoadErrors: response.loadErrors,
        isLoading: false
      });
      // Log errors to console for debugging
      if (response.loadErrors.length > 0) {
        console.warn(
          `[OpenDesign] ${response.loadErrors.length} project(s) failed to load:`,
          response.loadErrors
        );
      }
    } catch (error) {
      set({ error: String(error), isLoading: false });
    }
  },

  dismissLoadErrors: () => {
    set({ projectLoadErrors: [] });
  },

  createProject: async (name, description) => {
    set({ isLoading: true, error: null });
    try {
      const project = await api.createProject(name, description);
      set((state) => ({
        projects: [project, ...state.projects],
        isLoading: false,
      }));
      return project;
    } catch (error) {
      set({ error: String(error), isLoading: false });
      throw error;
    }
  },

  openProject: async (slug) => {
    set({ isLoading: true, error: null });
    try {
      const project = await api.getProject(slug);
      const frames = await api.listFrames(slug);
      set({
        currentProject: project,
        frames,
        selectedFrameId: null,
        isLoading: false,
      });
    } catch (error) {
      set({ error: String(error), isLoading: false });
      throw error;
    }
  },

  updateProject: async (slug, updates) => {
    set({ isLoading: true, error: null });
    try {
      const project = await api.updateProject(slug, updates);
      set((state) => ({
        currentProject:
          state.currentProject?.slug === slug ? project : state.currentProject,
        projects: state.projects.map((p) => (p.slug === slug ? project : p)),
        isLoading: false,
      }));
    } catch (error) {
      set({ error: String(error), isLoading: false });
      throw error;
    }
  },

  deleteProject: async (slug) => {
    set({ isLoading: true, error: null });
    try {
      await api.deleteProject(slug);
      set((state) => ({
        projects: state.projects.filter((p) => p.slug !== slug),
        currentProject:
          state.currentProject?.slug === slug ? null : state.currentProject,
        isLoading: false,
      }));
    } catch (error) {
      set({ error: String(error), isLoading: false });
      throw error;
    }
  },

  closeProject: () => {
    set({
      currentProject: null,
      frames: [],
      selectedFrameId: null,
    });
  },

  loadFrames: async () => {
    const { currentProject } = get();
    if (!currentProject) return;

    set({ isLoading: true, error: null });
    try {
      const frames = await api.listFrames(currentProject.slug);
      set({ frames, isLoading: false });
    } catch (error) {
      set({ error: String(error), isLoading: false });
    }
  },

  createFrame: async (name, deviceType, x, y) => {
    const { currentProject } = get();
    if (!currentProject) throw new Error("No project open");

    set({ isLoading: true, error: null });
    try {
      const frame = await api.createFrame(
        currentProject.slug,
        name,
        deviceType,
        x,
        y
      );
      set((state) => ({
        frames: [...state.frames, frame],
        selectedFrameId: frame.id,
        isLoading: false,
      }));
      return frame;
    } catch (error) {
      set({ error: String(error), isLoading: false });
      throw error;
    }
  },

  updateFrame: async (frameId, updates) => {
    const { currentProject } = get();
    if (!currentProject) throw new Error("No project open");

    try {
      const frame = await api.updateFrame(currentProject.slug, frameId, updates);
      set((state) => ({
        frames: state.frames.map((f) => (f.id === frameId ? frame : f)),
      }));
    } catch (error) {
      set({ error: String(error) });
      throw error;
    }
  },

  updateFramePositions: async (positions) => {
    const { currentProject } = get();
    if (!currentProject) throw new Error("No project open");

    if (positions.length === 0) return;

    // Optimistic UI update - update all positions immediately
    set((state) => ({
      frames: state.frames.map((f) => {
        const newPos = positions.find((p) => p.frameId === f.id);
        if (newPos) {
          return {
            ...f,
            position: { x: newPos.x, y: newPos.y },
          };
        }
        return f;
      }),
    }));

    // Persist to backend in parallel
    try {
      await Promise.all(
        positions.map((pos) =>
          api.updateFrame(currentProject.slug, pos.frameId, {
            positionX: pos.x,
            positionY: pos.y,
          })
        )
      );
    } catch (error) {
      // On error, reload frames to get correct state
      const frames = await api.listFrames(currentProject.slug);
      set({ frames, error: String(error) });
      throw error;
    }
  },

  deleteFrame: async (frameId) => {
    const { currentProject } = get();
    if (!currentProject) throw new Error("No project open");

    try {
      await api.deleteFrame(currentProject.slug, frameId);
      set((state) => ({
        frames: state.frames.filter((f) => f.id !== frameId),
        selectedFrameId:
          state.selectedFrameId === frameId ? null : state.selectedFrameId,
      }));
    } catch (error) {
      set({ error: String(error) });
      throw error;
    }
  },

  selectFrame: (frameId) => {
    set({ selectedFrameId: frameId });
  },

  clearError: () => {
    set({ error: null });
  },
}));
