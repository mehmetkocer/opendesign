import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { listen } from "@tauri-apps/api/event";
import {
  ArrowLeft,
  Plus,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Settings,
  Loader2,
  Package,
  AlertTriangle,
  Lightbulb,
  Activity,
  Palette,
} from "lucide-react";
import { useProjectStore } from "../stores/projectStore";
import { useCanvasStore } from "../stores/canvasStore";
import { useGenerationStore } from "../stores/generationStore";
import { useStyleControlStore } from "../stores/styleControlStore";
import type { GenerationCompleteEvent } from "../types";
import Canvas from "../components/Canvas";
import Frame from "../components/Frame";
import AddFrameModal from "../components/AddFrameModal";
import PromptDialog from "../components/PromptDialog";
import ProjectSettingsModal from "../components/ProjectSettingsModal";
import NotificationToast from "../components/NotificationToast";
import SaveComponentModal from "../components/SaveComponentModal";
import CommonsModal from "../components/CommonsModal";
import GenerationStatus from "../components/GenerationStatus";
import StyleControlModal from "../components/StyleControlModal";
import StyleSelectionOverlay from "../components/StyleSelectionOverlay";
import type { Frame as FrameType, DeviceType, ViewMode, PromptHistoryEntry, PickedElement } from "../types";
import { calculateRepositionedFrames } from "../lib/frameLayout";

