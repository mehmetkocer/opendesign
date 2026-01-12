export type ViewMode = "mobile" | "tablet" | "desktop";
export type ApplicationType = 'web' | 'mobile';
export type Theme = 'classical' | 'light' | 'dark' | 'darker';

export interface DesignPreferences {
  colorScheme: string | null;
  primaryColor: string | null;
  fontFamily: string | null;
  notes: string;
  defaultView: ViewMode;
  applicationType: ApplicationType;
  // Toggles for including optional sections in system prompt
  includeGeneralPrompt: boolean;
  includeDesignPrompt: boolean;
  includeGlobalCss: boolean;
}

export interface Project {
  id: string;
  name: string;
  slug: string;
  description: string;
  designPreferences: DesignPreferences;
  createdAt: string;
  updatedAt: string;
}

export interface Position {
  x: number;
  y: number;
}

export type DeviceType = "mobile" | "tablet" | "laptop" | "desktop" | "custom";

export interface Frame {
  id: string;
  name: string;
  deviceType: DeviceType;
  width: number;
  height: number;
  defaultWidth: number;
  defaultHeight: number;
  position: Position;
  createdAt: string;
  updatedAt: string;
}

export interface DevicePreset {
  type: DeviceType;
  name: string;
  width: number;
  height: number;
  icon: string;
}

export const DEVICE_PRESETS: DevicePreset[] = [
  { type: "mobile", name: "Mobile", width: 375, height: 812, icon: "smartphone" },
  { type: "tablet", name: "Tablet", width: 768, height: 1024, icon: "tablet" },
  { type: "laptop", name: "Laptop", width: 1280, height: 800, icon: "laptop" },
  { type: "desktop", name: "Desktop", width: 1920, height: 1080, icon: "monitor" },
];

export interface ClaudeResponse {
  success: boolean;
  output: string;
  sessionId?: string;
}

export interface CanvasState {
  scale: number;
  position: Position;
}

export const VIEW_MODE_DIMENSIONS: Record<ViewMode, { width: number; height: number }> = {
  mobile: { width: 375, height: 812 },
  tablet: { width: 768, height: 1024 },
  desktop: { width: 1920, height: 1080 },
};

export interface PromptHistoryEntry {
  id: string;
  prompt: string;
  output: string[];
  timestamp: number;
  success: boolean;
  savedHtml?: string;
  savedCss?: string;
}

export interface AppSettings {
  defaultZoom: number;
  claudeCliPath: string;
  theme: Theme;
}

export interface ComponentPreview {
  width: number;
  height: number;
}

export interface Component {
  id: string;
  name: string;
  slug: string;
  description: string;
  sourceFrameId: string | null;
  sourceSelector: string | null;
  templateHtml: string | null;
  styleCss: string | null;
  tags: string[];
  preview: ComponentPreview;
  createdAt: string;
  updatedAt: string;
}

export interface PickedElement {
  html: string;
  selector: string;
  styles: string;
  boundingRect: {
    width: number;
    height: number;
  };
}

export interface PromptSegment {
  segmentType: 'general' | 'design' | 'css' | 'system';
  label: string;
  content: string;
  included: boolean;
}

export interface StructuredPrompt {
  segments: PromptSegment[];
  fullPrompt: string;
}

// ==========================================
// Brainstorm Types
// ==========================================

export type DesignAesthetic =
  | 'minimalist'
  | 'bold'
  | 'playful'
  | 'corporate'
  | 'elegant'
  | 'brutalist'
  | 'organic'
  | 'futuristic'
  | 'retro'
  | 'glassmorphism'
  | 'neomorphism'
  | 'flat'
  | 'material'
  | 'skeuomorphic';

export const DESIGN_AESTHETICS: { value: DesignAesthetic; label: string; description: string }[] = [
  { value: 'minimalist', label: 'Minimalist', description: 'Clean, simple, lots of whitespace' },
  { value: 'bold', label: 'Bold', description: 'Strong colors, large typography' },
  { value: 'playful', label: 'Playful', description: 'Fun colors, rounded shapes, animations' },
  { value: 'corporate', label: 'Corporate', description: 'Professional, structured, trustworthy' },
  { value: 'elegant', label: 'Elegant', description: 'Sophisticated, refined, premium feel' },
  { value: 'brutalist', label: 'Brutalist', description: 'Raw, unpolished, high contrast' },
  { value: 'organic', label: 'Organic', description: 'Natural shapes, earthy tones, fluid' },
  { value: 'futuristic', label: 'Futuristic', description: 'High-tech, gradients, modern' },
  { value: 'retro', label: 'Retro', description: 'Vintage, nostalgic, classic patterns' },
  { value: 'glassmorphism', label: 'Glassmorphism', description: 'Frosted glass, blur effects' },
  { value: 'neomorphism', label: 'Neomorphism', description: 'Soft shadows, extruded elements' },
  { value: 'flat', label: 'Flat', description: 'No shadows, solid colors, 2D' },
  { value: 'material', label: 'Material', description: 'Google Material Design principles' },
  { value: 'skeuomorphic', label: 'Skeuomorphic', description: 'Realistic textures, 3D effects' },
];

export interface BrainstormConfig {
  alternativesCount: 1 | 2 | 3;
  appType: ApplicationType;
  reservedAesthetics: (DesignAesthetic | string)[];
  aboutProject?: string;
}

export interface ColorPalette {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  textMuted: string;
}

export interface Typography {
  headingFont: string;
  bodyFont: string;
  scale: 'compact' | 'default' | 'spacious';
}

export interface DesignLanguage {
  id: string;
  name: string;
  description: string;
  aesthetic: DesignAesthetic;
  colorPalette: ColorPalette;
  typography: Typography;
  spacing: 'tight' | 'default' | 'relaxed';
  borderRadius: 'none' | 'small' | 'medium' | 'large' | 'full';
  shadows: 'none' | 'subtle' | 'medium' | 'dramatic';
  designNotes: string;
  createdAt: string;
}

export type PageType = 'landing' | 'auth' | 'dashboard' | 'form' | 'list' | 'detail' | 'settings' | 'error' | 'other';

export interface PagePrompt {
  id: string;
  name: string;
  slug: string;
  description: string;
  promptText: string;
  pageType: PageType;
  designLanguageId: string | null;
  isGenerated: boolean;
  isEdited: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BrainstormData {
  config: BrainstormConfig | null;
  designLanguages: DesignLanguage[];
  selectedDesignLanguageId: string | null;
  pagePrompts: PagePrompt[];
  suggestedPages: string[];
  lastGeneratedAt: string | null;
}
