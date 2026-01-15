import { create } from "zustand";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import type {
  GenerationTask,
  GenerationQueuedEvent,
  GenerationStartedEvent,
  GenerationCompleteEvent,
} from "../types";
import * as api from "../lib/tauri";

interface GenerationStore {
  // State
  tasks: Map<string, GenerationTask>;
  streamingOutput: Map<string, string>; // taskId -> accumulated output
  isListening: boolean;

  // Actions
  queueGeneration: (
    projectSlug: string,
    frameId: string,
    prompt: string
  ) => Promise<string>;
  cancelGeneration: (taskId: string) => Promise<void>;
  getFrameTasks: (frameId: string) => GenerationTask[];
  getActiveFrameTasks: (frameId: string) => GenerationTask[];
  getActiveTasks: () => GenerationTask[];
  getTask: (taskId: string) => GenerationTask | undefined;
  getStreamingOutput: (taskId: string) => string;
  clearCompletedTasks: () => void;

  // Internal actions for event handling
  _updateTask: (taskId: string, updates: Partial<GenerationTask>) => void;
  _addTask: (task: GenerationTask) => void;
  _appendStreamingOutput: (taskId: string, output: string) => void;
  _startListening: () => Promise<void>;
  _stopListening: () => void;

  // Event listener cleanup functions
  _unlistenFns: UnlistenFn[];
}

export const useGenerationStore = create<GenerationStore>((set, get) => ({
  tasks: new Map(),
  streamingOutput: new Map(),
  isListening: false,
  _unlistenFns: [],

  queueGeneration: async (projectSlug, frameId, prompt) => {
    // Start listening if not already
    if (!get().isListening) {
      await get()._startListening();
    }

    const taskId = await api.queueFrameGeneration(projectSlug, frameId, prompt);
    return taskId;
  },

  cancelGeneration: async (taskId) => {
    await api.cancelGeneration(taskId);
  },

  getFrameTasks: (frameId) => {
    const tasks = get().tasks;
    return Array.from(tasks.values()).filter((t) => t.frameId === frameId);
  },

  getActiveFrameTasks: (frameId) => {
    const tasks = get().tasks;
    return Array.from(tasks.values()).filter(
      (t) =>
        t.frameId === frameId &&
        (t.status === "pending" || t.status === "running")
    );
  },

  getActiveTasks: () => {
    const tasks = get().tasks;
    return Array.from(tasks.values()).filter(
      (t) => t.status === "pending" || t.status === "running"
    );
  },

  getTask: (taskId) => {
    return get().tasks.get(taskId);
  },

  getStreamingOutput: (taskId) => {
    return get().streamingOutput.get(taskId) || "";
  },

  clearCompletedTasks: () => {
    set((state) => {
      const newTasks = new Map(state.tasks);
      const newStreaming = new Map(state.streamingOutput);
      for (const [taskId, task] of newTasks) {
        if (
          task.status === "completed" ||
          task.status === "failed" ||
          task.status === "cancelled"
        ) {
          newTasks.delete(taskId);
          newStreaming.delete(taskId);
        }
      }
      return { tasks: newTasks, streamingOutput: newStreaming };
    });
  },

  _updateTask: (taskId, updates) => {
    set((state) => {
      const newTasks = new Map(state.tasks);
      const existing = newTasks.get(taskId);
      if (existing) {
        newTasks.set(taskId, { ...existing, ...updates });
      }
      return { tasks: newTasks };
    });
  },

  _addTask: (task) => {
    set((state) => {
      const newTasks = new Map(state.tasks);
      newTasks.set(task.id, task);
      return { tasks: newTasks };
    });
  },

  _appendStreamingOutput: (taskId, output) => {
    set((state) => {
      const newStreaming = new Map(state.streamingOutput);
      const existing = newStreaming.get(taskId) || "";
      newStreaming.set(taskId, existing + output);
      return { streamingOutput: newStreaming };
    });
  },

  _startListening: async () => {
    if (get().isListening) return;

    const unlistenFns: UnlistenFn[] = [];

    // Listen for task queued events
    const unlistenQueued = await listen<GenerationQueuedEvent>(
      "generation-queued",
      (event) => {
        const { taskId, projectSlug, frameId, prompt } = event.payload;
        get()._addTask({
          id: taskId,
          projectSlug,
          frameId,
          prompt,
          status: "pending",
          createdAt: new Date().toISOString(),
        });
      }
    );
    unlistenFns.push(unlistenQueued);

    // Listen for task started events
    const unlistenStarted = await listen<GenerationStartedEvent>(
      "generation-started",
      (event) => {
        const { taskId } = event.payload;
        get()._updateTask(taskId, {
          status: "running",
          startedAt: new Date().toISOString(),
        });
      }
    );
    unlistenFns.push(unlistenStarted);

    // Listen for progress events (streaming output)
    const unlistenProgress = await listen<string>(
      "generation-progress",
      (event) => {
        // The progress event payload might be just a string or structured
        // Based on the backend, it emits via the event_name which is "generation-progress"
        // but the actual structure depends on how the provider emits it
        // For now, we'll handle it as a simple string
        const output = event.payload;
        // We need to figure out which task this belongs to
        // The backend emits to "generation-progress" but doesn't include taskId directly
        // We'll need to update the backend to include taskId, or track the active task
        // For now, update the most recent running task
        const activeTasks = get().getActiveTasks();
        const runningTask = activeTasks.find((t) => t.status === "running");
        if (runningTask && typeof output === "string") {
          get()._appendStreamingOutput(runningTask.id, output);
        }
      }
    );
    unlistenFns.push(unlistenProgress);

    // Listen for completion events
    const unlistenComplete = await listen<GenerationCompleteEvent>(
      "generation-complete",
      (event) => {
        const { taskId, success, error, output } = event.payload;
        get()._updateTask(taskId, {
          status: success ? "completed" : (error === "Cancelled by user" ? "cancelled" : "failed"),
          completedAt: new Date().toISOString(),
          error: error,
          output: output,
        });
      }
    );
    unlistenFns.push(unlistenComplete);

    set({ isListening: true, _unlistenFns: unlistenFns });
  },

  _stopListening: () => {
    const { _unlistenFns } = get();
    for (const unlisten of _unlistenFns) {
      unlisten();
    }
    set({ isListening: false, _unlistenFns: [] });
  },
}));

// Helper hook to check if a frame has active generation
export function useFrameGenerating(frameId: string): boolean {
  const activeTasks = useGenerationStore((state) =>
    Array.from(state.tasks.values()).filter(
      (t) =>
        t.frameId === frameId &&
        (t.status === "pending" || t.status === "running")
    )
  );
  return activeTasks.length > 0;
}

// Helper hook to get active task for a frame
export function useActiveFrameTask(frameId: string): GenerationTask | undefined {
  const tasks = useGenerationStore((state) => state.tasks);
  return Array.from(tasks.values()).find(
    (t) =>
      t.frameId === frameId &&
      (t.status === "pending" || t.status === "running")
  );
}
