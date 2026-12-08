"use client"

// ============================================================
// PARTNERS — Portal de aliados (solo lectura)
// Catálogo de servicios publicados por ALQEMIA para que los
// miembros los revendan con comisión: exploración por categoría
// y ficha comercial completa (precio, comisión, argumentos,
// guiones de venta, objeciones, FAQs y recursos descargables).
// ============================================================

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import type { LucideIcon } from "lucide-react"
import {
  AlertTriangle,
  Handshake,
  LayoutGrid,
  Package,
  Percent,
  RotateCcw,
  SearchX,
  X,
  Zap,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/alqemia/empty-state"
import { AlqemiaLetters } from "@/components/alqemia/fx/alqemia-lettering"
import { ServiceFicha } from "@/components/alqemia/partners/service-ficha"
import { cn } from "@/lib/utils"
import type { PartnerCategoryDTO, PartnerServiceDTO } from "@/lib/types"

// ------------------------------------------------------------
// Tipos y utilidades
// ------------------------------------------------------------

type PartnersCatalogResponse = {
  services: PartnerServiceDTO[]
  categories: PartnerCategoryDTO[]
}

function priceLabel(price: number, currency: string): string {
  const value = price === Math.round(price) ? String(price) : price.toFixed(2)
  return `${currency} ${value}`
}

// ------------------------------------------------------------
// Héroe: cifras rápidas del catálogo
// ------------------------------------------------------------

function StatChip({
  icon: Icon,
  value,
  prefix,
  label,
}: {
  icon: LucideIcon
  value: string
  prefix?: string
  label: string
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-zinc-800/80 bg-zinc-900/60 px-3 py-2.5 sm:px-4 sm:py-3">
      <span className="flex min-w-0 items-center gap-1.5 text-gold-bright">
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="truncate text-sm font-bold sm:text-lg">
          {prefix && <span className="text-[11px] font-medium text-zinc-500">{prefix} </span>}
          {value}
        </span>
      </span>
      <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-zinc-500 sm:text-[11px]">
        {label}
      </span>
    </div>
  )
}

// ------------------------------------------------------------
// Tarjeta de servicio
// ------------------------------------------------------------

function ServiceCard({ service, onOpen }: { service: PartnerServiceDTO; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group alq-card flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/70 text-left transition-all hover:border-gold/40 hover:shadow-[0_0_28px_-10px_rgba(212,175,55,0.4)] focus-visible:border-gold/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
      aria-label={`Ver ficha de ${service.title}`}
    >
      <div className="relative aspect-video w-full overflow-hidden bg-zinc-900">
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
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <p className="line-clamp-1 text-sm font-semibold text-zinc-100 transition-colors group-hover:text-gold-bright">
            {service.title}
          </p>
          {service.tagline && (
            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-500">{service.tagline}</p>
          )}
        </div>

        {/* Franja comercial */}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-3">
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
      </div>
    </button>
  )
}

function ServiceCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/70">
      <Skeleton className="aspect-video w-full rounded-none" />
      <div className="space-y-2.5 p-4">
        <Skeleton className="h-4 w-3/4 rounded" />
        <Skeleton className="h-3 w-full rounded" />
        <Skeleton className="h-3 w-5/6 rounded" />
        <Skeleton className="mt-4 h-7 w-full rounded-lg" />
      </div>
    </div>
  )
}

// ------------------------------------------------------------
// Vista principal
// ------------------------------------------------------------

