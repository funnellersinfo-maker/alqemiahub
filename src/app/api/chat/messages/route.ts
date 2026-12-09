// ============================================================
// /api/chat/messages — Mensajes de la mensajería interna
//   GET  ?conversationId&beforeId → historial eterno (50 en 50)
//        (el ADMIN puede leer cualquier hilo en modo moderación)
//   POST {conversationId, kind, body} → enviar (texto o sticker)
// ============================================================

import { NextRequest } from "next/server"

import { requireActiveUser, ApiError, handleApiError } from "@/lib/api-helpers"
import { db } from "@/lib/db"
import { emitToUsers } from "@/lib/chat-emit"
import { toMessageDTO, assertParticipant } from "@/lib/chat-api"
import { STICKER_IDS } from "@/lib/stickers"

const MAX_TEXT = 2000
const PAGE = 50

export async function GET(req: NextRequest) {
  try {
    const me = await requireActiveUser()
    const url = new URL(req.url)
    const conversationId = url.searchParams.get("conversationId") ?? ""
    const beforeId = url.searchParams.get("beforeId")
    if (!conversationId) throw new ApiError(400, "Falta la conversación")

    // Participante → lectura normal; ADMIN → también moderación total
    const isParticipant = await assertParticipant(conversationId, me.id)
    if (!isParticipant && me.role !== "ADMIN") throw new ApiError(403, "No tienes acceso a este chat")

    let cursor: { createdAt: Date; id: string } | undefined
    if (beforeId) {
      const anchor = await db.dmMessage.findUnique({ where: { id: beforeId } })
      if (anchor && anchor.conversationId === conversationId) {
        cursor = { createdAt: anchor.createdAt, id: anchor.id }
      }
    }

    const rows = await db.dmMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: "desc" },
      take: PAGE + 1,
      ...(cursor ? { cursor: { id: cursor.id }, skip: 1 } : {}),
    })

    const hasMore = rows.length > PAGE
    const messages = rows.slice(0, PAGE).reverse().map(toMessageDTO)
    return Response.json({ messages, hasMore })
  } catch (e) {
    return handleApiError(e)
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await requireActiveUser()
    const body = (await req.json().catch(() => ({}))) as {
      conversationId?: unknown
      kind?: unknown
      body?: unknown
      via?: unknown
    }
    const conversationId = typeof body.conversationId === "string" ? body.conversationId : ""
    const kind = body.kind === "sticker" ? "sticker" : "text"
    const text = typeof body.body === "string" ? body.body.trim() : ""
    if (!conversationId) throw new ApiError(400, "Falta la conversación")
    if (kind === "text" && (text.length === 0 || text.length > MAX_TEXT)) {
      throw new ApiError(400, "El mensaje debe tener entre 1 y 2000 caracteres")
    }
    if (kind === "sticker" && !STICKER_IDS.has(text)) {
      throw new ApiError(400, "Sticker desconocido")
    }

    // Persona del emisor: "support" solo puede marcarla un ADMIN en un
    // hilo de soporte (responder desde la bandeja del titular). En
    // cualquier otro caso se guarda como "member" — así la burbuja se
    // alinea siempre igual: lo que envías a la derecha, lo que te
    // llega a la izquierda, en cualquier vista del chat.
    let via: "member" | "support" = "member"
    if (body.via === "support") {
      if (me.role !== "ADMIN") throw new ApiError(403, "No puedes escribir como soporte")
      const conv = await db.dmConversation.findUnique({
        where: { id: conversationId },
        select: { isSupport: true },
      })
      if (conv?.isSupport) via = "support"
    }

    // Solo los participantes pueden escribir en el hilo
    const participant = await db.dmParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId: me.id } },
    })
    if (!participant) throw new ApiError(403, "No puedes escribir en este chat")

    const message = await db.dmMessage.create({
      data: { conversationId, senderId: me.id, kind, body: text, via },
    })

    // Enviar ya implica leer: mi contador de no leídos queda a cero
    await db.dmParticipant.update({
      where: { conversationId_userId: { conversationId, userId: me.id } },
      data: { lastReadAt: message.createdAt },
    })
    await db.dmConversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: message.createdAt },
    })

    const dto = toMessageDTO(message)
    const otherIds = (
      await db.dmParticipant.findMany({
        where: { conversationId, userId: { not: me.id } },
        select: { userId: true },
      })
    ).map((p) => p.userId)
    await emitToUsers([me.id, ...otherIds], "dm:new", {
      message: dto,
      conversationId,
      senderId: me.id,
    })

    return Response.json({ message: dto })
  } catch (e) {
    return handleApiError(e)
  }
}
