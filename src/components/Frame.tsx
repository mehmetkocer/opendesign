import { useState, useRef, useEffect, useCallback } from "react";
import {
  Trash2,
  GripHorizontal,
  Smartphone,
  Tablet,
  Laptop,
  Monitor,
  Square,
  Sparkles,
  Crosshair,
  Clock,
  XCircle,
  Check,
} from "lucide-react";
import type { Frame as FrameType, PromptHistoryEntry, PickedElement } from "../types";
import { VIEW_MODE_DIMENSIONS } from "../types";
import * as api from "../lib/tauri";
import { useCanvasStore } from "../stores/canvasStore";
import { useProjectStore } from "../stores/projectStore";
import { useGenerationStore } from "../stores/generationStore";
import { injectPicker, deactivatePicker } from "../lib/pickerScript";

const deviceIcons = {
  mobile: Smartphone,
  tablet: Tablet,
  laptop: Laptop,
  desktop: Monitor,
  custom: Square,
};

interface FrameProps {
  frame: FrameType;
  projectSlug: string;
  isSelected: boolean;
  isPickerActive: boolean;
  isStyleSelectionMode?: boolean;
  isSelectedForStyle?: boolean;
  onSelect: () => void;
  onMove: (x: number, y: number) => void;
  onDelete: () => void;
  onContextMenu: () => void;
  onHistoryClick: (entry: PromptHistoryEntry) => void;
  onPickerToggle: () => void;
  onElementPicked: (element: PickedElement) => void;
  onStyleSelect?: () => void;
}

