"use client"

// ============================================================
// ADMIN — CONTRATOS DIGITALES CON ALIADOS
// Historial de contratos agrupado por aliado (desplegable):
// crear en borrador, editar mientras el aliado no firme, enviar
// a firma, firmar como ALQEMIA (lienzo de firma), anular y ver
// el contrato completo con ambas firmas y sus fechas.
// ============================================================

import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock3,
  Eye,
  FileSignature,
  Loader2,
  Pencil,
  PenLine,
  Plus,
  Search,
  Send,
  Tag,
  Trash2,
  X,
} from "lucide-react"
import { toast } from "sonner"

import type { ContractDTO, ContractStatus, PartnerServiceDTO } from "@/lib/types"
import { cn } from "@/lib/utils"
import { SignaturePad } from "@/components/alqemia/aliados/signature-pad"
import { adminFetch, isLockedError } from "@/components/alqemia/admin/admin-fetch"
import {
  ALIADOS_QK,
  ContractStatusBadge,
  LockedNotice,
  QueryErrorView,
  contractStatusOf,
  dateInputToIso,
  formatDate,
  formatDateTime,
  formatMoney,
  formatUtcDate,
  initialOf,
  isoToDateInput,
  norm,
  type AdminAliadoItem,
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
import { Badge } from "@/components/ui/badge"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"

// ============================================================
// Constantes y utilidades
// ============================================================

type ContractsPayload = { contracts: ContractDTO[] }
type ServicesPayload = { services: PartnerServiceDTO[] }

type StatusFilter = "ALL" | ContractStatus

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "ALL", label: "Todos" },
  { value: "DRAFT", label: "Borradores" },
  { value: "PENDING", label: "Pendientes" },
  { value: "SIGNED", label: "Firmados" },
  { value: "CANCELLED", label: "Anulados" },
]

const CURRENCIES = ["USD", "EUR", "COP", "MXN"] as const

/** El contenido solo se edita mientras el aliado no haya firmado. */
function canEditContent(contract: ContractDTO): boolean {
  return !contract.aliadoSignature
}

/** Estado de una de las dos firmas (icono + texto, fecha en tooltip). */
function SignatureStatus({ label, signedAt }: { label: string; signedAt: string | null }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[11px]",
        signedAt ? "text-emerald-300" : "text-zinc-500"
      )}
      title={signedAt ? `Firmado el ${formatDateTime(signedAt)}` : "Sin firma"}
    >
      {signedAt ? (
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
      ) : (
        <Clock3 className="h-3.5 w-3.5" aria-hidden />
      )}
      {label}
    </span>
  )
}

function ContractsSkeleton() {
  return (
    <div className="space-y-4">
      <Card className="gap-0 rounded-2xl p-4 sm:p-5">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="mt-2 h-3 w-80 max-w-full" />
        <div className="mt-4 flex gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-24 rounded-full" />
          ))}
        </div>
      </Card>
      <div className="space-y-3">
        {Array.from({ length: 2 }).map((_, i) => (
          <Skeleton key={i} className="h-20 rounded-2xl" />
        ))}
      </div>
    </div>
  )
}

// ============================================================
// Tarjeta de contrato (dentro del grupo de un aliado)
// ============================================================

