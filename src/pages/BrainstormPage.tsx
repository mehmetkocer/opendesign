import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { useProjectStore } from "../stores/projectStore";
import { useBrainstormStore } from "../stores/brainstormStore";
import {
  BrainstormConfigPanel,
  DesignLanguageSection,
  PagePromptGrid,
  PagePromptDetailModal,
} from "../components/brainstorm";
import type { BrainstormConfig, PagePrompt } from "../types";

export default function BrainstormPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const { currentProject, openProject, isLoading: projectLoading } = useProjectStore();
  const {
    data,
    isLoading,
    isGeneratingDesignLanguages,
    isGeneratingPageSuggestions,
    isGeneratingPagePrompts,
    generatingPagePromptIds,
    showDesignLanguages,
    error,
    loadBrainstormData,
    saveBrainstormData,
    setConfig,
    generateDesignLanguages,
    selectDesignLanguage,
    generatePageSuggestions,
    generateAllPagePrompts,
    generateSinglePagePrompt,
    updatePagePrompt,
    deleteSuggestedPage,
    addCustomPage,
    refinePagePrompt,
    toggleDesignLanguagesVisibility,
    resetBrainstorm,
    clearError,
  } = useBrainstormStore();

  const [selectedPagePrompt, setSelectedPagePrompt] = useState<PagePrompt | null>(null);
  const [isRefiningPrompt, setIsRefiningPrompt] = useState(false);

  // Load project and brainstorm data
  useEffect(() => {
    if (slug) {
      if (!currentProject || currentProject.slug !== slug) {
        openProject(slug);
      }
      loadBrainstormData(slug);
    }
  }, [slug, currentProject, openProject, loadBrainstormData]);

  const handleStartBrainstorm = async (config: BrainstormConfig) => {
    if (!slug) return;
    setConfig(config);
    await generateDesignLanguages(slug);
  };

  const handleSelectDesignLanguage = async (id: string) => {
    if (!slug) return;
    selectDesignLanguage(id);
    await saveBrainstormData(slug);

    // If no page suggestions yet, generate them
    if (!data?.suggestedPages.length) {
      await generatePageSuggestions(slug);
    }
  };

  const handleGenerateAllPrompts = async () => {
    if (!slug) return;
    await generateAllPagePrompts(slug);
  };

  const handleGenerateSinglePrompt = async (pageName: string) => {
    if (!slug) return;
    await generateSinglePagePrompt(slug, pageName);
  };

  const handleAddCustomPage = async (name: string) => {
    if (!slug) return;
    addCustomPage(name);
    await saveBrainstormData(slug);
  };

  const handleDeletePage = async (pageName: string) => {
    if (!slug) return;
    deleteSuggestedPage(pageName);
    await saveBrainstormData(slug);
  };

  const handleSavePagePrompt = async (updates: Partial<PagePrompt>) => {
    if (!slug || !selectedPagePrompt) return;
    updatePagePrompt(selectedPagePrompt.id, updates);
    await saveBrainstormData(slug);
    // Update local state with new data
    setSelectedPagePrompt((prev) => prev ? { ...prev, ...updates } : null);
  };

  const handleRefinePagePrompt = async (refinementRequest: string) => {
    if (!slug || !selectedPagePrompt) return;
    setIsRefiningPrompt(true);
    await refinePagePrompt(slug, selectedPagePrompt.id, refinementRequest);
    // Refresh the selected page prompt from store
    const updatedPrompt = data?.pagePrompts.find((pp) => pp.id === selectedPagePrompt.id);
    if (updatedPrompt) {
      setSelectedPagePrompt(updatedPrompt);
    }
    setIsRefiningPrompt(false);
  };

  const handleStartOver = async () => {
    if (!slug) return;
    resetBrainstorm();
    await saveBrainstormData(slug);
  };

  if (!slug) return null;

  if (projectLoading || isLoading) {
    return (
      <div className="h-full flex items-center justify-center bg-canvas-bg">
        <Loader2 className="w-8 h-8 text-brainstorm animate-spin" />
      </div>
    );
  }

  // Determine the current state
  const hasDesignLanguages = data?.designLanguages && data.designLanguages.length > 0;
  const hasSelectedLanguage = !!data?.selectedDesignLanguageId;
  const hasSuggestedPages = data?.suggestedPages && data.suggestedPages.length > 0;

  // Build display items from suggested pages
  // For each suggested page, find the corresponding PagePrompt for the current design language (if any)
  const currentDesignLanguageId = data?.selectedDesignLanguageId;
  const displayPagePrompts: PagePrompt[] = (data?.suggestedPages ?? []).map((pageName) => {
    // Find existing generated prompt for this page + current design language
    const existingPrompt = data?.pagePrompts.find(
      (pp) => pp.name === pageName && pp.designLanguageId === currentDesignLanguageId
    );

    if (existingPrompt) {
      return existingPrompt;
    }

    // Create a placeholder for display (not generated yet for this design language)
    const slugify = (text: string): string => {
      return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    };

    return {
      id: `placeholder-${slugify(pageName)}-${currentDesignLanguageId}`,
      name: pageName,
      slug: slugify(pageName),
      description: '',
      promptText: '',
      pageType: 'other' as const,
      designLanguageId: currentDesignLanguageId ?? null,
      isGenerated: false,
      isEdited: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  });

  // Show config panel if no brainstorm started yet
  const showConfigPanel = !hasDesignLanguages && !isGeneratingDesignLanguages;

  return (
    <div className="h-full flex flex-col bg-canvas-bg">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-theme-border bg-surface">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(`/project/${slug}`)}
            className="p-1.5 text-text-muted hover:text-text-primary transition-colors"
            title="Back to design"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-semibold text-text-primary flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-brainstorm" />
              Brainstorm
            </h1>
            <p className="text-xs text-text-muted">{currentProject?.name}</p>
          </div>
        </div>

        {hasDesignLanguages && (
          <button
            onClick={handleStartOver}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-text-secondary hover:text-text-primary bg-surface-hover hover:bg-surface-active rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Start Over
          </button>
        )}
      </div>

      {/* Error display */}
      {error && (
        <div className="mx-4 mt-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg">
          <p className="text-sm text-red-400">{error}</p>
          <button
            onClick={clearError}
            className="text-xs text-red-400/70 hover:text-red-400 mt-1"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 overflow-y-auto p-4">
        {showConfigPanel ? (
          <BrainstormConfigPanel
            onStartBrainstorm={handleStartBrainstorm}
            isLoading={isGeneratingDesignLanguages}
          />
        ) : (
          <div className="max-w-6xl mx-auto">
            {/* Design Languages Section */}
            {hasDesignLanguages && (
              <DesignLanguageSection
                designLanguages={data!.designLanguages}
                selectedId={data!.selectedDesignLanguageId}
                isExpanded={showDesignLanguages}
                onToggle={toggleDesignLanguagesVisibility}
                onSelect={handleSelectDesignLanguage}
              />
            )}

            {/* Generating design languages */}
            {isGeneratingDesignLanguages && (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <Loader2 className="w-8 h-8 text-brainstorm animate-spin mx-auto mb-3" />
                  <p className="text-text-secondary">Generating design languages...</p>
                  <p className="text-xs text-text-muted mt-1">This may take a moment</p>
                </div>
              </div>
            )}

            {/* Page suggestions loading */}
            {isGeneratingPageSuggestions && (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <Loader2 className="w-8 h-8 text-brainstorm animate-spin mx-auto mb-3" />
                  <p className="text-text-secondary">Generating page suggestions...</p>
                </div>
              </div>
            )}

            {/* Page Prompts Grid */}
            {hasSelectedLanguage && hasSuggestedPages && !isGeneratingPageSuggestions && (
              <PagePromptGrid
                pagePrompts={displayPagePrompts}
                generatingIds={generatingPagePromptIds}
                isGeneratingAll={isGeneratingPagePrompts}
                onCardClick={setSelectedPagePrompt}
                onGenerateSingle={handleGenerateSinglePrompt}
                onGenerateAll={handleGenerateAllPrompts}
                onAddCustomPage={handleAddCustomPage}
                onDeletePage={handleDeletePage}
              />
            )}

            {/* Prompt to select design language */}
            {hasDesignLanguages && !hasSelectedLanguage && !isGeneratingPageSuggestions && (
              <div className="text-center py-12 bg-surface rounded-lg border border-theme-border">
                <Sparkles className="w-12 h-12 text-brainstorm mx-auto mb-3" />
                <p className="text-text-secondary mb-2">Select a design language to continue</p>
                <p className="text-sm text-text-muted">
                  Choose one of the generated design languages above to generate page suggestions
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Page Prompt Detail Modal */}
      {selectedPagePrompt && (
        <PagePromptDetailModal
          pagePrompt={selectedPagePrompt}
          isRefining={isRefiningPrompt}
          onClose={() => setSelectedPagePrompt(null)}
          onSave={handleSavePagePrompt}
          onRefine={handleRefinePagePrompt}
        />
      )}
    </div>
  );
}
