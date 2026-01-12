import { useState } from "react";
import { Loader2, Sparkles, Plus, X } from "lucide-react";
import type { ApplicationType, DesignAesthetic, BrainstormConfig } from "../../types";
import { DESIGN_AESTHETICS } from "../../types";

interface BrainstormConfigPanelProps {
  onStartBrainstorm: (config: BrainstormConfig) => void;
  isLoading: boolean;
}

export default function BrainstormConfigPanel({
  onStartBrainstorm,
  isLoading,
}: BrainstormConfigPanelProps) {
  const [alternativesCount, setAlternativesCount] = useState<1 | 2 | 3>(2);
  const [appType, setAppType] = useState<ApplicationType>("web");
  const [selectedAesthetics, setSelectedAesthetics] = useState<(DesignAesthetic | string)[]>([]);
  const [aboutProject, setAboutProject] = useState("");
  const [customAestheticInput, setCustomAestheticInput] = useState("");
  const [showCustomInput, setShowCustomInput] = useState(false);

  const toggleAesthetic = (aesthetic: DesignAesthetic | string) => {
    if (selectedAesthetics.includes(aesthetic)) {
      setSelectedAesthetics(selectedAesthetics.filter((a) => a !== aesthetic));
    } else if (selectedAesthetics.length < alternativesCount) {
      setSelectedAesthetics([...selectedAesthetics, aesthetic]);
    }
  };

  const addCustomAesthetic = () => {
    const trimmed = customAestheticInput.trim();
    if (trimmed && !selectedAesthetics.includes(trimmed) && selectedAesthetics.length < alternativesCount) {
      setSelectedAesthetics([...selectedAesthetics, trimmed]);
      setCustomAestheticInput("");
      setShowCustomInput(false);
    }
  };

  const handleStart = () => {
    if (selectedAesthetics.length === 0) return;

    onStartBrainstorm({
      alternativesCount,
      appType,
      reservedAesthetics: selectedAesthetics,
      aboutProject: aboutProject.trim() || undefined,
    });
  };

  const canStart = selectedAesthetics.length > 0 && selectedAesthetics.length <= alternativesCount;
  const customAesthetics = selectedAesthetics.filter(
    (a) => !DESIGN_AESTHETICS.some((da) => da.value === a)
  );

  return (
    <div className="max-w-3xl mx-auto p-6">
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-brainstorm/20 mb-4">
          <Sparkles className="w-8 h-8 text-brainstorm" />
        </div>
        <h1 className="text-2xl font-bold text-text-primary mb-2">
          Brainstorm with Claude
        </h1>
        <p className="text-text-secondary">
          Configure your design preferences and let Claude generate design language alternatives for your project.
        </p>
      </div>

      {/* Alternatives Count */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-text-primary mb-3">
          Number of Alternatives
        </label>
        <div className="flex gap-3">
          {([1, 2, 3] as const).map((count) => (
            <button
              key={count}
              onClick={() => {
                setAlternativesCount(count);
                // Trim selected aesthetics if they exceed new count
                if (selectedAesthetics.length > count) {
                  setSelectedAesthetics(selectedAesthetics.slice(0, count));
                }
              }}
              className={`flex-1 py-3 px-4 rounded-lg border-2 transition-all ${
                alternativesCount === count
                  ? "border-brainstorm bg-brainstorm/10 text-text-primary"
                  : "border-theme-border bg-surface hover:bg-surface-hover text-text-secondary"
              }`}
            >
              <span className="text-lg font-semibold">{count}</span>
              <span className="block text-xs mt-1">
                {count === 1 ? "Alternative" : "Alternatives"}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* App Type */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-text-primary mb-3">
          Application Type
        </label>
        <div className="flex gap-3">
          <button
            onClick={() => setAppType("web")}
            className={`flex-1 py-3 px-4 rounded-lg border-2 transition-all ${
              appType === "web"
                ? "border-brainstorm bg-brainstorm/10 text-text-primary"
                : "border-theme-border bg-surface hover:bg-surface-hover text-text-secondary"
            }`}
          >
            <span className="font-semibold">Web App</span>
            <span className="block text-xs mt-1 text-text-muted">
              Responsive web application
            </span>
          </button>
          <button
            onClick={() => setAppType("mobile")}
            className={`flex-1 py-3 px-4 rounded-lg border-2 transition-all ${
              appType === "mobile"
                ? "border-brainstorm bg-brainstorm/10 text-text-primary"
                : "border-theme-border bg-surface hover:bg-surface-hover text-text-secondary"
            }`}
          >
            <span className="font-semibold">Mobile App</span>
            <span className="block text-xs mt-1 text-text-muted">
              Native mobile experience
            </span>
          </button>
        </div>
      </div>

      {/* About Project (Optional) */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-text-primary mb-2">
          About Your Project <span className="text-text-muted font-normal">(Optional)</span>
        </label>
        <p className="text-xs text-text-muted mb-3">
          Describe your project, business goals, or specific requirements to help guide the design.
        </p>
        <textarea
          value={aboutProject}
          onChange={(e) => setAboutProject(e.target.value)}
          placeholder="e.g., A SaaS dashboard for tracking fitness goals. Target audience is health-conscious millennials. Should feel motivating and clean..."
          className="w-full px-4 py-3 bg-surface border border-theme-border rounded-lg text-text-primary placeholder-text-muted focus:outline-none focus:border-brainstorm resize-none"
          rows={3}
        />
      </div>

      {/* Design Aesthetics */}
      <div className="mb-8">
        <label className="block text-sm font-medium text-text-primary mb-2">
          Reserved Aesthetics
        </label>
        <p className="text-xs text-text-muted mb-3">
          Select up to {alternativesCount} aesthetic{alternativesCount > 1 ? "s" : ""} to guide design generation.
          {selectedAesthetics.length > 0 && (
            <span className="text-brainstorm ml-1">
              ({selectedAesthetics.length}/{alternativesCount} selected)
            </span>
          )}
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
          {DESIGN_AESTHETICS.map((aesthetic) => {
            const isSelected = selectedAesthetics.includes(aesthetic.value);
            const isDisabled = !isSelected && selectedAesthetics.length >= alternativesCount;

            return (
              <button
                key={aesthetic.value}
                onClick={() => toggleAesthetic(aesthetic.value)}
                disabled={isDisabled}
                className={`p-3 rounded-lg border-2 text-left transition-all ${
                  isSelected
                    ? "border-brainstorm bg-brainstorm/10"
                    : isDisabled
                    ? "border-theme-border bg-surface opacity-50 cursor-not-allowed"
                    : "border-theme-border bg-surface hover:bg-surface-hover hover:border-brainstorm/50"
                }`}
              >
                <span className={`block font-medium text-sm ${isSelected ? "text-text-primary" : "text-text-secondary"}`}>
                  {aesthetic.label}
                </span>
                <span className="block text-xs text-text-muted mt-0.5 line-clamp-1">
                  {aesthetic.description}
                </span>
              </button>
            );
          })}
        </div>

        {/* Custom aesthetics display */}
        {customAesthetics.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {customAesthetics.map((aesthetic) => (
              <span
                key={aesthetic}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-brainstorm/10 border border-brainstorm rounded-full text-sm text-text-primary"
              >
                {aesthetic}
                <button
                  onClick={() => toggleAesthetic(aesthetic)}
                  className="p-0.5 hover:bg-brainstorm/20 rounded-full transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Add custom aesthetic */}
        <div className="mt-3">
          {showCustomInput ? (
            <div className="flex gap-2">
              <input
                type="text"
                value={customAestheticInput}
                onChange={(e) => setCustomAestheticInput(e.target.value)}
                placeholder="Enter custom aesthetic..."
                className="flex-1 px-3 py-2 bg-surface border border-theme-border rounded-lg text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-brainstorm"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") addCustomAesthetic();
                  if (e.key === "Escape") {
                    setShowCustomInput(false);
                    setCustomAestheticInput("");
                  }
                }}
              />
              <button
                onClick={addCustomAesthetic}
                disabled={!customAestheticInput.trim() || selectedAesthetics.length >= alternativesCount}
                className="px-3 py-2 bg-brainstorm hover:bg-brainstorm-hover text-white rounded-lg text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Add
              </button>
              <button
                onClick={() => {
                  setShowCustomInput(false);
                  setCustomAestheticInput("");
                }}
                className="px-3 py-2 text-text-secondary hover:text-text-primary transition-colors"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowCustomInput(true)}
              disabled={selectedAesthetics.length >= alternativesCount}
              className="flex items-center gap-1 text-sm text-brainstorm hover:text-brainstorm-hover disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" />
              Add Custom Aesthetic
            </button>
          )}
        </div>
      </div>

      {/* Start Button */}
      <button
        onClick={handleStart}
        disabled={!canStart || isLoading}
        className={`w-full py-4 px-6 rounded-lg font-semibold text-white transition-all flex items-center justify-center gap-2 ${
          canStart && !isLoading
            ? "bg-brainstorm hover:bg-brainstorm-hover"
            : "bg-brainstorm/50 cursor-not-allowed"
        }`}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Generating Design Languages...
          </>
        ) : (
          <>
            <Sparkles className="w-5 h-5" />
            Generate Design Languages
          </>
        )}
      </button>

      {!canStart && !isLoading && (
        <p className="text-center text-sm text-text-muted mt-3">
          Please select at least one aesthetic to continue
        </p>
      )}
    </div>
  );
}
