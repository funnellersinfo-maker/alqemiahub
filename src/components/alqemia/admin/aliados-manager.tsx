"use client"

// ============================================================
// ADMIN — GESTIÓN DE ALIADOS
// Socios comerciales externos del programa ALQEMIA: activación
// por código (ALI-XXXXXX), bloqueo, edición y historial por
// aliado (suscripciones y contratos). Pestañas internas:
// Aliados · Banners del portal · Contratos digitales · Términos.
// ============================================================

import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Award,
  Ban,
  BadgeCheck,
  Check,
  ChevronDown,
  Clock,
  Coins,
  Copy,
  FileSignature,
  FileText,
  Handshake,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Loader2,
  Mail,
  Pencil,
  RotateCcw,
  Save,
  ScrollText,
  StickyNote,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"

import type { AliadoDTO, AliadoStatus, ContractDTO } from "@/lib/types"
import { cn } from "@/lib/utils"
import { adminFetch, isLockedError } from "@/components/alqemia/admin/admin-fetch"
import { AliadosBannersTab } from "@/components/alqemia/admin/aliados-banners"
import { AliadosContractsTab, ViewContractDialog } from "@/components/alqemia/admin/aliados-contracts"
import {
  ALIADOS_QK,
  AliadoStatusBadge,
  ContractStatusBadge,
  LockedNotice,
  QueryErrorView,
  aliadoStatusOf,
  formatMoney,
  formatDate,
  formatNumber,
  initialOf,
  type AdminAliadoItem,
  type AdminAliadosPayload,
} from "@/components/alqemia/admin/aliados-shared"
import { EmptyState } from "@/components/alqemia/empty-state"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"

// ============================================================
// Piezas pequeñas
// ============================================================

function MiniStat({
  icon: Icon,
  label,
  value,
  gold = false,
  title,
}: {
  icon: LucideIcon
  label: string
  value: string
  gold?: boolean
  title?: string
}) {
  return (
    <div
      className={cn(
        "rounded-lg border px-2.5 py-2",
        gold ? "border-gold/30 bg-gold/10" : "border-zinc-800/80 bg-zinc-950/80"
      )}
      title={title}
    >
      <p
        className={cn(
          "flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider",
          gold ? "text-gold-deep" : "text-zinc-600"
        )}
      >
        <Icon className="h-3 w-3 shrink-0" aria-hidden />
        {label}
      </p>
      <p
        className={cn(
          "mt-0.5 truncate text-sm font-semibold tabular-nums",
          gold ? "text-gold-bright" : "text-zinc-100"
        )}
      >
        {value}
      </p>
    </div>
  )
}

function TabCount({ value }: { value: number | string }) {
  return (
    <span className="ml-1.5 rounded-full bg-zinc-800 px-1.5 py-px text-[10px] font-semibold tabular-nums text-zinc-400">
      {value}
    </span>
  )
}

function ManagerSkeleton() {
  return (
    <div className="space-y-4">
      <Card className="gap-0 rounded-2xl p-4 sm:p-5">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="mt-2 h-4 w-80 max-w-full" />
        <Skeleton className="mt-4 h-10 w-full max-w-md" />
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      </Card>
      <Skeleton className="h-12 rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-96 rounded-2xl" />
        ))}
      </div>
    </div>
  )
}

// ============================================================
// Editar aliado (nombre · correo · nota interna)
// ============================================================

