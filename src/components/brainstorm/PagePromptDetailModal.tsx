import { useState } from "react";
import { X, Copy, Check, Loader2, Sparkles, Pencil, Save } from "lucide-react";
import type { PagePrompt } from "../../types";

interface PagePromptDetailModalProps {
  pagePrompt: PagePrompt;
  isRefining: boolean;
  onClose: () => void;
  onSave: (updates: Partial<PagePrompt>) => void;
  onRefine: (refinementRequest: string) => void;
}

export default function PagePromptDetailModal({
  pagePrompt,
  isRefining,
  onClose,
  onSave,
  onRefine,
}: PagePromptDetailModalProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editedPromptText, setEditedPromptText] = useState(pagePrompt.promptText);
  const [refinementInput, setRefinementInput] = useState("");
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(pagePrompt.promptText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSave = () => {
    onSave({ promptText: editedPromptText });
    setIsEditing(false);
  };

  const handleRefine = () => {
    if (refinementInput.trim()) {
      onRefine(refinementInput.trim());
      setRefinementInput("");
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-surface rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-theme-border">
          <div>
            <h2 className="text-lg font-semibold text-text-primary">{pagePrompt.name}</h2>
            <p className="text-sm text-text-muted capitalize">{pagePrompt.pageType} page</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-text-muted hover:text-text-primary transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {/* Description */}
          {pagePrompt.description && (
            <div className="mb-4">
              <h3 className="text-sm font-medium text-text-primary mb-1">Description</h3>
              <p className="text-sm text-text-secondary">{pagePrompt.description}</p>
            </div>
          )}

          {/* Prompt text */}
          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium text-text-primary">Prompt</h3>
              <div className="flex items-center gap-2">
                {!isEditing && (
                  <>
                    <button
                      onClick={handleCopy}
                      className="flex items-center gap-1 px-2 py-1 text-xs text-text-secondary hover:text-text-primary transition-colors"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3 h-3 text-green-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => setIsEditing(true)}
                      className="flex items-center gap-1 px-2 py-1 text-xs text-text-secondary hover:text-text-primary transition-colors"
                    >
                      <Pencil className="w-3 h-3" />
                      Edit
                    </button>
                  </>
                )}
                {isEditing && (
                  <>
                    <button
                      onClick={() => {
                        setEditedPromptText(pagePrompt.promptText);
                        setIsEditing(false);
                      }}
                      className="px-2 py-1 text-xs text-text-secondary hover:text-text-primary transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSave}
                      className="flex items-center gap-1 px-2 py-1 text-xs bg-brainstorm hover:bg-brainstorm-hover text-white rounded transition-colors"
                    >
                      <Save className="w-3 h-3" />
                      Save
                    </button>
                  </>
                )}
              </div>
            </div>

            {isEditing ? (
              <textarea
                value={editedPromptText}
                onChange={(e) => setEditedPromptText(e.target.value)}
                className="w-full h-64 px-4 py-3 bg-canvas-bg border border-theme-border rounded-lg text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-brainstorm resize-none font-mono"
              />
            ) : (
              <div className="bg-canvas-bg border border-theme-border rounded-lg p-4 max-h-64 overflow-y-auto">
                <pre className="text-sm text-text-secondary whitespace-pre-wrap font-mono">
                  {pagePrompt.promptText || "No prompt generated yet"}
                </pre>
              </div>
            )}
          </div>

          {/* Refine with Claude */}
          {pagePrompt.isGenerated && !isEditing && (
            <div>
              <h3 className="text-sm font-medium text-text-primary mb-2">Refine with Claude</h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={refinementInput}
                  onChange={(e) => setRefinementInput(e.target.value)}
                  placeholder="Describe how you want to modify this prompt..."
                  className="flex-1 px-4 py-2 bg-canvas-bg border border-theme-border rounded-lg text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-brainstorm"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !isRefining) handleRefine();
                  }}
                />
                <button
                  onClick={handleRefine}
                  disabled={!refinementInput.trim() || isRefining}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    refinementInput.trim() && !isRefining
                      ? "bg-brainstorm hover:bg-brainstorm-hover text-white"
                      : "bg-brainstorm/50 text-white cursor-not-allowed"
                  }`}
                >
                  {isRefining ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Refining...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Refine
                    </>
                  )}
                </button>
              </div>
              <p className="text-xs text-text-muted mt-2">
                Examples: "Add more detail about the hero section", "Include a testimonials section", "Make it more focused on mobile users"
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t border-theme-border">
          <div className="text-xs text-text-muted">
            {pagePrompt.isEdited && "Modified from original"}
            {!pagePrompt.isGenerated && "Not yet generated"}
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-surface-hover hover:bg-surface-active text-text-primary rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
