import { useState, useEffect } from "react";
import { X, Package, Trash2, AlertTriangle, Loader2 } from "lucide-react";
import type { Component } from "../types";
import { useComponentsStore } from "../stores/componentsStore";
import * as api from "../lib/tauri";

interface CommonsModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectSlug: string;
}

interface DeleteConfirmation {
  component: Component;
  usingFrames: string[];
  isLoading: boolean;
}

export default function CommonsModal({
  isOpen,
  onClose,
  projectSlug,
}: CommonsModalProps) {
  const { components, loadComponents, isLoading } = useComponentsStore();
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmation | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Always reload components when modal opens to ensure fresh data
  useEffect(() => {
    if (isOpen && projectSlug) {
      // Force a fresh load from disk every time modal opens
      loadComponents(projectSlug);
    }
  }, [isOpen, projectSlug]); // Removed loadComponents from deps to avoid stale closure

  useEffect(() => {
    if (!isOpen) {
      setDeleteConfirm(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDeleteClick = async (component: Component) => {
    setDeleteConfirm({
      component,
      usingFrames: [],
      isLoading: true,
    });

    try {
      const usingFrames = await api.getComponentUsage(projectSlug, component.slug);
      setDeleteConfirm({
        component,
        usingFrames,
        isLoading: false,
      });
    } catch (error) {
      console.error("Failed to get component usage:", error);
      setDeleteConfirm({
        component,
        usingFrames: [],
        isLoading: false,
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm) return;

    setIsDeleting(true);
    try {
      await api.deleteComponent(projectSlug, deleteConfirm.component.slug);
      await loadComponents(projectSlug);
      setDeleteConfirm(null);
    } catch (error) {
      console.error("Failed to delete component:", error);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCancelDelete = () => {
    setDeleteConfirm(null);
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        className="bg-surface rounded-lg shadow-xl w-full max-w-md mx-4 max-h-[80vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-theme-border">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-purple-400" />
            <h2 className="text-lg font-semibold text-text-primary">Commons</h2>
            <span className="text-sm text-text-muted">({components.length})</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-text-muted hover:text-text-primary transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 text-text-muted animate-spin" />
            </div>
          ) : components.length === 0 ? (
            <div className="text-center py-8">
              <Package className="w-12 h-12 text-text-muted mx-auto mb-3" />
              <p className="text-text-muted">No commons yet</p>
              <p className="text-sm text-text-muted mt-1">
                Use the picker (crosshair icon) on a frame to extract elements as reusable commons
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {components.map((component) => (
                <div
                  key={component.id}
                  className="flex items-start justify-between p-3 bg-canvas-bg rounded-lg group"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-text-primary truncate">
                        {component.name}
                      </span>
                      <span className="text-xs text-text-muted font-mono">
                        {component.slug}
                      </span>
                    </div>
                    {component.description && (
                      <p className="text-sm text-text-muted mt-1 truncate">
                        {component.description}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => handleDeleteClick(component)}
                    className="p-1.5 text-text-muted hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
                    title="Delete common"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Delete Confirmation */}
        {deleteConfirm && (
          <div className="border-t border-theme-border p-4 bg-red-500/5">
            {deleteConfirm.isLoading ? (
              <div className="flex items-center gap-2 text-text-muted">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Checking usage...</span>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-text-primary font-medium">
                      Delete "{deleteConfirm.component.name}"?
                    </p>
                    {deleteConfirm.usingFrames.length > 0 ? (
                      <div className="mt-1">
                        <p className="text-amber-400 text-sm">
                          This common is used in {deleteConfirm.usingFrames.length} frame{deleteConfirm.usingFrames.length !== 1 ? 's' : ''}:
                        </p>
                        <ul className="mt-1 text-sm text-text-muted">
                          {deleteConfirm.usingFrames.slice(0, 3).map((frame, i) => (
                            <li key={i} className="truncate">• {frame}</li>
                          ))}
                          {deleteConfirm.usingFrames.length > 3 && (
                            <li className="text-text-muted">
                              ...and {deleteConfirm.usingFrames.length - 3} more
                            </li>
                          )}
                        </ul>
                      </div>
                    ) : (
                      <p className="text-sm text-text-muted mt-1">
                        This common is not currently used in any frames.
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 justify-end">
                  <button
                    onClick={handleCancelDelete}
                    className="px-3 py-1.5 text-sm text-text-muted hover:text-text-primary transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleConfirmDelete}
                    disabled={isDeleting}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-red-600 hover:bg-red-700 disabled:bg-gray-600 text-text-primary rounded transition-colors"
                  >
                    {isDeleting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    Delete
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