export function PartnersView() {
  const [categoryId, setCategoryId] = useState<string>("")
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const { data, isLoading, isError, error, refetch } = useQuery<PartnersCatalogResponse>({
    queryKey: ["partners-catalog"],
    queryFn: async () => {
      const res = await fetch("/api/partners")
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(j.error ?? "No se pudo cargar el catálogo de partners")
      }
      return res.json() as Promise<PartnersCatalogResponse>
    },
    staleTime: 60_000,
    retry: 1,
  })

  const services = data?.services ?? []
  const categories = data?.categories ?? []
  const maxCommission = services.reduce((max, s) => Math.max(max, s.commissionPct), 0)

  // Filtrado por categoría en el cliente (el endpoint ya trae todo el catálogo publicado)
  const filtered = categoryId ? services.filter((s) => s.categoryId === categoryId) : services
  const selected = selectedId ? (services.find((s) => s.id === selectedId) ?? null) : null

  return (
    <div className="mx-auto w-full max-w-5xl">
      {/* ============ HÉROE ============ */}
      <header className="relative overflow-hidden rounded-2xl border border-gold/20 bg-zinc-950 bg-[radial-gradient(ellipse_at_top,rgba(212,175,55,0.15),transparent_60%)]">
        <div className="relative p-5 sm:p-7">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-gold-bright">
            <Handshake className="h-3.5 w-3.5" aria-hidden />
            Portal de aliados
          </span>

          <h1 className="mt-4 text-3xl sm:text-4xl lg:text-5xl">
            <AlqemiaLetters text="ALQEMIA PARTNERS" strokeWidth={9} animate shine glow />
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
            Catálogo de servicios para aliados · Vende con comisión y material comercial listo para usar
          </p>

          {/* Cifras rápidas */}
          <div
            className="mt-5 grid grid-cols-3 gap-2 sm:gap-3"
            role="list"
            aria-label="Resumen del catálogo"
          >
            <div role="listitem" className="min-w-0">
              <StatChip
                icon={Package}
                value={data ? String(services.length) : "—"}
                label="Servicios"
              />
            </div>
            <div role="listitem" className="min-w-0">
              <StatChip
                icon={LayoutGrid}
                value={data ? String(categories.length) : "—"}
                label="Categorías"
              />
            </div>
            <div role="listitem" className="min-w-0">
              <StatChip
                icon={Percent}
                value={data && maxCommission > 0 ? `${maxCommission}%` : "—"}
                prefix={data && maxCommission > 0 ? "hasta" : undefined}
                label="Comisión"
              />
            </div>
          </div>
        </div>
        <div className="gold-sheen h-px w-full opacity-70" aria-hidden />
      </header>

      {/* ============ FILTROS ============ */}
      <div
        className="thin-scrollbar -mx-1 mt-5 flex gap-2 overflow-x-auto px-1 pb-1.5"
        role="group"
        aria-label="Filtrar por categoría"
      >
        <button
          type="button"
          onClick={() => setCategoryId("")}
          aria-pressed={categoryId === ""}
          className={cn(
            "shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all",
            categoryId === ""
              ? "border-gold-deep bg-gradient-to-b from-gold-bright to-gold text-zinc-950 shadow-[0_0_18px_-8px_rgba(212,175,55,0.8)]"
              : "border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-gold/40 hover:text-zinc-200"
          )}
        >
          Todos
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCategoryId(c.id)}
            aria-pressed={categoryId === c.id}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all",
              categoryId === c.id
                ? "border-gold-deep bg-gradient-to-b from-gold-bright to-gold text-zinc-950 shadow-[0_0_18px_-8px_rgba(212,175,55,0.8)]"
                : "border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-gold/40 hover:text-zinc-200"
            )}
          >
            {c.name}
          </button>
        ))}
      </div>

      {/* ============ CATÁLOGO ============ */}
      <section className="mt-4" aria-label="Catálogo de servicios" aria-busy={isLoading}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Catálogo</h2>
          {data && (
            <span className="text-xs text-zinc-500" aria-live="polite">
              {filtered.length} {filtered.length === 1 ? "servicio" : "servicios"}
            </span>
          )}
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <ServiceCardSkeleton key={i} />
            ))}
          </div>
        ) : isError ? (
          <Card className="gap-0 rounded-2xl p-0">
            <EmptyState
              icon={AlertTriangle}
              title="No se pudo cargar el catálogo"
              description={
                error instanceof Error
                  ? error.message
                  : "Hubo un problema al consultar los servicios. Intenta de nuevo en unos segundos."
              }
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-gold/40 text-gold-bright hover:bg-gold/10 hover:text-gold-bright"
                  onClick={() => void refetch()}
                >
                  <RotateCcw aria-hidden />
                  Reintentar
                </Button>
              }
            />
          </Card>
        ) : services.length === 0 ? (
          <Card className="gap-0 rounded-2xl p-0">
            <EmptyState
              icon={Handshake}
              title="Próximamente más servicios"
              description="El equipo ALQEMIA está preparando el catálogo de aliados. Vuelve pronto para encontrar servicios para revender con comisión."
            />
          </Card>
        ) : filtered.length === 0 ? (
          <Card className="gap-0 rounded-2xl p-0">
            <EmptyState
              icon={SearchX}
              title="No hay servicios en esta categoría"
              description="Prueba otra categoría o vuelve más tarde."
              action={
                <Button type="button" variant="outline" size="sm" className="border-zinc-800" onClick={() => setCategoryId("")}>
                  Ver todos los servicios
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((s) => (
              <ServiceCard key={s.id} service={s} onOpen={() => setSelectedId(s.id)} />
            ))}
          </div>
        )}
      </section>

      {/* ============ FICHA DEL SERVICIO ============ */}
      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelectedId(null)}>
        <DialogContent
          showCloseButton={false}
          className="gap-0 border-zinc-800 bg-zinc-950 p-0 sm:max-w-4xl"
        >
          <DialogHeader className="sr-only">
            <DialogTitle>{selected ? `Ficha de ${selected.title}` : "Ficha de servicio"}</DialogTitle>
            <DialogDescription>
              Ficha comercial completa del servicio de ALQEMIA PARTNERS: precio, comisión, material de venta y recursos.
            </DialogDescription>
          </DialogHeader>

          {/* Botón de cierre fijo sobre la ficha (queda fuera del scroll) */}
          <DialogClose
            className="absolute right-3 top-3 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-gold/40 bg-black/70 text-zinc-200 backdrop-blur transition-colors hover:bg-gold/20 hover:text-gold-bright focus-visible:ring-2 focus-visible:ring-gold/50 focus-visible:outline-none sm:h-10 sm:w-10"
            aria-label="Cerrar ficha"
          >
            <X className="h-4 w-4" aria-hidden />
          </DialogClose>

          <div className="thin-scrollbar max-h-[90vh] overflow-y-auto p-3 sm:p-5">
            {selected && <ServiceFicha service={selected} />}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
