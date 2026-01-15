import { useState } from "react";
import { Smartphone, Tablet, Laptop, Monitor } from "lucide-react";
import type { DeviceType, Frame } from "../types";
import { DEVICE_PRESETS } from "../types";

const deviceIcons = {
  mobile: Smartphone,
  tablet: Tablet,
  laptop: Laptop,
  desktop: Monitor,
};

interface AddFrameModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (name: string, deviceType: DeviceType, x: number, y: number) => void;
  existingFrames: Frame[];
  initialPosition?: { x: number; y: number };
}

export default function AddFrameModal({
  isOpen,
  onClose,
  onCreate,
  existingFrames,
  initialPosition,
}: AddFrameModalProps) {
  const [name, setName] = useState("");
  const [selectedDevice, setSelectedDevice] = useState<DeviceType>("mobile");

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const frameName = name.trim() || `Frame ${existingFrames.length + 1}`;

    let x: number;
    let y: number;

    if (initialPosition) {
      // Use position from context menu click
      x = initialPosition.x;
      y = initialPosition.y;
    } else {
      // Calculate position - place new frames to the right of existing ones
      x = 100;
      y = 100;

      if (existingFrames.length > 0) {
        const rightmostFrame = existingFrames.reduce((max, frame) => {
          const frameRight = frame.position.x + frame.width;
          return frameRight > max.right ? { right: frameRight, y: frame.position.y } : max;
        }, { right: 0, y: 100 });

        x = rightmostFrame.right + 60;
        y = rightmostFrame.y;
      }
    }

    onCreate(frameName, selectedDevice, x, y);
    setName("");
    setSelectedDevice("mobile");
  };

  const selectedPreset = DEVICE_PRESETS.find((p) => p.type === selectedDevice);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-surface rounded-lg p-6 w-full max-w-md shadow-xl">
        <h2 className="text-xl font-semibold text-text-primary mb-4">Add New Frame</h2>

        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <label className="block text-sm text-text-secondary mb-1">
              Frame Name (optional)
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-canvas-bg border border-theme-border rounded px-3 py-2 text-text-primary focus:outline-none focus:border-accent"
              placeholder={`Frame ${existingFrames.length + 1}`}
            />
          </div>

          <div className="mb-6">
            <label className="block text-sm text-text-secondary mb-2">
              Device Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              {DEVICE_PRESETS.map((preset) => {
                const Icon = deviceIcons[preset.type as keyof typeof deviceIcons];
                const isSelected = selectedDevice === preset.type;

                return (
                  <button
                    key={preset.type}
                    type="button"
                    onClick={() => setSelectedDevice(preset.type)}
                    className={`flex items-center gap-3 p-3 rounded-lg border transition-colors ${
                      isSelected
                        ? "border-accent bg-accent/10 text-text-primary"
                        : "border-theme-border hover:border-gray-500 text-text-secondary"
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <div className="text-left">
                      <div className="font-medium">{preset.name}</div>
                      <div className="text-xs text-text-muted">
                        {preset.width} x {preset.height}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedPreset && (
            <div className="mb-6 p-3 bg-canvas-bg rounded-lg text-sm text-text-muted">
              Creates a {selectedPreset.width}px x {selectedPreset.height}px frame
              optimized for {selectedPreset.name.toLowerCase()} screens.
            </div>
          )}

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
              className="px-4 py-2 bg-accent hover:bg-accent-hover text-text-primary rounded transition-colors"
            >
              Add Frame
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
