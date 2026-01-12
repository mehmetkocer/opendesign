import { useState } from "react";
import { Plus, Loader2, Sparkles, FileText } from "lucide-react";
import type { PagePrompt } from "../../types";
import PagePromptCard from "./PagePromptCard";

interface PagePromptGridProps {
  pagePrompts: PagePrompt[];
  generatingIds: Set<string>;
  isGeneratingAll: boolean;
  onCardClick: (pagePrompt: PagePrompt) => void;
  onGenerateSingle: (pageName: string) => void;
  onGenerateAll: () => void;
  onAddCustomPage: (name: string) => void;
  onDeletePage: (pageName: string) => void;
}

export default function PagePromptGrid({
  pagePrompts,
  generatingIds,
  isGeneratingAll,
  onCardClick,
  onGenerateSingle,
  onGenerateAll,
  onAddCustomPage,
  onDeletePage,
}: PagePromptGridProps) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [customPageName, setCustomPageName] = useState("");

  const ungeneratedCount = pagePrompts.filter((pp) => !pp.isGenerated).length;
  const generatedCount = pagePrompts.length - ungeneratedCount;

  const handleAddPage = () => {
    if (customPageName.trim()) {
      onAddCustomPage(customPageName.trim());
      setCustomPageName("");
      setShowAddModal(false);
    }
  };

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-brainstorm/20 flex items-center justify-center">
            <FileText className="w-4 h-4 text-brainstorm" />
          </div>
          <div>
            <h2 className="font-semibold text-text-primary">Page Prompts</h2>
            <p className="text-xs text-text-muted">
              {generatedCount} of {pagePrompts.length} generated
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Add custom page button */}
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1 px-3 py-1.5 bg-surface hover:bg-surface-hover border border-theme-border rounded-lg text-sm text-text-secondary hover:text-text-primary transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Page
          </button>

          {/* Generate all button */}
          {ungeneratedCount > 0 && (
            <button
              onClick={onGenerateAll}
              disabled={isGeneratingAll}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                isGeneratingAll
                  ? "bg-brainstorm/50 text-white cursor-not-allowed"
                  : "bg-brainstorm hover:bg-brainstorm-hover text-white"
              }`}
            >
              {isGeneratingAll ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate All ({ungeneratedCount})
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Grid */}
      {pagePrompts.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {pagePrompts.map((pagePrompt) => {
            // Check if this page is generating (using temp ID pattern)
            const isGenerating = Array.from(generatingIds).some(
              (id) => id.includes(pagePrompt.slug) || id === pagePrompt.id
            );
            return (
              <PagePromptCard
                key={pagePrompt.id}
                pagePrompt={pagePrompt}
                isGenerating={isGenerating}
                onClick={() => onCardClick(pagePrompt)}
                onGenerate={() => onGenerateSingle(pagePrompt.name)}
                onDelete={() => onDeletePage(pagePrompt.name)}
              />
            );
          })}
        </div>
      ) : (
        <div className="text-center py-12 bg-surface rounded-lg border border-theme-border">
          <FileText className="w-12 h-12 text-text-muted mx-auto mb-3" />
          <p className="text-text-secondary mb-2">No page prompts yet</p>
          <p className="text-sm text-text-muted">
            Generate page suggestions or add custom pages
          </p>
        </div>
      )}

      {/* Add page modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-surface rounded-lg p-6 w-full max-w-md shadow-xl">
            <h3 className="text-lg font-semibold text-text-primary mb-4">
              Add Custom Page
            </h3>
            <input
              type="text"
              value={customPageName}
              onChange={(e) => setCustomPageName(e.target.value)}
              placeholder="Page name (e.g., Contact Us)"
              className="w-full px-4 py-2 bg-canvas-bg border border-theme-border rounded-lg text-text-primary placeholder-text-muted focus:outline-none focus:border-brainstorm mb-4"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") handleAddPage();
                if (e.key === "Escape") setShowAddModal(false);
              }}
            />
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 text-text-secondary hover:text-text-primary transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleAddPage}
                disabled={!customPageName.trim()}
                className={`px-4 py-2 rounded-lg font-medium transition-all ${
                  customPageName.trim()
                    ? "bg-brainstorm hover:bg-brainstorm-hover text-white"
                    : "bg-brainstorm/50 text-white cursor-not-allowed"
                }`}
              >
                Add Page
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
