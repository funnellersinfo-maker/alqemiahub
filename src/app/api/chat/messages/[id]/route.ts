// ============================================================
// DELETE /api/chat/messages/:id — Borrado suave de MI mensaje
// (queda "Mensaje eliminado" para ambos lados).
// ============================================================

import { NextRequest } from "next/server"

import { requireActiveUser, ApiError, handleApiError } from "@/lib/api-helpers"
import { db } from "@/lib/db"
import { emitToUsers } from "@/lib/chat-emit"

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireActiveUser()
    const { id } = await ctx.params

    const message = await db.dmMessage.findUnique({ where: { id } })
    if (!message) throw new ApiError(404, "Mensaje no encontrado")
    if (message.senderId !== me.id) throw new ApiError(403, "Solo puedes borrar tus mensajes")
    if (message.deletedAt) return Response.json({ ok: true }) // ya borrado

    await db.dmMessage.update({ where: { id }, data: { deletedAt: new Date() } })

    const otherIds = (
      await db.dmParticipant.findMany({
        where: { conversationId: message.conversationId, userId: { not: me.id } },
        select: { userId: true },
      })
    ).map((p) => p.userId)
    await emitToUsers([me.id, ...otherIds], "dm:delete", {
      conversationId: message.conversationId,
      messageId: id,
    })

    return Response.json({ ok: true })
  } catch (e) {
    return handleApiError(e)
  }
}