export default function Frame({
  frame,
  projectSlug,
  isSelected,
  isPickerActive,
  isStyleSelectionMode = false,
  isSelectedForStyle = false,
  onSelect,
  onMove,
  onDelete,
  onContextMenu,
  onHistoryClick,
  onPickerToggle,
  onElementPicked,
  onStyleSelect,
}: FrameProps) {
  const [isLocalDragging, setIsLocalDragging] = useState(false);
  const globalIsDragging = useCanvasStore((state) => state.isDragging);
  const setGlobalIsDragging = useCanvasStore((state) => state.setIsDragging);
  const [dragPosition, setDragPosition] = useState<{ x: number; y: number } | null>(null);
  const [htmlContent, setHtmlContent] = useState("");
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState(frame.name);
  const frameRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const dragStart = useRef({ x: 0, y: 0, frameX: 0, frameY: 0 });
  const dragPositionRef = useRef<{ x: number; y: number } | null>(null);

  const generatingFrameIds = useCanvasStore((state) => state.generatingFrameIds);
  const viewMode = useCanvasStore((state) => state.viewMode);
  const frameHistoryMap = useCanvasStore((state) => state.frameHistory);
  const frameHistory = frameHistoryMap.get(frame.id) || [];
  const isGenerating = generatingFrameIds.has(frame.id);
  const updateFrame = useProjectStore((state) => state.updateFrame);

  // Get active generation task for this frame for more detailed status
  const { getActiveFrameTasks, cancelGeneration } = useGenerationStore();
  const activeTasks = getActiveFrameTasks(frame.id);
  const activeTask = activeTasks[0];
  const taskStatus = activeTask?.status;

  const DeviceIcon = deviceIcons[frame.deviceType];

  // Calculate display dimensions based on viewMode
  const viewDimensions = VIEW_MODE_DIMENSIONS[viewMode];
  const displayWidth = viewDimensions.width;
  const displayHeight = viewDimensions.height;

  // Load frame HTML content
  useEffect(() => {
    const loadContent = async () => {
      try {
        const html = await api.getFrameHtml(projectSlug, frame.id);
        setHtmlContent(html);
      } catch (error) {
        console.error("Failed to load frame content:", error);
      }
    };
    loadContent();
  }, [projectSlug, frame.id]);

  // Update iframe content when HTML changes
  useEffect(() => {
    if (iframeRef.current && htmlContent) {
      const iframe = iframeRef.current;
      const doc = iframe.contentDocument;
      if (doc) {
        doc.open();
        doc.write(htmlContent);
        doc.close();

        // Attach context menu handler to iframe document for right-click
        doc.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          onContextMenu();
        });
      }
    }
  }, [htmlContent, onContextMenu]);

  // Focus name input when editing starts
  useEffect(() => {
    if (isEditingName && nameInputRef.current) {
      nameInputRef.current.focus();
      nameInputRef.current.select();
    }
  }, [isEditingName]);

  // Update editedName when frame.name changes externally
  useEffect(() => {
    setEditedName(frame.name);
  }, [frame.name]);

  // Handle picker mode activation/deactivation
  useEffect(() => {
    if (!iframeRef.current) return;

    if (isPickerActive) {
      injectPicker(iframeRef.current);
    } else {
      deactivatePicker(iframeRef.current);
    }
  }, [isPickerActive]);

  // Listen for picker messages from iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isPickerActive) return;

      if (event.data?.type === "od-element-selected") {
        onElementPicked({
          html: event.data.html,
          selector: event.data.selector,
          styles: event.data.styles,
          boundingRect: event.data.boundingRect,
        });
        onPickerToggle(); // Deactivate picker after selection
      } else if (event.data?.type === "od-picker-cancelled") {
        onPickerToggle(); // Deactivate picker on cancel
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [isPickerActive, onElementPicked, onPickerToggle]);

  const handleNameDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditedName(frame.name);
    setIsEditingName(true);
  };

  const handleNameSave = async () => {
    const trimmedName = editedName.trim();
    if (trimmedName && trimmedName !== frame.name) {
      try {
        await updateFrame(frame.id, { name: trimmedName });
      } catch (error) {
        console.error("Failed to update frame name:", error);
        setEditedName(frame.name);
      }
    } else {
      setEditedName(frame.name);
    }
    setIsEditingName(false);
  };

  const handleNameKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleNameSave();
    } else if (e.key === "Escape") {
      setEditedName(frame.name);
      setIsEditingName(false);
    }
  };

  const handleDragStart = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      setIsLocalDragging(true);
      setGlobalIsDragging(true);
      dragStart.current = {
        x: e.clientX,
        y: e.clientY,
        frameX: frame.position.x,
        frameY: frame.position.y,
      };
      onSelect();
    },
    [frame.position.x, frame.position.y, onSelect, setGlobalIsDragging]
  );

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isLocalDragging) {
        // Get current scale from store to handle zoom correctly
        const currentScale = useCanvasStore.getState().scale;
        // Divide by scale so frame follows pointer 1:1 regardless of zoom level
        const deltaX = (e.clientX - dragStart.current.x) / currentScale;
        const deltaY = (e.clientY - dragStart.current.y) / currentScale;
        const newPosition = {
          x: dragStart.current.frameX + deltaX,
          y: dragStart.current.frameY + deltaY,
        };
        // Update ref for mouseup handler to read
        dragPositionRef.current = newPosition;
        // Update state for smooth visual feedback (no API call)
        setDragPosition(newPosition);
      }
    };

    const handleMouseUp = () => {
      // Only persist to database when drag ends
      if (dragPositionRef.current) {
        onMove(dragPositionRef.current.x, dragPositionRef.current.y);
      }
      dragPositionRef.current = null;
      setIsLocalDragging(false);
      setGlobalIsDragging(false);
      setDragPosition(null);
    };

    if (isLocalDragging) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
    }

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isLocalDragging, onMove, setGlobalIsDragging]);

  const handleContextMenuClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onContextMenu();
  };

  // Use local drag position during drag for smooth visuals, otherwise use persisted position
  const displayX = dragPosition?.x ?? frame.position.x;
  const displayY = dragPosition?.y ?? frame.position.y;

  const handleFrameClick = (e: React.MouseEvent) => {
    if (isStyleSelectionMode && onStyleSelect) {
      e.stopPropagation();
      onStyleSelect();
    } else {
      onSelect();
    }
  };

  return (
    <div
      ref={frameRef}
      className={`absolute ${isSelected && !isStyleSelectionMode ? "ring-2 ring-accent" : ""} ${isGenerating ? "frame-generating" : ""} ${
        isStyleSelectionMode ? "cursor-pointer" : ""
      } ${isSelectedForStyle ? "ring-2 ring-emerald-500" : ""}`}
      style={{
        left: displayX,
        top: displayY,
        width: displayWidth,
      }}
      onClick={handleFrameClick}
    >
      {/* Frame header */}
      <div
        className={`flex items-center justify-between px-2 py-1 rounded-t-lg select-none ${
          isStyleSelectionMode ? "cursor-pointer" : "cursor-move"
        } ${isSelectedForStyle ? "bg-emerald-600/20" : "bg-surface"}`}
        onMouseDown={isStyleSelectionMode ? undefined : handleDragStart}
      >
        <div className="flex items-center gap-2 text-text-secondary">
          {isSelectedForStyle ? (
            <Check className="w-4 h-4 text-emerald-400" />
          ) : (
            <GripHorizontal className="w-4 h-4 text-text-muted" />
          )}
          <DeviceIcon className="w-4 h-4" />
          {isEditingName ? (
            <input
              ref={nameInputRef}
              type="text"
              value={editedName}
              onChange={(e) => setEditedName(e.target.value)}
              onBlur={handleNameSave}
              onKeyDown={handleNameKeyDown}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              className="text-sm font-medium bg-canvas-bg border border-accent rounded px-1.5 py-0.5 outline-none max-w-[150px] text-text-primary"
            />
          ) : (
            <span
              className="text-sm font-medium truncate max-w-[150px] cursor-text hover:text-text-primary"
              onDoubleClick={handleNameDoubleClick}
              title="Double-click to rename"
            >
              {frame.name}
            </span>
          )}
          <span className="text-xs text-text-muted">
            {displayWidth} x {displayHeight}
          </span>
          {/* Task-aware generation status */}
          {taskStatus === "pending" && (
            <span className="flex items-center gap-1 text-xs text-yellow-400">
              <Clock className="w-3 h-3" />
              Queued
            </span>
          )}
          {(taskStatus === "running" || (isGenerating && !taskStatus)) && (
            <span className="flex items-center gap-1 text-xs text-purple-400 animate-pulse">
              <Sparkles className="w-3 h-3" />
              Generating...
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {/* Cancel generation button */}
          {activeTask && (taskStatus === "pending" || taskStatus === "running") && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                cancelGeneration(activeTask.id);
              }}
              className="p-1 text-yellow-400 hover:text-red-400 transition-colors"
              title="Cancel generation"
            >
              <XCircle className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onPickerToggle();
            }}
            className={`p-1 transition-colors ${
              isPickerActive
                ? "text-purple-400 bg-purple-500/20 rounded"
                : "text-text-muted hover:text-purple-400"
            }`}
            title="Pick element to save as common"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="p-1 text-text-muted hover:text-red-500 transition-colors"
            title="Delete frame"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Frame content with history dots */}
      <div className="relative">
        {/* History dots - positioned outside frame on the right */}
        {frameHistory.length > 0 && (
          <div className="absolute -right-6 top-0 flex flex-col gap-1.5 z-10">
            {frameHistory.map((entry, index) => (
              <button
                key={entry.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onHistoryClick(entry);
                }}
                className={`w-3 h-3 rounded-full transition-all ${
                  entry.success
                    ? "bg-purple-500 hover:bg-purple-400"
                    : "bg-red-500 hover:bg-red-400"
                } hover:scale-125 shadow-sm`}
                title={`Version ${index + 1}: "${entry.prompt.slice(0, 40)}${entry.prompt.length > 40 ? '...' : ''}"`}
              />
            ))}
          </div>
        )}

        {/* Frame content */}
        <div
          className="relative bg-white rounded-b-lg overflow-hidden"
          style={{ height: displayHeight }}
          onContextMenu={handleContextMenuClick}
          onWheel={(e) => e.stopPropagation()}
        >
          <iframe
            ref={iframeRef}
            className="w-full h-full border-0"
            style={{ pointerEvents: globalIsDragging ? "none" : "auto" }}
            title={frame.name}
            sandbox="allow-scripts allow-same-origin"
          />
        </div>
      </div>
    </div>
  );
}
