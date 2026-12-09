"use client"

// ============================================================
// MESSENGER — Mensajería interna del gremio (tipo Messenger/DM)
// Botón flotante + ventana: bandeja, sala, nuevo chat y ajustes
// de tipografía. Móvil: pantalla completa; escritorio: flotante.
// El motor (socket) vive aquí: el resto del Hub habla por eventos
// (alqemia:open-chat / alqemia:open-conversation).
// ============================================================

import { useCallback, useEffect, useState } from "react"

import { useQuery } from "@tanstack/react-query"
import {
  Loader2,
  MessageCircle,
  Search,
  Settings2,
  ShieldCheck,
  Sparkle,
  SquarePen,
  X,
  Zap,
} from "lucide-react"
import { toast } from "sonner"

import { UserAvatar } from "@/components/alqemia/avatar"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { useChatEngine } from "@/hooks/use-chat"
import { useMe } from "@/hooks/use-me"
import { useChatStore } from "@/lib/chat-store"
import { useAppStore } from "@/lib/store"
import {
  CHAT_FONTS,
  CHAT_MY_BUBBLES,
  type ChatConversation,
  type ChatMember,
} from "@/lib/chat-types"
import { timeAgo } from "@/lib/time"
import { cn } from "@/lib/utils"
import { ChatRoom } from "./chat-room"

async function fetchConversations(): Promise<{ conversations: ChatConversation[] }> {
  const res = await fetch("/api/chat/conversations")
  if (!res.ok) throw new Error("bandeja")
  return res.json()
}

async function fetchMembers(): Promise<{ members: ChatMember[] }> {
  const res = await fetch("/api/chat/members")
  if (!res.ok) throw new Error("miembros")
  return res.json()
}

/** Fila de una conversación en la bandeja. */
function ConversationRow({
  conversation,
  myId,
  onClick,
}: {
  conversation: ChatConversation
  myId: string | undefined
  onClick: () => void
}) {
  const peer = conversation.participants.find((p) => p.userId !== myId)?.user ?? null
  const online = useChatStore((s) => (peer ? s.online.has(peer.id) : false))
  const preview =
    conversation.lastMessage == null
      ? "Sin mensajes todavía"
      : conversation.lastMessage.deletedAt
        ? "Mensaje eliminado"
        : conversation.lastMessage.kind === "sticker"
          ? "Sticker"
          : conversation.lastMessage.body.replace(/\[a:[a-z]+\]/g, "").trim() || "Emoji alquímico"
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-zinc-900",
        conversation.unread > 0 && "bg-gold/[0.04]"
      )}
    >
      <div className="relative shrink-0">
        {peer ? (
          <UserAvatar user={peer} size="md" />
        ) : (
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gold/15 text-gold">
            <ShieldCheck className="h-5 w-5" />
          </span>
        )}
        {online && (
          <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-zinc-950" aria-label="En línea" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="min-w-0 truncate text-sm font-semibold text-zinc-100">
            {conversation.isSupport && !peer ? "Soporte ALQEMIA" : peer?.name ?? "Miembro"}
          </p>
          <span className="shrink-0 text-[10px] text-zinc-500">
            {conversation.lastMessageAt ? timeAgo(conversation.lastMessageAt) : ""}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className={cn("min-w-0 truncate text-xs", conversation.unread > 0 ? "font-medium text-zinc-300" : "text-zinc-500")}>
            {conversation.isSupport && !peer ? "Escribe al titular · " : ""}
            {preview}
          </p>
          {conversation.unread > 0 && (
            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-gold px-1.5 text-[10px] font-bold text-zinc-950">
              {conversation.unread > 99 ? "99+" : conversation.unread}
            </span>
          )}
        </div>
      </div>
    </button>
  )
}

