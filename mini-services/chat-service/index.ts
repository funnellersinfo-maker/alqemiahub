// ============================================================
// ALQEMIA CHAT SERVICE — Motor de mensajería en TIEMPO REAL
// ------------------------------------------------------------
// Mini-servicio socket.io (puerto 3003) de SOLO retransmisión:
// NUNCA escribe en la base de datos. Toda la escritura pasa por
// las APIs de Next.js (única escritora del SQLite); este servicio
// reparte los eventos a los miembros conectados (room u:{userId}).
//
//   · Miembros: se autentican con un token HMAC corto firmado por
//     la app (GET /api/chat/token) — misma clave compartida.
//   · Canal interno: la app de Next.js se conecta como cliente
//     "internal" (clave interna) y reparte mensajes nuevos,
//     lecturas ("visto") y conversaciones creadas.
//   · Presencia: lista de userIds EN LÍNEA (broadcast a todos).
//   · "escribiendo…": indicador efímero entre pares.
//
// ARQUITECTURA A PRUEBA DE FALLOS: si este servicio se cae, la
// mensajería SIGUE funcionando por las APIs REST (el historial
// eterno vive en la nube) y el cliente conmuta a sondeo periódico
// — cero pérdida de mensajes ("store-and-forward").
// ============================================================

import { createServer } from "node:http"
import { createHmac } from "node:crypto"
import { Server, type Socket } from "socket.io"

const PORT = 3003
const CHAT_SECRET = process.env.CHAT_SECRET ?? "alqemia-dm-2026-secret"
const CHAT_INTERNAL_KEY = process.env.CHAT_INTERNAL_KEY ?? "alqemia-dm-internal-2026"

/** Eventos que la app puede repartir a través del canal interno. */
const INTERNAL_EVENTS = new Set(["dm:new", "dm:read", "dm:conversation", "dm:delete"])

function hmacHex(message: string): string {
  return createHmac("sha256", CHAT_SECRET).update(message).digest("hex")
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/**
 * Verifica el token de miembro: `${userId}|${exp}|${hmac(userId|exp)}`.
 * Devuelve el userId si es válido y no ha expirado; si no, null.
 */
function verifyToken(token: unknown): string | null {
  if (typeof token !== "string") return null
  const parts = token.split("|")
  if (parts.length !== 3) return null
  const [userId, expStr, sig] = parts
  const exp = Number(expStr)
  if (!userId || !/^[a-zA-Z0-9_-]{6,64}$/.test(userId)) return null
  if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) >= exp) return null
  if (!safeEqual(hmacHex(`${userId}|${expStr}`), sig)) return null
  return userId
}

// ---------------- Presencia (en memoria del servicio) ----------------

const online = new Map<string, Set<string>>() // userId → socket ids

function broadcastPresence(): void {
  io.emit("dm:presence", { online: [...online.keys()] })
}

// ---------------- Servidor ----------------

const httpServer = createServer()
const io = new Server(httpServer, {
  // La ruta SIEMPRE es "/" (Caddy reenvía /?XTransformPort=3003)
  path: "/",
  cors: { origin: "*", methods: ["GET", "POST"] },
  pingTimeout: 60_000,
  pingInterval: 25_000,
  maxHttpBufferSize: 64 * 1024,
})

io.on("connection", (socket) => {
  const auth = socket.handshake.auth as { token?: unknown; internal?: unknown }

  // ---- Canal interno de la app (reparto de eventos persistidos) ----
  if (typeof auth.internal === "string" && safeEqual(auth.internal, CHAT_INTERNAL_KEY)) {
    socket.data.internal = true

    socket.on("internal:emit", (raw: unknown) => {
      const p = raw as { key?: unknown; userIds?: unknown; event?: unknown; payload?: unknown }
      if (typeof p.key !== "string" || !safeEqual(p.key, CHAT_INTERNAL_KEY)) return
      if (typeof p.event !== "string" || !INTERNAL_EVENTS.has(p.event)) return
      if (!Array.isArray(p.userIds) || p.userIds.length === 0 || p.userIds.length > 200) return
      for (const uid of p.userIds) {
        if (typeof uid !== "string") continue
        io.to(`u:${uid}`).emit(p.event, p.payload)
      }
    })
    return // el canal interno no participa de la presencia
  }

  // ---- Miembro del gremio autenticado ----
  const userId = verifyToken(auth.token)
  if (!userId) {
    socket.emit("dm:auth-error", { error: "token-invalido" })
    socket.disconnect(true)
    return
  }
  socket.data.userId = userId
  void socket.join(`u:${userId}`)

  const set = online.get(userId) ?? new Set<string>()
  set.add(socket.id)
  online.set(userId, set)
  broadcastPresence()

  // Indicador "escribiendo…" → llega a los pares de la conversación
  socket.on("dm:typing", (raw: unknown) => {
    const p = raw as { conversationId?: unknown; peerIds?: unknown }
    if (typeof p.conversationId !== "string" || !Array.isArray(p.peerIds)) return
    for (const peer of p.peerIds) {
      if (typeof peer === "string" && peer && peer !== userId) {
        io.to(`u:${peer}`).emit("dm:typing", { conversationId: p.conversationId, userId })
      }
    }
  })

  socket.on("disconnect", () => {
    const set = online.get(userId)
    if (!set) return
    set.delete(socket.id)
    if (set.size === 0) online.delete(userId)
    broadcastPresence()
  })

  socket.on("error", () => {
    /* los errores de transporte se recuperan solos */
  })
})

httpServer.listen(PORT, () => {
  console.log(`[chat-service] ALQEMIA Messenger en línea · puerto ${PORT} (socket.io)`)
})
