import { useState, useEffect, useRef } from "react";
import { ChevronDown, Palette, Check } from "lucide-react";
import { useStyleControlStore } from "../stores/styleControlStore";

interface StyleSelectorProps {
  projectSlug: string;
}

export default function StyleSelector({ projectSlug }: StyleSelectorProps) {
  const { data, loadStyleControls, selectStyle, saveStyleControls, isLoading } = useStyleControlStore();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (projectSlug) {
      loadStyleControls(projectSlug);
    }
  }, [projectSlug]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedStyle = data?.styles.find((s) => s.id === data.selectedStyleId);

  const handleSelect = async (styleId: string | null) => {
    selectStyle(styleId);
    await saveStyleControls(projectSlug);
    setIsOpen(false);
  };

  // Don't render if no styles available
  if (!data || data.styles.length === 0) {
    return null;
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 text-xs text-text-muted hover:text-text-primary transition-colors w-full"
        disabled={isLoading}
      >
        <Palette className={`w-3.5 h-3.5 ${selectedStyle ? "text-emerald-400" : ""}`} />
        <span className={selectedStyle ? "text-text-secondary" : ""}>
          Style: {selectedStyle ? selectedStyle.name : "None"}
        </span>
        <ChevronDown className={`w-3 h-3 ml-auto transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-surface border border-theme-border rounded-md shadow-lg z-10 py-1 max-h-48 overflow-auto">
          {/* None option */}
          <button
            onClick={() => handleSelect(null)}
            className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs text-left hover:bg-surface-hover transition-colors ${
              !data.selectedStyleId ? "text-text-primary" : "text-text-muted"
            }`}
          >
            {!data.selectedStyleId && <Check className="w-3 h-3 text-emerald-400" />}
            <span className={!data.selectedStyleId ? "ml-0" : "ml-5"}>None</span>
          </button>

          {/* Style options */}
          {data.styles.map((style) => (
            <button
              key={style.id}
              onClick={() => handleSelect(style.id)}
              className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs text-left hover:bg-surface-hover transition-colors ${
                data.selectedStyleId === style.id ? "text-text-primary" : "text-text-muted"
              }`}
            >
              {data.selectedStyleId === style.id && <Check className="w-3 h-3 text-emerald-400" />}
              <span className={data.selectedStyleId === style.id ? "ml-0" : "ml-5"}>
                {style.name}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
