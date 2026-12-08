"use client"

// ============================================================
// ADMIN — COPILOT ALQEMIA
// Asistente ejecutivo del titular: recibe instrucciones en
// lenguaje natural, las EJECUTA sobre la plataforma (servicios,
// aliados, contratos, banners, usuarios, ajustes, cursos) y
// reporta lo hecho con chips de acciones. Acepta adjuntos
// (imágenes, vídeos y archivos) por botón o arrastrar y soltar.
// Historial persistente en localStorage (últimos 30 mensajes).
// ============================================================

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import { useQueryClient } from "@tanstack/react-query"
import {
  Activity,
  CircleCheck,
  CircleX,
  FileText,
  Loader2,
  Paperclip,
  Radar as RadarIcon,
  RotateCcw,
  Send,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Video,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { adminFetch } from "@/components/alqemia/admin/admin-fetch"
import { cn } from "@/lib/utils"

// ============================================================
// Tipos y constantes
// ============================================================

type ActionRecord = { tool: string; ok: boolean; summary: string }

type CopilotMsg = {
  id: string
  role: "user" | "assistant"
  content: string
  actions?: ActionRecord[]
}

type PendingAttachment = { id: string; name: string; type: string; size: number; dataUrl: string }

type CopilotResponse = { reply: string; actions: ActionRecord[] }

const STORAGE_KEY = "alqemia-copilot-history"
const MAX_MESSAGES = 30
const MAX_ATTACHMENTS = 6
const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024

const SUGGESTIONS = [
  "Crea un servicio de prueba llamado «Embajadores IA» desde 297 USD",
  "¿Cuántos usuarios activos hay?",
  "Publica el último servicio en borrador",
  "Crea un banner para las mentorías",
]

// ---- Radar del Director (digest proactivo) ----
type RadarAlert = { level: "info" | "warn" | "good"; text: string; action?: string }
type RadarMetrics = {
  usuarios: number
  usuariosNuevos7d: number
  activos7d: number
  posts: number
  serviciosPublicados: number
  aliadosActivos: number
  contratosFirmados: number
  bannersActivos: number
  ventasConfirmadas: number
}
type RadarData = { generatedAt: string; metrics: RadarMetrics; alerts: RadarAlert[] }

/** Snapshot del primer acceso de cada día: permite mostrar deltas entre días. */
const RADAR_SNAP_KEY = "alqemia-copilot-radar-snap"

function readSnap(key: string): { date: string; metrics: Partial<RadarMetrics> } | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as { date: string; metrics: Partial<RadarMetrics> }) : null
  } catch {
    return null
  }
}

/** Baseline de ayer (contra la que se calculan los deltas de hoy). */
function loadPrevSnap() {
  return readSnap(`${RADAR_SNAP_KEY}-prev`)
}

/** Registra el primer acceso del día; mueve el de hoy→prev al cambiar de día. */
function recordDailySnap(metrics: RadarMetrics) {
  try {
    const date = new Date().toISOString().slice(0, 10)
    const current = readSnap(RADAR_SNAP_KEY)
    if (current?.date === date) return
    if (current) localStorage.setItem(`${RADAR_SNAP_KEY}-prev`, JSON.stringify(current))
    localStorage.setItem(RADAR_SNAP_KEY, JSON.stringify({ date, metrics }))
  } catch {
    // Sin localStorage: el radar vive solo en memoria
  }
}

/** KPIs que muestra el radar (6 tarjetas) con su delta opcional. */
function radarKpis(m: RadarMetrics, d: Partial<RadarMetrics>) {
  return [
    { label: "Miembros", value: m.usuarios, delta: d.usuarios, hint: "Miembros activos del hub" },
    { label: "Activos 7d", value: m.activos7d, delta: d.activos7d, hint: "Miembros con actividad en los últimos 7 días" },
    { label: "Muro", value: m.posts, delta: d.posts, hint: "Publicaciones totales del muro" },
    { label: "Partners", value: m.serviciosPublicados, delta: d.serviciosPublicados, hint: "Servicios publicados en el catálogo Partners" },
    { label: "Aliados", value: m.aliadosActivos, delta: d.aliadosActivos, hint: "Aliados activos en el portal" },
    { label: "Contratos", value: m.contratosFirmados, delta: d.contratosFirmados, hint: "Contratos firmados con aliados" },
  ]
}

