import { useState, useEffect, useCallback } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Square, X, Maximize2 } from "lucide-react";
import { isMacOS } from "../lib/tauri";

interface TitlebarProps {
  title?: string;
  showBackButton?: boolean;
  onBack?: () => void;
  children?: React.ReactNode;
}

export default function Titlebar({ title, children }: TitlebarProps) {
  const [isMaximized, setIsMaximized] = useState(false);
  const appWindow = getCurrentWindow();

  // On macOS, use native decorations - don't render custom titlebar
  const isMac = isMacOS();

  useEffect(() => {
    // On macOS, we use native decorations, so skip custom titlebar setup
    if (isMac) return;

    // Ensure decorations are disabled (for Linux/Windows)
    appWindow.setDecorations(false);

    // Check initial maximized state
    appWindow.isMaximized().then(setIsMaximized);

    // Listen for window resize to update maximized state
    const unlisten = appWindow.onResized(() => {
      appWindow.isMaximized().then(setIsMaximized);
    });

    return () => {
      unlisten.then((fn) => fn());
    };
  }, [isMac]);

  // Don't render custom titlebar on macOS
  if (isMac) {
    return null;
  }

  const handleMinimize = () => appWindow.minimize();
  const handleMaximize = () => appWindow.toggleMaximize();
  const handleClose = () => appWindow.close();

  // Use programmatic dragging instead of data-tauri-drag-region for macOS compatibility
  const handleDragStart = useCallback((e: React.MouseEvent) => {
    // Only start drag if clicking directly on the drag area (not on children like buttons)
    if (e.target === e.currentTarget) {
      e.preventDefault();
      appWindow.startDragging();
    }
  }, [appWindow]);

  return (
    <div className="flex items-center h-8 bg-surface select-none">
      {/* Draggable area with logo and title */}
      <div
        onMouseDown={handleDragStart}
        className="flex-1 flex items-center h-full px-3 gap-2"
      >
        <img
          src="/opendesign.png"
          alt="OpenDesign"
          className="w-4 h-4 pointer-events-none"
        />
        <span
          onMouseDown={handleDragStart}
          className="text-xs text-text-muted font-medium"
        >
          {title || "OpenDesign"}
        </span>

        {/* Custom content (breadcrumbs, etc.) */}
        {children && (
          <div className="flex items-center gap-2 ml-2">
            {children}
          </div>
        )}
      </div>

      {/* Window controls */}
      <div className="flex items-center h-full">
        <button
          onClick={handleMinimize}
          className="w-11 h-full flex items-center justify-center text-text-muted hover:bg-surface-hover transition-colors"
          title="Minimize"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          onClick={handleMaximize}
          className="w-11 h-full flex items-center justify-center text-text-muted hover:bg-surface-hover transition-colors"
          title={isMaximized ? "Restore" : "Maximize"}
        >
          {isMaximized ? (
            <Maximize2 className="w-3.5 h-3.5" />
          ) : (
            <Square className="w-3 h-3" />
          )}
        </button>
        <button
          onClick={handleClose}
          className="w-11 h-full flex items-center justify-center text-text-muted hover:bg-red-600 hover:text-white transition-colors"
          title="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
