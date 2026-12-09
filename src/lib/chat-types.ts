// ============================================================
// CHAT TYPES — contratos de la mensajería interna (cliente)
// ============================================================

export type ChatUserMini = {
  id: string
  name: string
  image: string | null
  avatarColor: string | null
  verified: boolean
  role: string
}

export type ChatMessage = {
  id: string
  conversationId: string
  senderId: string
  kind: "text" | "sticker"
  body: string
  /** Persona que escribió: "support" = lo envió el titular desde su panel
   *  (burbuja de soporte) · "member"/undefined = lo envió un miembro.
   *  Permite alinear bien los hilos de soporte del propio titular: lo
   *  que YO envío se ve a la derecha; lo que me llega, a la izquierda. */
  via?: "member" | "support"
  createdAt: string
  deletedAt: string | null
  /** Solo cliente: enviado desde aquí aún en vuelo */
  pending?: boolean
  /** Solo cliente: falló el envío (reintentar) */
  failed?: boolean
}

export type ChatParticipant = {
  userId: string
  user: ChatUserMini
  lastReadAt: string
}

export type ChatConversation = {
  id: string
  isSupport: boolean
  createdAt: string
  lastMessageAt: string | null
  participants: ChatParticipant[]
  lastMessage: ChatMessage | null
  unread: number
}

export type ChatMember = ChatUserMini & { lastActiveAt: string }

// ---------- Personalización de la mensajería ----------

export type ChatPrefs = {
  /** Tamaño de la tipografía del chat (px) */
  fontSize: number
  /** Familia tipográfica (inter | sora | serif | mono) */
  fontFamily: string
  /** Color de MIS burbujas */
  myColor: string
  /** Color de acento por conversación (personalización por usuario) */
  convAccents: Record<string, string>
}

export const CHAT_FONTS: Record<string, { label: string; css: string }> = {
  inter: { label: "Inter · cuerpo", css: "var(--font-inter), Inter, ui-sans-serif, sans-serif" },
  sora: { label: "Sora · display", css: "var(--font-sora), Sora, ui-sans-serif, sans-serif" },
  serif: { label: "Georgia · clásica", css: "Georgia, 'Times New Roman', serif" },
  mono: { label: "Monoespaciada", css: "ui-monospace, 'SF Mono', Menlo, monospace" },
}

/** Estilos de burbuja propia (personalización). */
export const CHAT_MY_BUBBLES: Record<string, string> = {
  gold: "bg-gradient-to-b from-gold-bright to-gold-deep text-zinc-950",
  emerald: "bg-emerald-600 text-white",
  rose: "bg-rose-500 text-white",
  orange: "bg-orange-500 text-zinc-950",
  violet: "bg-violet-600 text-white",
  zinc: "bg-zinc-700 text-zinc-100",
}

/** Acentos por conversación (borde de las burbujas del otro). */
export const CHAT_ACCENTS: Record<string, string> = {
  gold: "border-gold",
  emerald: "border-emerald-500",
  rose: "border-rose-500",
  orange: "border-orange-500",
  violet: "border-violet-500",
}

export const CHAT_DEFAULT_PREFS: ChatPrefs = {
  fontSize: 15,
  fontFamily: "inter",
  myColor: "gold",
  convAccents: {},
}
