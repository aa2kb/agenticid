/** The colours of one banner. */
export type Palette = {
  readonly bg: string;
  readonly mesh: string;
  readonly meshOpacity: number;
  readonly ink: string;
  readonly tag: string;
  readonly line: string;
  readonly accent: string;
};

/** The brand colours of the light and the dark banner. */
export const PALETTES = {
  light: {
    bg: "#F5F8FD",
    mesh: "#B4C3DE",
    meshOpacity: 0.5,
    ink: "#131A29",
    tag: "#2E307D",
    line: "#B4C3DE",
    accent: "#0B8FC0",
  },
  dark: {
    bg: "#0B1020",
    mesh: "#2A3A63",
    meshOpacity: 0.5,
    ink: "#FFFFFF",
    tag: "#C9CBFF",
    line: "#33466F",
    accent: "#14A4E3",
  },
} as const satisfies Record<string, Palette>;
