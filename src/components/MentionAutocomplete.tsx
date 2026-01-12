import { useState, useEffect, useRef, useCallback } from "react";
import { Package } from "lucide-react";
import type { Component } from "../types";

interface MentionAutocompleteProps {
  isOpen: boolean;
  components: Component[];
  filter: string;
  position: { top: number; left: number };
  onSelect: (component: Component) => void;
  onClose: () => void;
}

export default function MentionAutocomplete({
  isOpen,
  components,
  filter,
  position,
  onSelect,
  onClose,
}: MentionAutocompleteProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const filteredComponents = components.filter((c) =>
    c.name.toLowerCase().includes(filter.toLowerCase())
  );

  // Reset selection when filter changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [filter]);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!isOpen) return;

      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          setSelectedIndex((prev) =>
            prev < filteredComponents.length - 1 ? prev + 1 : prev
          );
          break;
        case "ArrowUp":
          e.preventDefault();
          setSelectedIndex((prev) => (prev > 0 ? prev - 1 : prev));
          break;
        case "Enter":
        case "Tab":
          e.preventDefault();
          if (filteredComponents[selectedIndex]) {
            onSelect(filteredComponents[selectedIndex]);
          }
          break;
        case "Escape":
          e.preventDefault();
          onClose();
          break;
      }
    },
    [isOpen, filteredComponents, selectedIndex, onSelect, onClose]
  );

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  // Scroll selected item into view
  useEffect(() => {
    if (listRef.current) {
      const selectedElement = listRef.current.children[selectedIndex] as HTMLElement;
      if (selectedElement) {
        selectedElement.scrollIntoView({ block: "nearest" });
      }
    }
  }, [selectedIndex]);

  if (!isOpen || filteredComponents.length === 0) return null;

  return (
    <div
      className="fixed bg-surface border border-theme-border rounded-lg shadow-xl overflow-hidden z-50"
      style={{
        top: position.top,
        left: position.left,
        minWidth: 200,
        maxWidth: 300,
        maxHeight: 200,
      }}
    >
      <div ref={listRef} className="overflow-y-auto max-h-[200px]">
        {filteredComponents.map((component, index) => (
          <button
            key={component.id}
            onClick={() => onSelect(component)}
            className={`w-full px-3 py-2 text-left flex items-start gap-2 transition-colors ${
              index === selectedIndex
                ? "bg-purple-600/30 text-text-primary"
                : "text-text-secondary hover:bg-surface-hover/50"
            }`}
          >
            <Package className="w-4 h-4 mt-0.5 text-purple-400 flex-shrink-0" />
            <div className="overflow-hidden">
              <div className="font-medium truncate">{component.name}</div>
              {component.description && (
                <div className="text-xs text-text-muted truncate">
                  {component.description}
                </div>
              )}
            </div>
          </button>
        ))}
      </div>
      <div className="px-3 py-1.5 border-t border-theme-border bg-surface/50">
        <span className="text-xs text-text-muted">
          ↑↓ Navigate · Enter Select · Esc Cancel
        </span>
      </div>
    </div>
  );
}

/**
 * Hook to manage mention autocomplete state
 */
export function useMentionAutocomplete(
  textareaRef: React.RefObject<HTMLTextAreaElement>,
  components: Component[]
) {
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const [mentionStart, setMentionStart] = useState(-1);

  const checkForMention = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const cursorPos = textarea.selectionStart;
    const text = textarea.value;

    // Look backwards for @ symbol
    let atIndex = -1;
    for (let i = cursorPos - 1; i >= 0; i--) {
      const char = text[i];
      if (char === "@") {
        atIndex = i;
        break;
      }
      if (char === " " || char === "\n") {
        break;
      }
    }

    if (atIndex >= 0) {
      const query = text.slice(atIndex + 1, cursorPos);
      setFilter(query);
      setMentionStart(atIndex);
      setIsOpen(true);

      // Calculate position relative to textarea
      const textareaRect = textarea.getBoundingClientRect();
      // Position dropdown above cursor
      const top = textareaRect.top - 10 - Math.min(200, components.length * 44);
      const left = textareaRect.left + 10;

      setPosition({ top: Math.max(10, top), left });
    } else {
      setIsOpen(false);
      setMentionStart(-1);
    }
  }, [textareaRef, components.length]);

  const insertMention = useCallback(
    (component: Component) => {
      const textarea = textareaRef.current;
      if (!textarea || mentionStart < 0) return;

      const text = textarea.value;
      const before = text.slice(0, mentionStart);
      const after = text.slice(textarea.selectionStart);

      const newText = `${before}@${component.name}${after}`;
      textarea.value = newText;

      // Set cursor position after mention
      const newCursorPos = mentionStart + component.name.length + 1;
      textarea.setSelectionRange(newCursorPos, newCursorPos);
      textarea.focus();

      setIsOpen(false);
      setMentionStart(-1);

      // Trigger input event for React state update
      const event = new Event("input", { bubbles: true });
      textarea.dispatchEvent(event);
    },
    [textareaRef, mentionStart]
  );

  const closeMention = useCallback(() => {
    setIsOpen(false);
    setMentionStart(-1);
  }, []);

  return {
    isOpen,
    filter,
    position,
    checkForMention,
    insertMention,
    closeMention,
  };
}

/**
 * Expands @ComponentName mentions in text to full component details with import instructions
 */
export function expandMentions(text: string, components: Component[]): string {
  let result = text;

  for (const component of components) {
    const mentionPattern = new RegExp(`@${escapeRegExp(component.name)}\\b`, "g");
    const expansion = `

[REUSABLE COMPONENT: ${component.name}]
Slug: ${component.slug}
${component.description ? `Description: ${component.description}` : ""}

This component already exists in the project's component library. To use it:

1. In the frame's <head>, add (if not already present):
   <!-- @component:${component.slug} -->

2. In the frame's <body>, where you want the component to appear, add:
   <!-- @import:${component.slug} -->

The component will be automatically rendered with its HTML and CSS when the frame loads.

COMPONENT SOURCE (for reference only - DO NOT copy this directly, use the import syntax above):
HTML:
\`\`\`html
${component.templateHtml || ""}
\`\`\`

CSS:
\`\`\`css
${component.styleCss || ""}
\`\`\`
[END COMPONENT: ${component.name}]
`;
    result = result.replace(mentionPattern, expansion);
  }

  return result;
}

function escapeRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
