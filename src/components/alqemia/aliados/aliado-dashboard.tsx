"use client"

// ============================================================
// PORTAL DE ALIADOS — Dashboard del aliado activo
// Mini-app externa para socios de venta: banners promocionales,
// tarjeta de nivel de comisión (Vara Alta al superar el umbral),
// catálogo de servicios con suscripción bajo términos, listado de
// servicios suscritos y contratos digitales con firma dibujada.
// Todo consume /api/aliados/* con la sesión por cookie.
// ============================================================

import { useEffect, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  Coins,
  ExternalLink,
  FileCheck2,
  FileSignature,
  Handshake,
  Layers,
  Loader2,
  Package,
  PenLine,
  PlayCircle,
  RotateCcw,
  ScrollText,
  X,
  Zap,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ManifestoEssence } from "@/components/alqemia/manifesto/manifesto-view"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/alqemia/empty-state"
import { ServiceFicha } from "@/components/alqemia/partners/service-ficha"
import { SignaturePad } from "@/components/alqemia/aliados/signature-pad"
import { cn } from "@/lib/utils"
import {
  CONTRACT_STATUS_LABEL,
  type AliadoDTO,
  type AliadoSubscriptionDTO,
  type ContractDTO,
  type ContractStatus,
  type PartnerBannerDTO,
  type PartnerCategoryDTO,
  type PartnerServiceDTO,
} from "@/lib/types"

// ------------------------------------------------------------
// Tipos de respuesta
// ------------------------------------------------------------

type CatalogResponse = { services: PartnerServiceDTO[]; categories: PartnerCategoryDTO[] }
type BannersResponse = { banners: PartnerBannerDTO[] }
type SubscriptionsResponse = { subscriptions: AliadoSubscriptionDTO[] }
type ContractsResponse = { contracts: ContractDTO[] }
type TermsResponse = { terms: { version: string; text: string } }

// ------------------------------------------------------------
// Utilidades
// ------------------------------------------------------------

function money(amount: number, currency: string): string {
  const value =
    amount === Math.round(amount)
      ? new Intl.NumberFormat("es-CO").format(amount)
      : new Intl.NumberFormat("es-CO", { minimumFractionDigits: 2 }).format(amount)
  return `${currency} ${value}`
}

function priceLabel(price: number, currency: string): string {
  const value = price === Math.round(price) ? new Intl.NumberFormat("es-CO").format(price) : price.toFixed(2)
  return `${currency} ${value}`
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" })
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleString("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

/** Convierte un enlace de YouTube (watch?v= o youtu.be) en URL de embed. */
function youtubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url)
    if (u.hostname === "youtu.be" || u.hostname === "www.youtu.be") {
      const id = u.pathname.slice(1).trim()
      return id ? `https://www.youtube.com/embed/${id}` : null
    }
    if (u.hostname === "youtube.com" || u.hostname === "www.youtube.com" || u.hostname === "m.youtube.com") {
      const v = u.searchParams.get("v")
      if (v) return `https://www.youtube.com/embed/${v}`
      const m = u.pathname.match(/\/embed\/([\w-]+)/)
      if (m) return `https://www.youtube.com/embed/${m[1]}`
    }
    return null
  } catch {
    return null
  }
}

// ------------------------------------------------------------
// Fragmentos compartidos
// ------------------------------------------------------------

function SectionHeader({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
        {title}
      </h2>
      {hint && (
        <span className="text-[11px] text-zinc-500" aria-live="polite">
          {hint}
        </span>
      )}
    </div>
  )
}

function ErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card className="gap-0 rounded-2xl p-0">
      <EmptyState
        icon={AlertTriangle}
        title="No se pudo cargar la información"
        description={message}
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-gold/40 text-gold-bright hover:bg-gold/10 hover:text-gold-bright"
            onClick={onRetry}
          >
            <RotateCcw aria-hidden />
            Reintentar
          </Button>
        }
      />
    </Card>
  )
}

function StatChip({ icon: Icon, value, label }: { icon: typeof Coins; value: string; label: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-zinc-800/80 bg-zinc-900/60 px-3 py-2.5 sm:px-4 sm:py-3">
      <span className="flex min-w-0 items-center gap-1.5 text-gold-bright">
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="truncate text-sm font-bold sm:text-lg">{value}</span>
      </span>
      <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-zinc-500 sm:text-[11px]">
        {label}
      </span>
    </div>
  )
}

