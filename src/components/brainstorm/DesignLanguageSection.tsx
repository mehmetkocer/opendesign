import { ChevronDown, ChevronUp, Palette } from "lucide-react";
import type { DesignLanguage } from "../../types";
import DesignLanguageCard from "./DesignLanguageCard";

interface DesignLanguageSectionProps {
  designLanguages: DesignLanguage[];
  selectedId: string | null;
  isExpanded: boolean;
  onToggle: () => void;
  onSelect: (id: string) => void;
}

export default function DesignLanguageSection({
  designLanguages,
  selectedId,
  isExpanded,
  onToggle,
  onSelect,
}: DesignLanguageSectionProps) {
  const selectedLanguage = designLanguages.find((dl) => dl.id === selectedId);

  return (
    <div className="mb-6">
      {/* Header */}
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between p-4 bg-surface rounded-lg border border-theme-border hover:bg-surface-hover transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-brainstorm/20 flex items-center justify-center">
            <Palette className="w-4 h-4 text-brainstorm" />
          </div>
          <div className="text-left">
            <h2 className="font-semibold text-text-primary">Design Languages</h2>
            <p className="text-xs text-text-muted">
              {selectedLanguage
                ? `Selected: ${selectedLanguage.name}`
                : `${designLanguages.length} alternative${designLanguages.length !== 1 ? "s" : ""} generated`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {selectedLanguage && !isExpanded && (
            <div className="flex gap-0.5 mr-2">
              {[
                selectedLanguage.colorPalette.primary,
                selectedLanguage.colorPalette.secondary,
                selectedLanguage.colorPalette.accent,
              ].map((color, index) => (
                <div
                  key={index}
                  className="w-4 h-4 rounded border border-theme-border"
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          )}
          {isExpanded ? (
            <ChevronUp className="w-5 h-5 text-text-muted" />
          ) : (
            <ChevronDown className="w-5 h-5 text-text-muted" />
          )}
        </div>
      </button>

      {/* Content */}
      {isExpanded && (
        <div className="mt-4 flex gap-4 overflow-x-auto pb-2">
          {designLanguages.map((dl) => (
            <DesignLanguageCard
              key={dl.id}
              designLanguage={dl}
              isSelected={dl.id === selectedId}
              onSelect={() => onSelect(dl.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
