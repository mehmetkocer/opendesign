import {
  Loader2,
  Sparkles,
  Home,
  LogIn,
  LayoutDashboard,
  FileText,
  List,
  FileSearch,
  Settings,
  AlertTriangle,
  File,
  Check,
  Pencil,
  Trash2,
} from "lucide-react";
import type { PagePrompt, PageType } from "../../types";

const PAGE_TYPE_ICONS: Record<PageType, React.ReactNode> = {
  landing: <Home className="w-4 h-4" />,
  auth: <LogIn className="w-4 h-4" />,
  dashboard: <LayoutDashboard className="w-4 h-4" />,
  form: <FileText className="w-4 h-4" />,
  list: <List className="w-4 h-4" />,
  detail: <FileSearch className="w-4 h-4" />,
  settings: <Settings className="w-4 h-4" />,
  error: <AlertTriangle className="w-4 h-4" />,
  other: <File className="w-4 h-4" />,
};

interface PagePromptCardProps {
  pagePrompt: PagePrompt;
  isGenerating: boolean;
  onClick: () => void;
  onGenerate: () => void;
  onDelete: () => void;
}

export default function PagePromptCard({
  pagePrompt,
  isGenerating,
  onClick,
  onGenerate,
  onDelete,
}: PagePromptCardProps) {
  const { name, description, pageType, isGenerated, isEdited } = pagePrompt;

  return (
    <div
      className={`relative p-4 rounded-lg border-2 transition-all cursor-pointer ${
        isGenerated
          ? "border-theme-border bg-surface hover:border-brainstorm/50"
          : "border-dashed border-theme-border bg-surface/50 hover:border-brainstorm/50"
      }`}
      onClick={onClick}
    >
      {/* Status indicator and delete button */}
      <div className="absolute top-2 right-2 flex items-center gap-1">
        {isGenerated && (
          <>
            {isEdited ? (
              <span className="flex items-center gap-1 px-1.5 py-0.5 bg-yellow-500/20 rounded text-xs text-yellow-500">
                <Pencil className="w-3 h-3" />
                Edited
              </span>
            ) : (
              <span className="flex items-center gap-1 px-1.5 py-0.5 bg-green-500/20 rounded text-xs text-green-500">
                <Check className="w-3 h-3" />
                Ready
              </span>
            )}
          </>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="p-1 text-text-muted hover:text-red-400 hover:bg-red-500/10 rounded transition-colors"
          title="Delete page"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Icon and name */}
      <div className="flex items-start gap-3 mb-2">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
          isGenerated ? "bg-brainstorm/20 text-brainstorm" : "bg-surface-hover text-text-muted"
        }`}>
          {PAGE_TYPE_ICONS[pageType] || PAGE_TYPE_ICONS.other}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-text-primary truncate pr-16">{name}</h3>
          <p className="text-xs text-text-muted capitalize">{pageType}</p>
        </div>
      </div>

      {/* Description */}
      {description && (
        <p className="text-sm text-text-secondary line-clamp-2 mb-3">
          {description}
        </p>
      )}

      {/* Generate button (if not generated) */}
      {!isGenerated && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onGenerate();
          }}
          disabled={isGenerating}
          className={`w-full py-2 px-3 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-2 ${
            isGenerating
              ? "bg-brainstorm/50 text-white cursor-not-allowed"
              : "bg-brainstorm hover:bg-brainstorm-hover text-white"
          }`}
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Generating...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Generate Prompt
            </>
          )}
        </button>
      )}
    </div>
  );
}