// ------------------------------------------------------------
// Banners
// ------------------------------------------------------------

function BannerCard({ banner }: { banner: PartnerBannerDTO }) {
  const video = banner.videoUrl
  const embed = video ? youtubeEmbedUrl(video) : null
  const isInternalVideo = Boolean(video && video.startsWith("/"))
  const isExternalVideo = Boolean(video && !embed && !isInternalVideo)

  return (
    <article className="relative w-[85vw] max-w-md shrink-0 snap-start overflow-hidden rounded-2xl border border-gold/25 bg-zinc-950 sm:w-[420px]">
      {/* Video interno (mp4 subido al almacén de medios) */}
      {isInternalVideo && video && (
        <video
          controls
          muted
          playsInline
          preload="metadata"
          poster={banner.imageUrl ?? undefined}
          className="aspect-video w-full bg-black object-cover"
        >
          <source src={video} />
          Tu navegador no puede reproducir este video.
        </video>
      )}

      {/* Video de YouTube embebido */}
      {embed && (
        <div className="aspect-video w-full overflow-hidden bg-black">
          <iframe
            src={embed}
            title={banner.title}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
          />
        </div>
      )}

      {/* Fondo con imagen (o gradiente dorado si no hay) */}
      {!isInternalVideo && !embed && (
        <div className="relative min-h-[210px] sm:min-h-[230px]">
          {banner.imageUrl ? (
            <img
              src={banner.imageUrl}
              alt={`Banner: ${banner.title}`}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div
              className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(217,164,65,0.28),transparent_65%)] bg-zinc-950"
              aria-hidden
            />
          )}
          <div
            className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/65 to-zinc-950/10"
            aria-hidden
          />
        </div>
      )}

      {/* Contenido */}
      <div className={cn("relative p-4 sm:p-5", !isInternalVideo && !embed && "-mt-24 sm:-mt-28")}>
        <h3 className="text-lg font-bold leading-tight text-white">{banner.title}</h3>
        {banner.subtitle && (
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-zinc-300">{banner.subtitle}</p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {banner.ctaLabel && banner.ctaUrl && (
            <Button asChild className="btn-gold h-10 font-semibold">
              <a href={banner.ctaUrl} target="_blank" rel="noopener noreferrer">
                {banner.ctaLabel}
                <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden />
              </a>
            </Button>
          )}
          {isExternalVideo && video && (
            <Button
              asChild
              variant="outline"
              className="h-10 border-gold/40 text-gold-bright hover:bg-gold/10 hover:text-gold-bright"
            >
              <a href={video} target="_blank" rel="noopener noreferrer">
                <PlayCircle className="mr-1.5 h-4 w-4" aria-hidden />
                Ver video
              </a>
            </Button>
          )}
        </div>
      </div>
    </article>
  )
}

function BannerSkeleton() {
  return (
    <div className="w-[85vw] max-w-md shrink-0 overflow-hidden rounded-2xl border border-zinc-800 sm:w-[420px]">
      <Skeleton className="aspect-video w-full rounded-none" />
      <div className="space-y-2.5 p-4">
        <Skeleton className="h-5 w-2/3 rounded" />
        <Skeleton className="h-3 w-full rounded" />
        <Skeleton className="h-3 w-4/5 rounded" />
        <Skeleton className="mt-2 h-10 w-36 rounded-lg" />
      </div>
    </div>
  )
}

// ------------------------------------------------------------
// Tarjeta de nivel de comisión
// ------------------------------------------------------------

