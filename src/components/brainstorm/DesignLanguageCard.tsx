import { Check } from "lucide-react";
import type { DesignLanguage } from "../../types";

interface DesignLanguageCardProps {
  designLanguage: DesignLanguage;
  isSelected: boolean;
  onSelect: () => void;
}

export default function DesignLanguageCard({
  designLanguage,
  isSelected,
  onSelect,
}: DesignLanguageCardProps) {
  const { colorPalette, typography, spacing, borderRadius, shadows } = designLanguage;

  return (
    <div
      className={`relative flex-1 min-w-[280px] max-w-[400px] p-4 rounded-lg border-2 transition-all ${
        isSelected
          ? "border-brainstorm bg-brainstorm/5"
          : "border-theme-border bg-surface hover:border-brainstorm/50"
      }`}
    >
      {/* Selected indicator */}
      {isSelected && (
        <div className="absolute top-3 right-3 w-6 h-6 rounded-full bg-brainstorm flex items-center justify-center">
          <Check className="w-4 h-4 text-white" />
        </div>
      )}

      {/* Header */}
      <div className="mb-3">
        <h3 className="font-semibold text-text-primary">{designLanguage.name}</h3>
        <p className="text-xs text-text-muted capitalize">{designLanguage.aesthetic}</p>
      </div>

      {/* Description */}
      <p className="text-sm text-text-secondary mb-4 line-clamp-2">
        {designLanguage.description}
      </p>

      {/* Color palette */}
      <div className="mb-4">
        <p className="text-xs text-text-muted mb-2">Color Palette</p>
        <div className="flex gap-1">
          {[
            colorPalette.primary,
            colorPalette.secondary,
            colorPalette.accent,
            colorPalette.background,
            colorPalette.surface,
            colorPalette.text,
            colorPalette.textMuted,
          ].map((color, index) => (
            <div
              key={index}
              className="w-6 h-6 rounded border border-theme-border"
              style={{ backgroundColor: color }}
              title={color}
            />
          ))}
        </div>
      </div>

      {/* Typography */}
      <div className="grid grid-cols-2 gap-2 text-xs mb-4">
        <div>
          <span className="text-text-muted">Heading:</span>
          <span className="text-text-secondary ml-1">{typography.headingFont}</span>
        </div>
        <div>
          <span className="text-text-muted">Body:</span>
          <span className="text-text-secondary ml-1">{typography.bodyFont}</span>
        </div>
      </div>

      {/* Properties */}
      <div className="flex flex-wrap gap-1.5 mb-4">
        <span className="px-2 py-0.5 bg-surface-hover rounded text-xs text-text-secondary capitalize">
          {spacing} spacing
        </span>
        <span className="px-2 py-0.5 bg-surface-hover rounded text-xs text-text-secondary capitalize">
          {borderRadius} radius
        </span>
        <span className="px-2 py-0.5 bg-surface-hover rounded text-xs text-text-secondary capitalize">
          {shadows} shadows
        </span>
      </div>

      {/* Select button */}
      <button
        onClick={onSelect}
        className={`w-full py-2 px-4 rounded-lg text-sm font-medium transition-all ${
          isSelected
            ? "bg-brainstorm text-white"
            : "bg-surface-hover hover:bg-brainstorm/20 text-text-secondary hover:text-text-primary"
        }`}
      >
        {isSelected ? "Selected" : "Select"}
      </button>
    </div>
  );
}
