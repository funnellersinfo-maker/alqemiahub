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
  { id: "caldero", name: "Caldero", file: "/images/stickers/caldero.png" },
  { id: "estrella", name: "Estrella fugaz", file: "/images/stickers/estrella.png" },
  { id: "cometa", name: "Cometa", file: "/images/stickers/cometa.png" },
  { id: "corona", name: "Corona", file: "/images/stickers/corona.png" },
  { id: "pocion", name: "Poción", file: "/images/stickers/pocion.png" },
  { id: "grimorio", name: "Grimorio", file: "/images/stickers/grimorio.png" },
  { id: "varita", name: "Varita", file: "/images/stickers/varita.png" },
  { id: "cristal", name: "Cristal", file: "/images/stickers/cristal.png" },
  { id: "gema", name: "Gema", file: "/images/stickers/gema.png" },
  { id: "vela", name: "Vela", file: "/images/stickers/vela.png" },
  { id: "herradura", name: "Herradura", file: "/images/stickers/herradura.png" },
  { id: "trebol", name: "Trébol", file: "/images/stickers/trebol.png" },
  { id: "campana", name: "Campana", file: "/images/stickers/campana.png" },
  { id: "pluma", name: "Pluma", file: "/images/stickers/pluma.png" },
  { id: "espejo", name: "Espejo", file: "/images/stickers/espejo.png" },
  { id: "reloj", name: "Reloj de arena", file: "/images/stickers/reloj.png" },
  { id: "dragon", name: "Dragón", file: "/images/stickers/dragon.png" },
  { id: "rosa", name: "Rosa", file: "/images/stickers/rosa.png" },
  { id: "seta", name: "Seta", file: "/images/stickers/seta.png" },
  { id: "sello", name: "Sello del gremio", file: "/images/stickers/sello.png" },
]

export const STICKER_MAP: Record<string, StickerDef> = Object.fromEntries(
  STICKERS.map((s) => [s.id, s] as const)
)

export const STICKER_IDS = new Set(STICKERS.map((s) => s.id))