function AliadoEditDialog({ aliado, onClose }: { aliado: AdminAliadoItem; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(aliado.name)
  const [email, setEmail] = useState(aliado.email ?? "")
  const [note, setNote] = useState(aliado.note ?? "")

  const saveMutation = useMutation({
    mutationFn: () =>
      adminFetch<{ aliado: AliadoDTO }>(`/api/admin/aliados/${aliado.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim() || null,
          note: note.trim() || null,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ALIADOS_QK.aliados })
      toast.success("Aliado actualizado")
      onClose()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  function submit() {
    const n = name.trim()
    if (n.length < 2 || n.length > 80) {
      toast.error("El nombre debe tener entre 2 y 80 caracteres")
      return
    }
    const e = email.trim()
    if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) {
      toast.error("Correo inválido")
      return
    }
    if (note.trim().length > 500) {
      toast.error("La nota supera los 500 caracteres")
      return
    }
    saveMutation.mutate()
  }

  const saving = saveMutation.isPending

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
    >
      <DialogContent className="border-zinc-800 bg-zinc-950 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar aliado</DialogTitle>
          <DialogDescription>
            Datos de contacto y nota interna. El teléfono es la clave de acceso del aliado y no se
            modifica desde aquí.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label htmlFor="aliado-name">Nombre</Label>
            <Input
              id="aliado-name"
              value={name}
              maxLength={80}
              className="mt-2 border-zinc-800 bg-zinc-950/70"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="aliado-email">Correo (opcional)</Label>
            <Input
              id="aliado-email"
              type="email"
              value={email}
              maxLength={120}
              placeholder="nombre@correo.com"
              className="mt-2 border-zinc-800 bg-zinc-950/70"
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="aliado-note">Nota interna (opcional)</Label>
            <Textarea
              id="aliado-note"
              rows={4}
              maxLength={500}
              placeholder="Solo la ve el titular: cómo llegó, acuerdos pendientes, observaciones…"
              className="mt-2 resize-y border-zinc-800 bg-zinc-950/70"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <p className="mt-1 text-right text-[11px] tabular-nums text-zinc-600">{note.length}/500</p>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" className="border-zinc-700" disabled={saving} onClick={onClose}>
            <X aria-hidden /> Cancelar
          </Button>
          <Button type="button" className="btn-gold font-semibold" disabled={saving} onClick={submit}>
            {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
            Guardar cambios
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ============================================================
// Tarjeta de aliado (estado, código, métricas e historial)
// ============================================================

function AliadoCard({
  aliado,
  contracts,
  contractsLoading,
}: {
  aliado: AdminAliadoItem
  /** Contratos de este aliado (para el historial desplegable) */
  contracts: ContractDTO[]
  contractsLoading: boolean
}) {
  const queryClient = useQueryClient()
  const [showSubs, setShowSubs] = useState(false)
  const [showContracts, setShowContracts] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const status = aliadoStatusOf(aliado.status)
  const isHighTier = aliado.commissionPct >= 40
  const nextTierAt = aliado.nextTierAt > 0 ? aliado.nextTierAt : 50
  const remaining = Math.max(0, nextTierAt - aliado.signedContractsCount)
  const progress = Math.min(100, (aliado.signedContractsCount / nextTierAt) * 100)

  // Moneda del último contrato firmado para etiquetar la comisión generada
  const earnedCurrency = contracts.find((c) => c.status === "SIGNED")?.currency ?? "USD"
  const viewing = viewingId ? (contracts.find((c) => c.id === viewingId) ?? null) : null

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ALIADOS_QK.aliados })
  }

  const statusMutation = useMutation({
    mutationFn: (next: Extract<AliadoStatus, "ACTIVE" | "BLOCKED">) =>
      adminFetch<{ aliado: AliadoDTO }>(`/api/admin/aliados/${aliado.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      }),
    onSuccess: (_res, next) => {
      invalidate()
      toast.success(next === "BLOCKED" ? "Aliado bloqueado" : "Aliado activado")
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteMutation = useMutation({
    mutationFn: () =>
      adminFetch<{ ok: boolean }>(`/api/admin/aliados/${aliado.id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate()
      void queryClient.invalidateQueries({ queryKey: ALIADOS_QK.contracts })
      toast.success("Aliado eliminado")
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const busy = statusMutation.isPending || deleteMutation.isPending

  async function copyCode() {
    if (!aliado.accessCode) return
    try {
      await navigator.clipboard.writeText(aliado.accessCode)
      setCopied(true)
      toast.success("Código copiado al portapapeles")
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error("No se pudo copiar: selecciónalo manualmente")
    }
  }

  return (
    <Card className="gap-0 rounded-2xl p-4">
      {/* Cabecera */}
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gold/15 text-base font-bold text-gold-bright ring-1 ring-gold/30">
          {initialOf(aliado.name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h4 className="truncate font-semibold text-zinc-100">{aliado.name}</h4>
            <AliadoStatusBadge status={status} />
          </div>
          <p className="mt-0.5 font-mono text-xs text-zinc-400">{aliado.phone}</p>
          {aliado.email ? (
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-zinc-500">
              <Mail className="h-3 w-3 shrink-0" aria-hidden />
              <span className="truncate">{aliado.email}</span>
            </p>
          ) : null}
        </div>
      </div>

      {/* Código de activación (solo mientras está pendiente) */}
      {status === "PENDING" && aliado.accessCode ? (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300/80">
              Código de activación
            </p>
            <p className="mt-0.5 font-mono text-base font-bold tracking-[0.2em] text-amber-200">
              {aliado.accessCode}
            </p>
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 shrink-0 text-amber-200 hover:bg-amber-500/20 hover:text-amber-100"
            aria-label={`Copiar código de activación ${aliado.accessCode}`}
            title="Copiar código"
            onClick={() => void copyCode()}
          >
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          </Button>
        </div>
      ) : null}

      {/* Nota interna del titular */}
      {aliado.note ? (
        <p className="mt-3 flex gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2 text-xs leading-relaxed text-zinc-400">
          <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden />
          <span>
            <span className="font-semibold text-zinc-300">Nota:</span> {aliado.note}
          </span>
        </p>
      ) : null}

      {/* Métricas */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <MiniStat icon={Layers} label="Suscripciones" value={String(aliado.subscriptionsCount)} />
        <MiniStat icon={FileSignature} label="Firmados" value={String(aliado.signedContractsCount)} />
        <MiniStat
          icon={Coins}
          label="Comisión generada"
          value={`${formatNumber(aliado.totalCommissionEarned)} ${earnedCurrency}`}
          gold
          title="Suma de comisiones de sus contratos firmados"
        />
        <MiniStat
          icon={Award}
          label={isHighTier ? "Nivel Vara Alta" : "Nivel actual"}
          value={`${aliado.commissionPct}%`}
          gold={isHighTier}
        />
      </div>
      {!isHighTier ? (
        <div className="mt-2" aria-label={`Progreso hacia el nivel Vara Alta: ${remaining} contratos`}>
          <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-gold-deep to-gold-bright transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-1 text-[10px] text-zinc-600">
            {remaining} {remaining === 1 ? "contrato firmado más" : "contratos firmados más"} para subir al
            40% (Vara Alta)
          </p>
        </div>
      ) : null}

      {/* Historial desplegable */}
      <div className="mt-3 flex flex-wrap gap-2 border-t border-zinc-800/70 pt-3">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-expanded={showSubs}
          className={cn(
            "h-8 px-2.5 text-xs text-zinc-300 hover:bg-gold/10 hover:text-gold-bright",
            showSubs && "bg-gold/10 text-gold-bright"
          )}
          onClick={() => setShowSubs((v) => !v)}
        >
          <ChevronDown
            className={cn("h-3.5 w-3.5 transition-transform", showSubs && "rotate-180")}
            aria-hidden
          />
          Ver suscripciones
          <TabCount value={aliado.subscriptionsCount} />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-expanded={showContracts}
          className={cn(
            "h-8 px-2.5 text-xs text-zinc-300 hover:bg-gold/10 hover:text-gold-bright",
            showContracts && "bg-gold/10 text-gold-bright"
          )}
          onClick={() => setShowContracts((v) => !v)}
        >
          <ChevronDown
            className={cn("h-3.5 w-3.5 transition-transform", showContracts && "rotate-180")}
            aria-hidden
          />
          Contratos
          <TabCount value={contracts.length} />
        </Button>
      </div>

      {showSubs ? (
        aliado.subscriptions.length === 0 ? (
          <p className="mt-2 rounded-xl border border-dashed border-zinc-800 px-3 py-3 text-center text-xs text-zinc-600">
            Aún no se ha suscrito a ningún servicio del catálogo.
          </p>
        ) : (
          <ul className="thin-scrollbar mt-2 max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950/60 p-2">
            {aliado.subscriptions.map((s) => (
              <li
                key={s.id}
                className="flex items-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-2"
              >
                <FileText className="h-4 w-4 shrink-0 text-gold" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-zinc-200">{s.serviceTitle}</span>
                  <span className="block text-[10px] text-zinc-500">
                    Aceptó términos el {formatDate(s.acceptedAt)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )
      ) : null}

      {showContracts ? (
        <ul className="thin-scrollbar mt-2 max-h-56 space-y-1 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950/60 p-2">
          {contractsLoading ? (
            <li className="px-2 py-3 text-center text-xs text-zinc-600">Cargando contratos…</li>
          ) : contracts.length === 0 ? (
            <li className="rounded-lg border border-dashed border-zinc-800 px-3 py-3 text-center text-xs text-zinc-600">
              Sin contratos todavía. Créalos desde la pestaña Contratos.
            </li>
          ) : (
            contracts.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setViewingId(c.id)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-zinc-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50"
                  aria-label={`Ver contrato ${c.title}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-zinc-200">{c.title}</span>
                    <span className="block truncate text-[10px] text-zinc-500">
                      {formatDate(c.createdAt)} · {formatMoney(c.amount, c.currency)} ·{" "}
                      <span className="font-semibold text-gold-bright">
                        comisión {formatMoney(c.commissionAmount, c.currency)}
                      </span>
                    </span>
                  </span>
                  <ContractStatusBadge status={c.status} />
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}

      {/* Acciones */}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-800/70 pt-3">
        <span className="mr-auto text-[10px] text-zinc-600">
          Registrado el {formatDate(aliado.createdAt)}
          {aliado.activatedAt ? ` · Activado el ${formatDate(aliado.activatedAt)}` : ""}
        </span>

        {status === "PENDING" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            className="h-8 border-emerald-500/40 px-3 text-xs text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300"
            onClick={() => statusMutation.mutate("ACTIVE")}
          >
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : <UserCheck aria-hidden />}
            Activar
          </Button>
        ) : null}

        {status === "ACTIVE" ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                className="h-8 border-red-500/40 px-3 text-xs text-red-400 hover:bg-red-500/10 hover:text-red-300"
              >
                <UserX aria-hidden /> Bloquear
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Bloquear a «{aliado.name}»?</AlertDialogTitle>
                <AlertDialogDescription>
                  Perderá el acceso al portal de aliados y no podrá suscribirse ni firmar contratos. Sus
                  suscripciones y contratos se conservan; puedes desbloquearlo cuando quieras.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-red-600 text-white hover:bg-red-700"
                  onClick={() => statusMutation.mutate("BLOCKED")}
                >
                  Bloquear aliado
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}

        {status === "BLOCKED" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            className="h-8 border-emerald-500/40 px-3 text-xs text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300"
            onClick={() => statusMutation.mutate("ACTIVE")}
          >
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : <BadgeCheck aria-hidden />}
            Desbloquear
          </Button>
        ) : null}

        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 border-zinc-800 px-3 text-xs hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
          onClick={() => setEditOpen(true)}
        >
          <Pencil aria-hidden /> Editar
        </Button>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label={`Eliminar aliado ${aliado.name}`}
              title="Eliminar aliado"
              className="h-8 w-8 border-zinc-800 text-red-400 hover:bg-red-500/10 hover:text-red-300"
              disabled={busy}
            >
              {deleteMutation.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Eliminar a «{aliado.name}»?</AlertDialogTitle>
              <AlertDialogDescription>
                Se eliminarán también sus {aliado.subscriptionsCount}{" "}
                {aliado.subscriptionsCount === 1 ? "suscripción" : "suscripciones"} y sus contratos (incluidos
                los firmados). El número {aliado.phone} podrá registrarse de nuevo. Esta acción no se puede
                deshacer.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                className="bg-red-600 text-white hover:bg-red-700"
                onClick={() => deleteMutation.mutate()}
              >
                Eliminar aliado
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      {/* Diálogos */}
      {editOpen ? <AliadoEditDialog aliado={aliado} onClose={() => setEditOpen(false)} /> : null}
      {viewing ? <ViewContractDialog contract={viewing} onClose={() => setViewingId(null)} /> : null}
    </Card>
  )
}

// ============================================================
// Pestaña ALIADOS — listado
// ============================================================

function AliadosTab({
  aliados,
  contracts,
  contractsLoading,
}: {
  aliados: AdminAliadoItem[]
  contracts: ContractDTO[]
  contractsLoading: boolean
}) {
  const contractsByAliado = useMemo(() => {
    const map = new Map<string, ContractDTO[]>()
    for (const c of contracts) {
      const list = map.get(c.aliadoId)
      if (list) list.push(c)
      else map.set(c.aliadoId, [c])
    }
    return map
  }, [contracts])

  if (aliados.length === 0) {
    return (
      <Card className="gap-0 rounded-2xl p-0">
        <EmptyState
          icon={Handshake}
          title="Aún no hay aliados registrados"
          description="Cuando alguien se registre como aliado desde la landing con su celular, aparecerá aquí como Pendiente con su código de activación ALI-XXXXXX."
        />
      </Card>
    )
  }

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-display text-base font-bold text-zinc-100">Aliados registrados</h4>
        <p className="text-xs text-zinc-500">
          {aliados.length} {aliados.length === 1 ? "aliado" : "aliados"} · despliega cada tarjeta para ver su
          historial
        </p>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {aliados.map((a) => (
          <AliadoCard
            key={a.id}
            aliado={a}
            contracts={contractsByAliado.get(a.id) ?? []}
            contractsLoading={contractsLoading}
          />
        ))}
      </div>
    </div>
  )
}

// ============================================================
// Pestaña TÉRMINOS — editor del texto legal del programa
// ============================================================

function TermsEditor({
  initialText,
  saving,
  onSave,
}: {
  initialText: string
  saving: boolean
  onSave: (text: string) => void
}) {
  const [text, setText] = useState(initialText)
  const dirty = text !== initialText
  const trimmed = text.trim().length
  const tooShort = trimmed < 100
  const tooLong = text.length > 20000

  return (
    <div className="border-t border-zinc-800/70 pt-4">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={18}
        className="thin-scrollbar min-h-60 resize-y whitespace-pre-line border-zinc-800 bg-zinc-950/70 font-mono text-xs leading-relaxed"
        aria-label="Texto de los términos y condiciones del programa de aliados"
      />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className={cn("text-[11px] tabular-nums", tooShort || tooLong ? "text-red-400" : "text-zinc-500")}>
          {text.length.toLocaleString("es")} caracteres · mínimo 100 · máximo 20 000
          {tooShort ? " · el texto es demasiado corto" : ""}
          {tooLong ? " · el texto es demasiado largo" : ""}
        </p>
        <Button
          type="button"
          className="btn-gold font-semibold"
          disabled={saving || !dirty || tooShort || tooLong}
          onClick={() => onSave(text.trim())}
        >
          {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
          Guardar términos
        </Button>
      </div>
      {!dirty ? (
        <p className="mt-1.5 text-[11px] text-zinc-600">Sin cambios pendientes: el texto mostrado es el vigente.</p>
      ) : (
        <p className="mt-1.5 text-[11px] text-amber-300/80">Hay cambios sin guardar.</p>
      )}
    </div>
  )
}

function AliadosTermsTab() {
  const queryClient = useQueryClient()
  // Al restaurar se remonta el editor con el texto del servidor
  const [resetToken, setResetToken] = useState(0)

  const query = useQuery({
    queryKey: ALIADOS_QK.terms,
    queryFn: () => adminFetch<{ terms: { version: string; text: string } }>("/api/admin/aliados/terms"),
  })

  const saveMutation = useMutation({
    mutationFn: (text: string) =>
      adminFetch<{ ok: boolean }>("/api/admin/aliados/terms", {
        method: "PUT",
        body: JSON.stringify({ text }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ALIADOS_QK.terms })
      toast.success("Términos guardados")
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const restoreMutation = useMutation({
    mutationFn: async () => {
      const res = await query.refetch()
      if (res.error) throw res.error
      return res.data
    },
    onSuccess: () => {
      setResetToken((t) => t + 1)
      toast.success("Texto legal restaurado")
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (query.isLoading) {
    return (
      <Card className="gap-0 rounded-2xl p-4 sm:p-5">
        <Skeleton className="h-5 w-72" />
        <Skeleton className="mt-2 h-3 w-96 max-w-full" />
        <Skeleton className="mt-4 h-72 rounded-xl" />
      </Card>
    )
  }

  if (query.error || !query.data) {
    if (isLockedError(query.error)) return <LockedNotice />
    return (
      <QueryErrorView
        error={query.error ?? new Error("No se pudieron cargar los términos")}
        onRetry={() => void query.refetch()}
      />
    )
  }

  const terms = query.data.terms

  return (
    <Card className="gap-0 rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="font-display text-base font-bold text-zinc-100">
            Términos y condiciones del programa
          </h4>
          <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
            Versión {terms.version} · Los aliados deben aceptar estos términos al suscribirse a un servicio.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="border-zinc-700 hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
          disabled={restoreMutation.isPending}
          onClick={() => restoreMutation.mutate()}
          title="Descarta los cambios y vuelve al texto guardado en el servidor"
        >
          {restoreMutation.isPending ? (
            <Loader2 className="animate-spin" aria-hidden />
          ) : (
            <RotateCcw aria-hidden />
          )}
          Restaurar texto legal por defecto
        </Button>
      </div>

      <TermsEditor
        key={resetToken}
        initialText={terms.text}
        saving={saveMutation.isPending}
        onSave={(text) => saveMutation.mutate(text)}
      />
    </Card>
  )
}

// ============================================================
// GESTIÓN DE ALIADOS — vista principal
// ============================================================

export function AliadosManager() {
  const queryClient = useQueryClient()

  // --- Activación por código ---
  const [code, setCode] = useState("")
  const activateMutation = useMutation({
    mutationFn: (activationCode: string) =>
      adminFetch<{ aliado: AliadoDTO }>("/api/admin/aliados/activate", {
        method: "POST",
        body: JSON.stringify({ code: activationCode }),
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ALIADOS_QK.aliados })
      toast.success(`Aliado activado: ${res.aliado.name}`)
      setCode("")
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const query = useQuery({
    queryKey: ALIADOS_QK.aliados,
    queryFn: () => adminFetch<AdminAliadosPayload>("/api/admin/aliados"),
  })
  // Contratos: alimenta el historial por aliado y la pestaña Contratos (misma clave)
  const contractsQuery = useQuery({
    queryKey: ALIADOS_QK.contracts,
    queryFn: () => adminFetch<{ contracts: ContractDTO[] }>("/api/admin/aliados/contracts"),
  })

  const aliados = query.data?.aliados ?? []
  const contracts = contractsQuery.data?.contracts ?? []

  const counts = useMemo(() => {
    const c = { total: aliados.length, ACTIVE: 0, PENDING: 0, BLOCKED: 0 }
    for (const a of aliados) c[aliadoStatusOf(a.status)] += 1
    return c
  }, [aliados])

  const chips: { key: string; label: string; value: number; icon: LucideIcon; tone: string }[] = [
    { key: "total", label: "Total", value: counts.total, icon: Users, tone: "border-zinc-700 bg-zinc-900/60 text-zinc-200" },
    {
      key: "active",
      label: "Activos",
      value: counts.ACTIVE,
      icon: BadgeCheck,
      tone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    },
    {
      key: "pending",
      label: "Pendientes",
      value: counts.PENDING,
      icon: Clock,
      tone: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    },
    {
      key: "blocked",
      label: "Bloqueados",
      value: counts.BLOCKED,
      icon: Ban,
      tone: "border-red-500/30 bg-red-500/10 text-red-300",
    },
  ]

  function submitActivation(e: React.FormEvent) {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    if (c.length < 4) {
      toast.error("Escribe el código de activación (ALI-XXXXXX)")
      return
    }
    activateMutation.mutate(c)
  }

  if (query.isLoading) return <ManagerSkeleton />

  if (query.error) {
    if (isLockedError(query.error)) return <LockedNotice />
    return <QueryErrorView error={query.error} onRetry={() => void query.refetch()} />
  }

  return (
    <div className="space-y-4">
      {/* Cabecera + activación + estadísticas */}
      <Card className="gap-0 rounded-2xl p-4 sm:p-5">
        <div>
          <h3 className="font-display text-lg font-bold text-zinc-100 sm:text-xl">Gestión de Aliados</h3>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-zinc-500 sm:text-sm">
            Activa a tus socios comerciales por código, gestiona los banners de su portal y formaliza
            contratos digitales con firma de ambas partes.
          </p>
        </div>

        <form
          className="mt-4 flex flex-col gap-2 sm:flex-row"
          onSubmit={submitActivation}
          aria-label="Activar aliado por código"
        >
          <div className="relative flex-1">
            <KeyRound
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gold"
              aria-hidden
            />
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Código del aliado (ALI-XXXXXX)"
              aria-label="Código de activación del aliado"
              maxLength={16}
              autoComplete="off"
              spellCheck={false}
              className="border-gold/30 bg-zinc-950/70 pl-9 font-mono uppercase tracking-widest placeholder:font-sans placeholder:normal-case placeholder:tracking-normal"
            />
          </div>
          <Button
            type="submit"
            className="btn-gold shrink-0 font-semibold"
            disabled={activateMutation.isPending || code.trim().length < 4}
          >
            {activateMutation.isPending ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <UserCheck aria-hidden />
            )}
            Activar
          </Button>
        </form>
        <p className="mt-1.5 text-[11px] text-zinc-600">
          El aliado se registra desde la landing con su celular y te entrega su código ALI-XXXXXX. Actívalo
          aquí para que pueda entrar al portal.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Resumen de aliados por estado">
          {chips.map((chip) => {
            const Icon = chip.icon
            return (
              <div
                key={chip.key}
                className={cn("flex items-center gap-3 rounded-xl border px-3 py-2.5", chip.tone)}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden />
                <div className="min-w-0">
                  <p className="text-lg font-bold leading-none tabular-nums">{chip.value}</p>
                  <p className="mt-1 text-[11px] font-medium opacity-80">{chip.label}</p>
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      {/* Pestañas internas */}
      <Tabs defaultValue="aliados" className="gap-0">
        <Card className="gap-0 rounded-2xl p-2">
          <TabsList className="thin-scrollbar h-auto w-full justify-start overflow-x-auto bg-zinc-900/70 p-1">
            <TabsTrigger
              value="aliados"
              className="text-xs data-[state=active]:bg-zinc-800 data-[state=active]:text-gold-bright"
            >
              <Users className="h-3.5 w-3.5" aria-hidden /> Aliados
              <TabCount value={counts.total} />
            </TabsTrigger>
            <TabsTrigger
              value="banners"
              className="text-xs data-[state=active]:bg-zinc-800 data-[state=active]:text-gold-bright"
            >
              <ImageIcon className="h-3.5 w-3.5" aria-hidden /> Banners
            </TabsTrigger>
            <TabsTrigger
              value="contratos"
              className="text-xs data-[state=active]:bg-zinc-800 data-[state=active]:text-gold-bright"
            >
              <FileSignature className="h-3.5 w-3.5" aria-hidden /> Contratos
              <TabCount value={contracts.length} />
            </TabsTrigger>
            <TabsTrigger
              value="terminos"
              className="text-xs data-[state=active]:bg-zinc-800 data-[state=active]:text-gold-bright"
            >
              <ScrollText className="h-3.5 w-3.5" aria-hidden /> Términos
            </TabsTrigger>
          </TabsList>
        </Card>

        <TabsContent value="aliados" className="mt-4 outline-none">
          <AliadosTab
            aliados={aliados}
            contracts={contracts}
            contractsLoading={contractsQuery.isLoading}
          />
        </TabsContent>
        <TabsContent value="banners" className="mt-4 outline-none">
          <AliadosBannersTab />
        </TabsContent>
        <TabsContent value="contratos" className="mt-4 outline-none">
          <AliadosContractsTab aliados={aliados} />
        </TabsContent>
        <TabsContent value="terminos" className="mt-4 outline-none">
          <AliadosTermsTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}
