import { useState, useEffect } from "react";
import { X, Palette, Trash2, Edit2, Check, AlertTriangle, Loader2, MousePointer } from "lucide-react";
import type { StyleControl } from "../types";
import { useStyleControlStore } from "../stores/styleControlStore";

interface StyleControlModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectSlug: string;
  onStartSelection: () => void;
}

interface DeleteConfirmation {
  style: StyleControl;
}

export default function StyleControlModal({
  isOpen,
  onClose,
  projectSlug,
  onStartSelection,
}: StyleControlModalProps) {
  const {
    data,
    loadStyleControls,
    deleteStyle,
    renameStyle,
    selectStyle,
    saveStyleControls,
    isLoading,
    error,
  } = useStyleControlStore();

  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmation | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  useEffect(() => {
    if (isOpen && projectSlug) {
      loadStyleControls(projectSlug);
    }
  }, [isOpen, projectSlug]);

  useEffect(() => {
    if (!isOpen) {
      setDeleteConfirm(null);
      setEditingId(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSelectFrames = () => {
    onClose();
    onStartSelection();
  };

  const handleDeleteClick = (style: StyleControl) => {
    setDeleteConfirm({ style });
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm) return;
    deleteStyle(deleteConfirm.style.id);
    await saveStyleControls(projectSlug);
    setDeleteConfirm(null);
  };

  const handleCancelDelete = () => {
    setDeleteConfirm(null);
  };

  const handleStartRename = (style: StyleControl) => {
    setEditingId(style.id);
    setEditName(style.name);
  };

  const handleSaveRename = async () => {
    if (!editingId || !editName.trim()) return;
    renameStyle(editingId, editName.trim());
    await saveStyleControls(projectSlug);
    setEditingId(null);
    setEditName("");
  };

  const handleCancelRename = () => {
    setEditingId(null);
    setEditName("");
  };

  const handleSelectStyle = async (styleId: string | null) => {
    selectStyle(styleId);
    await saveStyleControls(projectSlug);
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        className="bg-surface rounded-lg shadow-xl w-full max-w-lg mx-4 max-h-[80vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-theme-border">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg font-semibold text-text-primary">Style Control</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-text-muted hover:text-text-primary transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto">
          {/* Description */}
          <div className="px-4 py-4 border-b border-theme-border bg-canvas-bg/30">
            <p className="text-sm text-text-secondary mb-3">
              Extract design patterns from existing frames to ensure consistency in future generations.
            </p>
            <div className="text-xs text-text-muted space-y-1">
              <p className="font-medium text-text-secondary">How to use:</p>
              <ol className="list-decimal list-inside space-y-0.5 pl-1">
                <li>Click "Select Frames" below</li>
                <li>Click up to 3 frames on the canvas</li>
                <li>We'll analyze and extract their design patterns</li>
              </ol>
            </div>
          </div>

          {/* Select Frames Button */}
          <div className="px-4 py-3 border-b border-theme-border">
            <button
              onClick={handleSelectFrames}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md transition-colors font-medium"
            >
              <MousePointer className="w-4 h-4" />
              Select Frames
            </button>
          </div>

          {/* Styles List */}
          <div className="px-4 py-3">
            <h3 className="text-sm font-medium text-text-secondary mb-2">Your Styles</h3>

            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-5 h-5 text-text-muted animate-spin" />
              </div>
            ) : error ? (
              <div className="text-center py-6 text-red-400 text-sm">{error}</div>
            ) : !data || data.styles.length === 0 ? (
              <div className="text-center py-6 text-text-muted text-sm">
                No styles yet. Select frames to create one.
              </div>
            ) : (
              <div className="space-y-2">
                {data.styles.map((style) => (
                  <div
                    key={style.id}
                    className={`p-3 rounded-md border transition-colors ${
                      data.selectedStyleId === style.id
                        ? "border-emerald-500/50 bg-emerald-500/10"
                        : "border-theme-border hover:border-theme-border-hover bg-canvas-bg/50"
                    }`}
                  >
                    {editingId === style.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="flex-1 px-2 py-1 bg-surface border border-theme-border rounded text-sm text-text-primary focus:outline-none focus:border-emerald-500"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleSaveRename();
                            if (e.key === "Escape") handleCancelRename();
                          }}
                        />
                        <button
                          onClick={handleSaveRename}
                          className="p-1 text-emerald-400 hover:text-emerald-300"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          onClick={handleCancelRename}
                          className="p-1 text-text-muted hover:text-text-primary"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <button
                          onClick={() => handleSelectStyle(
                            data.selectedStyleId === style.id ? null : style.id
                          )}
                          className="flex-1 text-left"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-text-primary">
                              {style.name}
                            </span>
                            {data.selectedStyleId === style.id && (
                              <span className="text-xs px-1.5 py-0.5 bg-emerald-500/20 text-emerald-400 rounded">
                                Active
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-text-muted mt-0.5">
                            {style.sourceFrameIds.length} frame{style.sourceFrameIds.length !== 1 ? "s" : ""} • Created {formatDate(style.createdAt)}
                          </div>
                        </button>
                        <div className="flex items-center gap-1 ml-2">
                          <button
                            onClick={() => handleStartRename(style)}
                            className="p-1.5 text-text-muted hover:text-text-primary transition-colors"
                            title="Rename"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteClick(style)}
                            className="p-1.5 text-text-muted hover:text-red-400 transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Style preview - brief description */}
                    {editingId !== style.id && style.description && (
                      <p className="text-xs text-text-muted mt-2 line-clamp-2">
                        {style.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Delete Confirmation */}
        {deleteConfirm && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center rounded-lg">
            <div className="bg-surface rounded-lg shadow-xl w-full max-w-sm mx-4 p-4">
              <div className="flex items-center gap-2 text-yellow-400 mb-3">
                <AlertTriangle className="w-5 h-5" />
                <span className="font-medium">Delete Style</span>
              </div>
              <p className="text-sm text-text-secondary mb-4">
                Are you sure you want to delete "{deleteConfirm.style.name}"? This action cannot be undone.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  onClick={handleCancelDelete}
                  className="px-3 py-1.5 text-sm text-text-secondary hover:text-text-primary transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmDelete}
                  className="px-3 py-1.5 text-sm bg-red-600 hover:bg-red-700 text-white rounded transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
