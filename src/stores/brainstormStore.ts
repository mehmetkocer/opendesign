import { create } from "zustand";
import type {
  BrainstormConfig,
  BrainstormData,
  DesignLanguage,
  PagePrompt,
} from "../types";
import * as api from "../lib/tauri";

interface BrainstormStore {
  // State
  data: BrainstormData | null;
  isLoading: boolean;
  isGeneratingDesignLanguages: boolean;
  isGeneratingPageSuggestions: boolean;
  isGeneratingPagePrompts: boolean;
  generatingPagePromptIds: Set<string>;
  showDesignLanguages: boolean;
  claudeOutput: string[];
  error: string | null;

  // Configuration actions
  setConfig: (config: BrainstormConfig) => void;
  updateConfig: (updates: Partial<BrainstormConfig>) => void;

  // Data actions
  loadBrainstormData: (projectSlug: string) => Promise<void>;
  saveBrainstormData: (projectSlug: string) => Promise<void>;
  resetBrainstorm: () => void;

  // Design language actions
  generateDesignLanguages: (projectSlug: string) => Promise<void>;
  selectDesignLanguage: (id: string) => void;
  updateDesignLanguage: (id: string, updates: Partial<DesignLanguage>) => void;
  deleteDesignLanguage: (id: string) => void;

  // Page prompt actions
  generatePageSuggestions: (projectSlug: string) => Promise<void>;
  generateAllPagePrompts: (projectSlug: string) => Promise<void>;
  generateSinglePagePrompt: (projectSlug: string, pageName: string) => Promise<void>;
  updatePagePrompt: (id: string, updates: Partial<PagePrompt>) => void;
  deletePagePrompt: (id: string) => void;
  deleteSuggestedPage: (pageName: string) => void;
  addCustomPage: (name: string) => void;
  refinePagePrompt: (projectSlug: string, pagePromptId: string, refinementRequest: string) => Promise<void>;

  // UI state
  toggleDesignLanguagesVisibility: () => void;
  setClaudeOutput: (output: string[]) => void;
  appendClaudeOutput: (line: string) => void;
  clearClaudeOutput: () => void;
  clearError: () => void;
}

const createEmptyBrainstormData = (): BrainstormData => ({
  config: null,
  designLanguages: [],
  selectedDesignLanguageId: null,
  pagePrompts: [],
  suggestedPages: [],
  lastGeneratedAt: null,
});

const generateId = () => crypto.randomUUID();

const slugify = (text: string): string => {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
};

