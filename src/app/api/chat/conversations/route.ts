// ============================================================
// /api/chat/conversations — Bandeja de la mensajería interna
//   GET  → mis conversaciones (con último mensaje y no leídos)
//   POST → abrir/crear una conversación:
//          { userId }  → DM con otro miembro
//          { support } → hilo de Soporte con el titular
// ============================================================

import { NextRequest } from "next/server"

import { requireActiveUser, ApiError, handleApiError, errorResponse } from "@/lib/api-helpers"
import { db } from "@/lib/db"
import { emitToUsers } from "@/lib/chat-emit"
import { loadConversation, countUnread, toUserMini } from "@/lib/chat-api"

export async function GET() {
  try {
    const me = await requireActiveUser()

    const rows = await db.dmParticipant.findMany({
      where: { userId: me.id },
      include: {
        conversation: {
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
        },
      },
      orderBy: { conversation: { lastMessageAt: "desc" } },
    })

    const conversations = await Promise.all(
      rows.map(async (row) => ({
        id: row.conversation.id,
        isSupport: row.conversation.isSupport,
        createdAt: row.conversation.createdAt.toISOString(),
        lastMessageAt: row.conversation.lastMessageAt
          ? row.conversation.lastMessageAt.toISOString()
          : null,
        participants: row.conversation.participants.map((p) => ({
          userId: p.userId,
          user: toUserMini(p.user),
          lastReadAt: p.lastReadAt.toISOString(),
        })),
        lastMessage: row.conversation.messages[0]
          ? {
              id: row.conversation.messages[0].id,
              conversationId: row.conversation.id,
              senderId: row.conversation.messages[0].senderId,
              kind: row.conversation.messages[0].kind === "sticker" ? ("sticker" as const) : ("text" as const),
              body: row.conversation.messages[0].body,
              createdAt: row.conversation.messages[0].createdAt.toISOString(),
              deletedAt: row.conversation.messages[0].deletedAt
                ? row.conversation.messages[0].deletedAt.toISOString()
                : null,
            }
          : null,
        unread: await countUnread(row.conversation.id, me.id),
      }))
    )

    return Response.json({ conversations })
  } catch (e) {
    return handleApiError(e)
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await requireActiveUser()
    const body = (await req.json().catch(() => ({}))) as {
      userId?: unknown
      support?: unknown
    }

    const wantSupport = body.support === true
    const peerId = typeof body.userId === "string" ? body.userId : null

    if (!wantSupport && !peerId) throw new ApiError(400, "Indica un miembro o soporte")
    if (!wantSupport && peerId === me.id) {
      throw new ApiError(400, "No puedes abrir un chat contigo mismo")
    }

    // ---- Soporte: hilo con el titular (primer ADMIN) ----
    if (wantSupport) {
      const admin = await db.user.findFirst({ where: { role: "ADMIN" } })
      if (!admin) throw new ApiError(404, "No hay soporte disponible ahora")
      const existing = await findConversation([me.id, admin.id], true)
      const conversation = existing ?? (await createConversation([me.id, admin.id], true))
      const dto = await loadConversation(conversation.id)
      if (!dto) throw new ApiError(500, "No se pudo abrir el chat")
      await emitToUsers([me.id, admin.id], "dm:conversation", { conversation: dto })
      return Response.json({ conversation: dto })
    }

    // ---- DM con otro miembro ----
    const peer = await db.user.findUnique({ where: { id: peerId as string } })
    if (!peer || peer.status === "BLOCKED") throw new ApiError(404, "Ese miembro no está disponible")

    const existing = await findConversation([me.id, peer.id], false)
    const conversation = existing ?? (await createConversation([me.id, peer.id], false))
    const dto = await loadConversation(conversation.id)
    if (!dto) throw new ApiError(500, "No se pudo abrir el chat")
    await emitToUsers([me.id, peer.id], "dm:conversation", { conversation: dto })
    return Response.json({ conversation: dto })
  } catch (e) {
    return handleApiError(e)
  }
}

// ---------- helpers de conversaciones ----------

/** Busca una conversación con exactamente esos miembros (+soporte si aplica). */
async function findConversation(userIds: string[], isSupport: boolean) {
  const convs = await db.dmConversation.findMany({
    where: { isSupport, participants: { every: { userId: { in: userIds } } } },
    include: { participants: true },
  })
  return (
    convs.find(
      (c) =>
        c.participants.length === userIds.length &&
        userIds.every((id) => c.participants.some((p) => p.userId === id))
    ) ?? null
  )
}

async function createConversation(userIds: string[], isSupport: boolean) {
  return db.dmConversation.create({
    data: {
      isSupport,
      participants: {
        create: userIds.map((userId) => ({ userId })),
      },
    },
  })
}