/** Queries del panel que se refrescan tras ejecutar acciones. */
const INVALIDATE_KEYS = [
  ["admin-partners"],
  ["admin-aliados"],
  ["admin-aliados-banners"],
  ["admin-aliados-contracts"],
  ["admin-stats"],
  ["admin-users"],
  ["admin-courses"],
  ["admin-settings"],
]

function uid(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ""))
    reader.onerror = () => reject(new Error("No se pudo leer el archivo"))
    reader.readAsDataURL(file)
  })
}

/** Valida un mensaje leído de localStorage antes de pintarlo. */
function isStoredMessage(m: unknown): m is CopilotMsg {
  return (
    !!m &&
    typeof m === "object" &&
    ((m as CopilotMsg).role === "user" || (m as CopilotMsg).role === "assistant") &&
    typeof (m as CopilotMsg).content === "string"
  )
}

function isStoredAction(a: unknown): a is ActionRecord {
  return (
    !!a &&
    typeof a === "object" &&
    typeof (a as ActionRecord).tool === "string" &&
    typeof (a as ActionRecord).summary === "string"
  )
}

// ============================================================
// Markdown ligero (negritas, código, listas, títulos)
// ============================================================

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  text.split(/(\*\*[^*]+\*\*)/g).forEach((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      nodes.push(
        <strong key={`${keyPrefix}-b${i}`} className="font-semibold text-zinc-50">
          {part.slice(2, -2)}
        </strong>
      )
      return
    }
    part.split(/(`[^`]+`)/g).forEach((cp, j) => {
      if (cp.startsWith("`") && cp.endsWith("`") && cp.length > 2) {
        nodes.push(
          <code key={`${keyPrefix}-c${i}-${j}`} className="rounded bg-zinc-800 px-1 py-0.5 text-[12px] text-gold-bright">
            {cp.slice(1, -1)}
          </code>
        )
      } else if (cp) {
        nodes.push(<span key={`${keyPrefix}-t${i}-${j}`}>{cp}</span>)
      }
    })
  })
  return nodes
}

function LiteMarkdown({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let list: string[] = []
  let key = 0

  const flush = () => {
    if (list.length === 0) return
    const items = list
    blocks.push(
      <ul key={`l${key++}`} className="my-1.5 space-y-1">
        {items.map((item, i) => (
          <li key={i} className="flex gap-2 leading-relaxed">
            <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-gold/80" aria-hidden />
            <span>{renderInline(item, `li${key}-${i}`)}</span>
          </li>
        ))}
      </ul>
    )
    list = []
  }

  for (const raw of text.split("\n")) {
    const line = raw.trim()
    if (line === "") {
      flush()
      continue
    }
    const bullet = line.match(/^[-*\u2022]\s+(.*)$/)
    if (bullet) {
      list.push(bullet[1])
      continue
    }
    flush()
    const heading = line.match(/^#{1,4}\s+(.*)$/)
    if (heading) {
      blocks.push(
        <p key={`h${key++}`} className="mt-2 text-sm font-semibold tracking-wide text-gold-bright">
          {renderInline(heading[1], `h${key}`)}
        </p>
      )
      continue
    }
    blocks.push(
      <p key={`p${key++}`} className="my-1 leading-relaxed">
        {renderInline(line, `p${key}`)}
      </p>
    )
  }
  flush()

  if (blocks.length === 0) return null
  return <div className="space-y-0.5 text-sm text-zinc-200">{blocks}</div>
}

// ============================================================
// Burbujas
// ============================================================

function CopilotAvatar({ live = false }: { live?: boolean }) {
  return (
    <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gold/15 ring-1 ring-gold/40">
      <Sparkles className={cn("h-3.5 w-3.5 text-gold-bright", live && "animate-pulse")} aria-hidden />
    </span>
  )
}

function ActionChips({ actions }: { actions: ActionRecord[] }) {
  if (actions.length === 0) return null
  const anyOk = actions.some((a) => a.ok)
  return (
    <div className="mt-2.5 border-t border-gold/15 pt-2.5">
      <div className="space-y-1.5">
        {actions.map((a, i) => (
          <div
            key={`${a.tool}-${i}`}
            className={cn(
              "flex items-start gap-2 rounded-lg border px-2.5 py-1.5",
              a.ok ? "border-emerald-500/25 bg-emerald-500/5" : "border-red-500/30 bg-red-500/5"
            )}
          >
            {a.ok ? (
              <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden />
            ) : (
              <CircleX className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden />
            )}
            <span className="min-w-0 flex-1">
              <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">{a.tool}</span>
              <span className="mt-0.5 block text-xs leading-snug text-zinc-300">{a.summary}</span>
            </span>
          </div>
        ))}
      </div>
      {anyOk && (
        <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-gold/90">
          <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden />
          Cambios aplicados y reflejados en el panel
        </p>
      )}
    </div>
  )
}

function MessageBubble({ msg }: { msg: CopilotMsg }) {
  const isUser = msg.role === "user"
  const hasActions = !isUser && (msg.actions?.length ?? 0) > 0
  return (
    <div className={cn("flex w-full gap-2.5", isUser ? "justify-end" : "justify-start")}>
      {!isUser && <CopilotAvatar />}
      <div
        className={cn(
          "max-w-[88%] rounded-2xl px-4 py-2.5 text-sm sm:max-w-[78%]",
          isUser
            ? "rounded-br-md bg-zinc-800 text-zinc-100"
            : "rounded-bl-md border border-gold/25 bg-zinc-900 text-zinc-200",
          hasActions && "border-l-2 border-l-gold"
        )}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.content}</p>
        ) : (
          <>
            <LiteMarkdown text={msg.content} />
            {msg.actions && <ActionChips actions={msg.actions} />}
          </>
        )}
      </div>
    </div>
  )
}

function ThinkingBubble({ phase }: { phase: "pensando" | "ejecutando" }) {
  return (
    <div className="flex w-full gap-2.5">
      <CopilotAvatar live />
      <div className="flex items-center gap-2.5 rounded-2xl rounded-bl-md border border-gold/25 bg-zinc-900 px-4 py-3 text-sm text-zinc-400">
        <span className="flex gap-1" aria-hidden>
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold [animation-delay:150ms]" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold [animation-delay:300ms]" />
        </span>
        <span role="status">{phase === "pensando" ? "Pensando…" : "Ejecutando acciones…"}</span>
      </div>
    </div>
  )
}

// ============================================================
// Panel principal
// ============================================================

export function CopilotPanel() {
  const queryClient = useQueryClient()
  const [messages, setMessages] = useState<CopilotMsg[]>([])
  const [input, setInput] = useState("")
  const [attachments, setAttachments] = useState<PendingAttachment[]>([])
  const [loading, setLoading] = useState(false)
  const [phase, setPhase] = useState<"pensando" | "ejecutando">("pensando")
  const [dragOver, setDragOver] = useState(false)
  // true cuando el historial de localStorage ya se cargó en memoria
  const [hydrated, setHydrated] = useState(false)
  // Radar del Director: digest proactivo + deltas vs ayer
  const [radar, setRadar] = useState<RadarData | null>(null)
  const [radarLoading, setRadarLoading] = useState(true)
  const [deltas, setDeltas] = useState<Partial<RadarMetrics>>({})

  const listRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // --- Historial persistente (localStorage, últimos 30 mensajes) ---
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as unknown
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(isStoredMessage).map((m) => ({
            ...m,
            id: typeof m.id === "string" ? m.id : uid(),
            actions: Array.isArray(m.actions)
              ? m.actions.filter(isStoredAction).map((a) => ({ tool: a.tool, ok: a.ok === true, summary: a.summary }))
              : undefined,
          }))
          setMessages(valid.slice(-MAX_MESSAGES))
        }
      }
    } catch {
      // Historial corrupto: se ignora
    }
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-MAX_MESSAGES)))
    } catch {
      // Sin localStorage disponible: la conversación vive en memoria
    }
  }, [messages, hydrated])

  // --- Auto-scroll al último mensaje ---
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, loading])

  // --- Radar del Director: cargar al montar ---
  const loadRadar = useCallback(async () => {
    setRadarLoading(true)
    try {
      const data = await adminFetch<RadarData>("/api/admin/copilot/radar")
      setRadar(data)
      const prev = loadPrevSnap()
      if (prev) {
        const d: Partial<RadarMetrics> = {}
        for (const k of Object.keys(data.metrics) as (keyof RadarMetrics)[]) {
          const pv = prev.metrics[k]
          if (typeof pv === "number" && pv !== data.metrics[k]) {
            d[k] = data.metrics[k] - pv
          }
        }
        setDeltas(d)
      }
      recordDailySnap(data.metrics)
    } catch {
      setRadar(null)
    } finally {
      setRadarLoading(false)
    }
  }, [])
  useEffect(() => {
    void loadRadar()
  }, [loadRadar])

  // --- Fase de carga: "Pensando" → "Ejecutando acciones" ---
  useEffect(() => {
    if (!loading) return
    setPhase("pensando")
    const t = setTimeout(() => setPhase("ejecutando"), 6000)
    return () => clearTimeout(t)
  }, [loading])

  // --- Auto-resize del textarea (1-5 filas); también al restaurar texto tras un error ---
  const resizeTextarea = useCallback(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 5 * 26)}px`
  }, [])
  useEffect(() => {
    resizeTextarea()
  }, [input, resizeTextarea])

  // --- Adjuntos ---
  const addFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files)
      if (list.length === 0) return
      const room = Math.max(0, MAX_ATTACHMENTS - attachments.length)
      if (room === 0) {
        toast.error(`Máximo ${MAX_ATTACHMENTS} adjuntos por mensaje.`)
        return
      }
      if (list.length > room) {
        toast.error(`Máximo ${MAX_ATTACHMENTS} adjuntos por mensaje.`)
      }
      const accepted: PendingAttachment[] = []
      for (const file of list.slice(0, room)) {
        if (file.size > MAX_ATTACHMENT_BYTES) {
          toast.error(`«${file.name}» supera el límite de 4 MB.`)
          continue
        }
        try {
          const dataUrl = await readFileAsDataUrl(file)
          accepted.push({
            id: uid(),
            name: file.name,
            type: file.type || "application/octet-stream",
            size: file.size,
            dataUrl,
          })
        } catch {
          toast.error(`No se pudo leer «${file.name}».`)
        }
      }
      if (accepted.length > 0) {
        setAttachments((prev) => [...prev, ...accepted].slice(0, MAX_ATTACHMENTS))
      }
    },
    [attachments.length]
  )

  const onPickFiles = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) void addFiles(e.target.files)
    e.target.value = ""
  }

  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    if (!dragOver) setDragOver(true)
  }
  const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragOver(false)
  }
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragOver(false)
    if (e.dataTransfer.files?.length) void addFiles(e.dataTransfer.files)
  }

  // --- Envío ---
  const send = useCallback(
    async (override?: string) => {
      const content = (override ?? input).trim()
      if (!content || loading) return

      const userMsg: CopilotMsg = { id: uid(), role: "user", content }
      const history = [...messages, userMsg]
      const atts = attachments.map((a) => ({ name: a.name, type: a.type, dataUrl: a.dataUrl }))

      setMessages(history)
      setInput("")
      setAttachments([])
      if (textareaRef.current) textareaRef.current.style.height = "auto"
      setLoading(true)

      try {
        const res = await adminFetch<CopilotResponse>("/api/admin/copilot", {
          method: "POST",
          body: JSON.stringify({
            messages: history.map((m) => ({ role: m.role, content: m.content })),
            attachments: atts,
          }),
        })
        setMessages((prev) => [
          ...prev,
          {
            id: uid(),
            role: "assistant",
            content: res.reply,
            actions: Array.isArray(res.actions) ? res.actions : [],
          },
        ])
        if (res.actions?.some((a) => a.ok)) {
          for (const key of INVALIDATE_KEYS) {
            void queryClient.invalidateQueries({ queryKey: key })
          }
          // Una acción aplicada puede cambiar el estado del radar
          void loadRadar()
        }
      } catch (e) {
        // El mensaje no se perdió: vuelve al campo de texto con sus adjuntos para reintentar
        setMessages(messages)
        setInput(content)
        setAttachments(attachments)
        toast.error(e instanceof Error ? e.message : "El copilot no pudo responder. Intenta de nuevo.")
      } finally {
        setLoading(false)
      }
    },
    [input, loading, messages, attachments, queryClient, loadRadar]
  )

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void send()
    }
  }

  const newConversation = () => {
    setMessages([])
    setAttachments([])
    setInput("")
    toast.success("Nueva conversación iniciada.")
  }

  const hasVideo = attachments.some((a) => a.type.startsWith("video/"))
  const empty = messages.length === 0

  return (
    <section
      aria-label="Copilot ALQEMIA"
      className="relative flex flex-col overflow-hidden rounded-2xl border border-gold/20 bg-gradient-to-b from-zinc-950 to-zinc-950/80"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* ------- Encabezado ------- */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gold/15 px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold/15 ring-1 ring-gold/40">
            <Sparkles className="h-5 w-5 text-gold-bright" aria-hidden />
          </span>
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold tracking-wide text-zinc-50">
              Copilot ALQEMIA
              <span className="rounded-full border border-gold/30 bg-gold/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-widest text-gold-bright">
                Consejero & Ejecutor
              </span>
            </h2>
            <p className="text-xs text-zinc-500">
              Te trackea la plataforma, te sugiere próximos pasos y ejecuta cualquier cambio — incluso en Partners.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={newConversation}
          disabled={loading || empty}
          className="h-9 gap-1.5 border-zinc-800 text-xs text-zinc-400 hover:border-gold/40 hover:text-gold-bright"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
          Nueva conversación
        </Button>
      </header>

      {/* ------- Zona de arrastre ------- */}
      {dragOver && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 top-[72px] z-20 m-3 flex items-center justify-center rounded-xl border-2 border-dashed border-gold/60 bg-zinc-950/90">
          <p className="flex items-center gap-2 text-sm font-medium text-gold-bright">
            <Paperclip className="h-4 w-4" aria-hidden />
            Suelta los archivos para adjuntarlos
          </p>
        </div>
      )}

      {/* ------- Mensajes ------- */}
      <div
        ref={listRef}
        role="log"
        aria-live="polite"
        aria-label="Conversación con el copilot"
        className={cn("thin-scrollbar max-h-[60vh] flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5", empty ? "min-h-[280px]" : "min-h-[240px]")}
      >
        {empty ? (
          <div className="flex h-full min-h-[248px] flex-col gap-5">
            {/* ------- Radar del Director: digest proactivo ------- */}
            <section aria-label="Radar del Director" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-gold/90">
                  <RadarIcon className="h-3.5 w-3.5" aria-hidden />
                  Radar del Director
                </h3>
                <div className="flex items-center gap-2">
                  {radar && (
                    <span className="text-[10px] text-zinc-600">
                      {new Date(radar.generatedAt).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void loadRadar()}
                    disabled={radarLoading}
                    aria-label="Actualizar radar"
                    className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-800/60 hover:text-gold-bright disabled:opacity-40"
                  >
                    <RotateCcw className={cn("h-3.5 w-3.5", radarLoading && "animate-spin")} aria-hidden />
                  </button>
                </div>
              </div>

              {radarLoading && !radar ? (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6" aria-hidden>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-[52px] animate-pulse rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
                  ))}
                </div>
              ) : radar ? (
                <>
                  {/* KPIs con delta vs ayer */}
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {radarKpis(radar.metrics, deltas).map((k) => (
                      <div
                        key={k.label}
                        className="rounded-xl border border-white/[0.06] bg-zinc-900/60 px-2.5 py-2"
                        title={k.hint}
                      >
                        <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">{k.label}</p>
                        <p className="mt-0.5 flex items-baseline gap-1 text-lg font-semibold leading-none text-zinc-100">
                          {k.value}
                          {k.delta !== undefined && k.delta !== 0 && (
                            <span
                              className={cn(
                                "flex items-center gap-0.5 text-[10px] font-semibold",
                                k.delta > 0 ? "text-emerald-400" : "text-red-400"
                              )}
                            >
                              {k.delta > 0 ? (
                                <TrendingUp className="h-2.5 w-2.5" aria-hidden />
                              ) : (
                                <TrendingDown className="h-2.5 w-2.5" aria-hidden />
                              )}
                              {k.delta > 0 ? "+" : ""}
                              {k.delta}
                            </span>
                          )}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Alertas y recomendaciones accionables */}
                  <div className="space-y-1.5">
                    {radar.alerts.map((a, i) => (
                      <div
                        key={`${a.level}-${i}`}
                        className={cn(
                          "flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5",
                          a.level === "warn" && "border-amber-500/25 bg-amber-500/[0.06]",
                          a.level === "good" && "border-emerald-500/20 bg-emerald-500/[0.05]",
                          a.level === "info" && "border-gold/20 bg-gold/[0.05]"
                        )}
                      >
                        <p className="min-w-0 flex-1 text-xs leading-relaxed text-zinc-200">{a.text}</p>
                        {a.action && (
                          <button
                            type="button"
                            onClick={() => void send(a.action as string)}
                            disabled={loading}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-gold/40 bg-gold/10 px-2.5 py-1.5 text-[11px] font-semibold text-gold-bright transition-colors hover:bg-gold/20 disabled:opacity-40"
                          >
                            <Sparkles className="h-3 w-3" aria-hidden />
                            Atajar
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="flex items-center gap-2 text-xs text-zinc-500">
                  <Activity className="h-3.5 w-3.5" aria-hidden />
                  El radar no está disponible en este momento.
                </p>
              )}
            </section>

            <div className="flex flex-col items-center gap-4 text-center">
              <div>
                <p className="text-sm font-medium text-zinc-300">O pídeme cualquier cosa en lenguaje natural</p>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-zinc-500">
                  Creo servicios, contratos y banners; publico, bloqueo, busco en la web y ajusto la plataforma.
                  Después te reporto exactamente lo que hice.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void send(s)}
                    className="rounded-full border border-gold/20 bg-zinc-900/60 px-3.5 py-2 text-xs text-zinc-300 transition-colors hover:border-gold/50 hover:bg-gold/10 hover:text-gold-bright"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => <MessageBubble key={msg.id} msg={msg} />)
        )}
        {loading && <ThinkingBubble phase={phase} />}
      </div>

      {/* ------- Adjuntos pendientes ------- */}
      {attachments.length > 0 && (
        <div className="border-t border-zinc-800/60 px-4 pt-3 sm:px-5">
          <div className="flex flex-wrap gap-2">
            {attachments.map((a) => (
              <span
                key={a.id}
                className="inline-flex max-w-[220px] items-center gap-1.5 rounded-lg border border-gold/25 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300"
              >
                {a.type.startsWith("image/") ? (
                  <img
                    src={a.dataUrl}
                    alt={`Vista previa de ${a.name}`}
                    className="h-6 w-6 shrink-0 rounded object-cover ring-1 ring-gold/30"
                  />
                ) : a.type.startsWith("video/") ? (
                  <Video className="h-3 w-3 shrink-0 text-gold" aria-hidden />
                ) : (
                  <FileText className="h-3 w-3 shrink-0 text-gold" aria-hidden />
                )}
                <span className="truncate">{a.name}</span>
                <span className="shrink-0 text-[10px] text-zinc-500">{formatBytes(a.size)}</span>
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== a.id))}
                  aria-label={`Quitar adjunto ${a.name}`}
                  className="ml-0.5 rounded p-0.5 text-zinc-500 transition-colors hover:text-red-400"
                >
                  <X className="h-3 w-3" aria-hidden />
                </button>
              </span>
            ))}
          </div>
          {hasVideo && (
            <p className="mt-1.5 text-[10px] text-zinc-600">
              Los vídeos se pasan al copilot por referencia (nombre y tamaño).
            </p>
          )}
        </div>
      )}

      {/* ------- Entrada ------- */}
      <div className="border-t border-gold/15 px-4 pb-4 pt-3 sm:px-5">
        <div className="flex items-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading || attachments.length >= MAX_ATTACHMENTS}
            aria-label="Adjuntar archivos"
            className="h-10 w-10 shrink-0 rounded-xl border-zinc-800 text-zinc-400 hover:border-gold/40 hover:text-gold-bright"
          >
            <Paperclip className="h-4 w-4" aria-hidden />
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="*/*"
            onChange={onPickFiles}
            className="hidden"
          />
          <Textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value.slice(0, 4000))
              resizeTextarea()
            }}
            onKeyDown={onKeyDown}
            rows={1}
            placeholder="Ej.: publica el servicio de agentes IA y crea un banner para las mentorías..."
            aria-label="Instrucción para el copilot"
            className="thin-scrollbar min-h-[40px] resize-none rounded-xl border-zinc-800 bg-zinc-900/80 text-sm text-zinc-100 placeholder:text-zinc-600 focus-visible:border-gold/50 focus-visible:ring-gold/20"
          />
          <button
            type="button"
            onClick={() => void send()}
            disabled={loading || input.trim().length === 0}
            aria-label="Enviar instrucción"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-gold to-gold-deep text-zinc-950 shadow-lg shadow-gold/20 transition hover:brightness-110 disabled:opacity-40"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Send className="h-4 w-4" aria-hidden />
            )}
          </button>
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-zinc-600">
          <span>Enter envía</span>
          <span className="h-1 w-1 rounded-full bg-zinc-700" aria-hidden />
          <span>Shift+Enter salto de línea</span>
          <span className="h-1 w-1 rounded-full bg-zinc-700" aria-hidden />
          <span>Arrastra archivos para adjuntarlos (máx. 6 de 4 MB)</span>
        </p>
      </div>
    </section>
  )
}
