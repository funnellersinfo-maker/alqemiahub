// ============================================================
// POST /api/chat/read — Marcar una conversación como leída
// (avisa en tiempo real al otro miembro → "Visto").
// ============================================================

import { NextRequest } from "next/server"

import { requireActiveUser, ApiError, handleApiError } from "@/lib/api-helpers"
import { db } from "@/lib/db"
import { emitToUsers } from "@/lib/chat-emit"

export async function POST(req: NextRequest) {
  try {
    const me = await requireActiveUser()
    const body = (await req.json().catch(() => ({}))) as { conversationId?: unknown }
    const conversationId = typeof body.conversationId === "string" ? body.conversationId : ""
    if (!conversationId) throw new ApiError(400, "Falta la conversación")

    const participant = await db.dmParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId: me.id } },
    })
    if (!participant) throw new ApiError(403, "No tienes acceso a este chat")

    const at = new Date()
    await db.dmParticipant.update({
      where: { conversationId_userId: { conversationId, userId: me.id } },
      data: { lastReadAt: at },
    })

    const otherIds = (
      await db.dmParticipant.findMany({
        where: { conversationId, userId: { not: me.id } },
        select: { userId: true },
      })
    ).map((p) => p.userId)
    await emitToUsers(otherIds, "dm:read", {
      conversationId,
      userId: me.id,
      at: at.toISOString(),
    })

    return Response.json({ ok: true })
  } catch (e) {
    return handleApiError(e)
  }
}