function TierCard({ aliado }: { aliado: AliadoDTO }) {
  const atMaxTier = aliado.commissionPct >= 40
  const pct = atMaxTier ? 100 : Math.min(100, (aliado.signedContractsCount / Math.max(1, aliado.nextTierAt)) * 100)

  return (
    <Card className="gap-0 rounded-2xl border-gold/25 bg-gradient-to-b from-gold/10 via-zinc-950/70 to-zinc-950/70 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Tu comisión</p>
          <p className="mt-1 text-4xl font-bold text-gold-bright">
            {aliado.commissionPct}
            <span className="text-xl">%</span>
          </p>
        </div>
        <span className="rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-gold-bright">
          {atMaxTier ? "Vara Alta" : "Nivel estándar"}
        </span>
      </div>

      <Progress
        value={pct}
        className="mt-4 h-2 bg-zinc-800 [&_[data-slot=progress-indicator]]:bg-gradient-to-r [&_[data-slot=progress-indicator]]:from-gold [&_[data-slot=progress-indicator]]:to-gold-bright"
        aria-label={`Progreso hacia el 40% de comisión: ${aliado.signedContractsCount} de ${aliado.nextTierAt} ventas`}
      />
      <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">
        {atMaxTier ? (
          <>Nivel máximo alcanzado: comisión del 40% (Vara Alta).</>
        ) : (
          <>
            <span className="font-semibold text-gold-bright">
              {aliado.signedContractsCount}/{aliado.nextTierAt}
            </span>{" "}
            ventas para el 40% (Vara Alta)
          </>
        )}
      </p>
    </Card>
  )
}

// ------------------------------------------------------------
// Catálogo
// ------------------------------------------------------------

function CatalogCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/70">
      <Skeleton className="aspect-video w-full rounded-none" />
      <div className="space-y-2.5 p-4">
        <Skeleton className="h-4 w-3/4 rounded" />
        <Skeleton className="h-3 w-full rounded" />
        <Skeleton className="h-3 w-5/6 rounded" />
        <div className="mt-3 flex gap-2">
          <Skeleton className="h-9 flex-1 rounded-lg" />
          <Skeleton className="h-9 w-24 rounded-lg" />
        </div>
      </div>
    </div>
  )
}

function CatalogServiceCard({
  service,
  subscribed,
  onOpen,
  onSubscribe,
}: {
  service: PartnerServiceDTO
  subscribed: boolean
  onOpen: () => void
  onSubscribe: () => void
}) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/70 transition-colors hover:border-gold/40">
      {/* Imagen (clic abre la ficha) */}
      <button
        type="button"
        onClick={onOpen}
        className="relative aspect-video w-full overflow-hidden bg-zinc-900 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50"
        aria-label={`Ver ficha de ${service.title}`}
      >
        {service.image ? (
          <img
            src={service.image}
            alt={`Imagen de ${service.title}`}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-zinc-900 via-zinc-950 to-black text-zinc-600">
            <Zap className="h-8 w-8 text-gold/40" aria-hidden />
            <span className="text-[11px] font-medium uppercase tracking-widest">ALQEMIA PARTNERS</span>
          </div>
        )}
        {service.category && (
          <Badge className="absolute left-2 top-2 border-gold/50 bg-black/70 text-[10px] font-bold uppercase tracking-wider text-gold-bright backdrop-blur">
            {service.category.name}
          </Badge>
        )}
      </button>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <button type="button" onClick={onOpen} className="min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50">
          <p className="line-clamp-1 text-sm font-semibold text-zinc-100 transition-colors group-hover:text-gold-bright">
            {service.title}
          </p>
          {service.tagline && (
            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-500">{service.tagline}</p>
          )}
        </button>

        {/* Franja comercial */}
        <div className="flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-3">
          <span className="min-w-0 truncate text-sm font-bold text-zinc-200">
            {service.priceFrom > 0 ? (
              <>
                <span className="text-[11px] font-medium text-zinc-500">desde </span>
                {priceLabel(service.priceFrom, service.currency)}
              </>
            ) : (
              "A convenir"
            )}
          </span>
          <span className="shrink-0 rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[11px] font-semibold text-gold-bright">
            {service.commissionPct}% comisión
          </span>
        </div>

        {/* Acciones */}
        <div className="flex items-center gap-2">
          {subscribed ? (
            <span className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/5 px-3 text-xs font-semibold text-emerald-300">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
              Suscrito
            </span>
          ) : (
            <Button
              type="button"
              className="btn-gold h-9 flex-1 text-xs font-semibold"
              onClick={onSubscribe}
            >
              Suscribirme
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            className="h-9 border-zinc-800 px-3 text-xs text-zinc-300 hover:border-gold/40 hover:text-gold-bright"
            onClick={onOpen}
          >
            Ver ficha
          </Button>
        </div>
      </div>
    </article>
  )
}

