"use client"

// ============================================================
// CHAT ROOM — Sala de conversación del Messenger del gremio
// Burbujas (texto con emojis alquímicos + stickers), tipografía
// editable, acentos por conversación, "visto", "escribiendo…",
// eliminación de mensajes propios e historial eterno (50 en 50).
// ============================================================

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Loader2,
  Palette,
  Send,
  Smile,
  Sticker as StickerIcon,
  Trash2,
  X,
} from "lucide-react"

import { AlqText } from "@/components/alqemia/alq-emoji"
import { UserAvatar } from "@/components/alqemia/avatar"
import { Button } from "@/components/ui/button"
import { emitTyping } from "@/hooks/use-chat"
import { useMe } from "@/hooks/use-me"
import { isTyping, useChatStore } from "@/lib/chat-store"
import {
  CHAT_ACCENTS,
  CHAT_FONTS,
  CHAT_MY_BUBBLES,
  type ChatConversation,
  type ChatMessage,
} from "@/lib/chat-types"
import { STICKERS, STICKER_MAP } from "@/lib/stickers"
import { cn } from "@/lib/utils"

import { EmojiPicker } from "./emoji-picker"

const TIME_FMT = new Intl.DateTimeFormat("es", { hour: "numeric", minute: "2-digit" })
const DAY_FMT = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" })

function dayLabel(iso: string): string {
  const d = new Date(iso)
  const today = new Date()
  const yest = new Date()
  yest.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return "Hoy"
  if (d.toDateString() === yest.toDateString()) return "Ayer"
  return DAY_FMT.format(d)
}

async function fetchMessages(conversationId: string, beforeId?: string): Promise<{ messages: ChatMessage[]; hasMore: boolean }> {
  const params = new URLSearchParams({ conversationId })
  if (beforeId) params.set("beforeId", beforeId)
  const res = await fetch(`/api/chat/messages?${params.toString()}`)
  if (!res.ok) throw new Error("No se pudo cargar el historial")
  return res.json()
}

async function sendMessage(
  conversationId: string,
  kind: "text" | "sticker",
  body: string,
  via?: "support"
): Promise<ChatMessage> {
  const res = await fetch("/api/chat/messages", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ conversationId, kind, body, ...(via ? { via } : {}) }),
  })
  if (!res.ok) throw new Error("No se pudo enviar")
  const data = (await res.json()) as { message: ChatMessage }
  return data.message
}

