// ============================================================
// GET /api/admin/chat — Bandeja de Soporte del titular
//   ?mode=support → hilos usuario ↔ soporte (con no leídos para
//                    el titular)
//   ?mode=all     → TODOS los chats de la comunidad (moderación:
//                    última actividad y participantes)
// ============================================================

import { NextRequest } from "next/server"

import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError } from "@/lib/api-helpers"
import { db } from "@/lib/db"
import { toUserMini, countUnread } from "@/lib/chat-api"

export async function GET(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) return errorResponse(401, "No autorizado")

    const url = new URL(req.url)
    const mode = url.searchParams.get("mode") === "all" ? "all" : "support"

    const admin = await db.user.findFirst({ where: { role: "ADMIN" } })
    const adminId = admin?.id ?? ""

    const convs = await db.dmConversation.findMany({
      where: mode === "support" ? { isSupport: true } : {},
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
      orderBy: { lastMessageAt: "desc" },
      take: 200,
    })

    const conversations = await Promise.all(
      convs.map(async (c) => ({
        id: c.id,
        isSupport: c.isSupport,
        createdAt: c.createdAt.toISOString(),
        lastMessageAt: c.lastMessageAt ? c.lastMessageAt.toISOString() : null,
        participants: c.participants.map((p) => ({
          userId: p.userId,
          user: toUserMini(p.user),
          lastReadAt: p.lastReadAt.toISOString(),
        })),
        lastMessage: c.messages[0]
          ? {
              id: c.messages[0].id,
              conversationId: c.id,
              senderId: c.messages[0].senderId,
              kind: c.messages[0].kind === "sticker" ? ("sticker" as const) : ("text" as const),
              body: c.messages[0].body,
              via: c.messages[0].via === "support" ? ("support" as const) : ("member" as const),
              createdAt: c.messages[0].createdAt.toISOString(),
              deletedAt: c.messages[0].deletedAt ? c.messages[0].deletedAt.toISOString() : null,
            }
          : null,
        unread: adminId ? await countUnread(c.id, adminId) : 0,
      }))
    )

    return Response.json({ conversations })
  } catch (e) {
    return handleApiError(e)
  }
}
