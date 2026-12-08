// ============================================================
// STICKERS DEL GREMIO — catálogo estático de la mensajería
// (mismos ids en el servidor [validación] y en el cliente [UI]).
// ============================================================

export type StickerDef = { id: string; name: string; file: string }

export const STICKERS: StickerDef[] = [
  { id: "sol", name: "Sol", file: "/images/stickers/sol.png" },
  { id: "luna", name: "Luna", file: "/images/stickers/luna.png" },
  { id: "ignis", name: "Ignis", file: "/images/stickers/ignis.png" },
  { id: "ouroboros", name: "Ouroboros", file: "/images/stickers/ouroboros.png" },
  { id: "athanor", name: "Athanor", file: "/images/stickers/athanor.png" },
  { id: "elixir", name: "Elixir", file: "/images/stickers/elixir.png" },
  { id: "phoenix", name: "Phoenix", file: "/images/stickers/phoenix.png" },
  { id: "clavis", name: "Clavis", file: "/images/stickers/clavis.png" },
]

export const STICKER_MAP: Record<string, StickerDef> = Object.fromEntries(
  STICKERS.map((s) => [s.id, s] as const)
)

export const STICKER_IDS = new Set(STICKERS.map((s) => s.id))
