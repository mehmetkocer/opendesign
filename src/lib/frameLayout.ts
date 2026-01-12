import type { Frame, ViewMode } from "../types";
import { VIEW_MODE_DIMENSIONS } from "../types";

const FRAME_SPACING_X = 60; // Horizontal spacing between frames
const FRAME_SPACING_Y = 80; // Vertical spacing between rows (includes header height ~30px)
const INITIAL_X = 100; // Starting X position
const INITIAL_Y = 100; // Starting Y position

interface FramePosition {
  frameId: string;
  x: number;
  y: number;
}

/**
 * Calculates new frame positions when switching view modes.
 *
 * This ensures proper spacing for any view mode transition:
 * - Mobile → Desktop: Expands spacing to prevent overlap
 * - Desktop → Mobile: Compacts spacing to reduce wasted space
 *
 * The algorithm:
 * 1. Groups frames by their row (similar Y positions)
 * 2. Maintains the left-to-right order within each row
 * 3. Recalculates X positions based on target frame widths + spacing
 * 4. Recalculates Y positions for rows based on target frame heights + spacing
 *
 * @param frames - Current frames with their positions
 * @param fromMode - Previous view mode
 * @param toMode - New view mode to switch to
 * @returns Array of frame positions that need to be updated
 */
export function calculateRepositionedFrames(
  frames: Frame[],
  fromMode: ViewMode,
  toMode: ViewMode
): FramePosition[] {
  if (frames.length === 0 || fromMode === toMode) return [];

  const fromDimensions = VIEW_MODE_DIMENSIONS[fromMode];
  const toDimensions = VIEW_MODE_DIMENSIONS[toMode];

  // Group frames by rows based on current layout
  // Use the larger of the two heights for row detection to handle both expand and compact
  const rowDetectionHeight = Math.max(fromDimensions.height, toDimensions.height);
  const rows = groupFramesByRow(frames, rowDetectionHeight);

  const newPositions: FramePosition[] = [];

  // Calculate new Y position for each row based on TARGET dimensions
  let currentRowY = INITIAL_Y;

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];

    // Sort frames in each row by X position (left to right)
    const sortedRow = [...row].sort((a, b) => a.position.x - b.position.x);

    // For the first row, preserve the original Y position
    if (rowIndex === 0) {
      currentRowY = Math.max(INITIAL_Y, sortedRow[0].position.y);
    }

    // Calculate new X positions for this row based on TARGET width
    let currentX = Math.max(INITIAL_X, sortedRow[0].position.x);

    for (let i = 0; i < sortedRow.length; i++) {
      const frame = sortedRow[i];

      if (i === 0) {
        // First frame in row keeps its X if it's >= INITIAL_X
        newPositions.push({
          frameId: frame.id,
          x: currentX,
          y: currentRowY,
        });
      } else {
        // Position after previous frame using TARGET width + spacing
        currentX += toDimensions.width + FRAME_SPACING_X;
        newPositions.push({
          frameId: frame.id,
          x: currentX,
          y: currentRowY,
        });
      }
    }

    // Move to next row using TARGET height + vertical spacing
    currentRowY += toDimensions.height + FRAME_SPACING_Y;
  }

  // Filter out positions that haven't actually changed
  return newPositions.filter((pos) => {
    const frame = frames.find((f) => f.id === pos.frameId);
    return frame && (frame.position.x !== pos.x || frame.position.y !== pos.y);
  });
}

/**
 * Groups frames into rows based on their Y position.
 * Frames are considered in the same row if their Y positions are close enough
 * that they wouldn't overlap vertically given the frame height.
 *
 * @param frames - Frames to group
 * @param frameHeight - Current frame height (used to calculate row tolerance)
 */
function groupFramesByRow(frames: Frame[], frameHeight: number): Frame[][] {
  // Use half the frame height as tolerance - frames closer than this are likely in the same row
  // Add some buffer for the header (~30px)
  const ROW_TOLERANCE = Math.max(50, frameHeight * 0.3);

  // Sort by Y position first
  const sortedByY = [...frames].sort((a, b) => a.position.y - b.position.y);

  const rows: Frame[][] = [];
  let currentRow: Frame[] = [];
  let currentRowY: number | null = null;

  for (const frame of sortedByY) {
    if (currentRowY === null || Math.abs(frame.position.y - currentRowY) <= ROW_TOLERANCE) {
      // Same row or first frame
      currentRow.push(frame);
      if (currentRowY === null) {
        currentRowY = frame.position.y;
      }
    } else {
      // New row
      if (currentRow.length > 0) {
        rows.push(currentRow);
      }
      currentRow = [frame];
      currentRowY = frame.position.y;
    }
  }

  // Don't forget the last row
  if (currentRow.length > 0) {
    rows.push(currentRow);
  }

  return rows;
}
