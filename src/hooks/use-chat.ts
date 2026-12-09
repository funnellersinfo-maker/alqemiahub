"use client"

// ============================================================
// USE CHAT ENGINE — Motor del Messenger en el cliente
// ------------------------------------------------------------
// · Conecta al mini-servicio socket.io (/?XTransformPort=3003)
//   con el token HMAC de la app.
// · Recibe mensajes nuevos, "visto", "escribiendo…", presencia
//   y conversaciones nuevas → actualiza la caché de TanStack y
//   re-dispara eventos CustomEvent para las salas de chat.
// · Si el socket no está disponible, la mensajería sigue viva
//   vía REST: las queries sondean más rápido (fallback).
// ============================================================

import { useEffect, useRef } from "react"

import { io, type Socket } from "socket.io-client"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { useChatStore } from "@/lib/chat-store"
import type { ChatMessage } from "@/lib/chat-types"

/** Re-difusión local de los eventos del socket (para salas). */
function relay(name: string, detail: unknown) {
  window.dispatchEvent(new CustomEvent(name, { detail }))
}

export function useChatEngine(userId: string | undefined): void {
  const queryClient = useQueryClient()
  const socketRef = useRef<Socket | null>(null)
  const meRef = useRef<string | undefined>(userId)
  meRef.current = userId

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    let socket: Socket | null = null
    const store = () => useChatStore.getState()

    async function connect() {
      store().setSocketStatus("connecting")
      try {
        const res = await fetch("/api/chat/token")
        if (!res.ok) throw new Error("token")
        const data = (await res.json()) as { t?: string }
        if (cancelled || !data.t) return
        socket = io("/?XTransformPort=3003", {
          path: "/",
          auth: { token: data.t },
          transports: ["websocket", "polling"],
          reconnection: true,
          reconnectionAttempts: 40,
          reconnectionDelay: 1500,
          reconnectionDelayMax: 10_000,
          timeout: 8_000,
        })
        socketRef.current = socket
        socketSingleton = socket

        socket.on("connect", () => {
          store().setSocketStatus("online")
          // Puesta al día tras reconectar (mensajes perdidos sin socket)
          void queryClient.invalidateQueries({ queryKey: ["chat"] })
        })
        socket.on("disconnect", () => store().setSocketStatus("offline"))
        socket.on("connect_error", () => store().setSocketStatus("offline"))
        socket.on("dm:auth-error", () => {
          // token caducado → reconexión con uno fresco
          socket?.disconnect()
          socket?.removeAllListeners()
          setTimeout(() => {
            if (!cancelled) void connect()
          }, 800)
        })

        socket.on("dm:presence", (p: { online?: string[] }) => {
          if (Array.isArray(p.online)) {
            store().setOnline(p.online)
            relay("alqemia:chat:presence", { online: p.online })
          }
        })

        socket.on("dm:typing", (p: { conversationId?: string; userId?: string }) => {
          if (p.conversationId && p.userId) {
            store().setTyping(p.conversationId, p.userId)
            relay("alqemia:chat:typing", { conversationId: p.conversationId, userId: p.userId })
          }
        })

        socket.on("dm:new", (p: { message?: ChatMessage; senderId?: string }) => {
          const message = p.message
          if (!message || !message.conversationId) return
          // merge en la caché de la sala (si existe y no está ya)
          queryClient.setQueryData<{ messages: ChatMessage[]; hasMore: boolean }>(
            ["chat", "messages", message.conversationId],
            (old) => {
              if (!old) return old
              if (old.messages.some((m) => m.id === message.id)) return old
              return { ...old, messages: [...old.messages, message] }
            }
          )
          void queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] })
          void queryClient.invalidateQueries({ queryKey: ["admin", "chat"] })
          relay("alqemia:chat:new", { message, senderId: p.senderId })

          // notificación cuando el chat no está a la vista
          const s = store()
          const viewing =
            s.open && s.view === "chat" && s.activeId === message.conversationId
          if (!viewing && p.senderId !== meRef.current) {
            toast(`Nuevo mensaje`, {
              description:
                message.kind === "sticker"
                  ? "Sticker"
                  : message.body.replace(/\[a:[a-z]+\]/g, "").trim().slice(0, 120) || "Emoji alquímico",
              action: {
                label: "Abrir",
                onClick: () => openChatConversationByEvent(message.conversationId),
              },
              duration: 6000,
            })
          } else if (viewing && p.senderId !== meRef.current) {
            void markRead(message.conversationId)
          }
        })

        socket.on("dm:conversation", () => {
          void queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] })
        })

        socket.on("dm:read", (p: { conversationId?: string; userId?: string; at?: string }) => {
          if (!p.conversationId || !p.userId) return
          relay("alqemia:chat:read", { ...p })
          void queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] })
        })

        socket.on("dm:delete", (p: { conversationId?: string; messageId?: string }) => {
          if (!p.conversationId || !p.messageId) return
          void queryClient.invalidateQueries({ queryKey: ["chat", "messages", p.conversationId] })
          relay("alqemia:chat:delete", { ...p })
        })
      } catch {
        store().setSocketStatus("offline")
      }
    }

    function openChatConversationByEvent(conversationId: string) {
      useChatStore.getState().openChat(conversationId)
    }

    async function markRead(conversationId: string) {
      try {
        await fetch("/api/chat/read", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ conversationId }),
        })
      } catch {
        /* el contador se recalcula al recargar la bandeja */
      }
    }

    void connect()

    return () => {
      cancelled = true
      socket?.removeAllListeners()
      socket?.disconnect()
      socketRef.current = null
      socketSingleton = null
    }
  }, [userId, queryClient])
}

// Socket singleton del motor: permite emitir "escribiendo…" desde fuera de React
let socketSingleton: Socket | null = null

/** Emite "escribiendo…" hacia los pares de la conversación. */
export function emitTyping(conversationId: string, peerIds: string[]): void {
  if (socketSingleton && socketSingleton.connected) {
    socketSingleton.emit("dm:typing", { conversationId, peerIds })
  }
}
