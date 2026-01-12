import { useState, useEffect, useRef } from "react";
import { X, Save, Package, Loader2 } from "lucide-react";
import { listen } from "@tauri-apps/api/event";
import type { PickedElement } from "../types";
import { useComponentsStore } from "../stores/componentsStore";
import * as api from "../lib/tauri";

interface SaveComponentModalProps {
  isOpen: boolean;
  onClose: () => void;
  pickedElement: PickedElement | null;
  projectSlug: string;
  frameId: string;
  onSuccess?: () => void;
}

export default function SaveComponentModal({
  isOpen,
  onClose,
  pickedElement,
  projectSlug,
  frameId,
  onSuccess,
}: SaveComponentModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [claudeOutput, setClaudeOutput] = useState<string[]>([]);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLIFrameElement>(null);
  const outputRef = useRef<HTMLDivElement>(null);
  const loadComponents = useComponentsStore((state) => state.loadComponents);

  // Update preview iframe with HTML and CSS
  useEffect(() => {
    if (previewRef.current && pickedElement && isOpen) {
      const doc = previewRef.current.contentDocument;
      if (doc) {
        const previewHtml = `
          <!DOCTYPE html>
          <html>
          <head>
            <style>
              body {
                margin: 0;
                padding: 16px;
                font-family: system-ui, sans-serif;
                background: white;
              }
              ${pickedElement.styles}
            </style>
          </head>
          <body>${pickedElement.html}</body>
          </html>
        `;
        doc.open();
        doc.write(previewHtml);
        doc.close();
      }
    }
  }, [pickedElement, isOpen]);

  useEffect(() => {
    if (isOpen && nameInputRef.current && !isSaving) {
      nameInputRef.current.focus();
    }
  }, [isOpen, isSaving]);

  useEffect(() => {
    if (!isOpen) {
      setName("");
      setDescription("");
      setError(null);
      setClaudeOutput([]);
    }
  }, [isOpen]);

  // Listen for Claude output events
  useEffect(() => {
    if (!isSaving) return;

    const unlisten = listen<string>("claude-output", (event) => {
      setClaudeOutput((prev) => [...prev, event.payload]);
    });

    return () => {
      unlisten.then((fn) => fn());
    };
  }, [isSaving]);

  // Auto-scroll output
  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [claudeOutput]);

  if (!isOpen || !pickedElement) return null;

  const handleSave = async () => {
    if (!name.trim()) {
      setError("Please enter a common name");
      return;
    }

    setIsSaving(true);
    setError(null);
    setClaudeOutput([]);

    // Generate slug from name
    const slug = name.trim().toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    // Create the prompt for Claude to extract the common
    const extractionPrompt = `COMMON EXTRACTION TASK:

Extract the following UI element into a reusable common named "${name.trim()}".

COMMON SLUG: ${slug}
${description.trim() ? `DESCRIPTION: ${description.trim()}` : ''}

SELECTED ELEMENT HTML:
\`\`\`html
${pickedElement.html}
\`\`\`

SELECTED ELEMENT COMPUTED STYLES:
\`\`\`css
${pickedElement.styles}
\`\`\`

INSTRUCTIONS:
1. Create a new common in the components folder:
   - Create folder: components/${slug}/
   - Create component.json with this EXACT structure (all fields required):
     {
       "id": "<generate-uuid>",
       "name": "${name.trim()}",
       "slug": "${slug}",
       "description": "${description.trim() || ''}",
       "sourceFrameId": "${frameId}",
       "sourceSelector": null,
       "tags": [],
       "preview": { "width": 320, "height": 200 },
       "createdAt": "<current-iso-timestamp>",
       "updatedAt": "<current-iso-timestamp>"
     }
   - Create template.html with the HTML fragment (clean it up, make it reusable)
   - Create style.css with the CSS (scoped, clean selectors)

2. Update the current frame (${frameId}):
   - In index.html: Replace the selected element with <!-- @import:${slug} -->
   - In index.html head: Add <!-- @component:${slug} --> before </head>
   - In style.css: Remove styles that are now in the common (if identifiable)

3. The common should be self-contained and reusable across frames.

Execute these changes now. This is a file modification task, not a design task.`;

    try {
      const response = await api.invokeClaude(projectSlug, frameId, extractionPrompt);

      if (response.success) {
        // Small delay to ensure filesystem has synced after Claude writes files
        await new Promise(resolve => setTimeout(resolve, 100));

        // Reload components list
        await loadComponents(projectSlug);

        if (onSuccess) {
          onSuccess();
        }
        onClose();
      } else {
        setError("Claude failed to create the common. Please try again.");
        setIsSaving(false);
      }
    } catch (err) {
      setError(String(err));
      setIsSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      handleSave();
    } else if (e.key === "Escape") {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        className="bg-surface rounded-lg shadow-xl w-full max-w-lg mx-4"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-theme-border">
          <div className="flex items-center gap-2">
            {isSaving ? (
              <Loader2 className="w-5 h-5 text-purple-400 animate-spin" />
            ) : (
              <Package className="w-5 h-5 text-purple-400" />
            )}
            <h2 className="text-lg font-semibold text-text-primary">
              {isSaving ? "Extracting Common..." : "Save as Common"}
            </h2>
          </div>
          {!isSaving && (
            <button
              onClick={onClose}
              className="p-1 text-text-muted hover:text-text-primary transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          {!isSaving ? (
            <>
              {/* Preview */}
              <div className="space-y-2">
                <label className="text-sm text-text-muted">Preview (with styles)</label>
                <div className="bg-white rounded-lg overflow-hidden" style={{ height: Math.min(pickedElement.boundingRect.height + 32, 200) }}>
                  <iframe
                    ref={previewRef}
                    className="w-full h-full border-0"
                    title="Component preview"
                    sandbox="allow-same-origin"
                  />
                </div>
                <p className="text-xs text-text-muted">
                  {pickedElement.boundingRect.width} x {pickedElement.boundingRect.height}px
                  <span className="ml-2 text-text-muted">{pickedElement.selector}</span>
                </p>
              </div>

              {/* Name input */}
              <div className="space-y-2">
                <label htmlFor="component-name" className="text-sm text-text-muted">
                  Common Name <span className="text-red-400">*</span>
                </label>
                <input
                  ref={nameInputRef}
                  id="component-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Bottom Nav"
                  className="w-full px-3 py-2 bg-canvas-bg border border-theme-border rounded-lg text-text-primary placeholder-gray-500 focus:outline-none focus:border-accent"
                />
              </div>

              {/* Description input */}
              <div className="space-y-2">
                <label htmlFor="component-description" className="text-sm text-text-muted">
                  Description (optional)
                </label>
                <textarea
                  id="component-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe when to use this component..."
                  rows={2}
                  className="w-full px-3 py-2 bg-canvas-bg border border-theme-border rounded-lg text-text-primary placeholder-gray-500 focus:outline-none focus:border-accent resize-none"
                />
              </div>

              {/* Info about what will happen */}
              <div className="p-3 bg-purple-500/10 border border-purple-500/30 rounded-lg">
                <p className="text-sm text-purple-300">
                  Claude will extract this element into a reusable common and update the current frame to import it.
                </p>
              </div>
            </>
          ) : (
            <>
              {/* Claude output during extraction */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-text-muted">
                  <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
                  <span>Extracting common...</span>
                </div>
                <div
                  ref={outputRef}
                  className="bg-canvas-bg rounded-lg p-3 h-64 overflow-y-auto font-mono text-xs text-text-muted"
                >
                  {claudeOutput.length > 0 ? (
                    claudeOutput.map((line, i) => (
                      <div key={i} className="whitespace-pre-wrap leading-relaxed">
                        {line}
                      </div>
                    ))
                  ) : (
                    <div className="text-text-muted">Waiting for Claude...</div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Error message */}
          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-4 py-3 border-t border-theme-border">
          {!isSaving ? (
            <>
              <button
                onClick={onClose}
                className="px-4 py-2 text-text-muted hover:text-text-primary transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={!name.trim()}
                className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-text-primary rounded-lg transition-colors"
              >
                <Save className="w-4 h-4" />
                Extract Common
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2 text-sm text-text-muted">
              <Loader2 className="w-4 h-4 animate-spin" />
              Please wait while Claude extracts the common...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
