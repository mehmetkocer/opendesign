import { useState } from "react";
import { Check, Loader2, MousePointer } from "lucide-react";
import { useStyleControlStore } from "../stores/styleControlStore";

interface StyleSelectionOverlayProps {
  projectSlug: string;
  onComplete: (styleName: string) => void;
  onCancel: () => void;
}

export default function StyleSelectionOverlay({
  projectSlug,
  onComplete,
  onCancel,
}: StyleSelectionOverlayProps) {
  const {
    selectedFrameIds,
    maxSelections,
    isExtracting,
    createStyleFromSelection,
    getNextStyleNumber,
    exitSelectionMode,
  } = useStyleControlStore();

  const [showNameDialog, setShowNameDialog] = useState(false);
  const [styleName, setStyleName] = useState("");

  const handleDone = () => {
    if (selectedFrameIds.length === 0) return;
    setStyleName(`Style ${getNextStyleNumber()}`);
    setShowNameDialog(true);
  };

  const handleCreate = async () => {
    if (!styleName.trim()) return;

    const style = await createStyleFromSelection(projectSlug, styleName.trim());
    if (style) {
      onComplete(style.name);
    }
    setShowNameDialog(false);
  };

  const handleCancel = () => {
    exitSelectionMode();
    onCancel();
  };

  const handleCancelNameDialog = () => {
    setShowNameDialog(false);
  };

  return (
    <>
      {/* Top overlay bar */}
      <div className="fixed top-0 left-0 right-0 z-50 bg-emerald-600 text-white px-4 py-2 flex items-center justify-between shadow-lg">
        <div className="flex items-center gap-3">
          <MousePointer className="w-4 h-4" />
          <span className="text-sm font-medium">
            Select frames: {selectedFrameIds.length}/{maxSelections}
          </span>
          <span className="text-xs text-emerald-100">
            Click on frames to select them
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleCancel}
            className="px-3 py-1 text-sm text-emerald-100 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleDone}
            disabled={selectedFrameIds.length === 0 || isExtracting}
            className={`px-3 py-1 text-sm rounded transition-colors flex items-center gap-1.5 ${
              selectedFrameIds.length === 0
                ? "bg-emerald-500/50 text-emerald-200 cursor-not-allowed"
                : "bg-white text-emerald-700 hover:bg-emerald-50"
            }`}
          >
            {isExtracting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Extracting...
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                Done ({selectedFrameIds.length})
              </>
            )}
          </button>
        </div>
      </div>

      {/* Name dialog */}
      {showNameDialog && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60]"
          onClick={handleCancelNameDialog}
        >
          <div
            className="bg-surface rounded-lg shadow-xl w-full max-w-sm mx-4 p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-medium text-text-primary mb-3">
              Create Style
            </h3>
            <p className="text-sm text-text-secondary mb-4">
              Creating style from {selectedFrameIds.length} frame{selectedFrameIds.length !== 1 ? "s" : ""}.
              Enter a name for this style.
            </p>
            <input
              type="text"
              value={styleName}
              onChange={(e) => setStyleName(e.target.value)}
              placeholder="Style name"
              className="w-full px-3 py-2 bg-canvas-bg border border-theme-border rounded-md text-text-primary placeholder-text-muted focus:outline-none focus:border-emerald-500 mb-4"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter" && styleName.trim()) handleCreate();
                if (e.key === "Escape") handleCancelNameDialog();
              }}
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={handleCancelNameDialog}
                className="px-3 py-1.5 text-sm text-text-secondary hover:text-text-primary transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleCreate}
                disabled={!styleName.trim() || isExtracting}
                className={`px-3 py-1.5 text-sm rounded transition-colors flex items-center gap-1.5 ${
                  !styleName.trim() || isExtracting
                    ? "bg-emerald-600/50 text-emerald-200 cursor-not-allowed"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white"
                }`}
              >
                {isExtracting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Create Style"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
