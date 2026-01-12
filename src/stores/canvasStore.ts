import { create } from "zustand";
import type { ViewMode, PromptHistoryEntry } from "../types";

export interface Notification {
  id: string;
  type: "error" | "success" | "info";
  message: string;
  frameId?: string;
  timestamp: number;
}

interface CanvasStore {
  scale: number;
  positionX: number;
  positionY: number;
  isDragging: boolean;
  isPanning: boolean;
  generatingFrameIds: Set<string>;
  notifications: Notification[];
  viewMode: ViewMode;
  frameHistory: Map<string, PromptHistoryEntry[]>;

  setScale: (scale: number) => void;
  setPosition: (x: number, y: number) => void;
  setIsDragging: (isDragging: boolean) => void;
  setIsPanning: (isPanning: boolean) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  fitToScreen: () => void;
  setFrameGenerating: (frameId: string, isGenerating: boolean) => void;
  addNotification: (notification: Omit<Notification, "id" | "timestamp">) => void;
  removeNotification: (id: string) => void;
  clearNotifications: () => void;
  setViewMode: (mode: ViewMode) => void;
  addFrameHistory: (frameId: string, entry: Omit<PromptHistoryEntry, "id" | "timestamp">) => void;
  getFrameHistory: (frameId: string) => PromptHistoryEntry[];
}

const MIN_SCALE = 0.1;
const MAX_SCALE = 3;
const ZOOM_STEP = 0.1;

export const useCanvasStore = create<CanvasStore>((set, get) => ({
  scale: 0.5,
  positionX: 0,
  positionY: 0,
  isDragging: false,
  isPanning: false,
  generatingFrameIds: new Set<string>(),
  notifications: [],
  viewMode: "desktop" as ViewMode,
  frameHistory: new Map<string, PromptHistoryEntry[]>(),

  setScale: (scale) => {
    set({ scale: Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale)) });
  },

  setPosition: (x, y) => {
    set({ positionX: x, positionY: y });
  },

  setIsDragging: (isDragging) => {
    set({ isDragging });
  },

  setIsPanning: (isPanning) => {
    set({ isPanning });
  },

  zoomIn: () => {
    set((state) => ({
      scale: Math.min(MAX_SCALE, state.scale + ZOOM_STEP),
    }));
  },

  zoomOut: () => {
    set((state) => ({
      scale: Math.max(MIN_SCALE, state.scale - ZOOM_STEP),
    }));
  },

  resetZoom: () => {
    set({ scale: 1, positionX: 0, positionY: 0 });
  },

  fitToScreen: () => {
    set({ scale: 0.5, positionX: 0, positionY: 0 });
  },

  setFrameGenerating: (frameId, isGenerating) => {
    set((state) => {
      const newSet = new Set(state.generatingFrameIds);
      if (isGenerating) {
        newSet.add(frameId);
      } else {
        newSet.delete(frameId);
      }
      return { generatingFrameIds: newSet };
    });
  },

  addNotification: (notification) => {
    const id = crypto.randomUUID();
    set((state) => ({
      notifications: [
        ...state.notifications,
        { ...notification, id, timestamp: Date.now() },
      ],
    }));
    // Auto-remove after 5 seconds for non-error notifications
    if (notification.type !== "error") {
      setTimeout(() => {
        set((state) => ({
          notifications: state.notifications.filter((n) => n.id !== id),
        }));
      }, 5000);
    }
  },

  removeNotification: (id) => {
    set((state) => ({
      notifications: state.notifications.filter((n) => n.id !== id),
    }));
  },

  clearNotifications: () => {
    set({ notifications: [] });
  },

  setViewMode: (mode) => {
    set({ viewMode: mode });
  },

  addFrameHistory: (frameId, entry) => {
    const id = crypto.randomUUID();
    set((state) => {
      const newHistory = new Map(state.frameHistory);
      const frameEntries = newHistory.get(frameId) || [];
      newHistory.set(frameId, [...frameEntries, { ...entry, id, timestamp: Date.now() }]);
      return { frameHistory: newHistory };
    });
  },

  getFrameHistory: (frameId) => {
    return get().frameHistory.get(frameId) || [];
  },
}));
