// ============================================================
// CHAT API HELPERS — serialización y consultas comunes de la
// mensajería interna (servidor).
// ============================================================

import { db } from "@/lib/db"
import { ApiError } from "@/lib/api-helpers"

// ---------- Tipos de salida (compartidos con el cliente) ----------

export type ChatUserMini = {
  id: string
  name: string
  image: string | null
  avatarColor: string | null
  verified: boolean
  role: string
}

export type ChatMessageDTO = {
  id: string
  conversationId: string
  senderId: string
  kind: "text" | "sticker"
  body: string
  via?: "member" | "support"
  createdAt: string
  deletedAt: string | null
}

export type ChatParticipantDTO = {
  userId: string
  user: ChatUserMini
  lastReadAt: string
}

export type ChatConversationDTO = {
  id: string
  isSupport: boolean
  createdAt: string
  lastMessageAt: string | null
  participants: ChatParticipantDTO[]
  lastMessage: ChatMessageDTO | null
  unread: number
}

// ---------- Serializadores ----------

type DbUser = {
  id: string
  name: string
  image: string | null
  avatarColor: string | null
  verified: boolean
  role: string
}

export function toUserMini(u: DbUser): ChatUserMini {
  return {
    id: u.id,
    name: u.name,
    image: u.image,
    avatarColor: u.avatarColor,
    verified: u.verified,
    role: u.role,
  }
}

type DbMessage = {
  id: string
  conversationId: string
  senderId: string
  kind: string
  body: string
  via?: string | null
  createdAt: Date
  deletedAt: Date | null
}

export function toMessageDTO(m: DbMessage): ChatMessageDTO {
  return {
    id: m.id,
    conversationId: m.conversationId,
    senderId: m.senderId,
    kind: m.kind === "sticker" ? "sticker" : "text",
    body: m.body,
    via: m.via === "support" ? "support" : "member",
    createdAt: m.createdAt.toISOString(),
    deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
  }
}

// ---------- Consultas comunes ----------

/** Carga una conversación con sus participantes (con usuario) y último mensaje. */
export async function loadConversation(conversationId: string): Promise<ChatConversationDTO | null> {
  const conv = await db.dmConversation.findUnique({
    where: { id: conversationId },
    include: {
      participants: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              image: true,
              avatarColor: true,
              verified: true,
              role: true,
            },
          },
        },
      },
      messages: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  })
  if (!conv) return null
  return {
    id: conv.id,
    isSupport: conv.isSupport,
    createdAt: conv.createdAt.toISOString(),
    lastMessageAt: conv.lastMessageAt ? conv.lastMessageAt.toISOString() : null,
    participants: conv.participants.map((p) => ({
      userId: p.userId,
      user: toUserMini(p.user),
      lastReadAt: p.lastReadAt.toISOString(),
    })),
    lastMessage: conv.messages[0] ? toMessageDTO(conv.messages[0]) : null,
    unread: 0,
  }
}

/** Nº de mensajes de otros desde mi última lectura (para el contador). */
export async function countUnread(conversationId: string, userId: string): Promise<number> {
  const me = await db.dmParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
  })
  if (!me) return 0
  return db.dmMessage.count({
    where: {
      conversationId,
      senderId: { not: userId },
      createdAt: { gt: me.lastReadAt },
      deletedAt: null,
    },
  })
}

/** ¿Es participante? (el ADMIN también lee cualquier hilo en modo moderación). */
export async function assertParticipant(conversationId: string, userId: string): Promise<boolean> {
  const p = await db.dmParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
  })
  return p !== null
}

export async function notFound(): Promise<never> {
  throw new ApiError(404, "Conversación no encontrada")
}