function DeleteFrameConfirmModal({
  frame,
  onClose,
  onConfirm,
}: {
  frame: FrameType | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  if (!frame) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-surface rounded-lg p-6 w-full max-w-md shadow-xl">
        <div className="flex items-start gap-3 mb-4">
          <div className="p-2 bg-red-500/10 rounded-lg">
            <AlertTriangle className="w-6 h-6 text-red-500" />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-text-primary">Delete Frame</h2>
            <p className="text-text-muted text-sm mt-1">This action cannot be undone.</p>
          </div>
        </div>
        <p className="text-text-secondary mb-6">
          Are you sure you want to delete "{frame.name}"? All design content in this frame will be permanently removed.
        </p>
        <div className="flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-text-secondary hover:text-text-primary transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-text-primary rounded transition-colors"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
import * as api from "../lib/tauri";

const VIEW_MODES: { mode: ViewMode; label: string }[] = [
  { mode: "mobile", label: "Mobile" },
  { mode: "tablet", label: "Tablet" },
  { mode: "desktop", label: "Desktop" },
];

export default function DesignPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const {
    currentProject,
    frames,
    selectedFrameId,
    isLoading,
    openProject,
    createFrame,
    updateFrame,
    updateFramePositions,
    deleteFrame,
    selectFrame,
  } = useProjectStore();
  const { scale, zoomIn, zoomOut, resetZoom, setFrameGenerating, addNotification, viewMode, setViewMode } = useCanvasStore();

  // Generation store for background task management
  const {
    queueGeneration,
    getActiveTasks,
    _startListening: startGenerationListening,
  } = useGenerationStore();

  const [showAddFrameModal, setShowAddFrameModal] = useState(false);
  const [showGenerationStatus, setShowGenerationStatus] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [promptFrame, setPromptFrame] = useState<FrameType | null>(null);
  const [isPrompting, setIsPrompting] = useState(false);
  const [claudeOutput, setClaudeOutput] = useState<string[]>([]);
  const [frameRefreshKey, setFrameRefreshKey] = useState(0);

  // Picker state
  const [pickerActiveFrameId, setPickerActiveFrameId] = useState<string | null>(null);
  const [pickedElement, setPickedElement] = useState<PickedElement | null>(null);
  const [showSaveComponentModal, setShowSaveComponentModal] = useState(false);
  const [pickedFromFrameId, setPickedFromFrameId] = useState<string | null>(null);

  // Commons modal state
  const [showCommonsModal, setShowCommonsModal] = useState(false);

  // Style Control state
  const [showStyleControlModal, setShowStyleControlModal] = useState(false);
  const {
    isSelectionMode: isStyleSelectionMode,
    selectedFrameIds: styleSelectedFrameIds,
    enterSelectionMode: enterStyleSelectionMode,
    toggleFrameSelection: toggleStyleFrameSelection,
    exitSelectionMode: exitStyleSelectionMode,
  } = useStyleControlStore();

  // Delete frame confirmation state
  const [frameToDelete, setFrameToDelete] = useState<FrameType | null>(null);

  // Canvas context menu state
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    canvasX: number;
    canvasY: number;
  } | null>(null);

  // Position for new frame from context menu
  const [newFramePosition, setNewFramePosition] = useState<{ x: number; y: number } | null>(null);

  // Track previous view mode for intelligent repositioning
  const previousViewModeRef = useRef<ViewMode>(viewMode);

  // Load project on mount
  useEffect(() => {
    if (slug) {
      openProject(slug);
    }
  }, [slug, openProject]);

  // Set view mode from project's default view preference
  useEffect(() => {
    if (currentProject?.designPreferences?.defaultView) {
      const defaultView = currentProject.designPreferences.defaultView;
      setViewMode(defaultView);
      previousViewModeRef.current = defaultView;
    }
  }, [currentProject?.designPreferences?.defaultView, setViewMode]);

  // Start generation event listeners
  useEffect(() => {
    startGenerationListening();
  }, [startGenerationListening]);

  // Listen for Claude output events (legacy + generation-progress)
  useEffect(() => {
    const unlistenClaude = listen<string>("claude-output", (event) => {
      setClaudeOutput((prev) => [...prev, event.payload]);
    });

    const unlistenProgress = listen<string>("generation-progress", (event) => {
      setClaudeOutput((prev) => [...prev, event.payload]);
    });

    return () => {
      unlistenClaude.then((fn) => fn());
      unlistenProgress.then((fn) => fn());
    };
  }, []);

  // Listen for generation completion to refresh frames
  useEffect(() => {
    const unlisten = listen<GenerationCompleteEvent>("generation-complete", (event) => {
      const { frameId, success, error } = event.payload;

      // Find the frame name for the notification
      const frame = frames.find((f) => f.id === frameId);
      const frameName = frame?.name || "Frame";

      // Refresh frame content
      setFrameRefreshKey((prev) => prev + 1);

      // Clear generating state
      setFrameGenerating(frameId, false);

      // Show notification
      if (success) {
        addNotification({
          type: "success",
          message: `Design generated for "${frameName}"`,
          frameId,
        });
      } else {
        addNotification({
          type: "error",
          message: error || `Failed to generate design for "${frameName}"`,
          frameId,
        });
      }

      // If this was the frame being prompted, clear the prompting state
      if (promptFrame?.id === frameId) {
        setIsPrompting(false);
      }
    });

    return () => {
      unlisten.then((fn) => fn());
    };
  }, [frames, promptFrame, setFrameGenerating, addNotification]);

  const handleAddFrame = async (
    name: string,
    deviceType: DeviceType,
    x: number,
    y: number
  ) => {
    await createFrame(name, deviceType, x, y);
    setShowAddFrameModal(false);
    setNewFramePosition(null);
  };

  const handleFrameMove = useCallback(
    async (frameId: string, x: number, y: number) => {
      await updateFrame(frameId, { positionX: x, positionY: y });
    },
    [updateFrame]
  );

  // Handle view mode change with intelligent frame repositioning
  const handleViewModeChange = useCallback(
    async (newMode: ViewMode) => {
      const previousMode = previousViewModeRef.current;

      // Calculate repositioned frames to prevent overlap when switching to larger frames
      const repositionedFrames = calculateRepositionedFrames(
        frames,
        previousMode,
        newMode
      );

      // Update the view mode
      setViewMode(newMode);
      previousViewModeRef.current = newMode;

      // If frames need repositioning, update their positions
      if (repositionedFrames.length > 0) {
        try {
          await updateFramePositions(repositionedFrames);
          addNotification({
            type: "info",
            message: `Repositioned ${repositionedFrames.length} frame${repositionedFrames.length > 1 ? "s" : ""} to prevent overlap`,
          });
        } catch (error) {
          console.error("Failed to reposition frames:", error);
        }
      }
    },
    [frames, setViewMode, updateFramePositions, addNotification]
  );

  const handlePromptSubmit = async (prompt: string) => {
    if (!promptFrame || !currentProject) return;

    setIsPrompting(true);
    setClaudeOutput([]);
    setFrameGenerating(promptFrame.id, true);

    addNotification({
      type: "info",
      message: `Generating design for "${promptFrame.name}"...`,
      frameId: promptFrame.id,
    });

    try {
      // Queue the generation task - it will run in the background
      await queueGeneration(currentProject.slug, promptFrame.id, prompt);

      // Save prompt to persistent history immediately (before generation completes)
      try {
        await api.addPromptHistory(currentProject.slug, promptFrame.id, prompt, true);
      } catch (error) {
        console.error("Failed to save prompt history:", error);
      }

      // Note: The isPrompting state will be cleared when we receive the generation-complete event
      // This allows the user to navigate away while generation continues
    } catch (error) {
      console.error("Failed to queue generation:", error);
      addNotification({
        type: "error",
        message: `Failed to start generation: ${error instanceof Error ? error.message : "Unknown error"}`,
        frameId: promptFrame.id,
      });
      setFrameGenerating(promptFrame.id, false);
      setIsPrompting(false);
    }
  };

  const handlePromptClose = () => {
    setPromptFrame(null);
    setClaudeOutput([]);
  };

  const handleContextMenu = (frame: FrameType) => {
    setPromptFrame(frame);
  };

  const handleCanvasContextMenu = useCallback(
    (canvasX: number, canvasY: number, e: React.MouseEvent) => {
      setContextMenu({
        x: e.clientX,
        y: e.clientY,
        canvasX,
        canvasY,
      });
    },
    []
  );

  const handleCreateFrameFromContextMenu = () => {
    if (contextMenu) {
      // Store the position and open the modal
      setNewFramePosition({ x: contextMenu.canvasX, y: contextMenu.canvasY });
      setShowAddFrameModal(true);
    }
    setContextMenu(null);
  };

  // Close context menu when clicking elsewhere
  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    if (contextMenu) {
      document.addEventListener("click", handleClick);
      return () => document.removeEventListener("click", handleClick);
    }
  }, [contextMenu]);

  const handlePickerToggle = (frameId: string) => {
    setPickerActiveFrameId((prev) => (prev === frameId ? null : frameId));
  };

  const handleDeleteFrame = async () => {
    if (frameToDelete) {
      await deleteFrame(frameToDelete.id);
      setFrameToDelete(null);
    }
  };

  const handleElementPicked = (frameId: string, element: PickedElement) => {
    setPickedElement(element);
    setPickedFromFrameId(frameId);
    setShowSaveComponentModal(true);
  };

  const handleSaveComponentModalClose = () => {
    setShowSaveComponentModal(false);
    setPickedElement(null);
    setPickedFromFrameId(null);
  };

  const handleComponentExtracted = () => {
    // Refresh frames after Claude extracts common
    setFrameRefreshKey((prev) => prev + 1);
    addNotification({
      type: "success",
      message: "Common extracted successfully!",
      frameId: pickedFromFrameId || undefined,
    });
  };

  const handleHistoryClick = async (frame: FrameType, entry: PromptHistoryEntry) => {
    if (!currentProject || !entry.savedHtml) return;

    try {
      // Restore the saved content
      await api.saveFrameHtml(currentProject.slug, frame.id, entry.savedHtml);
      if (entry.savedCss) {
        await api.saveFrameCss(currentProject.slug, frame.id, entry.savedCss);
      }
      // Refresh the frame display
      setFrameRefreshKey((prev) => prev + 1);
      addNotification({
        type: "success",
        message: `Restored "${frame.name}" to version from ${new Date(entry.timestamp).toLocaleString()}`,
        frameId: frame.id,
      });
    } catch (error) {
      addNotification({
        type: "error",
        message: `Failed to restore frame content`,
        frameId: frame.id,
      });
    }
  };

  if (!slug) {
    return null;
  }

  if (isLoading || !currentProject) {
    return (
      <div className="h-full flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-text-muted animate-spin" />
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Compact Toolbar */}
      <div className="flex items-center justify-between px-2 py-1 border-b border-theme-border bg-surface">
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate("/")}
            className="p-1 text-text-muted hover:text-text-primary transition-colors"
            title="Back to projects"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-text-primary font-medium">{currentProject.name}</span>
            <span className="text-text-muted">•</span>
            <span className="text-text-muted">{frames.length} frames</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* View mode toggle */}
          <div className="flex items-center bg-canvas-bg rounded overflow-hidden">
            {VIEW_MODES.map(({ mode, label }) => (
              <button
                key={mode}
                onClick={() => handleViewModeChange(mode)}
                className={`px-3 py-1 text-xs transition-colors ${
                  viewMode === mode
                    ? "bg-accent text-text-primary"
                    : "text-text-muted hover:text-text-primary hover:bg-surface-hover"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Zoom controls */}
          <div className="flex items-center gap-0.5 bg-canvas-bg rounded px-1.5 py-0.5">
            <button
              onClick={zoomOut}
              className="p-0.5 text-text-muted hover:text-text-primary transition-colors"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs text-text-secondary w-10 text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={zoomIn}
              className="p-0.5 text-text-muted hover:text-text-primary transition-colors"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={resetZoom}
              className="p-0.5 text-text-muted hover:text-text-primary transition-colors ml-0.5"
              title="Reset zoom"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Brainstorm button */}
          <button
            onClick={() => navigate(`/project/${slug}/brainstorm`)}
            className="flex items-center gap-1 px-2 py-1 bg-brainstorm hover:bg-brainstorm-hover text-white text-xs rounded transition-colors"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            Brainstorm
          </button>

          {/* Commons button */}
          <button
            onClick={() => setShowCommonsModal(true)}
            className="flex items-center gap-1 px-2 py-1 bg-canvas-bg hover:bg-surface-hover text-text-secondary hover:text-text-primary text-xs rounded transition-colors"
          >
            <Package className="w-3.5 h-3.5" />
            Commons
          </button>

          {/* Style Control button */}
          <button
            onClick={() => setShowStyleControlModal(true)}
            className="flex items-center gap-1 px-2 py-1 bg-canvas-bg hover:bg-surface-hover text-text-secondary hover:text-text-primary text-xs rounded transition-colors"
          >
            <Palette className="w-3.5 h-3.5" />
            Style Control
          </button>

          {/* Add frame button */}
          <button
            onClick={() => setShowAddFrameModal(true)}
            className="flex items-center gap-1 px-2 py-1 bg-accent hover:bg-accent-hover text-text-primary text-xs rounded transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Frame
          </button>

          {/* Active generations indicator */}
          {getActiveTasks().length > 0 && (
            <button
              onClick={() => setShowGenerationStatus(!showGenerationStatus)}
              className="flex items-center gap-1 px-2 py-1 bg-yellow-600/20 hover:bg-yellow-600/30 text-yellow-400 text-xs rounded transition-colors"
              title="View active generations"
            >
              <Activity className="w-3.5 h-3.5 animate-pulse" />
              {getActiveTasks().length} generating
            </button>
          )}

          {/* Settings */}
          <button
            onClick={() => setShowSettingsModal(true)}
            className="p-1 text-text-muted hover:text-text-primary transition-colors"
            title="Project settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Canvas */}
      <main className="flex-1 overflow-hidden relative">
        <Canvas onContextMenu={handleCanvasContextMenu}>
          {frames.map((frame) => (
            <Frame
              key={`${frame.id}-${frameRefreshKey}`}
              frame={frame}
              projectSlug={currentProject.slug}
              isSelected={selectedFrameId === frame.id}
              isPickerActive={pickerActiveFrameId === frame.id}
              isStyleSelectionMode={isStyleSelectionMode}
              isSelectedForStyle={styleSelectedFrameIds.includes(frame.id)}
              onSelect={() => selectFrame(frame.id)}
              onMove={(x, y) => handleFrameMove(frame.id, x, y)}
              onDelete={() => setFrameToDelete(frame)}
              onContextMenu={() => handleContextMenu(frame)}
              onHistoryClick={(entry) => handleHistoryClick(frame, entry)}
              onPickerToggle={() => handlePickerToggle(frame.id)}
              onElementPicked={(element) => handleElementPicked(frame.id, element)}
              onStyleSelect={() => toggleStyleFrameSelection(frame.id)}
            />
          ))}
        </Canvas>

        {/* Canvas Context Menu */}
        {contextMenu && (
          <div
            className="fixed bg-surface border border-theme-border rounded-lg shadow-xl py-1 z-50"
            style={{ left: contextMenu.x, top: contextMenu.y }}
          >
            <button
              onClick={handleCreateFrameFromContextMenu}
              className="w-full px-4 py-2 text-left text-text-primary hover:bg-accent/20 flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Create new frame
            </button>
          </div>
        )}
      </main>

      {/* Modals */}
      <AddFrameModal
        isOpen={showAddFrameModal}
        onClose={() => {
          setShowAddFrameModal(false);
          setNewFramePosition(null);
        }}
        onCreate={handleAddFrame}
        existingFrames={frames}
        initialPosition={newFramePosition ?? undefined}
      />

      <PromptDialog
        frame={promptFrame}
        projectSlug={currentProject.slug}
        isLoading={isPrompting}
        output={claudeOutput}
        onClose={handlePromptClose}
        onSubmit={handlePromptSubmit}
      />

      <ProjectSettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        project={currentProject}
      />

      <SaveComponentModal
        isOpen={showSaveComponentModal}
        onClose={handleSaveComponentModalClose}
        pickedElement={pickedElement}
        projectSlug={currentProject.slug}
        frameId={pickedFromFrameId || ""}
        onSuccess={handleComponentExtracted}
      />

      <CommonsModal
        isOpen={showCommonsModal}
        onClose={() => setShowCommonsModal(false)}
        projectSlug={currentProject.slug}
      />

      <StyleControlModal
        isOpen={showStyleControlModal}
        onClose={() => setShowStyleControlModal(false)}
        projectSlug={currentProject.slug}
        onStartSelection={() => {
          enterStyleSelectionMode();
        }}
      />

      {isStyleSelectionMode && (
        <StyleSelectionOverlay
          projectSlug={currentProject.slug}
          onComplete={(styleName) => {
            addNotification({
              type: "success",
              message: `Created style: ${styleName}`,
            });
          }}
          onCancel={() => {
            exitStyleSelectionMode();
          }}
        />
      )}

      <GenerationStatus
        isOpen={showGenerationStatus}
        onClose={() => setShowGenerationStatus(false)}
        projectSlug={currentProject.slug}
      />

      <DeleteFrameConfirmModal
        frame={frameToDelete}
        onClose={() => setFrameToDelete(null)}
        onConfirm={handleDeleteFrame}
      />

      {/* Notifications */}
      <NotificationToast />
    </div>
  );
}