export const useBrainstormStore = create<BrainstormStore>((set, get) => ({
  data: null,
  isLoading: false,
  isGeneratingDesignLanguages: false,
  isGeneratingPageSuggestions: false,
  isGeneratingPagePrompts: false,
  generatingPagePromptIds: new Set(),
  showDesignLanguages: true,
  claudeOutput: [],
  error: null,

  setConfig: (config) => {
    set((state) => ({
      data: {
        ...(state.data || createEmptyBrainstormData()),
        config,
      },
    }));
  },

  updateConfig: (updates) => {
    set((state) => {
      if (!state.data?.config) return state;
      return {
        data: {
          ...state.data,
          config: { ...state.data.config, ...updates },
        },
      };
    });
  },

  loadBrainstormData: async (projectSlug) => {
    set({ isLoading: true, error: null });
    try {
      const data = await api.getBrainstormData(projectSlug);
      set({ data: data || createEmptyBrainstormData(), isLoading: false });
    } catch (error) {
      set({ error: String(error), isLoading: false });
    }
  },

  saveBrainstormData: async (projectSlug) => {
    const { data } = get();
    if (!data) return;

    try {
      await api.saveBrainstormData(projectSlug, data);
    } catch (error) {
      set({ error: String(error) });
    }
  },

  resetBrainstorm: () => {
    set({
      data: createEmptyBrainstormData(),
      claudeOutput: [],
      error: null,
    });
  },

  generateDesignLanguages: async (projectSlug) => {
    const { data } = get();
    if (!data?.config) return;

    set({ isGeneratingDesignLanguages: true, claudeOutput: [], error: null });

    try {
      const response = await api.invokeClaudeBrainstorm(projectSlug, 'design_languages', {
        config: data.config ?? undefined,
      });

      if (response.success && response.output) {
        // Parse the JSON response from Claude
        const designLanguages: DesignLanguage[] = JSON.parse(response.output);

        // Ensure each design language has an ID and timestamp
        const processedLanguages = designLanguages.map((dl) => ({
          ...dl,
          id: dl.id || generateId(),
          createdAt: dl.createdAt || new Date().toISOString(),
        }));

        set((state) => ({
          data: {
            ...(state.data || createEmptyBrainstormData()),
            designLanguages: processedLanguages,
            lastGeneratedAt: new Date().toISOString(),
          },
          isGeneratingDesignLanguages: false,
        }));

        // Save after generating
        await get().saveBrainstormData(projectSlug);
      } else {
        throw new Error('Failed to generate design languages');
      }
    } catch (error) {
      set({ error: String(error), isGeneratingDesignLanguages: false });
    }
  },

  selectDesignLanguage: (id) => {
    set((state) => ({
      data: state.data
        ? { ...state.data, selectedDesignLanguageId: id }
        : null,
    }));
  },

  updateDesignLanguage: (id, updates) => {
    set((state) => {
      if (!state.data) return state;
      return {
        data: {
          ...state.data,
          designLanguages: state.data.designLanguages.map((dl) =>
            dl.id === id ? { ...dl, ...updates } : dl
          ),
        },
      };
    });
  },

  deleteDesignLanguage: (id) => {
    set((state) => {
      if (!state.data) return state;
      return {
        data: {
          ...state.data,
          designLanguages: state.data.designLanguages.filter((dl) => dl.id !== id),
          selectedDesignLanguageId:
            state.data.selectedDesignLanguageId === id
              ? null
              : state.data.selectedDesignLanguageId,
        },
      };
    });
  },

  generatePageSuggestions: async (projectSlug) => {
    const { data } = get();
    if (!data?.config) return;

    set({ isGeneratingPageSuggestions: true, claudeOutput: [], error: null });

    try {
      const selectedLanguage = data.designLanguages.find(
        (dl) => dl.id === data.selectedDesignLanguageId
      );

      const response = await api.invokeClaudeBrainstorm(projectSlug, 'page_suggestions', {
        config: data.config ?? undefined,
        designLanguage: selectedLanguage,
      });

      if (response.success && response.output) {
        const result = JSON.parse(response.output);
        const suggestedPages: string[] = result.pages || result;

        // Only store suggested page names - PagePrompts will be created when generated
        // Keep any existing pagePrompts (from previous design languages)
        set((state) => ({
          data: {
            ...(state.data || createEmptyBrainstormData()),
            suggestedPages,
            // Keep existing pagePrompts - they may have generated content for other design languages
            pagePrompts: state.data?.pagePrompts ?? [],
          },
          isGeneratingPageSuggestions: false,
        }));

        await get().saveBrainstormData(projectSlug);
      } else {
        throw new Error('Failed to generate page suggestions');
      }
    } catch (error) {
      set({ error: String(error), isGeneratingPageSuggestions: false });
    }
  },

  generateAllPagePrompts: async (projectSlug) => {
    const { data } = get();
    if (!data?.suggestedPages.length) return;

    set({ isGeneratingPagePrompts: true, error: null });

    const selectedLanguage = data.designLanguages.find(
      (dl) => dl.id === data.selectedDesignLanguageId
    );
    const currentDesignLanguageId = data.selectedDesignLanguageId;

    // Find pages that don't have a generated prompt for the current design language
    const ungeneratedPages = data.suggestedPages.filter((pageName) => {
      const existingPrompt = data.pagePrompts.find(
        (pp) => pp.name === pageName && pp.designLanguageId === currentDesignLanguageId && pp.isGenerated
      );
      return !existingPrompt;
    });

    for (const pageName of ungeneratedPages) {
      // Use a temporary ID for tracking generation progress
      const tempId = `generating-${slugify(pageName)}-${currentDesignLanguageId}`;

      try {
        set((state) => ({
          generatingPagePromptIds: new Set([...state.generatingPagePromptIds, tempId]),
        }));

        const response = await api.invokeClaudeBrainstorm(projectSlug, 'page_prompt', {
          config: data.config ?? undefined,
          designLanguage: selectedLanguage,
          pageName: pageName,
        });

        if (response.success && response.output) {
          const result = JSON.parse(response.output);

          // Create a new PagePrompt for this design language
          const newPagePrompt: PagePrompt = {
            id: generateId(),
            name: pageName,
            slug: slugify(pageName),
            description: result.description || '',
            promptText: result.promptText,
            pageType: result.pageType || 'other',
            designLanguageId: currentDesignLanguageId,
            isGenerated: true,
            isEdited: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };

          set((state) => {
            if (!state.data) return state;
            const newIds = new Set(state.generatingPagePromptIds);
            newIds.delete(tempId);
            return {
              data: {
                ...state.data,
                pagePrompts: [...state.data.pagePrompts, newPagePrompt],
              },
              generatingPagePromptIds: newIds,
            };
          });

          // Save after each generation to preserve progress if user navigates away
          await get().saveBrainstormData(projectSlug);
        }
      } catch (error) {
        console.error(`Failed to generate prompt for ${pageName}:`, error);
        set((state) => {
          const newIds = new Set(state.generatingPagePromptIds);
          newIds.delete(tempId);
          return { generatingPagePromptIds: newIds };
        });
      }
    }

    set({ isGeneratingPagePrompts: false });
    await get().saveBrainstormData(projectSlug);
  },

  generateSinglePagePrompt: async (projectSlug, pageName) => {
    const { data } = get();
    if (!data) return;

    const currentDesignLanguageId = data.selectedDesignLanguageId;
    const tempId = `generating-${slugify(pageName)}-${currentDesignLanguageId}`;

    set((state) => ({
      generatingPagePromptIds: new Set([...state.generatingPagePromptIds, tempId]),
      error: null,
    }));

    try {
      const selectedLanguage = data.designLanguages.find(
        (dl) => dl.id === data.selectedDesignLanguageId
      );

      const response = await api.invokeClaudeBrainstorm(projectSlug, 'page_prompt', {
        config: data.config ?? undefined,
        designLanguage: selectedLanguage,
        pageName: pageName,
      });

      if (response.success && response.output) {
        const result = JSON.parse(response.output);

        // Check if a PagePrompt already exists for this page + design language
        const existingPrompt = data.pagePrompts.find(
          (pp) => pp.name === pageName && pp.designLanguageId === currentDesignLanguageId
        );

        set((state) => {
          if (!state.data) return state;
          const newIds = new Set(state.generatingPagePromptIds);
          newIds.delete(tempId);

          if (existingPrompt) {
            // Update existing prompt
            return {
              data: {
                ...state.data,
                pagePrompts: state.data.pagePrompts.map((pp) =>
                  pp.id === existingPrompt.id
                    ? {
                        ...pp,
                        description: result.description || pp.description,
                        promptText: result.promptText,
                        pageType: result.pageType || pp.pageType,
                        isGenerated: true,
                        updatedAt: new Date().toISOString(),
                      }
                    : pp
                ),
              },
              generatingPagePromptIds: newIds,
            };
          } else {
            // Create new prompt
            const newPagePrompt: PagePrompt = {
              id: generateId(),
              name: pageName,
              slug: slugify(pageName),
              description: result.description || '',
              promptText: result.promptText,
              pageType: result.pageType || 'other',
              designLanguageId: currentDesignLanguageId,
              isGenerated: true,
              isEdited: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
            return {
              data: {
                ...state.data,
                pagePrompts: [...state.data.pagePrompts, newPagePrompt],
              },
              generatingPagePromptIds: newIds,
            };
          }
        });

        await get().saveBrainstormData(projectSlug);
      } else {
        throw new Error('Failed to generate page prompt');
      }
    } catch (error) {
      set((state) => {
        const newIds = new Set(state.generatingPagePromptIds);
        newIds.delete(tempId);
        return { error: String(error), generatingPagePromptIds: newIds };
      });
    }
  },

  updatePagePrompt: (id, updates) => {
    set((state) => {
      if (!state.data) return state;
      return {
        data: {
          ...state.data,
          pagePrompts: state.data.pagePrompts.map((pp) =>
            pp.id === id
              ? { ...pp, ...updates, isEdited: true, updatedAt: new Date().toISOString() }
              : pp
          ),
        },
      };
    });
  },

  deletePagePrompt: (id) => {
    set((state) => {
      if (!state.data) return state;
      return {
        data: {
          ...state.data,
          pagePrompts: state.data.pagePrompts.filter((pp) => pp.id !== id),
        },
      };
    });
  },

  // Delete a suggested page and all its associated prompts across all design languages
  deleteSuggestedPage: (pageName) => {
    set((state) => {
      if (!state.data) return state;
      return {
        data: {
          ...state.data,
          suggestedPages: state.data.suggestedPages.filter((name) => name !== pageName),
          pagePrompts: state.data.pagePrompts.filter((pp) => pp.name !== pageName),
        },
      };
    });
  },

  addCustomPage: (name) => {
    const { data } = get();
    if (!data) return;

    // Just add to suggested pages - PagePrompt will be created when generated
    set((state) => ({
      data: state.data
        ? {
            ...state.data,
            suggestedPages: [...state.data.suggestedPages, name],
          }
        : null,
    }));
  },

  refinePagePrompt: async (projectSlug, pagePromptId, refinementRequest) => {
    const { data } = get();
    if (!data) return;

    const pagePrompt = data.pagePrompts.find((pp) => pp.id === pagePromptId);
    if (!pagePrompt) return;

    set((state) => ({
      generatingPagePromptIds: new Set([...state.generatingPagePromptIds, pagePromptId]),
      error: null,
    }));

    try {
      const selectedLanguage = data.designLanguages.find(
        (dl) => dl.id === data.selectedDesignLanguageId
      );

      const response = await api.invokeClaudeBrainstorm(projectSlug, 'refine_prompt', {
        config: data.config ?? undefined,
        designLanguage: selectedLanguage,
        existingPrompt: pagePrompt.promptText,
        refinementRequest,
      });

      if (response.success && response.output) {
        const result = JSON.parse(response.output);

        set((state) => {
          if (!state.data) return state;
          const newIds = new Set(state.generatingPagePromptIds);
          newIds.delete(pagePromptId);
          return {
            data: {
              ...state.data,
              pagePrompts: state.data.pagePrompts.map((pp) =>
                pp.id === pagePromptId
                  ? {
                      ...pp,
                      promptText: result.promptText,
                      isEdited: true,
                      updatedAt: new Date().toISOString(),
                    }
                  : pp
              ),
            },
            generatingPagePromptIds: newIds,
          };
        });

        await get().saveBrainstormData(projectSlug);
      } else {
        throw new Error('Failed to refine page prompt');
      }
    } catch (error) {
      set((state) => {
        const newIds = new Set(state.generatingPagePromptIds);
        newIds.delete(pagePromptId);
        return { error: String(error), generatingPagePromptIds: newIds };
      });
    }
  },

  toggleDesignLanguagesVisibility: () => {
    set((state) => ({ showDesignLanguages: !state.showDesignLanguages }));
  },

  setClaudeOutput: (output) => {
    set({ claudeOutput: output });
  },

  appendClaudeOutput: (line) => {
    set((state) => ({ claudeOutput: [...state.claudeOutput, line] }));
  },

  clearClaudeOutput: () => {
    set({ claudeOutput: [] });
  },

  clearError: () => {
    set({ error: null });
  },
}));
