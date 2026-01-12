import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Plus,
  FolderOpen,
  Trash2,
  Clock,
  Loader2,
  Pencil,
  Settings,
  AlertTriangle,
  X,
} from "lucide-react";
import { useProjectStore } from "../stores/projectStore";
import { useSettingsStore } from "../stores/settingsStore";
import { useCanvasStore } from "../stores/canvasStore";
import SystemSettingsModal from "../components/SystemSettingsModal";
import type { Project } from "../types";

function CreateProjectModal({
  isOpen,
  onClose,
  onCreate,
}: {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (name: string, description: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      onCreate(name.trim(), description.trim());
      setName("");
      setDescription("");
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-surface rounded-lg p-6 w-full max-w-md shadow-xl">
        <h2 className="text-xl font-semibold text-text-primary mb-4">
          Create New Project
        </h2>
        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <label className="block text-sm text-text-secondary mb-1">
              Project Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary focus:outline-none focus:border-accent"
              placeholder="My Awesome App"
              autoFocus
            />
          </div>
          <div className="mb-6">
            <label className="block text-sm text-text-secondary mb-1">
              Description (optional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary focus:outline-none focus:border-accent resize-none"
              rows={3}
              placeholder="Describe your project idea and goals..."
            />
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-text-secondary hover:text-text-primary transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-4 py-2 bg-accent hover:bg-accent-hover text-text-primary rounded disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Create Project
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DeleteConfirmModal({
  project,
  onClose,
  onConfirm,
}: {
  project: Project | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  if (!project) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-surface rounded-lg p-6 w-full max-w-md shadow-xl">
        <h2 className="text-xl font-semibold text-text-primary mb-2">Delete Project</h2>
        <p className="text-text-secondary mb-6">
          Are you sure you want to delete "{project.name}"? This action cannot be
          undone.
        </p>
        <div className="flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-text-secondary hover:text-text-primary transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-text-primary rounded transition-colors"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

function ProjectCard({
  project,
  onClick,
  onDelete,
  onRename,
}: {
  project: Project;
  onClick: () => void;
  onDelete: () => void;
  onRename: (newName: string) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editedName, setEditedName] = useState(project.name);
  const inputRef = useRef<HTMLInputElement>(null);
  const updatedDate = new Date(project.updatedAt).toLocaleDateString();

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  useEffect(() => {
    setEditedName(project.name);
  }, [project.name]);

  const handleSave = () => {
    const trimmedName = editedName.trim();
    if (trimmedName && trimmedName !== project.name) {
      onRename(trimmedName);
    } else {
      setEditedName(project.name);
    }
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSave();
    } else if (e.key === "Escape") {
      setEditedName(project.name);
      setIsEditing(false);
    }
  };

  return (
    <div
      className="bg-surface hover:bg-surface-hover rounded-lg p-4 cursor-pointer transition-colors group"
      onClick={onClick}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="w-12 h-12 rounded-lg bg-accent flex items-center justify-center">
          <FolderOpen className="w-6 h-6 text-white" />
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setIsEditing(true);
            }}
            className="p-2 text-text-muted hover:text-blue-400 opacity-0 group-hover:opacity-100 transition-all"
            title="Rename project"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="p-2 text-text-muted hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
            title="Delete project"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
      {isEditing ? (
        <input
          ref={inputRef}
          type="text"
          value={editedName}
          onChange={(e) => setEditedName(e.target.value)}
          onBlur={handleSave}
          onKeyDown={handleKeyDown}
          onClick={(e) => e.stopPropagation()}
          className="text-text-primary font-medium mb-1 bg-canvas-bg border border-accent rounded px-2 py-0.5 outline-none w-full"
        />
      ) : (
        <h3 className="text-text-primary font-medium mb-1 truncate">{project.name}</h3>
      )}
      {project.description && (
        <p className="text-text-muted text-sm mb-2 line-clamp-2">
          {project.description}
        </p>
      )}
      <div className="flex items-center text-text-muted text-xs">
        <Clock className="w-3 h-3 mr-1" />
        {updatedDate}
      </div>
    </div>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const {
    projects,
    projectLoadErrors,
    isLoading,
    loadProjects,
    createProject,
    deleteProject,
    updateProject,
    dismissLoadErrors
  } = useProjectStore();
  const { settings, isLoaded: settingsLoaded } = useSettingsStore();
  const setScale = useCanvasStore((state) => state.setScale);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const navigateToProject = (slug: string) => {
    // Apply default zoom before navigating
    if (settingsLoaded) {
      setScale(settings.defaultZoom);
    }
    navigate(`/project/${slug}`);
  };

  const handleCreateProject = async (name: string, description: string) => {
    try {
      const project = await createProject(name, description);
      navigateToProject(project.slug);
    } catch {
      // Error handled in store
    }
  };

  const handleDeleteProject = async () => {
    if (projectToDelete) {
      await deleteProject(projectToDelete.slug);
      setProjectToDelete(null);
    }
  };

  const handleRenameProject = async (slug: string, newName: string) => {
    try {
      await updateProject(slug, { name: newName });
    } catch (error) {
      console.error("Failed to rename project:", error);
    }
  };

  return (
    <div className="h-full flex flex-col">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-theme-border bg-surface">
        <span className="text-sm text-text-secondary">Projects</span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowSettingsModal(true)}
            className="p-2 text-text-muted hover:text-text-primary transition-colors"
            title="System Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-1.5 px-3 py-1 bg-accent hover:bg-accent-hover text-text-primary text-sm rounded transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            New Project
          </button>
        </div>
      </div>

      {/* Warning banner for failed project loads */}
      {projectLoadErrors.length > 0 && (
        <div className="mx-4 mt-4 p-4 bg-yellow-900/30 border border-yellow-600/50 rounded-lg">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-yellow-500 flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <h4 className="text-yellow-500 font-medium mb-1">
                {projectLoadErrors.length} project{projectLoadErrors.length > 1 ? 's' : ''} failed to load
              </h4>
              <p className="text-yellow-200/80 text-sm mb-2">
                Some projects could not be loaded. Their data files may be corrupted.
              </p>
              <ul className="text-yellow-200/60 text-xs space-y-1">
                {projectLoadErrors.map((error, index) => (
                  <li key={index}>
                    <span className="font-mono">{error.projectDir}</span>: {error.error}
                  </li>
                ))}
              </ul>
            </div>
            <button
              onClick={dismissLoadErrors}
              className="p-1 text-yellow-500 hover:text-yellow-400 transition-colors"
              title="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Content */}
      <main className="flex-1 overflow-auto p-6">
        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 text-text-muted animate-spin" />
          </div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center">
            <FolderOpen className="w-16 h-16 text-text-muted mb-4" />
            <h2 className="text-xl font-medium text-text-primary mb-2">
              No projects yet
            </h2>
            <p className="text-text-muted mb-4">
              Create your first project to start designing with AI
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-accent hover:bg-accent-hover text-text-primary rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
              Create Project
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {projects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onClick={() => navigateToProject(project.slug)}
                onDelete={() => setProjectToDelete(project)}
                onRename={(newName) => handleRenameProject(project.slug, newName)}
              />
            ))}
          </div>
        )}
      </main>

      {/* Modals */}
      <CreateProjectModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreate={handleCreateProject}
      />
      <DeleteConfirmModal
        project={projectToDelete}
        onClose={() => setProjectToDelete(null)}
        onConfirm={handleDeleteProject}
      />
      <SystemSettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
      />
    </div>
  );
}
