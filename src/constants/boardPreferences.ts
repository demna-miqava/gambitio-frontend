export const BOARD_THEME_IDS = [
  "wood",
  "slate",
  "forest",
  "ocean",
  "sand",
  "moss",
  "clay",
  "obsidian",
  "cobalt",
  "espresso",
] as const;
export type BoardThemeId = (typeof BOARD_THEME_IDS)[number];

export const PIECE_SET_IDS = ["merida", "cburnett", "alpha", "neo"] as const;
export type PieceSetId = (typeof PIECE_SET_IDS)[number];

export interface BoardThemeDefinition {
  id: BoardThemeId;
  name: string;
  lightSwatch: string;
  darkSwatch: string;
}

export const BOARD_THEMES: readonly BoardThemeDefinition[] = [
  { id: "wood", name: "Wood", lightSwatch: "#d4c5af", darkSwatch: "#855f49" },
  { id: "slate", name: "Slate", lightSwatch: "#d8dee4", darkSwatch: "#66788a" },
  { id: "forest", name: "Forest", lightSwatch: "#e6eadb", darkSwatch: "#638559" },
  { id: "ocean", name: "Ocean", lightSwatch: "#dce7ef", darkSwatch: "#4d7899" },
  { id: "sand", name: "Sand", lightSwatch: "#ede2cf", darkSwatch: "#b08e63" },
  { id: "moss", name: "Club Moss", lightSwatch: "#e6e3d9", darkSwatch: "#4f6d59" },
  { id: "clay", name: "Terracotta", lightSwatch: "#ede2d8", darkSwatch: "#995f4d" },
  { id: "obsidian", name: "Obsidian", lightSwatch: "#dbdfe4", darkSwatch: "#57616e" },
  { id: "cobalt", name: "Prussian", lightSwatch: "#dce4ec", darkSwatch: "#46658c" },
  { id: "espresso", name: "Espresso", lightSwatch: "#dfd4c5", darkSwatch: "#6e503d" },
];

export interface PieceSetDefinition {
  id: PieceSetId;
  name: string;
  description: string;
}

export const PIECE_SETS: readonly PieceSetDefinition[] = [
  { id: "merida", name: "Merida", description: "Classic tournament pieces" },
  { id: "cburnett", name: "Staunton", description: "Traditional outlined set" },
  { id: "alpha", name: "Alpha", description: "Bold flat high-contrast" },
  { id: "neo", name: "Neo", description: "Modern minimalist" },
];

export const DEFAULT_BOARD_THEME: BoardThemeId = "wood";
export const DEFAULT_PIECE_SET: PieceSetId = "merida";

export const isBoardThemeId = (value: unknown): value is BoardThemeId =>
  typeof value === "string" && (BOARD_THEME_IDS as readonly string[]).includes(value);

export const isPieceSetId = (value: unknown): value is PieceSetId =>
  typeof value === "string" && (PIECE_SET_IDS as readonly string[]).includes(value);