export function Messenger() {
  const meQuery = useMe()
  const myId = meQuery.data?.user?.id

  // Motor en tiempo real (socket + caché + toasts)
  useChatEngine(myId)

  const view = useChatStore((s) => s.view)
  const open = useChatStore((s) => s.open)
  // El panel interno del titular no lleva Messenger: la burbuja y la
  // ventana viven solo en la parte externa del Hub.
  const appView = useAppStore((s) => s.view)
  const inAdminPanel = appView === "admin"

  useEffect(() => {
    if (inAdminPanel) useChatStore.getState().closeAll()
  }, [inAdminPanel])
  const activeId = useChatStore((s) => s.activeId)
  const openingUserId = useChatStore((s) => s.openingUserId)
  const socketStatus = useChatStore((s) => s.socketStatus)
  const prefs = useChatStore((s) => s.prefs)
  const online = useChatStore((s) => s.online)

  const [search, setSearch] = useState("")
  const [seedConv, setSeedConv] = useState<ChatConversation | null>(null)

  const conversationsQuery = useQuery({
    queryKey: ["chat", "conversations"],
    queryFn: fetchConversations,
    enabled: !!myId,
    refetchInterval: () => (useChatStore.getState().socketStatus === "online" ? 60_000 : 12_000),
  })
  const conversations = conversationsQuery.data?.conversations ?? []

  const membersQuery = useQuery({
    queryKey: ["chat", "members"],
    queryFn: fetchMembers,
    enabled: !!myId && view === "new",
    staleTime: 60_000,
  })

  // ---- Contratos globales del Hub ----
  const openWithUser = useCallback(
    async (userId: string) => {
      useChatStore.getState().setOpeningUser(userId)
      useChatStore.getState().setOpen(true)
      try {
        const res = await fetch("/api/chat/conversations", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ userId }),
        })
        if (!res.ok) throw new Error()
        const data = (await res.json()) as { conversation: ChatConversation }
        setSeedConv(data.conversation)
        useChatStore.getState().openChat(data.conversation.id)
        void conversationsQuery.refetch()
      } catch {
        toast.error("No se pudo abrir el chat. Intenta de nuevo.")
        useChatStore.getState().setOpeningUser(null)
        useChatStore.getState().setView("list")
      }
    },
    [conversationsQuery]
  )

  const openSupport = useCallback(async () => {
    const existing = conversations.find((c) => c.isSupport)
    if (existing) {
      useChatStore.getState().openChat(existing.id)
      return
    }
    useChatStore.getState().setOpeningUser("support")
    useChatStore.getState().setOpen(true)
    try {
      const res = await fetch("/api/chat/conversations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ support: true }),
      })
      if (!res.ok) throw new Error()
      const data = (await res.json()) as { conversation: ChatConversation }
      setSeedConv(data.conversation)
      useChatStore.getState().openChat(data.conversation.id)
      void conversationsQuery.refetch()
    } catch {
      toast.error("No se pudo abrir el soporte ahora")
      useChatStore.getState().setOpeningUser(null)
      useChatStore.getState().setView("list")
    }
  }, [conversations, conversationsQuery])

  useEffect(() => {
    const onOpenChat = (e: Event) => {
      const userId = (e as CustomEvent<string>).detail
      // También se permite abrir chat con uno mismo (prueba interna)
      if (typeof userId === "string" && userId) void openWithUser(userId)
    }
    const onOpenConversation = (e: Event) => {
      const conversationId = (e as CustomEvent<string>).detail
      if (typeof conversationId !== "string") return
      const found = conversations.find((c) => c.id === conversationId)
      if (found) useChatStore.getState().openChat(conversationId)
      else void conversationsQuery.refetch().then(() => {
        useChatStore.getState().openChat(conversationId)
      })
    }
    window.addEventListener("alqemia:open-chat", onOpenChat)
    window.addEventListener("alqemia:open-conversation", onOpenConversation)
    return () => {
      window.removeEventListener("alqemia:open-chat", onOpenChat)
      window.removeEventListener("alqemia:open-conversation", onOpenConversation)
    }
  }, [myId, openWithUser, conversations, conversationsQuery])

  if (!myId) return null

  // ---- Datos derivados ----
  const unreadTotal = conversations.reduce((acc, c) => acc + c.unread, 0)
  const supportConv = conversations.find((c) => c.isSupport) ?? null
  const regular = conversations.filter((c) => !c.isSupport)
  const activeConversation =
    conversations.find((c) => c.id === activeId) ??
    (seedConv && seedConv.id === activeId ? seedConv : null)

  const members = (membersQuery.data?.members ?? []).filter((m) => m.id !== myId)
  const filtered =
    search.trim() === ""
      ? members
      : members.filter((m) => m.name.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <>
      {/* ============ BOTÓN FLOTANTE (siempre visible) ============ */}
      {/* Toque mágico: flotado de 1.5 px (≈2 %) y estrellitas
          diminutas (8 px) que titilan muy suave alrededor. */}
      {!open && !inAdminPanel && (
        <div className="fixed right-4 z-[70] bottom-[calc(78px+env(safe-area-inset-bottom))] lg:bottom-6">
          <button
            type="button"
            onClick={() => {
              useChatStore.getState().setOpen(true)
              useChatStore.getState().setView("list")
            }}
            aria-label="Abrir la mensajería del gremio"
            className={cn(
              "animate-chat-bob relative flex items-center justify-center rounded-full",
              "bg-gradient-to-b from-gold-bright to-gold-deep text-zinc-950 shadow-[0_10px_30px_-6px_rgba(217,164,65,0.55)] ring-1 ring-gold/60",
              "transition-transform hover:scale-105 active:scale-95"
            )}
            style={{ height: 54, width: 54 }}
          >
            <MessageCircle className="h-6 w-6" />
            {unreadTotal > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-zinc-950">
                {unreadTotal > 99 ? "99+" : unreadTotal}
              </span>
            )}
          </button>
          {/* Estrellitas mágicas (decorativas, muy sutiles) */}
          <Sparkle
            aria-hidden
            className="animate-chat-star pointer-events-none absolute -top-1 right-1 h-2 w-2 text-gold-bright"
            style={{ animationDelay: "0s" }}
          />
          <Sparkle
            aria-hidden
            className="animate-chat-star pointer-events-none absolute -left-1 top-3 h-1.5 w-1.5 text-gold-bright"
            style={{ animationDelay: "1.4s" }}
          />
          <Sparkle
            aria-hidden
            className="animate-chat-star pointer-events-none absolute -bottom-0.5 left-4 h-1.5 w-1.5 text-gold"
            style={{ animationDelay: "2.6s" }}
          />
          <Sparkle
            aria-hidden
            className="animate-chat-star pointer-events-none absolute -right-0.5 top-8 h-1 w-1 text-gold"
            style={{ animationDelay: "3.3s" }}
          />
        </div>
      )}

      {/* ============ VENTANA DEL MESSENGER ============ */}
      {open && !inAdminPanel && (
        <div
          role="dialog"
          aria-label="Mensajería del gremio"
          className={cn(
            "fixed z-50 flex flex-col overflow-hidden bg-zinc-950 text-zinc-200",
            "inset-0",
            "sm:inset-auto sm:bottom-24 sm:right-6 sm:h-[min(580px,calc(100dvh-120px))] sm:w-[min(400px,92vw)] sm:rounded-2xl sm:border sm:border-zinc-800 sm:shadow-[0_24px_70px_-18px_rgba(0,0,0,0.9)]"
          )}
        >
          {/* ---------- VISTA: SALA DE CHAT ---------- */}
          {view === "chat" ? (
            activeConversation ? (
              <ChatRoom
                key={activeConversation.id}
                conversation={activeConversation}
                onBack={() => {
                  setSeedConv(null)
                  useChatStore.getState().setView("list")
                  void conversationsQuery.refetch()
                }}
              />
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 text-zinc-500">
                <Loader2 className="h-6 w-6 animate-spin text-gold" aria-hidden />
                <p className="text-sm">Abriendo la conversación…</p>
                <Button variant="ghost" size="sm" onClick={() => useChatStore.getState().closeAll()}>
                  Cerrar
                </Button>
              </div>
            )
          ) : null}

          {/* ---------- VISTA: BANDEJA ---------- */}
          {view === "list" && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-center gap-2 border-b border-zinc-800 bg-zinc-950/95 px-4 py-3">
                <MessageCircle className="h-5 w-5 shrink-0 text-gold" aria-hidden />
                <h2 className="min-w-0 flex-1 truncate text-base font-semibold text-zinc-100">
                  Mensajes
                </h2>
                <span
                  className={cn(
                    "flex shrink-0 items-center gap-1 text-[10px] font-medium",
                    socketStatus === "online" ? "text-emerald-400" : socketStatus === "connecting" ? "text-zinc-500" : "text-zinc-600"
                  )}
                  title={
                    socketStatus === "online"
                      ? "Tiempo real activo"
                      : "Sin tiempo real: refrescando cada pocos segundos"
                  }
                >
                  <Zap className="h-3 w-3" aria-hidden />
                  {socketStatus === "online" ? "vivo" : socketStatus === "connecting" ? "…" : "nube"}
                </span>
                <button
                  type="button"
                  onClick={() => useChatStore.getState().setView("new")}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-gold"
                  aria-label="Nuevo chat"
                  title="Nuevo chat"
                >
                  <SquarePen className="h-4.5 w-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => useChatStore.getState().setView("settings")}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-gold"
                  aria-label="Tipografía y apariencia"
                  title="Tipografía y apariencia"
                >
                  <Settings2 className="h-4.5 w-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => useChatStore.getState().closeAll()}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-white"
                  aria-label="Cerrar la mensajería"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto p-2">
                {conversationsQuery.isLoading ? (
                  <div className="flex flex-1 items-center justify-center py-10">
                    <Loader2 className="h-6 w-6 animate-spin text-gold" aria-hidden />
                  </div>
                ) : (
                  <>
                    {/* Soporte: siempre primero */}
                    {supportConv ? (
                      <ConversationRow
                        conversation={supportConv}
                        myId={myId}
                        onClick={() => useChatStore.getState().openChat(supportConv.id)}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => void openSupport()}
                        className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-zinc-900"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold ring-1 ring-gold/40">
                          <ShieldCheck className="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-gold-bright">
                            Soporte ALQEMIA
                          </span>
                          <span className="block truncate text-xs text-zinc-500">
                            Consultas al titular · responde desde el panel
                          </span>
                        </span>
                      </button>
                    )}

                    {openingUserId === "support" && (
                      <div className="flex items-center gap-2 px-3 py-2 text-xs text-zinc-500">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-gold" aria-hidden />
                        Abriendo el soporte…
                      </div>
                    )}

                    {regular.length > 0 && (
                      <div className="my-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-zinc-600">
                        Conversaciones
                      </div>
                    )}
                    {regular.map((c) => (
                      <ConversationRow
                        key={c.id}
                        conversation={c}
                        myId={myId}
                        onClick={() => useChatStore.getState().openChat(c.id)}
                      />
                    ))}

                    {conversations.length === 0 && openingUserId !== "support" && (
                      <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gold/10 text-2xl text-gold">
                          Λ
                        </span>
                        <p className="text-sm text-zinc-400">
                          Tu bandeja está vacía. Escribe a un miembro desde su perfil o abre un
                          nuevo chat.
                        </p>
                        <Button size="sm" onClick={() => useChatStore.getState().setView("new")}>
                          <SquarePen aria-hidden />
                          Nuevo chat
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* ---------- VISTA: NUEVO CHAT ---------- */}
          {view === "new" && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-center gap-2 border-b border-zinc-800 bg-zinc-950/95 px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => useChatStore.getState().setView("list")}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
                  aria-label="Volver"
                >
                  <X className="h-5 w-5" />
                </button>
                <div className="relative min-w-0 flex-1">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600" aria-hidden />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar miembro del gremio…"
                    aria-label="Buscar miembro"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-gold/50 focus:outline-none"
                  />
                </div>
              </div>
              <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto p-2">
                {membersQuery.isLoading ? (
                  <div className="flex flex-1 items-center justify-center py-10">
                    <Loader2 className="h-6 w-6 animate-spin text-gold" aria-hidden />
                  </div>
                ) : filtered.length === 0 ? (
                  <p className="px-4 py-10 text-center text-sm text-zinc-500">
                    {search.trim() === "" ? "No hay miembros que puedas escribir." : "Sin resultados."}
                  </p>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void openSupport()}
                      className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-zinc-900"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold ring-1 ring-gold/40">
                        <ShieldCheck className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-gold-bright">Soporte ALQEMIA</span>
                        <span className="block truncate text-xs text-zinc-500">Escríbele al titular directamente</span>
                      </span>
                    </button>
                    <div className="my-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-zinc-600">
                      Miembros
                    </div>
                    {filtered.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setSearch("")
                          void openWithUser(m.id)
                        }}
                        className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-zinc-900"
                      >
                        <div className="relative shrink-0">
                          <UserAvatar user={m} size="md" />
                          {online.has(m.id) && (
                            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-zinc-950" aria-label="En línea" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="min-w-0 truncate text-sm font-medium text-zinc-100">{m.name}</p>
                          <p className="text-[11px] text-zinc-500">
                            {m.role === "ADMIN" ? "Titular del gremio" : `Activo ${timeAgo(m.lastActiveAt)}`}
                          </p>
                        </div>
                      </button>
                    ))}
                  </>
                )}
              </div>
            </div>
          )}

          {/* ---------- VISTA: AJUSTES (tipografía editable) ---------- */}
          {view === "settings" && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-center gap-2 border-b border-zinc-800 bg-zinc-950/95 px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => useChatStore.getState().setView("list")}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
                  aria-label="Volver"
                >
                  <X className="h-5 w-5" />
                </button>
                <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-100">
                  Tipografía y apariencia
                </h2>
              </div>

              <div className="thin-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
                {/* Tamaño de letra */}
                <div>
                  <div className="mb-2 flex items-baseline justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                      Tamaño de letra
                    </p>
                    <p className="text-xs font-bold text-gold-bright">{prefs.fontSize}px</p>
                  </div>
                  <Slider
                    value={[prefs.fontSize]}
                    min={13}
                    max={20}
                    step={1}
                    onValueChange={(v) => useChatStore.getState().setPrefs({ fontSize: v[0] ?? 15 })}
                    aria-label="Tamaño de la letra del chat"
                  />
                  <p className="mt-1.5 rounded-xl bg-zinc-900 px-3 py-2 text-zinc-300" style={{ fontSize: `${prefs.fontSize}px` }}>
                    Así se leerán tus mensajes.
                  </p>
                </div>

                {/* Familia tipográfica */}
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">
                    Tipografía
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {Object.entries(CHAT_FONTS).map(([id, font]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => useChatStore.getState().setPrefs({ fontFamily: id })}
                        className={cn(
                          "rounded-xl border px-3 py-2.5 text-left text-sm transition-colors",
                          prefs.fontFamily === id
                            ? "border-gold/60 bg-gold/10 text-gold-bright"
                            : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700"
                        )}
                      >
                        <span className="block font-semibold" style={{ fontFamily: font.css }}>
                          {font.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Color de mis burbujas */}
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">
                    Color de tus burbujas
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {Object.keys(CHAT_MY_BUBBLES).map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => useChatStore.getState().setPrefs({ myColor: color })}
                        className={cn(
                          "rounded-full px-3 py-1.5 text-xs font-semibold transition-transform hover:scale-105",
                          CHAT_MY_BUBBLES[color],
                          prefs.myColor === color && "ring-2 ring-white ring-offset-2 ring-offset-zinc-950"
                        )}
                      >
                        {color === "gold" ? "Dorado" : color === "emerald" ? "Esmeralda" : color === "rose" ? "Rosa" : color === "orange" ? "Ámbar" : color === "violet" ? "Violeta" : "Grafito"}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                    Cada conversación se puede personalizar aún más con su propio acento
                    (botón <Palette className="mx-0.5 inline h-3 w-3" aria-hidden /> dentro del chat).
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    useChatStore.getState().setPrefs({ fontSize: 15, fontFamily: "inter", myColor: "gold" })
                    toast.success("Apariencia restablecida")
                  }}
                  className="w-full rounded-xl border border-zinc-800 px-3 py-2.5 text-xs font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-200"
                >
                  Restablecer la apariencia
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  )
}

function Palette({ className, ...props }: { className?: string } & React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className} {...props} aria-hidden>
      <path d="M12 3a9 9 0 0 0 0 18h1.5a2 2 0 0 0 2-2 2 2 0 0 1 2-2H19a2 2 0 0 0 2-2 9 9 0 0 0-9-9Z" />
      <circle cx="7.5" cy="11.5" r="1" />
      <circle cx="11" cy="7.5" r="1" />
      <circle cx="15.5" cy="8.5" r="1" />
    </svg>
  )
}