export function ChatRoom({
  conversation,
  onBack,
  headerExtra,
  viewer = "member",
}: {
  conversation: ChatConversation
  onBack: () => void
  headerExtra?: React.ReactNode
  /** Quién mira la sala: "member" (Messenger del miembro) o "support"
  *  (bandeja del titular). Define qué burbujas se ven a la derecha
  *  (las que YO envío desde esta vista) y cuáles a la izquierda
  *  (las que me llegan) — el emisor siempre a la derecha, el receptor
  *  siempre a la izquierda, en cualquier chat y cualquier vista. */
  viewer?: "member" | "support"
}) {
  const meQuery = useMe()
  const myId = meQuery.data?.user?.id
  const queryClient = useQueryClient()

  const prefs = useChatStore((s) => s.prefs)
  const typingMap = useChatStore((s) => s.typing)
  const online = useChatStore((s) => s.online)

  const [text, setText] = useState("")
  const [pending, setPending] = useState<ChatMessage[]>([])
  const [showEmojis, setShowEmojis] = useState(false)
  const [showStickers, setShowStickers] = useState(false)
  const [showAccents, setShowAccents] = useState(false)
  const [peersReadAt, setPeersReadAt] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      conversation.participants
        .filter((p) => p.userId !== myId)
        .map((p) => [p.userId, p.lastReadAt])
    )
  )
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const lastTypingSent = useRef(0)
  const tempCounter = useRef(0)

  // ---- Participantes ----
  const peerEntry = conversation.participants.find((p) => p.userId !== myId)
  // Auto-chat (chat consigo mismo): un solo participante → el titular
  // prueba la mensajería o guarda notas personales.
  const selfEntry = peerEntry ? null : conversation.participants[0] ?? null
  const isSelfChat = !!selfEntry
  const peer = peerEntry?.user ?? null
  const peerIds = useMemo(
    () => conversation.participants.filter((p) => p.userId !== myId).map((p) => p.userId),
    [conversation.participants, myId]
  )
  const canSend = conversation.participants.some((p) => p.userId === myId)
  const peerTyping = peerEntry ? isTyping(typingMap, conversation.id, peerEntry.userId) : false
  const peerOnline = peerEntry ? online.has(peerEntry.userId) : false

  // ---- Dirección de los mensajes (QUIÉN ve qué a cada lado) ----
  // Regla universal de chat: lo que YO envío se ve a la derecha (mi
  // color) y lo que ME ENVÍAN se ve a la izquierda (otro color).
  // · Vista del MIEMBRO: mías = las que envié como miembro. En el hilo
  //   de soporte del propio titular (un solo participante), las
  //   respuestas escritas desde el PANEL (via "support") me LLEGAN →
  //   van a la izquierda, como debe ser.
  // · Vista del SOPORTE (bandeja del titular): mías = las que escribí
  //   como soporte → derecha; las del miembro → izquierda.
  const selfSupport = conversation.isSupport && conversation.participants.length === 1
  const isMine = useCallback(
    (m: ChatMessage) =>
      viewer === "support"
        ? m.via === "support"
        : m.senderId === myId && !(selfSupport && m.via === "support"),
    [viewer, myId, selfSupport]
  )
  // En la bandeja de soporte solo escribe como SOPORTE; el resto de
  // vistas escribe como miembro.
  const sendAsSupport = viewer === "support" && conversation.isSupport

  // ---- Historial (con sondeo de respaldo si no hay socket) ----
  const messagesQuery = useQuery({
    queryKey: ["chat", "messages", conversation.id],
    queryFn: () => fetchMessages(conversation.id),
    refetchInterval: () => {
      const status = useChatStore.getState().socketStatus
      return status === "online" ? 60_000 : 12_000
    },
  })

  // Combinado sin duplicados: los mensajes en vuelo (pending) desaparecen
  // en cuanto el historial los confirma (misma id) — evita keys duplicadas.
  const messages = useMemo(() => {
    const server = messagesQuery.data?.messages ?? []
    const serverIds = new Set(server.map((m) => m.id))
    const onlyPending = pending.filter((m) => !serverIds.has(m.id))
    return [...server, ...onlyPending]
  }, [messagesQuery.data?.messages, pending])

  const loadOlder = useCallback(async () => {
    const first = messagesQuery.data?.messages?.[0]
    if (!first || !messagesQuery.data?.hasMore) return
    const older = await fetchMessages(conversation.id, first.id)
    queryClient.setQueryData<{ messages: ChatMessage[]; hasMore: boolean }>(
      ["chat", "messages", conversation.id],
      (old) => {
        if (!old || !older.messages[0]) return old
        if (old.messages.some((m) => m.id === older.messages[0].id)) return old
        return { messages: [...older.messages, ...old.messages], hasMore: older.hasMore }
      }
    )
  }, [conversation.id, messagesQuery.data, queryClient])

  // ---- Marcar leído al entrar ----
  const markRead = useCallback(async () => {
    if (!canSend) return // moderación: sin lectura
    try {
      await fetch("/api/chat/read", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ conversationId: conversation.id }),
      })
      void queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] })
      void queryClient.invalidateQueries({ queryKey: ["admin", "chat"] })
    } catch {
      /* reintenta al recargar */
    }
  }, [canSend, conversation.id, queryClient])

  useEffect(() => {
    void markRead()
  }, [markRead])

  // ---- Eventos del motor en tiempo real ----
  useEffect(() => {
    const onNew = (e: Event) => {
      const d = (e as CustomEvent<{ message: ChatMessage; senderId?: string }>).detail
      if (!d.message || d.message.conversationId !== conversation.id) return
      setPending((p) => p.filter((m) => m.id !== d.message.id))
      if (d.senderId !== myId) void markRead()
    }
    const onRead = (e: Event) => {
      const d = (e as CustomEvent<{ conversationId: string; userId: string; at: string }>).detail
      if (d.conversationId !== conversation.id) return
      setPeersReadAt((prev) => ({ ...prev, [d.userId]: d.at }))
    }
    window.addEventListener("alqemia:chat:new", onNew)
    window.addEventListener("alqemia:chat:read", onRead)
    return () => {
      window.removeEventListener("alqemia:chat:new", onNew)
      window.removeEventListener("alqemia:chat:read", onRead)
    }
  }, [conversation.id, markRead, myId])

  // ---- Auto-scroll al fondo ----
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [messages.length, conversation.id])

  // ---- Enviar ----
  async function doSend(kind: "text" | "sticker", body: string) {
    if (!canSend || !myId) return
    const tempId = `tmp-${++tempCounter.current}-${Date.now()}`
    const optimistic: ChatMessage = {
      id: tempId,
      conversationId: conversation.id,
      senderId: myId,
      kind,
      body,
      via: sendAsSupport ? "support" : "member",
      createdAt: new Date().toISOString(),
      deletedAt: null,
      pending: true,
    }
    setPending((p) => [...p, optimistic])
    try {
      const saved = await sendMessage(conversation.id, kind, body, sendAsSupport ? "support" : undefined)
      setPending((p) => p.map((m) => (m.id === tempId ? saved : m)))
      void queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] })
    } catch {
      setPending((p) => p.map((m) => (m.id === tempId ? { ...m, pending: false, failed: true } : m)))
    }
  }

  function handleSend() {
    const value = text.trim()
    if (!value) return
    setText("")
    setShowEmojis(false)
    setShowStickers(false)
    void doSend("text", value)
  }

  function handleRetry(tempId: string) {
    const msg = pending.find((m) => m.id === tempId)
    if (!msg) return
    setPending((p) => p.map((m) => (m.id === tempId ? { ...m, failed: false, pending: true } : m)))
    void (async () => {
      try {
        const saved = await sendMessage(
          conversation.id,
          msg.kind,
          msg.body,
          sendAsSupport ? "support" : undefined
        )
        setPending((p) => p.map((m) => (m.id === tempId ? saved : m)))
      } catch {
        setPending((p) => p.map((m) => (m.id === tempId ? { ...m, pending: false, failed: true } : m)))
      }
    })()
  }

  async function handleDelete(msg: ChatMessage) {
    try {
      await fetch(`/api/chat/messages/${msg.id}`, { method: "DELETE" })
      void queryClient.invalidateQueries({ queryKey: ["chat", "messages", conversation.id] })
      void queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] })
    } catch {
      /* best-effort */
    }
  }

  function onInputChanged(value: string) {
    setText(value)
    const now = Date.now()
    if (now - lastTypingSent.current > 2500 && peerIds.length > 0) {
      lastTypingSent.current = now
      emitTyping(conversation.id, peerIds)
    }
  }

  // Inserta el emoji real en la posición del cursor del campo de
  // escritura: se ve al instante (sin comandos) y al enviarse viaja
  // tal cual — el chat lo pinta en tiempo real.
  function insertEmoji(emoji: string) {
    const el = inputRef.current
    if (!el) {
      onInputChanged(text + emoji)
      return
    }
    const start = el.selectionStart ?? text.length
    const end = el.selectionEnd ?? start
    const next = text.slice(0, start) + emoji + text.slice(end)
    onInputChanged(next)
    requestAnimationFrame(() => {
      el.focus()
      const pos = start + emoji.length
      el.setSelectionRange(pos, pos)
    })
  }

  // ---- Estilos personalizados ----
  const fontCss = CHAT_FONTS[prefs.fontFamily]?.css ?? CHAT_FONTS.inter.css
  const accent = prefs.convAccents[conversation.id] ?? "gold"
  const myBubble = CHAT_MY_BUBBLES[prefs.myColor] ?? CHAT_MY_BUBBLES.gold
  const accentBorder = CHAT_ACCENTS[accent] ?? CHAT_ACCENTS.gold

  const lastMine = [...messages].reverse().find((m) => isMine(m) && !m.pending)
  const lastMineSeen =
    lastMine != null &&
    Object.values(peersReadAt).some((at) => new Date(at).getTime() >= new Date(lastMine.createdAt).getTime())

  // ---- Agrupación por día ----
  const groups: { day: string; items: ChatMessage[] }[] = []
  for (const m of messages) {
    const label = dayLabel(m.createdAt)
    const last = groups[groups.length - 1]
    if (last && last.day === label) last.items.push(m)
    else groups.push({ day: label, items: [m] })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* ============ Cabecera ============ */}
      <div className="flex items-center gap-2.5 border-b border-zinc-800 bg-zinc-950/95 px-3 py-2.5">
        <button
          type="button"
          onClick={onBack}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
          aria-label="Volver a la bandeja"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="relative shrink-0">
          {peer ? (
            <UserAvatar user={peer} size="sm" className={cn("ring-1", accent === "gold" ? "ring-gold/50" : "ring-zinc-700")} />
          ) : isSelfChat && selfEntry ? (
            <UserAvatar user={selfEntry.user} size="sm" className={cn("ring-1", accent === "gold" ? "ring-gold/50" : "ring-zinc-700")} />
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gold/15 text-gold">Λ</span>
          )}
          {peerOnline && (
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-zinc-950" aria-label="En línea" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="min-w-0 truncate text-sm font-semibold text-zinc-100">
            {peer
              ? peer.name
              : isSelfChat && selfEntry
                ? conversation.isSupport
                  ? "Soporte ALQEMIA"
                  : `${selfEntry.user.name} (tú)`
                : "Soporte ALQEMIA"}
            {peer?.verified ? <Check className="ml-1 inline h-3.5 w-3.5 -translate-y-0.5 fill-sky-400 text-zinc-950" aria-label="Verificado" /> : null}
          </p>
          <p className="text-[11px] leading-tight text-zinc-500">
            {peerTyping ? (
              <span className="text-gold-bright">escribiendo…</span>
            ) : isSelfChat && !conversation.isSupport ? (
              "Nota personal · chat contigo"
            ) : peerOnline ? (
              "en línea"
            ) : conversation.isSupport ? (
              "El titular responde desde el panel"
            ) : (
              "Messenger del gremio"
            )}
          </p>
        </div>
        {headerExtra}
        <button
          type="button"
          onClick={() => setShowAccents((v) => !v)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-gold"
          aria-label="Personalizar este chat"
          title="Personalizar este chat"
        >
          <Palette className="h-4 w-4" />
        </button>
      </div>

      {/* Popover de acento por conversación */}
      {showAccents && (
        <div className="border-b border-zinc-800 bg-zinc-900/60 px-4 py-2.5">
          <p className="mb-2 text-[11px] font-medium text-zinc-400">Acento de este chat</p>
          <div className="flex flex-wrap gap-2">
            {Object.keys(CHAT_ACCENTS).map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => {
                  useChatStore.getState().setConvAccent(conversation.id, color)
                  setShowAccents(false)
                }}
                className={cn(
                  "h-7 w-7 rounded-full transition-transform hover:scale-110",
                  color === "gold" && "bg-gold",
                  color === "emerald" && "bg-emerald-500",
                  color === "rose" && "bg-rose-500",
                  color === "orange" && "bg-orange-500",
                  color === "violet" && "bg-violet-500",
                  accent === color && "ring-2 ring-white ring-offset-2 ring-offset-zinc-900"
                )}
                aria-label={`Acento ${color}`}
                title={`Acento ${color}`}
              />
            ))}
          </div>
        </div>
      )}

      {/* ============ Mensajes ============ */}
      <div
        ref={scrollRef}
        className="thin-scrollbar min-h-0 flex-1 space-y-1 overflow-y-auto bg-zinc-950/40 px-3 py-3"
        role="log"
        aria-label="Historial de mensajes"
      >
        {messagesQuery.data?.hasMore ? (
          <button
            type="button"
            onClick={() => void loadOlder()}
            className="mx-auto mb-2 block rounded-full border border-zinc-700 px-3 py-1 text-[11px] text-zinc-400 transition-colors hover:border-gold/40 hover:text-gold-bright"
          >
            Cargar mensajes anteriores
          </button>
        ) : null}

        {groups.length === 0 && !messagesQuery.isLoading ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <span className="text-3xl">Λ</span>
            <p className="text-sm text-zinc-500">
              Todavía no hay mensajes. Rompe el hielo con un saludo o un sticker.
            </p>
          </div>
        ) : null}

        {groups.map((group) => (
          <div key={group.day + group.items[0].id} className="space-y-1">
            <div className="flex justify-center py-1">
              <span className="rounded-full bg-zinc-900/90 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-400">
                {group.day}
              </span>
            </div>
            {group.items.map((m) => {
              const mine = isMine(m)
              if (m.kind === "sticker" && !m.deletedAt) {
                const sticker = STICKER_MAP[m.body]
                return (
                  <div key={m.id} className={cn("flex w-full", mine ? "justify-end" : "justify-start")}>
                    <div className="max-w-[64%] space-y-0.5">
                      <img
                        src={sticker?.file ?? "/images/stickers/sol.png"}
                        alt={`Sticker ${sticker?.name ?? m.body}`}
                        className="h-32 w-32 rounded-2xl object-cover ring-1 ring-gold/20 sm:h-36 sm:w-36"
                      />
                      <p className={cn("text-[10px] text-zinc-500", mine ? "text-right" : "")}>
                        {TIME_FMT.format(new Date(m.createdAt))}
                      </p>
                    </div>
                  </div>
                )
              }
              return (
                <div
                  key={m.id}
                  className={cn(
                    "group flex w-full items-end gap-1.5",
                    mine ? "justify-end" : "justify-start"
                  )}
                >
                  {mine && !m.deletedAt && !m.pending && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(m)}
                      className="mb-1 hidden h-6 w-6 shrink-0 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:text-red-400 group-hover:flex max-sm:flex"
                      aria-label="Borrar mensaje"
                      title="Borrar mensaje"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <div
                    className={cn(
                      "relative max-w-[78%] rounded-2xl px-3 py-2 leading-relaxed shadow-sm sm:max-w-[70%]",
                      mine
                        ? cn("rounded-br-md", m.pending ? "opacity-60" : "", myBubble)
                        : cn("rounded-bl-md border-l-2 bg-zinc-800 text-zinc-100", accentBorder),
                      m.failed && "border-2 border-red-500/60"
                    )}
                    style={{ fontFamily: fontCss, fontSize: `${prefs.fontSize}px` }}
                  >
                    {m.deletedAt ? (
                      <span className="italic opacity-70">Mensaje eliminado</span>
                    ) : (
                      <span className="whitespace-pre-wrap break-words">
                        <AlqText text={m.body} />
                      </span>
                    )}
                    <span
                      className={cn(
                        "ml-2 inline-flex select-none items-center gap-0.5 align-bottom text-[10px] tabular-nums",
                        mine ? "opacity-70" : "text-zinc-500"
                      )}
                    >
                      {TIME_FMT.format(new Date(m.createdAt))}
                      {mine && m.failed && <X className="h-3 w-3 text-red-400" aria-hidden />}
                      {mine && m.pending && <Loader2 className="h-3 w-3 animate-spin" aria-hidden />}
                      {mine && !m.pending && !m.failed && lastMine && m.id === lastMine.id && (
                        lastMineSeen ? (
                          <CheckCheck className="h-3 w-3" aria-label="Visto" />
                        ) : (
                          <Check className="h-3 w-3 opacity-80" aria-label="Enviado" />
                        )
                      )}
                    </span>
                  </div>
                  {mine && m.failed && (
                    <button
                      type="button"
                      onClick={() => handleRetry(m.id)}
                      className="mb-1 h-6 shrink-0 rounded-lg border border-red-500/50 px-2 text-[10px] font-medium text-red-300 hover:bg-red-500/10"
                    >
                      Reintentar
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        ))}

        {peerTyping && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-md border-l-2 border-zinc-700 bg-zinc-800 px-3.5 py-2.5">
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-500 [animation-delay:120ms]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-500 [animation-delay:240ms]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-500 [animation-delay:360ms]" />
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ============ Escritura ============ */}
      {canSend ? (
        <div className="relative border-t border-zinc-800 bg-zinc-950/95 p-2.5">
          {/* Panel de emojis reales (tipo WhatsApp, con la estética del gremio) */}
          {showEmojis && (
            <div className="absolute bottom-full left-2 mb-2 w-[min(94%,336px)]">
              <EmojiPicker
                onPick={(emoji) => {
                  insertEmoji(emoji)
                }}
              />
            </div>
          )}
          {/* Panel de stickers */}
          {showStickers && (
            <div className="thin-scrollbar absolute bottom-full right-2 mb-2 max-h-[min(340px,60dvh)] w-[min(92%,340px)] overflow-y-auto rounded-xl border border-zinc-700 bg-zinc-900 p-2 shadow-2xl">
              <div className="grid grid-cols-4 gap-2">
                {STICKERS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    title={`Enviar sticker ${s.name}`}
                    aria-label={`Enviar sticker ${s.name}`}
                    onClick={() => {
                      setShowStickers(false)
                      void doSend("sticker", s.id)
                    }}
                    className="aspect-square overflow-hidden rounded-lg ring-1 ring-zinc-700 transition-all hover:ring-gold/60"
                  >
                    <img src={s.file} alt="" className="h-full w-full object-cover" loading="lazy" />
                  </button>
                ))}
              </div>
            </div>
          )}
          {(showEmojis || showStickers) && (
            <button
              type="button"
              onClick={() => {
                setShowEmojis(false)
                setShowStickers(false)
              }}
              className="absolute inset-0 -z-10"
              aria-label="Cerrar paneles"
              tabIndex={-1}
            />
          )}
          <div className="flex items-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                setShowStickers((v) => !v)
                setShowEmojis(false)
              }}
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors",
                showStickers ? "bg-gold/15 text-gold-bright" : "text-zinc-500 hover:bg-zinc-800 hover:text-gold"
              )}
              aria-label="Stickers del gremio"
              title="Stickers del gremio"
            >
              <StickerIcon className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowEmojis((v) => !v)
                setShowStickers(false)
              }}
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors",
                showEmojis ? "bg-gold/15 text-gold-bright" : "text-zinc-500 hover:bg-zinc-800 hover:text-gold"
              )}
              aria-label="Emojis"
              title="Emojis"
            >
              <Smile className="h-5 w-5" />
            </button>
            <textarea
              ref={inputRef}
              value={text}
              onChange={(e) => onInputChanged(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  handleSend()
                }
              }}
              rows={1}
              placeholder="Escribe un mensaje…"
              aria-label="Escribe un mensaje"
              className="thin-scrollbar max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-gold/50 focus:outline-none"
              style={{ fontFamily: fontCss, fontSize: `${prefs.fontSize}px` }}
            />
            <Button
              size="icon"
              onClick={handleSend}
              disabled={!text.trim()}
              aria-label="Enviar mensaje"
              className="h-10 w-10 shrink-0 rounded-xl bg-gradient-to-b from-gold-bright to-gold-deep text-zinc-950 hover:opacity-90"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : (
        <div className="border-t border-zinc-800 bg-zinc-950/95 px-4 py-3 text-center">
          <p className="text-xs text-zinc-500">
            Vista de moderación (solo lectura): no eres parte de esta conversación.
          </p>
        </div>
      )}
    </div>
  )
}
