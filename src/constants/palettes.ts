/**
 * The themes a user can pick in Settings → Interface: Graphite (the default,
 * key "emerald"), Club Moss ("club"), Warm Monolith ("ink"), Obsidian & Brass
 * ("midnight"), Prussian Ink ("fjord"), and Walnut ("walnut"). The colours
 * themselves live in src/index.css; the hex values here mirror them for the
 * picker's swatches and the browser chrome. Keys match the DB constraint so
 * existing saved choices stay valid.
 */
export type PaletteId = "emerald" | "club" | "ink" | "midnight" | "fjord" | "walnut";

type PaletteColors = {
  /** Page background, also used for the browser's theme-color */
  background: string;
  /** Filled buttons */
  primary: string;
  gold: string;
  /** A third accent, shown in the swatch when the palette has one */
  cream?: string;
  boardLight: string;
  boardDark: string;
};

export type Palette = {
  id: PaletteId;
  label: string;
  description: string;
  light: PaletteColors;
  dark: PaletteColors;
};

export const DEFAULT_PALETTE: PaletteId = "emerald";

// The device's copy of the account setting (colorPalette); the same key the
// pre-paint script (public/theme-init.js) reads
export const PALETTE_STORAGE_KEY = "palette";

export const PALETTES: Palette[] = [
  {
    id: "emerald",
    label: "Graphite",
    description: "Neutral greys; the wooden board is the only colour",
    light: {
      background: "#f4f4f4",
      primary: "#1b1b1b",
      gold: "#c48d25",
      boardLight: "#d4c5af",
      boardDark: "#855f49",
    },
    dark: {
      background: "#101010",
      primary: "#cecece",
      gold: "#e4b65c",
      boardLight: "#b5a996",
      boardDark: "#714f3b",
    },
  },
  {
    id: "club",
    label: "Club Moss",
    description: "Warm alabaster and deep pine green; forest-obsidian dark mode",
    light: {
      background: "#f7f4ee",
      primary: "#0c5233",
      gold: "#b98a2f",
      boardLight: "#e6e3d9",
      boardDark: "#4f6d59",
    },
    dark: {
      background: "#0c120e",
      primary: "#226d49",
      gold: "#e4b65c",
      boardLight: "#bebab1",
      boardDark: "#3f5a48",
    },
  },
  {
    id: "ink",
    label: "Warm Monolith",
    description: "Subtle warm-stone greys with a restrained terracotta accent",
    light: {
      background: "#f6f3f0",
      primary: "#98432c",
      gold: "#c48d25",
      boardLight: "#ede2d8",
      boardDark: "#995f4d",
    },
    dark: {
      background: "#13110f",
      primary: "#aa5038",
      gold: "#e4b65c",
      boardLight: "#c5bcb3",
      boardDark: "#7e4c3c",
    },
  },
  {
    id: "midnight",
    label: "Obsidian & Brass",
    description: "Midnight-slate dark surfaces paired with antique burnished brass",
    light: {
      background: "#f1f4f7",
      primary: "#7d4f12",
      gold: "#b98a2f",
      boardLight: "#dbdfe4",
      boardDark: "#57616e",
    },
    dark: {
      background: "#0c1117",
      primary: "#d6a453",
      gold: "#e4b65c",
      boardLight: "#b5b9be",
      boardDark: "#4a535f",
    },
  },
  {
    id: "fjord",
    label: "Prussian Ink",
    description: "Cool chalk and deep Prussian blue for crisp focus beside wood",
    light: {
      background: "#f1f5f8",
      primary: "#105092",
      gold: "#c48d25",
      boardLight: "#dce4ec",
      boardDark: "#46658c",
    },
    dark: {
      background: "#0c1218",
      primary: "#276ab4",
      gold: "#e4b65c",
      boardLight: "#b5bdc5",
      boardDark: "#3a567a",
    },
  },
  {
    id: "walnut",
    label: "Walnut",
    description: "Warm greys, espresso dark surfaces, and cognac walnut accents",
    light: {
      background: "#f8f3ee",
      primary: "#79421e",
      gold: "#c48d25",
      boardLight: "#dfd4c5",
      boardDark: "#6e503d",
    },
    dark: {
      background: "#15100c",
      primary: "#9d5c32",
      gold: "#e4b65c",
      boardLight: "#bbb1a4",
      boardDark: "#5d4332",
    },
  },
];

export const isPaletteId = (value: unknown): value is PaletteId =>
  PALETTES.some((palette) => palette.id === value);

export const getPalette = (id: PaletteId): Palette =>
  PALETTES.find((palette) => palette.id === id) ?? PALETTES[0];
