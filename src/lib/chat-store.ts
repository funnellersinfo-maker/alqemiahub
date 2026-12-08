"use client"

// ============================================================
// CHAT STORE — Estado global del Messenger (Zustand)
// Ventana, vistas, presencia, "escribiendo…", tipografía editable
// y personalización por conversación (persistidas en el equipo).
// ============================================================

import { create } from "zustand"

import {
  CHAT_DEFAULT_PREFS,
  type ChatConversation,
  type ChatPrefs,
} from "@/lib/chat-types"

const PREFS_KEY = "alqemia-chat-prefs-v1"

function loadPrefs(): ChatPrefs {
  if (typeof window === "undefined") return CHAT_DEFAULT_PREFS
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (!raw) return CHAT_DEFAULT_PREFS
    const saved = JSON.parse(raw) as Partial<ChatPrefs>
    return {
      ...CHAT_DEFAULT_PREFS,
      fontSize: typeof saved.fontSize === "number" ? saved.fontSize : 15,
      fontFamily: typeof saved.fontFamily === "string" ? saved.fontFamily : "inter",
      myColor: typeof saved.myColor === "string" ? saved.myColor : "gold",
      convAccents: saved.convAccents && typeof saved.convAccents === "object" ? saved.convAccents : {},
    }
  } catch {
    return CHAT_DEFAULT_PREFS
  }
}

function savePrefs(prefs: ChatPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    /* almacenamiento no disponible */
  }
}

export type ChatView = "list" | "chat" | "new" | "settings"
export type SocketStatus = "connecting" | "online" | "offline"

interface ChatState {
  /** ¿Ventana del messenger abierta? */
  open: boolean
  view: ChatView
  activeId: string | null
  /** Cargando el chat con un usuario (contrato alqemia:open-chat) */
  openingUserId: string | null
  socketStatus: SocketStatus
  online: Set<string>
  /** `${conversationId}:${userId}` → hasta cuándo se muestra "escribiendo…" */
  typing: Record<string, number>
  prefs: ChatPrefs

  setOpen: (open: boolean) => void
  setView: (view: ChatView) => void
  openChat: (conversationId: string) => void
  closeAll: () => void
  openWithUser: (userId: string) => Promise<void>
  setOpeningUser: (userId: string | null) => void
  setSocketStatus: (status: SocketStatus) => void
  setOnline: (ids: string[]) => void
  setTyping: (conversationId: string, userId: string) => void
  setPrefs: (patch: Partial<Omit<ChatPrefs, "convAccents">>) => void
  setConvAccent: (conversationId: string, color: string) => void
  reset: () => void
}

export const useChatStore = create<ChatState>((set, get) => ({
  open: false,
  view: "list",
  activeId: null,
  openingUserId: null,
  socketStatus: "offline",
  online: new Set<string>(),
  typing: {},
  prefs: loadPrefs(),

  setOpen: (open) => set({ open }),
  setView: (view) => set({ view }),

  openChat: (conversationId) =>
    set({ open: true, view: "chat", activeId: conversationId }),

  closeAll: () => set({ open: false, view: "list", activeId: null, openingUserId: null }),

  setOpeningUser: (openingUserId) => set({ openingUserId }),

  openWithUser: async (userId) => {
    set({ open: true, openingUserId: userId, view: "list" })
    try {
      const res = await fetch("/api/chat/conversations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId }),
      })
      if (!res.ok) throw new Error("chat-open-failed")
      const data = (await res.json()) as { conversation: ChatConversation }
      set({ view: "chat", activeId: data.conversation.id, openingUserId: null })
    } catch {
      set({ openingUserId: null, view: "list" })
      throw new Error("No se pudo abrir el chat. Intenta de nuevo.")
    }
  },

  setSocketStatus: (socketStatus) => set({ socketStatus }),

  setOnline: (ids) => set({ online: new Set(ids) }),

  setTyping: (conversationId, userId) =>
    set({
      typing: {
        ...get().typing,
        [`$${conversationId}:${userId}`]: Date.now() + 3500,
      },
    }),

  setPrefs: (patch) => {
    const prefs = { ...get().prefs, ...patch }
    savePrefs(prefs)
    set({ prefs })
  },

  setConvAccent: (conversationId, color) => {
    const convAccents = { ...get().prefs.convAccents, [conversationId]: color }
    const prefs = { ...get().prefs, convAccents }
    savePrefs(prefs)
    set({ prefs })
  },

  reset: () =>
    set({
      open: false,
      view: "list",
      activeId: null,
      openingUserId: null,
      socketStatus: "offline",
      online: new Set<string>(),
      typing: {},
    }),
}))

/** ¿Está "escribiendo…" alguien en una conversación ahora? */
export function isTyping(typing: Record<string, number>, conversationId: string, userId: string): boolean {
  const until = typing[`$${conversationId}:${userId}`]
  return typeof until === "number" && until > Date.now()
}

/** Abre el chat con un miembro desde cualquier rincón del Hub. */
export function openChatWithUser(userId: string): void {
  window.dispatchEvent(new CustomEvent("alqemia:open-chat", { detail: userId }))
}

/** Abre la conversación indicada desde cualquier rincón del Hub. */
export function openChatConversation(conversationId: string): void {
  window.dispatchEvent(new CustomEvent("alqemia:open-conversation", { detail: conversationId }))
}