// ------------------------------------------------------------
// Diálogo de términos + suscripción
// ------------------------------------------------------------

function TermsDialog({
  service,
  open,
  onOpenChange,
  getJson,
}: {
  service: PartnerServiceDTO | null
  open: boolean
  onOpenChange: (open: boolean) => void
  getJson: <T>(url: string) => Promise<T>
}) {
  const queryClient = useQueryClient()
  const [accepted, setAccepted] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const termsQ = useQuery<TermsResponse>({
    queryKey: ["aliado-terms"],
    queryFn: () => getJson<TermsResponse>("/api/aliados/terms"),
    enabled: open,
    staleTime: 300_000,
    retry: 1,
  })

  // Reinicia el checkbox al cerrar
  useEffect(() => {
    if (!open) setAccepted(false)
  }, [open])

  async function submit() {
    if (!service || !accepted) return
    setSubmitting(true)
    try {
      const res = await fetch("/api/aliados/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceId: service.id, acceptTerms: true }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        toast.error(data.error ?? "No se pudo completar la suscripción")
        return
      }
      toast.success(`Ahora estás suscrito a ${service.title}`)
      onOpenChange(false)
      void queryClient.invalidateQueries({ queryKey: ["aliado-subscriptions"] })
      void queryClient.invalidateQueries({ queryKey: ["aliado-me"] })
    } catch {
      toast.error("No se pudo completar la suscripción. Intenta de nuevo.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 border-zinc-800 bg-zinc-950 p-5 sm:max-w-lg sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-lg text-gold-bright">Suscribirte a {service?.title}</DialogTitle>
          <DialogDescription className="text-zinc-400">
            Al suscribirte aceptas nuestros términos: ALQEMIA realiza todas las implementaciones;
            los clientes son de ALQEMIA; tú ganas {service?.commissionPct ?? 30}% por venta.
          </DialogDescription>
        </DialogHeader>

        {/* Texto de los términos */}
        {termsQ.isLoading ? (
          <div className="mt-4 space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-3 w-full rounded" />
            ))}
          </div>
        ) : termsQ.isError ? (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-200">
            No se pudieron cargar los términos.{" "}
            <button
              type="button"
              className="font-semibold underline underline-offset-2 hover:text-red-100"
              onClick={() => void termsQ.refetch()}
            >
              Reintentar
            </button>
          </div>
        ) : (
          <div className="thin-scrollbar mt-4 max-h-60 overflow-y-auto whitespace-pre-line rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 text-sm leading-relaxed text-zinc-300">
            {termsQ.data?.terms.text}
          </div>
        )}

        {/* Aceptación */}
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-gold/25 bg-gold/5 p-3.5">
          <Checkbox
            id="aliado-terms-accept"
            checked={accepted}
            onCheckedChange={(v) => setAccepted(v === true)}
            className="mt-0.5 border-zinc-600 data-[state=checked]:border-gold-deep data-[state=checked]:bg-gold text-zinc-950"
          />
          <Label
            htmlFor="aliado-terms-accept"
            className="text-sm leading-snug font-normal text-zinc-200"
          >
            Acepto los términos y condiciones
            {termsQ.data ? (
              <span className="block text-[11px] text-zinc-500">
                Versión {termsQ.data.terms.version}
              </span>
            ) : null}
          </Label>
        </div>

        <Button
          type="button"
          className="btn-gold mt-4 h-11 w-full font-semibold"
          disabled={!accepted || submitting || !termsQ.data}
          onClick={() => void submit()}
        >
          {submitting ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Aceptar y suscribirme
        </Button>
      </DialogContent>
    </Dialog>
  )
}

// ------------------------------------------------------------
// Contratos
// ------------------------------------------------------------

const STATUS_STYLES: Record<string, string> = {
  DRAFT: "border-zinc-700 bg-zinc-900/60 text-zinc-300",
  PENDING: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  SIGNED: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  CANCELLED: "border-red-500/40 bg-red-500/10 text-red-300",
}