function ContractCard({
  contract,
  busy,
  onEdit,
  onSend,
  onSign,
  onView,
  onCancel,
  onDelete,
}: {
  contract: ContractDTO
  busy: boolean
  onEdit: () => void
  onSend: () => void
  onSign: () => void
  onView: () => void
  onCancel: () => void
  onDelete: () => void
}) {
  const status = contractStatusOf(contract.status)
  const editable = canEditContent(contract)

  return (
    <li className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h5 className="truncate text-sm font-semibold text-zinc-100">{contract.title}</h5>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500">
            {contract.service ? (
              <span className="inline-flex items-center gap-1 text-zinc-400">
                <Tag className="h-3 w-3" aria-hidden />
                {contract.service.title}
              </span>
            ) : (
              <span>Sin servicio del catálogo</span>
            )}
            <span>Creado el {formatDate(contract.createdAt)}</span>
          </p>
        </div>
        <ContractStatusBadge status={status} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/80 px-2.5 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-600">Monto</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-zinc-100">
            {formatMoney(contract.amount, contract.currency)}
          </p>
        </div>
        <div className="rounded-lg border border-gold/30 bg-gold/10 px-2.5 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gold-deep">
            Comisión {contract.commissionPct}%
          </p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-gold-bright">
            {formatMoney(contract.commissionAmount, contract.currency)}
          </p>
        </div>
        <div className="col-span-2 flex flex-col justify-center gap-0.5 rounded-lg border border-zinc-800/80 bg-zinc-950/80 px-2.5 py-2 sm:col-span-1">
          <SignatureStatus label="Firma ALQEMIA" signedAt={contract.adminSignedAt} />
          <SignatureStatus label="Firma del aliado" signedAt={contract.aliadoSignedAt} />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 border-t border-zinc-800/70 pt-3">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 border-zinc-800 px-3 text-xs hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
          onClick={onView}
        >
          <Eye aria-hidden /> Ver contrato
        </Button>

        {editable ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 border-zinc-800 px-3 text-xs hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
            onClick={onEdit}
          >
            <Pencil aria-hidden /> Editar
          </Button>
        ) : null}

        {status === "DRAFT" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            className="h-8 border-emerald-500/40 px-3 text-xs text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300"
            onClick={onSend}
          >
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
            Enviar a firma
          </Button>
        ) : null}

        {status === "PENDING" && !contract.adminSignature ? (
          <Button type="button" size="sm" className="btn-gold h-8 px-3 text-xs font-semibold" onClick={onSign}>
            <PenLine aria-hidden /> Firmar como ALQEMIA
          </Button>
        ) : null}

        {status === "DRAFT" || status === "PENDING" ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                className="h-8 border-red-500/30 px-3 text-xs text-red-400 hover:bg-red-500/10 hover:text-red-300"
              >
                <Ban aria-hidden /> Anular
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Anular el contrato «{contract.title}»?</AlertDialogTitle>
                <AlertDialogDescription>
                  Quedará en estado Anulado y el aliado ya no podrá firmarlo. El contrato sigue visible en
                  el historial.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-red-600 text-white hover:bg-red-700"
                  onClick={onCancel}
                >
                  Anular contrato
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}

        {status === "DRAFT" ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="outline"
                aria-label={`Eliminar contrato ${contract.title}`}
                title="Eliminar borrador"
                disabled={busy}
                className="h-8 w-8 border-zinc-800 text-red-400 hover:bg-red-500/10 hover:text-red-300"
              >
                <Trash2 aria-hidden />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Eliminar el borrador «{contract.title}»?</AlertDialogTitle>
                <AlertDialogDescription>
                  El contrato aún no ha sido enviado al aliado. Esta acción no se puede deshacer.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-red-600 text-white hover:bg-red-700"
                  onClick={onDelete}
                >
                  Eliminar
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
      </div>
    </li>
  )
}

// ============================================================
// Grupo por aliado (cabecera desplegable + historial)
// ============================================================

type ContractGroup = {
  aliadoId: string
  name: string
  phone: string
  /** Contratos que pasan el filtro */
  contracts: ContractDTO[]
  /** Total de contratos del aliado (sin filtro) */
  total: number
  /** Suma de comisiones no anuladas (sin filtro) */
  totalCommission: number
  /** Moneda del último contrato no anulado (para mostrar la suma) */
  currency: string
}

