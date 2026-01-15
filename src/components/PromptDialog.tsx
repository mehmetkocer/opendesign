import { useState, useRef, useEffect } from "react";
import { Send, X, Loader2, Sparkles, Package, History, ChevronDown, ChevronUp, Lightbulb, ToggleLeft, ToggleRight, AlertCircle } from "lucide-react";
import type { Frame } from "../types";
import MentionAutocomplete, {
  useMentionAutocomplete,
  expandMentions,
} from "./MentionAutocomplete";
import StyleSelector from "./StyleSelector";
import { useComponentsStore } from "../stores/componentsStore";
import { useBrainstormStore } from "../stores/brainstormStore";
import { useProjectStore } from "../stores/projectStore";
import { useGenerationStore } from "../stores/generationStore";
import { useStyleControlStore } from "../stores/styleControlStore";
import * as api from "../lib/tauri";
import type { PromptHistoryEntry } from "../lib/tauri";

interface PromptDialogProps {
  frame: Frame | null;
  projectSlug: string;
  isLoading: boolean;
  output: string[];
  onClose: () => void;
  onSubmit: (prompt: string) => void;
}

export default function PromptDialog({
  frame,
  projectSlug,
  isLoading,
  output,
  onClose,
  onSubmit,
}: PromptDialogProps) {
  const [prompt, setPrompt] = useState("");
  const [promptHistory, setPromptHistory] = useState<PromptHistoryEntry[]>([]);
  const [showHistory, setShowHistory] = useState(true);
  const [showPagePrompts, setShowPagePrompts] = useState(true);
  const [useOnlyProjectPrompt, setUseOnlyProjectPrompt] = useState(false);
  const [showConflictDialog, setShowConflictDialog] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const outputRef = useRef<HTMLDivElement>(null);

  // Generation store for conflict checking
  const { getActiveFrameTasks, cancelGeneration } = useGenerationStore();

  // Project store for preferences
  const { currentProject } = useProjectStore();

  // Brainstorm store for page prompts
  const {
    data: brainstormData,
    loadBrainstormData,
    isGeneratingPagePrompts,
  } = useBrainstormStore();

  // Initialize toggle from project preferences
  useEffect(() => {
    if (currentProject?.designPreferences?.useOnlyProjectPrompt !== undefined) {
      setUseOnlyProjectPrompt(currentProject.designPreferences.useOnlyProjectPrompt);
    }
  }, [currentProject?.designPreferences?.useOnlyProjectPrompt]);

  // Auto-resize textarea
  const adjustTextareaHeight = () => {
    const textarea = inputRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      const minHeight = 80;
      const maxHeight = 400;
      textarea.style.height = `${Math.max(minHeight, Math.min(textarea.scrollHeight, maxHeight))}px`;
    }
  };

  const { components, loadComponents } = useComponentsStore();
  const {
    isOpen: isAutocompleteOpen,
    filter: autocompleteFilter,
    position: autocompletePosition,
    checkForMention,
    insertMention,
    closeMention,
  } = useMentionAutocomplete(inputRef, components);

  // Load components, prompt history, and brainstorm data when dialog opens
  useEffect(() => {
    if (frame && projectSlug) {
      loadComponents(projectSlug);
      loadPromptHistory();
      loadBrainstormData(projectSlug);
    }
  }, [frame, projectSlug, loadComponents, loadBrainstormData]);

  const loadPromptHistory = async () => {
    if (!frame || !projectSlug) return;
    try {
      const history = await api.getPromptHistory(projectSlug, frame.id);
      setPromptHistory(history);
    } catch (error) {
      console.error("Failed to load prompt history:", error);
    }
  };

  // Focus input when dialog opens
  useEffect(() => {
    if (frame && inputRef.current) {
      inputRef.current.focus();
      adjustTextareaHeight();
    }
  }, [frame]);

  // Adjust height when prompt changes
  useEffect(() => {
    adjustTextareaHeight();
  }, [prompt]);

  // Auto-scroll output
  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [output]);

  // Style control store for style-enhanced prompts
  const { getSelectedStyle } = useStyleControlStore();

  if (!frame) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim() && !isLoading && frame) {
      // Expand @mentions to full component details
      let expandedPrompt = expandMentions(prompt.trim(), components);

      // Add style instructions if a style is selected
      const selectedStyle = getSelectedStyle();
      if (selectedStyle) {
        expandedPrompt += `\n\n## Style Guidelines (from "${selectedStyle.name}"):\n${selectedStyle.promptInstructions}`;
        if (selectedStyle.cssVariables) {
          expandedPrompt += `\n\n## CSS Variables:\n\`\`\`css\n${selectedStyle.cssVariables}\n\`\`\``;
        }
        if (selectedStyle.persistentElements && selectedStyle.persistentElements.length > 0) {
          expandedPrompt += `\n\n## Reusable Persistent Elements:\n`;
          for (const el of selectedStyle.persistentElements) {
            expandedPrompt += `- ${el.type}: Available for consistent reuse across pages\n`;
          }
        }
      }

      // Check if there's an existing generation for this frame
      const activeTasks = getActiveFrameTasks(frame.id);
      if (activeTasks.length > 0) {
        // Show conflict dialog
        setPendingPrompt(expandedPrompt);
        setShowConflictDialog(true);
      } else {
        // No conflict, submit directly
        onSubmit(expandedPrompt);
        setPrompt("");
      }
    }
  };

  const handleConflictCancelAndReplace = async () => {
    if (!frame || !pendingPrompt) return;

    // Cancel the existing generation(s)
    const activeTasks = getActiveFrameTasks(frame.id);
    for (const task of activeTasks) {
      try {
        await cancelGeneration(task.id);
      } catch (error) {
        console.error("Failed to cancel task:", error);
      }
    }

    // Submit the new prompt
    onSubmit(pendingPrompt);
    setPrompt("");
    setPendingPrompt(null);
    setShowConflictDialog(false);
  };

  const handleConflictQueue = () => {
    if (!pendingPrompt) return;

    // Just submit - the backend will queue it
    onSubmit(pendingPrompt);
    setPrompt("");
    setPendingPrompt(null);
    setShowConflictDialog(false);
  };

  const handleConflictCancel = () => {
    setPendingPrompt(null);
    setShowConflictDialog(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
    if (e.key === "Escape") {
      onClose();
    }
  };

  const quickPrompts = [
    "Login form",
    "Navigation bar",
    "Dark mode",
    "Hero section",
    "Card layout",
  ];

  return (
    <div className="fixed right-0 top-8 bottom-0 w-80 bg-surface border-l border-theme-border shadow-xl z-50 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-theme-border">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-accent flex-shrink-0" />
          <span className="text-sm font-medium text-text-primary truncate">{frame.name}</span>
        </div>
        <button
          onClick={onClose}
          className="p-1 text-text-muted hover:text-text-primary transition-colors flex-shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Style selector - minimalist */}
      <div className="px-3 py-1.5 border-b border-theme-border bg-canvas-bg/50">
        <StyleSelector projectSlug={projectSlug} />
      </div>

      {/* Minimalist toggle for project prompt only mode */}
      <div className="px-3 py-1.5 border-b border-theme-border bg-canvas-bg/50">
        <button
          onClick={() => setUseOnlyProjectPrompt(!useOnlyProjectPrompt)}
          className="flex items-center gap-1.5 text-xs text-text-muted hover:text-text-primary transition-colors"
          title="When enabled, hides brainstorm design language context"
        >
          {useOnlyProjectPrompt ? (
            <ToggleRight className="w-4 h-4 text-accent" />
          ) : (
            <ToggleLeft className="w-4 h-4" />
          )}
          <span className={useOnlyProjectPrompt ? "text-text-secondary" : ""}>
            Only project prompt
          </span>
        </button>
      </div>

      {/* Past prompts and quick prompts */}
      {!isLoading && output.length === 0 && (
        <div className="flex-1 overflow-auto">
          {/* Past prompts section */}
          {promptHistory.length > 0 && (
            <div className="border-b border-theme-border">
              <button
                onClick={() => setShowHistory(!showHistory)}
                className="w-full flex items-center justify-between px-3 py-2 text-xs text-text-muted hover:text-text-primary transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  Past Prompts ({promptHistory.length})
                </span>
                {showHistory ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
              {showHistory && (
                <div className="px-3 pb-3 space-y-2">
                  {[...promptHistory].reverse().map((entry) => (
                    <button
                      key={entry.id}
                      onClick={() => setPrompt(entry.prompt)}
                      className="w-full text-left p-2 bg-canvas-bg hover:bg-surface-hover rounded border border-theme-border hover:border-accent/50 transition-colors group"
                    >
                      <p className="text-xs text-text-secondary line-clamp-2 group-hover:text-text-primary">
                        {entry.prompt}
                      </p>
                      <p className="text-[10px] text-text-muted mt-1">
                        {new Date(entry.timestamp).toLocaleDateString()} · {entry.success ? "✓" : "✗"}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Page Prompts from Brainstorm - filtered by selected design language */}
          {(() => {
            const selectedDesignLanguageId = brainstormData?.selectedDesignLanguageId;
            const selectedDesignLanguage = brainstormData?.designLanguages.find(
              (dl) => dl.id === selectedDesignLanguageId
            );
            const filteredPrompts = brainstormData?.pagePrompts.filter(
              (pp) => pp.isGenerated && pp.designLanguageId === selectedDesignLanguageId
            ) ?? [];

            // Show section if there are prompts OR if generation is in progress
            if (filteredPrompts.length === 0 && !isGeneratingPagePrompts) return null;

            return (
              <div className="border-b border-theme-border">
                {/* Design Language Header - hidden when useOnlyProjectPrompt is enabled */}
                {selectedDesignLanguage && !useOnlyProjectPrompt && (
                  <div className="px-3 py-2 bg-brainstorm/5 border-b border-brainstorm/20">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: selectedDesignLanguage.colorPalette.primary }}
                      />
                      <span className="text-xs font-medium text-brainstorm">
                        {selectedDesignLanguage.name}
                      </span>
                    </div>
                  </div>
                )}
                <button
                  onClick={() => setShowPagePrompts(!showPagePrompts)}
                  className="w-full flex items-center justify-between px-3 py-2 text-xs text-text-muted hover:text-text-primary transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    {isGeneratingPagePrompts ? (
                      <Loader2 className="w-3.5 h-3.5 text-brainstorm animate-spin" />
                    ) : (
                      <Lightbulb className="w-3.5 h-3.5 text-brainstorm" />
                    )}
                    <span className="text-brainstorm">Page Prompts</span>
                    <span>
                      ({filteredPrompts.length})
                      {isGeneratingPagePrompts && (
                        <span className="text-brainstorm/70 ml-1">generating...</span>
                      )}
                    </span>
                  </span>
                  {showPagePrompts ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
                {showPagePrompts && (
                  <div className="px-3 pb-3 space-y-2">
                    {filteredPrompts.map((pagePrompt) => (
                      <button
                        key={pagePrompt.id}
                        onClick={() => setPrompt(pagePrompt.promptText)}
                        className="w-full text-left p-2 bg-canvas-bg hover:bg-surface-hover rounded border border-brainstorm/30 hover:border-brainstorm/60 transition-colors group"
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-medium text-brainstorm group-hover:text-brainstorm">
                            {pagePrompt.name}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 bg-brainstorm/20 rounded text-brainstorm capitalize">
                            {pagePrompt.pageType}
                          </span>
                        </div>
                        <p className="text-xs text-text-secondary line-clamp-2 group-hover:text-text-primary">
                          {pagePrompt.description || pagePrompt.promptText.slice(0, 100)}...
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Quick prompts */}
          <div className="px-3 py-2">
            <p className="text-xs text-text-muted mb-1.5">Quick prompts</p>
            <div className="flex flex-wrap gap-1.5">
              {quickPrompts.map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => setPrompt(suggestion)}
                  className="px-2 py-0.5 text-xs bg-canvas-bg hover:bg-surface-hover text-text-muted hover:text-gray-200 rounded transition-colors"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Output area */}
      {output.length > 0 && (
        <div
          ref={outputRef}
          className="flex-1 overflow-auto p-3 font-mono text-xs text-text-muted bg-canvas-bg"
        >
          {output.map((line, i) => (
            <div key={i} className="whitespace-pre-wrap leading-relaxed">
              {line}
            </div>
          ))}
        </div>
      )}

      {/* Input area */}
      <form onSubmit={handleSubmit} className="p-3 border-t border-theme-border">
        <div className="relative">
          <textarea
            ref={inputRef}
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              checkForMention();
            }}
            onKeyUp={checkForMention}
            onKeyDown={handleKeyDown}
            placeholder="Describe what to create... (@ for components)"
            className="w-full bg-canvas-bg border border-theme-border rounded px-3 py-2 pr-10 text-sm text-text-primary placeholder-gray-500 focus:outline-none focus:border-accent resize-none overflow-y-auto"
            style={{ minHeight: '80px', maxHeight: '400px' }}
            rows={1}
            disabled={isLoading}
          />
          <MentionAutocomplete
            isOpen={isAutocompleteOpen}
            components={components}
            filter={autocompleteFilter}
            position={autocompletePosition}
            onSelect={insertMention}
            onClose={closeMention}
          />
          <button
            type="submit"
            disabled={!prompt.trim() || isLoading}
            className="absolute right-2 p-1.5 bg-accent hover:bg-accent-hover text-text-primary rounded disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            style={{ bottom: '12px' }}
          >
            {isLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
        <div className="mt-1.5 text-xs text-text-muted flex items-center gap-1">
          Enter to send · Esc to close
          {components.length > 0 && (
            <span className="flex items-center gap-0.5 text-purple-400/70">
              · <Package className="w-3 h-3" /> @ for commons
            </span>
          )}
        </div>
      </form>

      {/* Conflict Dialog */}
      {showConflictDialog && (
        <div className="absolute inset-0 bg-black/50 flex items-center justify-center z-10">
          <div className="bg-surface rounded-lg p-4 mx-4 shadow-xl border border-theme-border max-w-sm">
            <div className="flex items-start gap-3 mb-3">
              <div className="p-2 bg-yellow-500/10 rounded-lg flex-shrink-0">
                <AlertCircle className="w-5 h-5 text-yellow-500" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-text-primary">
                  Generation in Progress
                </h3>
                <p className="text-xs text-text-muted mt-1">
                  This frame already has an active generation. What would you like to do?
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <button
                onClick={handleConflictCancelAndReplace}
                className="w-full px-3 py-2 bg-accent hover:bg-accent-hover text-text-primary text-xs rounded transition-colors text-left"
              >
                Cancel current & start new
                <span className="block text-text-muted mt-0.5">
                  Stop the running generation and start yours
                </span>
              </button>
              <button
                onClick={handleConflictQueue}
                className="w-full px-3 py-2 bg-canvas-bg hover:bg-surface-hover text-text-primary text-xs rounded border border-theme-border transition-colors text-left"
              >
                Queue after current
                <span className="block text-text-muted mt-0.5">
                  Wait for the current generation to finish
                </span>
              </button>
              <button
                onClick={handleConflictCancel}
                className="w-full px-3 py-2 text-text-muted hover:text-text-primary text-xs transition-colors text-center"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
