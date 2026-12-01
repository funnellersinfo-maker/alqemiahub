"use client"

// ============================================================
// ADMIN ALIADOS — Utilidades compartidas por las pestañas del
// gestor de aliados (Aliados · Banners · Contratos · Términos).
// Claves de query, tipos del panel, insignias de estado,
// formateadores de fecha/dinero y estados de carga/error.
// ============================================================

import { Lock, TriangleAlert } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { EmptyState } from "@/components/alqemia/empty-state"
import { useAppStore } from "@/lib/store"
import {
  ALIADO_STATUS_LABEL,
  CONTRACT_STATUS_LABEL,
  type AliadoDTO,
  type AliadoStatus,
  type ContractStatus,
} from "@/lib/types"
import { cn } from "@/lib/utils"

// ============================================================
// Claves de query (compartidas entre pestañas para que TanStack
// deduplique las peticiones y una invalidación refresque todo)
// ============================================================

export const ALIADOS_QK = {
  aliados: ["admin-aliados"],
  banners: ["admin-aliados-banners"],
  contracts: ["admin-aliados-contracts"],
  terms: ["admin-aliados-terms"],
} as const

/** Aliado tal y como lo devuelve GET /api/admin/aliados (con suscripciones). */
export type AdminAliadoItem = AliadoDTO & {
  subscriptions: { id: string; serviceId: string; serviceTitle: string; acceptedAt: string }[]
}

export type AdminAliadosPayload = { aliados: AdminAliadoItem[] }

// ============================================================
// Helpers
// ============================================================

/** Normaliza un texto: minúsculas y sin tildes (búsqueda tolerante). */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
}

export function aliadoStatusOf(status: string): AliadoStatus {
  return status === "ACTIVE" || status === "BLOCKED" ? status : "PENDING"
}

export function contractStatusOf(status: string): ContractStatus {
  return status === "PENDING" || status === "SIGNED" || status === "CANCELLED" ? status : "DRAFT"
}

const DATE_FMT = new Intl.DateTimeFormat("es", { day: "2-digit", month: "short", year: "numeric" })
const DATETIME_FMT = new Intl.DateTimeFormat("es", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
})
/** Fechas de calendario (fecha de inicio de contrato) se guardan a mediodía UTC. */
const UTC_DATE_FMT = new Intl.DateTimeFormat("es", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—"
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? "—" : DATE_FMT.format(d)
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—"
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? "—" : DATETIME_FMT.format(d)
}

export function formatUtcDate(iso: string | null | undefined): string {
  if (!iso) return "—"
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? "—" : UTC_DATE_FMT.format(d)
}

/** "2025-01-15" → ISO a mediodía UTC (el día se ve igual en cualquier zona horaria). */
export function dateInputToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const d = new Date(`${value}T12:00:00Z`)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** ISO → "YYYY-MM-DD" (lectura en UTC, coherente con dateInputToIso). */
export function isoToDateInput(iso: string | null | undefined): string {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  const m = String(d.getUTCMonth() + 1).padStart(2, "0")
  const day = String(d.getUTCDate()).padStart(2, "0")
  return `${d.getUTCFullYear()}-${m}-${day}`
}

const NUMBER_FMT = new Intl.NumberFormat("es", { maximumFractionDigits: 2 })

export function formatNumber(n: number): string {
  return Number.isFinite(n) ? NUMBER_FMT.format(n) : "0"
}

/** Monto con moneda; si el código no es válido para Intl se muestra "CUR 1.234". */
export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("es", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${currency} ${formatNumber(amount)}`
  }
}

/** URL limpia del almacén (sin la firma de la query) para guardar en la BD. */
export function cleanMediaUrl(url: string): string {
  return url.startsWith("/api/media/") ? url.split("?")[0] : url
}

// ============================================================
// Insignias de estado
// ============================================================

/** Insignia de estado del aliado (Pendiente ámbar · Activo esmeralda · Bloqueado rojo). */
export function AliadoStatusBadge({ status }: { status: string }) {
  const s = aliadoStatusOf(status)
  return (
    <Badge
      className={cn(
        "shrink-0 rounded-full border text-[10px] font-bold uppercase tracking-wide",
        s === "ACTIVE"
          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
          : s === "BLOCKED"
            ? "border-red-500/40 bg-red-500/15 text-red-300"
            : "border-amber-500/40 bg-amber-500/15 text-amber-300"
      )}
    >
      {ALIADO_STATUS_LABEL[s]}
    </Badge>
  )
}

/** Insignia de estado del contrato (Borrador · Pendiente de firma · Firmado · Anulado). */
export function ContractStatusBadge({ status }: { status: string }) {
  const s = contractStatusOf(status)
  return (
    <Badge
      className={cn(
        "shrink-0 rounded-full border text-[10px] font-bold uppercase tracking-wide",
        s === "SIGNED"
          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
          : s === "PENDING"
            ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
            : s === "CANCELLED"
              ? "border-red-500/40 bg-red-500/15 text-red-300"
              : "border-zinc-700 bg-zinc-800 text-zinc-300"
      )}
    >
      {CONTRACT_STATUS_LABEL[s]}
    </Badge>
  )
}

// ============================================================
// Estados de query (mismo patrón que el resto del panel)
// ============================================================

export function LockedNotice() {
  const setAdminGateOpen = useAppStore((s) => s.setAdminGateOpen)
  return (
    <Card className="gap-0 rounded-2xl p-0">
      <EmptyState
        icon={Lock}
        title="Sesión de admin finalizada"
        description="Vuelve a desbloquear el panel con tu clave."
        action={
          <Button variant="outline" size="sm" onClick={() => setAdminGateOpen(true)}>
            Desbloquear panel
          </Button>
        }
      />
    </Card>
  )
}

export function QueryErrorView({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <Card className="gap-0 rounded-2xl p-0">
      <EmptyState
        icon={TriangleAlert}
        title="No se pudo cargar"
        description={error.message}
        action={
          <Button variant="outline" size="sm" onClick={onRetry}>
            Reintentar
          </Button>
        }
      />
    </Card>
  )
}

/** Letra inicial para el avatar circular de un aliado. */
export function initialOf(name: string): string {
  const ch = name.trim()[0]
  return ch ? ch.toUpperCase() : "?"
}