function AliadoContractGroup({
  group,
  collapsed,
  busyId,
  onToggle,
  onEdit,
  onSend,
  onSign,
  onView,
  onCancel,
  onDelete,
}: {
  group: ContractGroup
  collapsed: boolean
  busyId: string | null
  onToggle: () => void
  onEdit: (c: ContractDTO) => void
  onSend: (c: ContractDTO) => void
  onSign: (c: ContractDTO) => void
  onView: (c: ContractDTO) => void
  onCancel: (c: ContractDTO) => void
  onDelete: (c: ContractDTO) => void
}) {
  const filtered = group.contracts.length !== group.total

  return (
    <section aria-label={`Contratos de ${group.name}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={!collapsed}
        className={cn(
          "flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50 sm:p-4",
          collapsed
            ? "border-zinc-800 bg-zinc-950/60 hover:border-gold/40 hover:bg-gold/5"
            : "border-gold/40 bg-gold/10"
        )}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold/15 text-sm font-bold text-gold-bright ring-1 ring-gold/30">
          {initialOf(group.name)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate font-semibold text-zinc-100">{group.name}</span>
            <Badge
              variant="outline"
              className="rounded-full border-zinc-700 text-[10px] text-zinc-400"
            >
              {group.total} {group.total === 1 ? "contrato" : "contratos"}
            </Badge>
          </span>
          <span className="mt-0.5 block font-mono text-xs text-zinc-500">{group.phone}</span>
          <span className="mt-0.5 block text-[11px] text-zinc-500">
            Comisión en cartera:{""}
            <span className="ml-1 font-semibold text-gold-bright">
              {formatMoney(group.totalCommission, group.currency)}
            </span>
            {filtered ? <span className="ml-2 text-zinc-600">· mostrando {group.contracts.length}</span> : null}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "h-5 w-5 shrink-0 text-zinc-500 transition-transform",
            collapsed && "-rotate-90"
          )}
          aria-hidden
        />
      </button>

      {!collapsed ? (
        <ul className="mt-3 space-y-3 sm:ml-5 sm:border-l sm:border-zinc-800/70 sm:pl-4">
          {group.contracts.map((c) => (
            <ContractCard
              key={c.id}
              contract={c}
              busy={busyId === c.id}
              onEdit={() => onEdit(c)}
              onSend={() => onSend(c)}
              onSign={() => onSign(c)}
              onView={() => onView(c)}
              onCancel={() => onCancel(c)}
              onDelete={() => onDelete(c)}
            />
          ))}
        </ul>
      ) : null}
    </section>
  )
}

// ============================================================
// Editor de contrato (crear / editar)
// ============================================================

function ContractDialog({
  contract,
  aliados,
  services,
  servicesLoading,
  onClose,
}: {
  /** null = crear contrato nuevo */
  contract: ContractDTO | null
  aliados: AdminAliadoItem[]
  services: PartnerServiceDTO[]
  servicesLoading: boolean
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const isEdit = contract !== null

  const [aliadoId, setAliadoId] = useState(contract?.aliadoId ?? "")
  const [serviceId, setServiceId] = useState(contract?.serviceId ?? "")
  const [title, setTitle] = useState(contract?.title ?? "")
  const [amount, setAmount] = useState(contract ? String(contract.amount) : "")
  const [currency, setCurrency] = useState(
    contract && /^[A-Z]{3}$/.test(contract.currency) ? contract.currency : "USD"
  )
  const [pct, setPct] = useState(String(contract?.commissionPct ?? 30))
  /** Si el titular tocó la comisión, no se sobreescribe al cambiar de aliado */
  const [pctTouched, setPctTouched] = useState(contract !== null)
  const [scope, setScope] = useState(contract?.scope ?? "")
  const [paymentTerms, setPaymentTerms] = useState(contract?.paymentTerms ?? "")
  const [startDate, setStartDate] = useState(isoToDateInput(contract?.startDate))
  const [duration, setDuration] = useState(contract?.duration ?? "")
  const [extras, setExtras] = useState(contract?.extras ?? "")

  const selectedAliado = aliados.find((a) => a.id === aliadoId) ?? null

  const currencyOptions = useMemo(() => {
    const set = new Set<string>(CURRENCIES)
    set.add(currency)
    return Array.from(set)
  }, [currency])

  const estimatedCommission = (Number(amount) || 0) * ((Number(pct) || 0) / 100)

  function invalidateAll() {
    void queryClient.invalidateQueries({ queryKey: ALIADOS_QK.contracts })
    void queryClient.invalidateQueries({ queryKey: ALIADOS_QK.aliados })
  }

  const saveMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      isEdit && contract
        ? adminFetch<{ contract: ContractDTO }>(`/api/admin/aliados/contracts/${contract.id}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : adminFetch<{ contract: ContractDTO }>("/api/admin/aliados/contracts", {
            method: "POST",
            body: JSON.stringify(payload),
          }),
    onSuccess: () => {
      invalidateAll()
      toast.success(isEdit ? "Contrato actualizado" : "Contrato creado en borrador")
      onClose()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  /** Al elegir aliado, la comisión por defecto es la de su nivel actual. */
  function onAliadoChange(id: string) {
    setAliadoId(id)
    if (!pctTouched) {
      const a = aliados.find((x) => x.id === id)
      if (a) setPct(String(a.commissionPct))
    }
  }

  function buildPayload(): Record<string, unknown> | null {
    if (!aliadoId) {
      toast.error("Selecciona un aliado")
      return null
    }
    const t = title.trim()
    if (t.length < 3 || t.length > 150) {
      toast.error("El título debe tener entre 3 y 150 caracteres")
      return null
    }
    const amt = Number(amount)
    if (amount.trim() === "" || !Number.isFinite(amt) || amt < 0) {
      toast.error("Indica un monto válido (0 o más)")
      return null
    }
    const p = Number(pct)
    if (!Number.isFinite(p) || p < 0 || p > 100) {
      toast.error("La comisión debe estar entre 0 y 100%")
      return null
    }
    const cur = currency.trim().toUpperCase()
    if (!/^[A-Z]{3}$/.test(cur)) {
      toast.error("La moneda debe ser un código de 3 letras")
      return null
    }
    const startIso = startDate.trim() ? dateInputToIso(startDate.trim()) : null
    if (startDate.trim() && !startIso) {
      toast.error("Fecha de inicio inválida")
      return null
    }
    return {
      aliadoId,
      serviceId: serviceId || null,
      title: t,
      amount: Math.round(amt * 100) / 100,
      currency: cur,
      commissionPct: Math.round(p),
      scope: scope.trim(),
      paymentTerms: paymentTerms.trim(),
      startDate: startIso,
      duration: duration.trim(),
      extras: extras.trim(),
    }
  }

  const saving = saveMutation.isPending

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
    >
      <DialogContent className="thin-scrollbar max-h-[90vh] overflow-y-auto border-zinc-800 bg-zinc-950 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar contrato" : "Nuevo contrato"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Los cambios se guardan sobre el contrato actual. Una vez el aliado firme, el contenido ya no se podrá editar."
              : "Se crea en estado Borrador. Revísalo y envíalo al aliado para su firma."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Partes */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="contract-aliado">Aliado</Label>
              <Select value={aliadoId} onValueChange={onAliadoChange} disabled={saving}>
                <SelectTrigger id="contract-aliado" className="mt-2 w-full border-zinc-800 bg-zinc-950/70">
                  <SelectValue placeholder="Selecciona un aliado" />
                </SelectTrigger>
                <SelectContent className="max-h-72 thin-scrollbar border-zinc-800 bg-zinc-950">
                  {aliados.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <span className="truncate">{a.name}</span>
                        <span className="font-mono text-[11px] text-zinc-500">{a.phone}</span>
                        {a.status === "BLOCKED" ? (
                          <span className="text-[10px] font-semibold uppercase text-red-400">bloqueado</span>
                        ) : null}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="contract-service">Servicio del catálogo (opcional)</Label>
              <Select value={serviceId || "none"} onValueChange={(v) => setServiceId(v === "none" ? "" : v)} disabled={saving}>
                <SelectTrigger id="contract-service" className="mt-2 w-full border-zinc-800 bg-zinc-950/70">
                  <SelectValue placeholder="Sin servicio" />
                </SelectTrigger>
                <SelectContent className="max-h-72 thin-scrollbar border-zinc-800 bg-zinc-950">
                  <SelectItem value="none">Sin servicio</SelectItem>
                  {servicesLoading ? (
                    <div className="px-2 py-1.5 text-xs text-zinc-500">Cargando servicios…</div>
                  ) : (
                    services.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.title}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Título */}
          <div>
            <Label htmlFor="contract-title">Título del contrato</Label>
            <Input
              id="contract-title"
              value={title}
              maxLength={150}
              placeholder="Ej. Implementación de tienda online para Comercio X"
              className="mt-2 border-zinc-800 bg-zinc-950/70"
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          {/* Económico */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="contract-amount">Monto</Label>
              <Input
                id="contract-amount"
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                placeholder="0"
                className="mt-2 border-zinc-800 bg-zinc-950/70"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="contract-currency">Moneda</Label>
              <Select value={currency} onValueChange={setCurrency} disabled={saving}>
                <SelectTrigger id="contract-currency" className="mt-2 w-full border-zinc-800 bg-zinc-950/70">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="border-zinc-800 bg-zinc-950">
                  {currencyOptions.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="contract-pct">Comisión del aliado</Label>
              <div className="relative mt-2">
                <Input
                  id="contract-pct"
                  type="number"
                  min={0}
                  max={100}
                  className="border-zinc-800 bg-zinc-950/70 pr-8"
                  value={pct}
                  onChange={(e) => {
                    setPct(e.target.value)
                    setPctTouched(true)
                  }}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-zinc-500">
                  %
                </span>
              </div>
            </div>
          </div>
          <p className="-mt-2 text-[11px] text-zinc-600">
            30% normal · 40% tras 50 ventas
            {selectedAliado ? (
              <>
                {" "}
                · Nivel actual de <span className="text-zinc-400">{selectedAliado.name}</span>:{" "}
                <span className="font-semibold text-gold">{selectedAliado.commissionPct}%</span>
              </>
            ) : null}
            {" · "}
            Comisión estimada:{" "}
            <span className="font-semibold text-gold-bright">
              {formatMoney(estimatedCommission, currency || "USD")}
            </span>
          </p>

          {/* Textos */}
          <div>
            <Label htmlFor="contract-scope">Alcance</Label>
            <Textarea
              id="contract-scope"
              rows={4}
              maxLength={4000}
              placeholder="Qué incluye y qué no incluye este acuerdo: entregables, fases, responsabilidades…"
              className="mt-2 resize-y border-zinc-800 bg-zinc-950/70"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="contract-payment">Forma de pago</Label>
            <Textarea
              id="contract-payment"
              rows={3}
              maxLength={2000}
              placeholder="Anticipo, cuotas, hitos y plazos de pago de la comisión…"
              className="mt-2 resize-y border-zinc-800 bg-zinc-950/70"
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="contract-start">Fecha de inicio</Label>
              <Input
                id="contract-start"
                type="date"
                className="mt-2 border-zinc-800 bg-zinc-950/70"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="contract-duration">Vigencia</Label>
              <Input
                id="contract-duration"
                maxLength={120}
                placeholder="Ej. 3 meses · hasta la entrega final"
                className="mt-2 border-zinc-800 bg-zinc-950/70"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              />
            </div>
          </div>
          <div>
            <Label htmlFor="contract-extras">Cláusulas adicionales</Label>
            <Textarea
              id="contract-extras"
              rows={3}
              maxLength={4000}
              placeholder="Extras, apoyo en cierre, confidencialidad, condiciones especiales…"
              className="mt-2 resize-y border-zinc-800 bg-zinc-950/70"
              value={extras}
              onChange={(e) => setExtras(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="border-zinc-700"
            disabled={saving}
            onClick={onClose}
          >
            <X aria-hidden /> Cancelar
          </Button>
          <Button
            type="button"
            className="btn-gold font-semibold"
            disabled={saving}
            onClick={() => {
              const payload = buildPayload()
              if (payload) saveMutation.mutate(payload)
            }}
          >
            {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
            {isEdit ? "Guardar cambios" : "Crear contrato"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ============================================================
// Firma como ALQEMIA (resumen + lienzo de firma)
// ============================================================

function SummaryItem({ label, value, gold = false }: { label: string; value: string; gold?: boolean }) {
  return (
    <div>
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-zinc-600">{label}</dt>
      <dd className={cn("mt-0.5 text-sm font-semibold", gold ? "text-gold-bright" : "text-zinc-100")}>
        {value}
      </dd>
    </div>
  )
}

function SignContractDialog({ contract, onClose }: { contract: ContractDTO; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [signature, setSignature] = useState<string | null>(null)

  const signMutation = useMutation({
    mutationFn: (sig: string) =>
      adminFetch<{ contract: ContractDTO }>(`/api/admin/aliados/contracts/${contract.id}/sign-admin`, {
        method: "POST",
        body: JSON.stringify({ signature: sig }),
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ALIADOS_QK.contracts })
      void queryClient.invalidateQueries({ queryKey: ALIADOS_QK.aliados })
      toast.success(
        res.contract.status === "SIGNED"
          ? "Contrato firmado por ambas partes"
          : "Firma de ALQEMIA registrada: pendiente la firma del aliado"
      )
      onClose()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const signing = signMutation.isPending

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !signing) onClose()
      }}
    >
      <DialogContent className="thin-scrollbar max-h-[90vh] overflow-y-auto border-zinc-800 bg-zinc-950 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Firmar como ALQEMIA</DialogTitle>
          <DialogDescription>
            Revisa el acuerdo y dibuja tu firma. Si el aliado ya firmó, el contrato quedará firmado por
            ambas partes.
          </DialogDescription>
        </DialogHeader>

        {/* Resumen del contrato */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-zinc-100">{contract.title}</p>
              <p className="mt-0.5 text-xs text-zinc-500">
                {contract.aliado?.name ?? "Aliado"}
                {contract.service ? ` · ${contract.service.title}` : ""}
              </p>
            </div>
            <ContractStatusBadge status={contract.status} />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SummaryItem label="Monto" value={formatMoney(contract.amount, contract.currency)} />
            <SummaryItem
              label={`Comisión ${contract.commissionPct}%`}
              value={formatMoney(contract.commissionAmount, contract.currency)}
              gold
            />
            <SummaryItem label="Inicio" value={formatUtcDate(contract.startDate)} />
            <SummaryItem label="Vigencia" value={contract.duration || "—"} />
          </dl>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-zinc-800/70 pt-3">
            <SignatureStatus label="Firma del aliado" signedAt={contract.aliadoSignedAt} />
            <SignatureStatus label="Firma de ALQEMIA" signedAt={contract.adminSignedAt} />
          </div>
        </div>

        <div>
          <Label>Firma del titular (ALQEMIA)</Label>
          <SignaturePad className="mt-2" onChange={setSignature} disabled={signing} />
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" className="border-zinc-700" disabled={signing} onClick={onClose}>
            <X aria-hidden /> Cancelar
          </Button>
          <Button
            type="button"
            className="btn-gold font-semibold"
            disabled={!signature || signing}
            onClick={() => signature && signMutation.mutate(signature)}
          >
            {signing ? <Loader2 className="animate-spin" aria-hidden /> : <PenLine aria-hidden />}
            Firmar contrato
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ============================================================
// Ver contrato (solo lectura: todos los campos + ambas firmas)
// ============================================================

function Field({ label, value, sub, gold, mono }: { label: string; value: string; sub?: string; gold?: boolean; mono?: boolean }) {
  return (
    <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/80 px-3 py-2">
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-zinc-600">{label}</dt>
      <dd className={cn("mt-0.5 text-sm", gold ? "font-semibold text-gold-bright" : "text-zinc-100", mono && "font-mono")}>
        {value}
      </dd>
      {sub ? <dd className="mt-0.5 font-mono text-[11px] text-zinc-500">{sub}</dd> : null}
    </div>
  )
}

function TextBlock({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{title}</h4>
      {text ? (
        <p className="mt-1.5 whitespace-pre-line rounded-lg border border-zinc-800/80 bg-zinc-950/80 px-3 py-2.5 text-sm leading-relaxed text-zinc-300">
          {text}
        </p>
      ) : (
        <p className="mt-1.5 text-sm text-zinc-600">—</p>
      )}
    </div>
  )
}

function SignatureBox({ label, signature, signedAt }: { label: string; signature: string | null; signedAt: string | null }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{label}</p>
      {signature ? (
        <>
          <img
            src={signature}
            alt={`Firma de ${label}`}
            className="mt-2 h-24 w-full rounded-lg border border-zinc-800 bg-black object-contain"
          />
          <p className="mt-1.5 text-[11px] text-emerald-300">Firmado el {formatDateTime(signedAt)}</p>
        </>
      ) : (
        <p className="mt-2 flex h-24 items-center justify-center rounded-lg border border-dashed border-zinc-800 text-xs text-zinc-600">
          Pendiente de firma
        </p>
      )}
    </div>
  )
}

export function ViewContractDialog({ contract, onClose }: { contract: ContractDTO; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="thin-scrollbar max-h-[90vh] overflow-y-auto border-zinc-800 bg-zinc-950 sm:max-w-3xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle className="min-w-0 truncate">{contract.title}</DialogTitle>
            <ContractStatusBadge status={contract.status} />
          </div>
          <DialogDescription>
            {contract.aliado?.name ?? "Aliado"}
            {contract.service ? ` · ${contract.service.title}` : ""}
            {` · Creado el ${formatDateTime(contract.createdAt)} · Actualizado el ${formatDateTime(contract.updatedAt)}`}
          </DialogDescription>
        </DialogHeader>

        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Field label="Aliado" value={contract.aliado?.name ?? "—"} sub={contract.aliado?.phone} />
          <Field label="Servicio" value={contract.service?.title ?? "Sin servicio"} />
          <Field label="Monto" value={formatMoney(contract.amount, contract.currency)} mono />
          <Field
            label="Comisión"
            value={`${contract.commissionPct}% · ${formatMoney(contract.commissionAmount, contract.currency)}`}
            gold
          />
          <Field label="Fecha de inicio" value={formatUtcDate(contract.startDate)} />
          <Field label="Vigencia" value={contract.duration || "—"} />
        </dl>

        <div className="space-y-4">
          <TextBlock title="Alcance" text={contract.scope} />
          <TextBlock title="Forma de pago" text={contract.paymentTerms} />
          <TextBlock title="Cláusulas adicionales" text={contract.extras} />

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Firmas</h4>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <SignatureBox
                label="ALQEMIA (titular)"
                signature={contract.adminSignature}
                signedAt={contract.adminSignedAt}
              />
              <SignatureBox
                label="Aliado"
                signature={contract.aliadoSignature}
                signedAt={contract.aliadoSignedAt}
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" className="border-zinc-700" onClick={onClose}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ============================================================
// PESTAÑA CONTRATOS — vista principal (agrupada por aliado)
// ============================================================

export function AliadosContractsTab({ aliados }: { aliados: AdminAliadoItem[] }) {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL")
  const [search, setSearch] = useState("")
  /** Aliados con el historial contraído (vacío = todo desplegado) */
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [signingId, setSigningId] = useState<string | null>(null)
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ALIADOS_QK.contracts,
    queryFn: () => adminFetch<ContractsPayload>("/api/admin/aliados/contracts"),
  })
  // Catálogo Partners (misma clave que el gestor de servicios → caché compartida)
  const servicesQuery = useQuery({
    queryKey: ["admin-partners"],
    queryFn: () => adminFetch<ServicesPayload>("/api/admin/partners/services"),
  })

  const contracts = query.data?.contracts ?? []
  const services = servicesQuery.data?.services ?? []

  const editing = editingId ? (contracts.find((c) => c.id === editingId) ?? null) : null
  const signing = signingId ? (contracts.find((c) => c.id === signingId) ?? null) : null
  const viewing = viewingId ? (contracts.find((c) => c.id === viewingId) ?? null) : null

  const aliadoById = useMemo(() => new Map(aliados.map((a) => [a.id, a])), [aliados])

  function invalidateAll() {
    void queryClient.invalidateQueries({ queryKey: ALIADOS_QK.contracts })
    void queryClient.invalidateQueries({ queryKey: ALIADOS_QK.aliados })
  }

  const patchMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown>; okMessage: string }) =>
      adminFetch<{ contract: ContractDTO }>(`/api/admin/aliados/contracts/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: (_res, vars) => {
      invalidateAll()
      toast.success(vars.okMessage)
    },
    onError: (err: Error) => toast.error(err.message),
    onSettled: () => setBusyId(null),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      adminFetch<{ ok: boolean }>(`/api/admin/aliados/contracts/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidateAll()
      toast.success("Borrador eliminado")
    },
    onError: (err: Error) => toast.error(err.message),
    onSettled: () => setBusyId(null),
  })

  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { ALL: contracts.length, DRAFT: 0, PENDING: 0, SIGNED: 0, CANCELLED: 0 }
    for (const x of contracts) c[contractStatusOf(x.status)] += 1
    return c
  }, [contracts])

  /** Historial agrupado por aliado (los grupos sin contratos tras filtrar se ocultan). */
  const groups = useMemo<ContractGroup[]>(() => {
    const q = norm(search)
    const map = new Map<string, ContractGroup>()
    for (const c of contracts) {
      const statusOk = statusFilter === "ALL" || contractStatusOf(c.status) === statusFilter
      if (!statusOk) continue
      const name = c.aliado?.name ?? aliadoById.get(c.aliadoId)?.name ?? ""
      const searchOk =
        !q ||
        norm(name).includes(q) ||
        norm(c.title).includes(q) ||
        norm(c.service?.title ?? "").includes(q)
      if (!searchOk) continue
      let g = map.get(c.aliadoId)
      if (!g) {
        g = {
          aliadoId: c.aliadoId,
          name: name || "Aliado eliminado",
          phone: c.aliado?.phone ?? aliadoById.get(c.aliadoId)?.phone ?? "",
          contracts: [],
          total: 0,
          totalCommission: 0,
          currency: c.currency,
        }
        map.set(c.aliadoId, g)
      }
      g.contracts.push(c)
    }
    // Totales del aliado sobre TODOS sus contratos (sin filtro)
    for (const c of contracts) {
      const g = map.get(c.aliadoId)
      if (!g) continue
      g.total += 1
      if (contractStatusOf(c.status) !== "CANCELLED") {
        g.totalCommission += c.commissionAmount
        g.currency = c.currency
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, "es"))
  }, [contracts, aliadoById, statusFilter, search])

  const anyCollapsed = groups.some((g) => collapsed.has(g.aliadoId))

  function toggleGroup(id: string) {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll() {
    setCollapsed(anyCollapsed ? new Set() : new Set(groups.map((g) => g.aliadoId)))
  }

  function openEditor(contract: ContractDTO | null) {
    setEditingId(contract?.id ?? null)
    setEditorOpen(true)
  }

  function sendToSign(contract: ContractDTO) {
    setBusyId(contract.id)
    patchMutation.mutate({
      id: contract.id,
      body: { status: "PENDING" },
      okMessage: "Contrato enviado a firma del aliado",
    })
  }

  function cancelContract(contract: ContractDTO) {
    setBusyId(contract.id)
    patchMutation.mutate({
      id: contract.id,
      body: { status: "CANCELLED" },
      okMessage: "Contrato anulado",
    })
  }

  function deleteContract(contract: ContractDTO) {
    setBusyId(contract.id)
    deleteMutation.mutate(contract.id)
  }

  if (query.isLoading) return <ContractsSkeleton />

  if (query.error) {
    if (isLockedError(query.error)) return <LockedNotice />
    return <QueryErrorView error={query.error} onRetry={() => void query.refetch()} />
  }

  return (
    <div className="space-y-4">
      {/* Herramientas */}
      <Card className="gap-0 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="font-display text-base font-bold text-zinc-100">Contratos digitales</h4>
            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-zinc-500">
              Crea el contrato en borrador, envíalo a la firma del aliado y fírmalo como ALQEMIA. Queda
              firmado cuando ambas partes han firmado. El historial se agrupa por aliado.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {groups.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                className="border-zinc-700 hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
                onClick={toggleAll}
              >
                {anyCollapsed ? <ChevronsUpDown aria-hidden /> : <ChevronsDownUp aria-hidden />}
                {anyCollapsed ? "Expandir todo" : "Contraer todo"}
              </Button>
            ) : null}
            <Button type="button" className="btn-gold font-semibold" onClick={() => openEditor(null)}>
              <Plus aria-hidden /> Nuevo contrato
            </Button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-800/70 pt-4">
          <div className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                aria-pressed={statusFilter === f.value}
                className={cn(
                  "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors",
                  statusFilter === f.value
                    ? "border-gold/50 bg-gold/15 text-gold-bright"
                    : "border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                )}
              >
                {f.label}
                <span
                  className={cn(
                    "text-[10px]",
                    statusFilter === f.value ? "text-gold" : "text-zinc-600"
                  )}
                >
                  {counts[f.value]}
                </span>
              </button>
            ))}
          </div>
          <div className="relative ml-auto w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
              aria-hidden
            />
            <Input
              value={search}
              placeholder="Buscar por aliado o título…"
              aria-label="Buscar contratos por aliado o título"
              className="border-zinc-800 bg-zinc-950/70 pl-9"
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </Card>

      {/* Historial */}
      {contracts.length === 0 ? (
        <Card className="gap-0 rounded-2xl p-0">
          <EmptyState
            icon={FileSignature}
            title="Aún no hay contratos"
            description="Crea el primer contrato digital para un aliado: define monto, comisión y condiciones, envíalo a su firma y fírmalo como ALQEMIA."
            action={
              <Button type="button" className="btn-gold font-semibold" onClick={() => openEditor(null)}>
                <Plus aria-hidden /> Nuevo contrato
              </Button>
            }
          />
        </Card>
      ) : groups.length === 0 ? (
        <Card className="gap-0 rounded-2xl p-0">
          <EmptyState
            icon={Search}
            title="No hay coincidencias"
            description="Ningún contrato coincide con el filtro o la búsqueda actuales."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setStatusFilter("ALL")
                  setSearch("")
                }}
              >
                Limpiar filtros
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {groups.map((g) => (
            <AliadoContractGroup
              key={g.aliadoId}
              group={g}
              collapsed={collapsed.has(g.aliadoId)}
              busyId={busyId}
              onToggle={() => toggleGroup(g.aliadoId)}
              onEdit={openEditor}
              onSend={sendToSign}
              onSign={(c) => setSigningId(c.id)}
              onView={(c) => setViewingId(c.id)}
              onCancel={cancelContract}
              onDelete={deleteContract}
            />
          ))}
        </div>
      )}

      {/* Diálogos */}
      {editorOpen ? (
        <ContractDialog
          contract={editing}
          aliados={aliados}
          services={services}
          servicesLoading={servicesQuery.isLoading}
          onClose={() => {
            setEditorOpen(false)
            setEditingId(null)
          }}
        />
      ) : null}
      {signing ? <SignContractDialog contract={signing} onClose={() => setSigningId(null)} /> : null}
      {viewing ? <ViewContractDialog contract={viewing} onClose={() => setViewingId(null)} /> : null}
    </div>
  )
}
