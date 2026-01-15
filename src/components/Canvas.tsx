import { useRef, useCallback, type ReactNode } from "react";
import { useCanvasStore } from "../stores/canvasStore";

interface CanvasProps {
  children: ReactNode;
  onContextMenu?: (x: number, y: number, e: React.MouseEvent) => void;
}

export default function Canvas({ children, onContextMenu }: CanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const {
    scale,
    positionX,
    positionY,
    isPanning,
    setScale,
    setPosition,
    setIsPanning,
  } = useCanvasStore();

  const lastMousePos = useRef({ x: 0, y: 0 });

  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault();

      if (e.ctrlKey || e.metaKey) {
        // Zoom centered on mouse position
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;

        // Mouse position relative to container
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        // Calculate the point under mouse in canvas coordinates (before zoom)
        const canvasX = (mouseX - positionX) / scale;
        const canvasY = (mouseY - positionY) / scale;

        // Calculate new scale
        const delta = e.deltaY > 0 ? -0.1 : 0.1;
        const newScale = Math.min(3, Math.max(0.1, scale + delta));

        // Calculate new position so the point under mouse stays in place
        const newPositionX = mouseX - canvasX * newScale;
        const newPositionY = mouseY - canvasY * newScale;

        setScale(newScale);
        setPosition(newPositionX, newPositionY);
      } else {
        // Pan
        setPosition(positionX - e.deltaX, positionY - e.deltaY);
      }
    },
    [scale, positionX, positionY, setScale, setPosition]
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      // Only start panning if clicking on canvas background (not on frames)
      if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains("canvas-grid")) {
        if (e.button === 1 || (e.button === 0 && e.altKey)) {
          // Middle click or Alt+Left click to pan
          setIsPanning(true);
          lastMousePos.current = { x: e.clientX, y: e.clientY };
        }
      }
    },
    [setIsPanning]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (isPanning) {
        const deltaX = e.clientX - lastMousePos.current.x;
        const deltaY = e.clientY - lastMousePos.current.y;
        setPosition(positionX + deltaX, positionY + deltaY);
        lastMousePos.current = { x: e.clientX, y: e.clientY };
      }
    },
    [isPanning, positionX, positionY, setPosition]
  );

  const handleMouseUp = useCallback(() => {
    setIsPanning(false);
  }, [setIsPanning]);

  const handleCanvasContextMenu = useCallback(
    (e: React.MouseEvent) => {
      // Only handle right-click on canvas background (not on frames)
      if (e.target !== e.currentTarget && !(e.target as HTMLElement).classList.contains("canvas-grid")) {
        return;
      }
      e.preventDefault();

      if (!onContextMenu || !containerRef.current) return;

      const rect = containerRef.current.getBoundingClientRect();
      // Convert screen position to canvas coordinates
      const canvasX = (e.clientX - rect.left - positionX) / scale;
      const canvasY = (e.clientY - rect.top - positionY) / scale;

      onContextMenu(canvasX, canvasY, e);
    },
    [onContextMenu, positionX, positionY, scale]
  );

  return (
    <div
      ref={containerRef}
      className="w-full h-full overflow-hidden bg-canvas-bg canvas-grid relative"
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onContextMenu={handleCanvasContextMenu}
      style={{ cursor: isPanning ? "grabbing" : "default" }}
    >
      <div
        className="absolute origin-center"
        style={{
          transform: `translate(${positionX}px, ${positionY}px) scale(${scale})`,
          transformOrigin: "0 0",
        }}
      >
        {children}
      </div>

      {/* Zoom indicator */}
      <div className="absolute bottom-4 left-4 text-xs text-text-muted">
        Scroll to pan | Ctrl+Scroll or pinch to zoom | Alt+Drag to pan
      </div>
    </div>
  );
}