function ContractStatusBadge({ status }: { status: string }) {
  const label =
    status === "PENDING"
      ? "Pendiente de tu firma"
      : (CONTRACT_STATUS_LABEL[status as ContractStatus] ?? status)
  return (
    <Badge className={cn("shrink-0 border text-[10px] font-bold uppercase tracking-wider", STATUS_STYLES[status] ?? STATUS_STYLES.DRAFT)}>
      {label}
    </Badge>
  )
}

function ContractField({ label, value, gold }: { label: string; value: string; gold?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">{label}</p>
      <p className={cn("mt-0.5 truncate text-sm font-semibold", gold ? "text-gold-bright" : "text-zinc-200")}>
        {value}
      </p>
    </div>
  )
}

function SignatureImage({ label, signature, signedAt }: { label: string; signature: string; signedAt: string | null }) {
  return (
    <div>
      <img
        src={signature}
        alt={`${label} — firmado ${formatDateTime(signedAt)}`}
        className="h-20 w-full rounded-lg border border-zinc-800 bg-[#0a0a0a] object-contain p-1"
      />
      <p className="mt-1 text-[11px] text-zinc-500">
        {label} · {formatDateTime(signedAt)}
      </p>
    </div>
  )
}

function ContractCard({
  contract,
  onSign,
}: {
  contract: ContractDTO
  onSign: () => void
}) {
  const canSign = contract.status === "PENDING" && !contract.aliadoSignature
  const hasSignatures = Boolean(contract.aliadoSignature || contract.adminSignature)
  const [sigsOpen, setSigsOpen] = useState(false)

  return (
    <Collapsible open={sigsOpen} onOpenChange={setSigsOpen} asChild>
    <article className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-zinc-100">{contract.title}</p>
          {contract.service && (
            <p className="mt-0.5 text-xs text-zinc-500">Servicio: {contract.service.title}</p>
          )}
        </div>
        <ContractStatusBadge status={contract.status} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <ContractField label="Monto" value={money(contract.amount, contract.currency)} />
        <ContractField
          label={`Tu comisión (${contract.commissionPct}%)`}
          value={money(contract.commissionAmount, contract.currency)}
          gold
        />
        <ContractField label="Inicio" value={formatDate(contract.startDate)} />
        <ContractField label="Vigencia" value={contract.duration || "—"} />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-3">
        <span className="text-[11px] text-zinc-500">Creado el {formatDate(contract.createdAt)}</span>

        <div className="flex items-center gap-2">
          {contract.status === "SIGNED" && hasSignatures && (
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 text-xs text-zinc-400 hover:text-gold-bright"
              >
                <FileSignature className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                Ver firmas
                <ChevronDown
                  className={cn("ml-1 h-3.5 w-3.5 transition-transform", sigsOpen && "rotate-180")}
                  aria-hidden
                />
              </Button>
            </CollapsibleTrigger>
          )}

          {canSign && (
            <Button type="button" size="sm" className="btn-gold h-9 px-3 text-xs font-semibold" onClick={onSign}>
              <PenLine className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              Firmar contrato
            </Button>
          )}
        </div>
      </div>

      {contract.status === "SIGNED" && hasSignatures && (
        <CollapsibleContent className="mt-3 border-t border-zinc-800/80 pt-3">
          <div className="grid gap-3 sm:grid-cols-2">
            {contract.aliadoSignature && (
              <SignatureImage
                label="Tu firma"
                signature={contract.aliadoSignature}
                signedAt={contract.aliadoSignedAt}
              />
            )}
            {contract.adminSignature && (
              <SignatureImage
                label="Firma ALQEMIA"
                signature={contract.adminSignature}
                signedAt={contract.adminSignedAt}
              />
            )}
          </div>
        </CollapsibleContent>
      )}
    </article>
    </Collapsible>
  )
}

// ------------------------------------------------------------
// Diálogo de firma de contrato
// ------------------------------------------------------------

