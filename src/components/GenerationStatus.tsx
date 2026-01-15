import { X, Loader2, CheckCircle, XCircle, Clock, StopCircle } from "lucide-react";
import { useGenerationStore } from "../stores/generationStore";
import type { GenerationTask } from "../types";

interface GenerationStatusProps {
  isOpen: boolean;
  onClose: () => void;
  projectSlug: string;
}

function TaskStatusIcon({ status }: { status: GenerationTask["status"] }) {
  switch (status) {
    case "pending":
      return <Clock className="w-4 h-4 text-yellow-400" />;
    case "running":
      return <Loader2 className="w-4 h-4 text-accent animate-spin" />;
    case "completed":
      return <CheckCircle className="w-4 h-4 text-green-400" />;
    case "failed":
      return <XCircle className="w-4 h-4 text-red-400" />;
    case "cancelled":
      return <StopCircle className="w-4 h-4 text-gray-400" />;
    default:
      return null;
  }
}

function TaskStatusBadge({ status }: { status: GenerationTask["status"] }) {
  const colors = {
    pending: "bg-yellow-600/20 text-yellow-400",
    running: "bg-accent/20 text-accent",
    completed: "bg-green-600/20 text-green-400",
    failed: "bg-red-600/20 text-red-400",
    cancelled: "bg-gray-600/20 text-gray-400",
  };

  return (
    <span className={`text-[10px] px-1.5 py-0.5 rounded capitalize ${colors[status]}`}>
      {status}
    </span>
  );
}

export default function GenerationStatus({
  isOpen,
  onClose,
  projectSlug,
}: GenerationStatusProps) {
  const { tasks, cancelGeneration, getStreamingOutput, clearCompletedTasks } =
    useGenerationStore();

  if (!isOpen) return null;

  // Filter tasks for the current project and sort by creation time (newest first)
  const projectTasks = Array.from(tasks.values())
    .filter((t) => t.projectSlug === projectSlug)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

  const activeTasks = projectTasks.filter(
    (t) => t.status === "pending" || t.status === "running"
  );
  const completedTasks = projectTasks.filter(
    (t) =>
      t.status === "completed" ||
      t.status === "failed" ||
      t.status === "cancelled"
  );

  const handleCancel = async (taskId: string) => {
    try {
      await cancelGeneration(taskId);
    } catch (error) {
      console.error("Failed to cancel generation:", error);
    }
  };

  return (
    <div className="fixed right-4 top-12 w-80 bg-surface border border-theme-border rounded-lg shadow-xl z-50 max-h-[80vh] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-theme-border">
        <h3 className="text-sm font-medium text-text-primary">
          Generation Tasks
        </h3>
        <button
          onClick={onClose}
          className="p-1 text-text-muted hover:text-text-primary transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {projectTasks.length === 0 ? (
          <div className="p-4 text-center text-text-muted text-sm">
            No generation tasks
          </div>
        ) : (
          <>
            {/* Active tasks */}
            {activeTasks.length > 0 && (
              <div className="p-2">
                <div className="text-xs text-text-muted mb-2 px-1">
                  Active ({activeTasks.length})
                </div>
                <div className="space-y-2">
                  {activeTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      streamingOutput={getStreamingOutput(task.id)}
                      onCancel={() => handleCancel(task.id)}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Completed tasks */}
            {completedTasks.length > 0 && (
              <div className="p-2 border-t border-theme-border">
                <div className="flex items-center justify-between text-xs text-text-muted mb-2 px-1">
                  <span>Recent ({completedTasks.length})</span>
                  <button
                    onClick={clearCompletedTasks}
                    className="text-text-muted hover:text-text-primary transition-colors"
                  >
                    Clear
                  </button>
                </div>
                <div className="space-y-2">
                  {completedTasks.slice(0, 5).map((task) => (
                    <TaskCard key={task.id} task={task} />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function TaskCard({
  task,
  streamingOutput,
  onCancel,
}: {
  task: GenerationTask;
  streamingOutput?: string;
  onCancel?: () => void;
}) {
  const isActive = task.status === "pending" || task.status === "running";

  return (
    <div className="p-2 bg-canvas-bg rounded border border-theme-border">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <TaskStatusIcon status={task.status} />
          <div className="min-w-0">
            <div className="text-xs text-text-primary truncate">
              Frame: {task.frameId.slice(0, 8)}...
            </div>
            <div className="text-[10px] text-text-muted truncate">
              {task.prompt.slice(0, 40)}...
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <TaskStatusBadge status={task.status} />
          {isActive && onCancel && (
            <button
              onClick={onCancel}
              className="p-1 text-text-muted hover:text-red-400 transition-colors"
              title="Cancel generation"
            >
              <StopCircle className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Streaming output preview for running tasks */}
      {task.status === "running" && streamingOutput && (
        <div className="mt-2 p-1.5 bg-surface rounded text-[10px] text-text-muted font-mono max-h-16 overflow-hidden">
          {streamingOutput.slice(-200)}
        </div>
      )}

      {/* Error message for failed tasks */}
      {task.status === "failed" && task.error && (
        <div className="mt-2 p-1.5 bg-red-900/20 rounded text-[10px] text-red-400">
          {task.error}
        </div>
      )}

      {/* Timestamp */}
      <div className="mt-1 text-[10px] text-text-muted">
        {task.completedAt
          ? `Completed ${formatRelativeTime(new Date(task.completedAt))}`
          : task.startedAt
          ? `Started ${formatRelativeTime(new Date(task.startedAt))}`
          : `Queued ${formatRelativeTime(new Date(task.createdAt))}`}
      </div>
    </div>
  );
}

function formatRelativeTime(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);

  if (diffSec < 60) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
  return date.toLocaleDateString();
}
