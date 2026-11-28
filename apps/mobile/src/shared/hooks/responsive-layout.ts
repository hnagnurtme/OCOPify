export interface ResponsiveLayout {
  viewportWidth: number;
  contentWidth: number;
  columns: 1 | 2;
  cardWidth: number;
  isCompact: boolean;
  horizontalCardWidth: number;
}

// All dimensions are React Native logical pixels (points), not physical pixels.
export function getResponsiveLayout(
  windowWidth: number,
  fontScale = 1,
  leftInset = 0,
  rightInset = 0,
  gap = 8,
): ResponsiveLayout {
  const viewportWidth = Math.max(1, windowWidth - leftInset - rightInset);
  const contentWidth = Math.max(1, viewportWidth - 32);
  const minimumCardWidth = 136 * Math.max(1, fontScale);
  const columns = contentWidth >= minimumCardWidth * 2 + gap ? 2 : 1;
  const cardWidth = (contentWidth - gap * (columns - 1)) / columns;
  return {
    viewportWidth,
    contentWidth,
    columns,
    cardWidth,
    isCompact: viewportWidth < 375 || fontScale > 1.3,
    horizontalCardWidth: Math.min(
      contentWidth,
      Math.max(156 * Math.max(1, fontScale), Math.min(220, cardWidth)),
    ),
  };
}