function SignDialog({
  contract,
  open,
  onOpenChange,
}: {
  contract: ContractDTO | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [signature, setSignature] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) setSignature(null)
  }, [open])

  async function submit() {
    if (!contract || !signature) return
    setSubmitting(true)
    try {
      const res = await fetch(`/api/aliados/contracts/${contract.id}/sign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signature }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        toast.error(data.error ?? "No se pudo firmar el contrato")
        return
      }
      toast.success("Contrato firmado. El equipo ALQEMIA fue notificado.")
      onOpenChange(false)
      void queryClient.invalidateQueries({ queryKey: ["aliado-contracts"] })
      void queryClient.invalidateQueries({ queryKey: ["aliado-me"] })
    } catch {
      toast.error("No se pudo firmar el contrato. Intenta de nuevo.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="thin-scrollbar max-h-[92vh] overflow-y-auto border-zinc-800 bg-zinc-950 p-5 sm:max-w-lg sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-lg text-gold-bright">Firmar contrato</DialogTitle>
          <DialogDescription className="text-zinc-400">
            Revisa el resumen del acuerdo y dibuja tu firma para formalizarlo.
          </DialogDescription>
        </DialogHeader>

        {contract && (
          <>
            {/* Resumen */}
            <div className="thin-scrollbar max-h-52 space-y-3 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <p className="text-sm font-semibold text-zinc-100">{contract.title}</p>
              {contract.service && (
                <p className="text-xs text-zinc-500">Servicio: {contract.service.title}</p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <ContractField label="Monto" value={money(contract.amount, contract.currency)} />
                <ContractField
                  label={`Tu comisión (${contract.commissionPct}%)`}
                  value={money(contract.commissionAmount, contract.currency)}
                  gold
                />
              </div>
              {contract.scope && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Alcance</p>
                  <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-zinc-300">{contract.scope}</p>
                </div>
              )}
              {contract.paymentTerms && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Forma de pago</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-300">{contract.paymentTerms}</p>
                </div>
              )}
              {(contract.startDate || contract.duration) && (
                <div className="grid grid-cols-2 gap-3">
                  <ContractField label="Inicio" value={formatDate(contract.startDate)} />
                  <ContractField label="Vigencia" value={contract.duration || "—"} />
                </div>
              )}
              {contract.extras && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Extras</p>
                  <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-zinc-300">{contract.extras}</p>
                </div>
              )}
            </div>

            {/* Lienzo de firma */}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">Tu firma</p>
              <SignaturePad onChange={setSignature} disabled={submitting} />
            </div>

            <Button
              type="button"
              className="btn-gold mt-4 h-11 w-full font-semibold"
              disabled={!signature || submitting}
              onClick={() => void submit()}
            >
              {submitting ? <Loader2 className="animate-spin" aria-hidden /> : <PenLine aria-hidden />}
              Firmar y enviar
            </Button>
            <p className="mt-2 text-center text-[11px] leading-relaxed text-zinc-500">
              Al firmar aceptas el alcance y las condiciones del contrato. Tu firma queda registrada
              con fecha y hora.
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ------------------------------------------------------------
// Dashboard
// ------------------------------------------------------------

export function AliadoDashboard({ aliado }: { aliado: AliadoDTO }) {
  const queryClient = useQueryClient()

  // Diálogos
  const [fichaService, setFichaService] = useState<PartnerServiceDTO | null>(null)
  const [termsService, setTermsService] = useState<PartnerServiceDTO | null>(null)
  const [signContract, setSignContract] = useState<ContractDTO | null>(null)

  /** GET con manejo de sesión: si la cookie venció, refresca la query de sesión. */
  async function getJson<T>(url: string): Promise<T> {
    const res = await fetch(url)
    if (res.status === 401) {
      void queryClient.invalidateQueries({ queryKey: ["aliado-me"] })
      throw new Error("Tu sesión expiró. Vuelve a ingresar.")
    }
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(data.error ?? "No se pudo cargar la información")
    }
    return (await res.json()) as Promise<T>
  }

  const bannersQ = useQuery<BannersResponse>({
    queryKey: ["aliado-banners"],
    queryFn: () => getJson<BannersResponse>("/api/aliados/banners"),
    staleTime: 60_000,
    retry: 1,
  })

  const catalogQ = useQuery<CatalogResponse>({
    queryKey: ["aliado-catalog"],
    queryFn: () => getJson<CatalogResponse>("/api/aliados/catalog"),
    staleTime: 60_000,
    retry: 1,
  })

  const subsQ = useQuery<SubscriptionsResponse>({
    queryKey: ["aliado-subscriptions"],
    queryFn: () => getJson<SubscriptionsResponse>("/api/aliados/subscriptions"),
    staleTime: 30_000,
    retry: 1,
  })

  const contractsQ = useQuery<ContractsResponse>({
    queryKey: ["aliado-contracts"],
    queryFn: () => getJson<ContractsResponse>("/api/aliados/contracts"),
    staleTime: 30_000,
    retry: 1,
  })

  const banners = bannersQ.data?.banners ?? []
  const services = catalogQ.data?.services ?? []
  const subscriptions = subsQ.data?.subscriptions ?? []
  const contracts = contractsQ.data?.contracts ?? []
  const subscribedIds = new Set(subscriptions.map((s) => s.service.id))
  const currency = contracts[0]?.currency ?? services[0]?.currency ?? "USD"

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-6 sm:py-8">
      {/* ============ 1. BANNERS ============ */}
      {banners.length > 0 && (
        <section aria-label="Novedades de ALQEMIA">
          <div className="thin-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {banners.map((b) => (
              <BannerCard key={b.id} banner={b} />
            ))}
          </div>
        </section>
      )}

      {/* ============ 1.5 MANIFIESTO — el idioma común ============ */}
      <ManifestoEssence />

      {/* ============ 2. SALUDO + NIVEL DE COMISIÓN ============ */}
      <section aria-label="Resumen de tu cuenta" className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-white sm:text-3xl">Hola, {aliado.name.split(" ")[0]}</h1>
            <Badge className="border-emerald-500/40 bg-emerald-500/10 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden />
              Activo
            </Badge>
          </div>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-400">
            Explora el catálogo, suscríbete a los servicios que quieres vender y firma tus
            contratos de comisión desde aquí.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3" role="list" aria-label="Tus cifras">
            <div role="listitem" className="min-w-0">
              <StatChip icon={Layers} value={String(aliado.subscriptionsCount)} label="Suscripciones" />
            </div>
            <div role="listitem" className="min-w-0">
              <StatChip icon={FileCheck2} value={String(aliado.signedContractsCount)} label="Contratos firmados" />
            </div>
            <div role="listitem" className="min-w-0">
              <StatChip
                icon={Coins}
                value={money(aliado.totalCommissionEarned, currency)}
                label="Comisión total generada"
              />
            </div>
          </div>
        </div>

        <TierCard aliado={aliado} />
      </section>

      {/* ============ 3. CATÁLOGO ============ */}
      <section id="aliado-catalogo" aria-label="Catálogo de servicios" aria-busy={catalogQ.isLoading} className="scroll-mt-24">
        <SectionHeader
          title="Catálogo de servicios"
          hint={catalogQ.data ? `${services.length} ${services.length === 1 ? "servicio" : "servicios"}` : undefined}
        />

        {catalogQ.isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <CatalogCardSkeleton key={i} />
            ))}
          </div>
        ) : catalogQ.isError ? (
          <ErrorCard
            message={catalogQ.error instanceof Error ? catalogQ.error.message : "Hubo un problema al consultar el catálogo."}
            onRetry={() => void catalogQ.refetch()}
          />
        ) : services.length === 0 ? (
          <Card className="gap-0 rounded-2xl p-0">
            <EmptyState
              icon={Package}
              title="Próximamente más servicios"
              description="El equipo ALQEMIA está preparando el catálogo de aliados. Vuelve pronto para encontrar servicios para revender con comisión."
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => (
              <CatalogServiceCard
                key={s.id}
                service={s}
                subscribed={subscribedIds.has(s.id)}
                onOpen={() => setFichaService(s)}
                onSubscribe={() => setTermsService(s)}
              />
            ))}
          </div>
        )}
      </section>

      {/* ============ 4. MIS SERVICIOS ============ */}
      <section aria-label="Mis servicios suscritos" aria-busy={subsQ.isLoading}>
        <SectionHeader
          title="Mis servicios"
          hint={subsQ.data ? `${subscriptions.length} ${subscriptions.length === 1 ? "suscrito" : "suscritos"}` : undefined}
        />

        {subsQ.isLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className="h-[72px] w-full rounded-xl" />
            ))}
          </div>
        ) : subsQ.isError ? (
          <ErrorCard
            message={subsQ.error instanceof Error ? subsQ.error.message : "Hubo un problema al consultar tus suscripciones."}
            onRetry={() => void subsQ.refetch()}
          />
        ) : subscriptions.length === 0 ? (
          <Card className="gap-0 rounded-2xl p-0">
            <EmptyState
              icon={Handshake}
              title="Aún no te suscribes a ningún servicio"
              description="Suscríbete a los servicios del catálogo para empezar a venderlos con tu comisión."
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-gold/40 text-gold-bright hover:bg-gold/10 hover:text-gold-bright"
                  onClick={() => document.getElementById("aliado-catalogo")?.scrollIntoView({ behavior: "smooth" })}
                >
                  Explorar catálogo
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {subscriptions.map((s) => (
              <div
                key={s.id}
                className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3"
              >
                {s.service.image ? (
                  <img
                    src={s.service.image}
                    alt={`Imagen de ${s.service.title}`}
                    className="h-12 w-12 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-gold/15">
                    <Zap className="h-5 w-5 text-gold" aria-hidden />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-zinc-100">{s.service.title}</p>
                  <p className="mt-0.5 truncate text-xs text-zinc-500">
                    {s.service.category?.name ?? "Servicio"} · Suscrito el {formatDate(s.acceptedAt)}
                  </p>
                </div>
                <Badge className="shrink-0 border-emerald-500/40 bg-emerald-500/5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  Suscrito
                </Badge>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ============ 5. CONTRATOS ============ */}
      <section aria-label="Contratos" aria-busy={contractsQ.isLoading}>
        <SectionHeader
          title="Contratos"
          hint={contractsQ.data ? `${contracts.length} ${contracts.length === 1 ? "contrato" : "contratos"}` : undefined}
        />

        {contractsQ.isLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className="h-40 w-full rounded-2xl" />
            ))}
          </div>
        ) : contractsQ.isError ? (
          <ErrorCard
            message={contractsQ.error instanceof Error ? contractsQ.error.message : "Hubo un problema al consultar tus contratos."}
            onRetry={() => void contractsQ.refetch()}
          />
        ) : contracts.length === 0 ? (
          <Card className="gap-0 rounded-2xl p-0">
            <EmptyState
              icon={ScrollText}
              title="Aún no tienes contratos"
              description="Cuando cierres una venta, el equipo ALQEMIA subirá el contrato aquí para que lo firmes digitalmente."
            />
          </Card>
        ) : (
          <div className="space-y-3">
            {contracts.map((c) => (
              <ContractCard key={c.id} contract={c} onSign={() => setSignContract(c)} />
            ))}
          </div>
        )}
      </section>

      {/* ============ FICHA DE SERVICIO ============ */}
      <Dialog open={Boolean(fichaService)} onOpenChange={(o) => !o && setFichaService(null)}>
        <DialogContent
          showCloseButton={false}
          className="gap-0 border-zinc-800 bg-zinc-950 p-0 sm:max-w-4xl"
        >
          <DialogHeader className="sr-only">
            <DialogTitle>{fichaService ? `Ficha de ${fichaService.title}` : "Ficha de servicio"}</DialogTitle>
            <DialogDescription>
              Ficha comercial completa del servicio de ALQEMIA PARTNERS: precio, comisión, material de venta y recursos.
            </DialogDescription>
          </DialogHeader>

          <DialogClose
            className="absolute right-3 top-3 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-gold/40 bg-black/70 text-zinc-200 backdrop-blur transition-colors hover:bg-gold/20 hover:text-gold-bright focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50 sm:h-10 sm:w-10"
            aria-label="Cerrar ficha"
          >
            <X className="h-4 w-4" aria-hidden />
          </DialogClose>

          <div className="thin-scrollbar max-h-[90vh] overflow-y-auto p-3 sm:p-5">
            {fichaService && <ServiceFicha service={fichaService} />}
          </div>
        </DialogContent>
      </Dialog>

      {/* ============ TÉRMINOS + SUSCRIPCIÓN ============ */}
      <TermsDialog
        service={termsService}
        open={Boolean(termsService)}
        onOpenChange={(o) => !o && setTermsService(null)}
        getJson={getJson}
      />

      {/* ============ FIRMA DE CONTRATO ============ */}
      <SignDialog
        contract={signContract}
        open={Boolean(signContract)}
        onOpenChange={(o) => !o && setSignContract(null)}
      />
    </div>
  )
}
