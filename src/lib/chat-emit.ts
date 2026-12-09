// ============================================================
// CHAT EMIT — Reparto de eventos en TIEMPO REAL desde la app
// ------------------------------------------------------------
// La app (única escritora de la BD) persiste cada mensaje/lectura
// y avisa aquí al servicio socket.io (mini-servicio puerto 3003)
// para que lo reparta al instante a los miembros conectados.
//
// Si el servicio no está disponible (p. ej. producción Workers,
// donde no hay Node), la llamada es un NO-OP silencioso: la
// mensajería sigue 100% funcional vía REST + sondeo del cliente.
// ============================================================

import { io, type Socket } from "socket.io-client"

import { CHAT_INTERNAL_KEY, CHAT_SERVICE_URL } from "@/lib/chat-shared"

type InternalGlobal = { __alqemiaInternalSocket?: Socket }
const g = globalThis as unknown as InternalGlobal

/** Socket singleton hacia el servicio de chat (reutilizado). */
function getInternalSocket(): Socket | null {
  if (g.__alqemiaInternalSocket) return g.__alqemiaInternalSocket
  try {
    const socket = io(CHAT_SERVICE_URL, {
      path: "/",
      auth: { internal: CHAT_INTERNAL_KEY },
      transports: ["websocket"],
      reconnection: true,
      reconnectionDelay: 3_000,
      reconnectionDelayMax: 10_000,
      timeout: 2_500,
    })
    // nunca deben salir a consola del usuario final: fallos = silencio
    socket.on("connect_error", () => {})
    g.__alqemiaInternalSocket = socket
    return socket
  } catch {
    return null
  }
}

/** Espera una conexión inmediata con tope corto (sin bloquear la API). */
function waitForConnect(socket: Socket, ms: number): Promise<void> {
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      socket.off("connect", finish)
      socket.off("connect_error", finish)
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(finish, ms)
    socket.once("connect", finish)
    socket.once("connect_error", finish)
    if (!socket.connected) socket.connect()
  })
}

/**
 * Reparte un evento {dm:new | dm:read | dm:conversation | dm:delete}
 * a los usuarios indicados. No lanza nunca: a lo sumo se pierde el
 * aviso en tiempo real (el sondeo del cliente lo recupera).
 */
export async function emitToUsers(
  userIds: string[],
  event: "dm:new" | "dm:read" | "dm:conversation" | "dm:delete",
  payload: unknown
): Promise<void> {
  if (userIds.length === 0) return
  const socket = getInternalSocket()
  if (!socket) return
  try {
    if (!socket.connected) await waitForConnect(socket, 1_200)
    if (socket.connected) {
      socket.emit("internal:emit", { key: CHAT_INTERNAL_KEY, userIds, event, payload })
    }
  } catch {
    /* sin tiempo real ahora: el REST del cliente lo recupera */
  }
}
