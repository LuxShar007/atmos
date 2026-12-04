export interface CompanionWindowSize {
  width: number;
  height: number;
}

const COLLAPSED_ORB_SIZE = 88;
const MINI_DOT_WINDOW_SIZE = 40;
const EXPANDED_PANEL_WIDTH = 424;
const EXPANDED_PANEL_TOP = 88;
const EXPANDED_PANEL_MIN_HEIGHT = 300;
const EXPANDED_BOTTOM_GUTTER = 8;

export function getCompanionWindowSize(
  expanded: boolean,
  miniDot: boolean,
  measuredPanelHeight = 0,
): CompanionWindowSize {
  if (expanded) {
    const panelHeight = Number.isFinite(measuredPanelHeight)
      ? Math.max(EXPANDED_PANEL_MIN_HEIGHT, Math.ceil(measuredPanelHeight))
      : EXPANDED_PANEL_MIN_HEIGHT;
    return {
      width: EXPANDED_PANEL_WIDTH,
      height: EXPANDED_PANEL_TOP + panelHeight + EXPANDED_BOTTOM_GUTTER,
    };
  }

  const size = miniDot ? MINI_DOT_WINDOW_SIZE : COLLAPSED_ORB_SIZE;
  return { width: size, height: size };
}
