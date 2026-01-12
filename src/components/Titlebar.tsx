import { useState, useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Square, X, Maximize2 } from "lucide-react";

interface TitlebarProps {
  title?: string;
  showBackButton?: boolean;
  onBack?: () => void;
  children?: React.ReactNode;
}

export default function Titlebar({ title, children }: TitlebarProps) {
  const [isMaximized, setIsMaximized] = useState(false);
  const appWindow = getCurrentWindow();

  useEffect(() => {
    // Ensure decorations are disabled (fallback for Linux)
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
  }, []);

  const handleMinimize = () => appWindow.minimize();
  const handleMaximize = () => appWindow.toggleMaximize();
  const handleClose = () => appWindow.close();

  return (
    <div className="flex items-center h-8 bg-surface select-none">
      {/* Draggable area with logo and title */}
      <div
        data-tauri-drag-region
        className="flex-1 flex items-center h-full px-3 gap-2"
      >
        <img
          src="/opendesign.png"
          alt="OpenDesign"
          className="w-4 h-4"
          data-tauri-drag-region
        />
        <span
          data-tauri-drag-region
          className="text-xs text-text-muted font-medium"
        >
          {title || "OpenDesign"}
        </span>

        {/* Custom content (breadcrumbs, etc.) */}
        {children && (
          <div className="flex items-center gap-2 ml-2" data-tauri-drag-region>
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
