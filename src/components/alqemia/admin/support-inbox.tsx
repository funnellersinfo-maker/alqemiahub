"use client"

// ============================================================
// SOPORTE (Panel Admin) — Bandeja del titular
// · Hilos de Soporte: consultas de los miembros → respuestas
//   directas del titular en la misma sala del Messenger.
// · Toda la comunidad: TODOS los chats entre miembros con
//   historial completo (moderación en solo lectura).
// ============================================================

import { useState } from "react"

import { useQuery } from "@tanstack/react-query"
import { LifeBuoy, Loader2, ShieldCheck, Users } from "lucide-react"

import { UserAvatar } from "@/components/alqemia/avatar"
import { ChatRoom } from "@/components/alqemia/messenger/chat-room"
import { useMe } from "@/hooks/use-me"
import type { ChatConversation } from "@/lib/chat-types"
import { timeAgo } from "@/lib/time"
import { cn } from "@/lib/utils"

async function fetchAdminChat(mode: "support" | "all"): Promise<{ conversations: ChatConversation[] }> {
  const res = await fetch(`/api/admin/chat?mode=${mode}`)
  if (!res.ok) throw new Error("No se pudo cargar la bandeja")
  return res.json()
}

export function SupportInbox() {
  const [mode, setMode] = useState<"support" | "all">("support")
  const [active, setActive] = useState<ChatConversation | null>(null)
  const meQuery = useMe()
  const myId = meQuery.data?.user?.id

  const query = useQuery({
    queryKey: ["admin", "chat", mode],
    queryFn: () => fetchAdminChat(mode),
    refetchInterval: () => (active ? 15_000 : 30_000),
  })
  const conversations = query.data?.conversations ?? []

  // Conversación activa: se refresca con la última versión de la lista
  const activeConversation = active
    ? (conversations.find((c) => c.id === active.id) ?? active)
    : null

  if (activeConversation) {
    return (
      <div className="mx-auto flex h-[min(640px,calc(100dvh-230px))] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
        <ChatRoom
          key={activeConversation.id}
          conversation={activeConversation}
          onBack={() => setActive(null)}
          viewer="support"
          headerExtra={
            <span className="mr-1 hidden shrink-0 rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[10px] font-semibold text-gold-bright sm:block">
              {mode === "support" ? "Soporte" : "Moderación"}
            </span>
          }
        />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Selector de bandeja */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setMode("support")}
          className={cn(
            "flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
            mode === "support"
              ? "border-gold/60 bg-gold/10 text-gold-bright"
              : "border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
          )}
        >
          <LifeBuoy className="h-3.5 w-3.5" aria-hidden />
          Soporte (consultas)
        </button>
        <button
          type="button"
          onClick={() => setMode("all")}
          className={cn(
            "flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
            mode === "all"
              ? "border-gold/60 bg-gold/10 text-gold-bright"
              : "border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
          )}
        >
          <Users className="h-3.5 w-3.5" aria-hidden />
          Toda la comunidad
        </button>
      </div>

      {/* Lista */}
      <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
        {query.isLoading ? (
          <div className="flex items-center justify-center py-14">
            <Loader2 className="h-6 w-6 animate-spin text-gold" aria-hidden />
          </div>
        ) : query.data?.conversations.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gold/10 text-gold">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <p className="max-w-sm text-sm text-zinc-400">
              {mode === "support"
                ? "Aún nadie te ha escrito por Soporte. Cuando un miembro te escriba, su consulta aparecerá aquí con su historial completo."
                : "Todavía no hay conversaciones entre los miembros del gremio."}
            </p>
          </div>
        ) : (
          <ul className="thin-scrollbar max-h-[calc(100dvh-320px)] divide-y divide-zinc-900 overflow-y-auto">
            {conversations.map((c) => {
              // El "otro" = primer participante que no sea el titular
              const peer = c.participants.find((p) => p.userId !== myId)?.user ?? null
              const preview =
                c.lastMessage == null
                  ? "Sin mensajes"
                  : c.lastMessage.deletedAt
                    ? "Mensaje eliminado"
                    : c.lastMessage.kind === "sticker"
                      ? "Sticker"
                      : c.lastMessage.body.replace(/\[a:[a-z]+\]/g, "").trim() || "Emoji alquímico"
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setActive(c)}
                    className={cn(
                      "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-zinc-900/70",
                      c.unread > 0 && "bg-gold/[0.04]"
                    )}
                  >
                    {peer ? (
                      <UserAvatar user={peer} size="md" />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold">
                        <ShieldCheck className="h-5 w-5" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="min-w-0 truncate text-sm font-semibold text-zinc-100">
                          {mode === "support"
                            ? (peer?.name ?? "Miembro") + (peer?.role === "ADMIN" ? " · titular" : "")
                            : c.participants
                                .filter((p) => p.userId !== myId)
                                .map((p) => p.user.name)
                                .join(" ↔ ") || "Miembros"}
                        </p>
                        <span className="shrink-0 text-[10px] text-zinc-500">
                          {c.lastMessageAt ? timeAgo(c.lastMessageAt) : "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate text-xs text-zinc-500">
                          {/* En soporte: "Tú" solo lo escrito como SOPORTE;
                              en moderación: lo enviado por el titular. */}
                          {(mode === "support"
                            ? c.lastMessage?.via === "support"
                            : c.lastMessage?.senderId === myId)
                            ? "Tú: "
                            : ""}
                          {preview}
                        </p>
                        {c.unread > 0 && (
                          <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-gold px-1.5 text-[10px] font-bold text-zinc-950">
                            {c.unread > 99 ? "99+" : c.unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-zinc-500">
        Cada consulta guarda su historial eterno en la nube: ciérrala cuando quieras y retómala
        donde la dejaste. En «Toda la comunidad» ves los chats entre miembros en modo moderación
        (solo lectura) para velar por el gremio.
      </p>
    </div>
  )
}
