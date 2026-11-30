"use client"

// ============================================================
// PARTNERS — Ficha pública de servicio (componente compartido)
// Lo usan el portal Partners de los aliados (solo lectura) y la
// previsualización del panel admin. Diseño premium: hero dorado,
// comisión destacada, listas comerciales y recursos descargables.
// ============================================================

import {
  Check,
  Copy,
  ExternalLink,
  File,
  FileText,
  FolderOpen,
  GraduationCap,
  Image as ImageIcon,
  Link2,
  MessageSquareQuote,
  MessageSquareText,
  PlayCircle,
  Presentation,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  Wallet,
  Zap,
} from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  PARTNER_RESOURCE_LABEL,
  type PartnerResourceType,
  type PartnerServiceDTO,
} from "@/lib/types"
import { cn } from "@/lib/utils"

// ------------------------------------------------------------
// Utilidades
// ------------------------------------------------------------

function priceLabel(price: number, currency: string): string {
  const value = price === Math.round(price) ? String(price) : price.toFixed(2)
  return `${currency} ${value}`
}

const RESOURCE_ICONS: Record<PartnerResourceType, typeof File> = {
  DRIVE_FOLDER: FolderOpen,
  LINK: Link2,
  PRESENTATION: Presentation,
  PDF: FileText,
  VIDEO: PlayCircle,
  DOCUMENT: File,
  SCRIPT: MessageSquareText,
  IMAGE: ImageIcon,
  TRAINING: GraduationCap,
}

function ResourceIcon({ type, className }: { type: string; className?: string }) {
  const Icon = RESOURCE_ICONS[type as PartnerResourceType] ?? Link2
  return <Icon className={className} aria-hidden />
}

// ------------------------------------------------------------
// Secciones de la ficha
// ------------------------------------------------------------

function SectionTitle({ icon: Icon, children }: { icon: typeof Check; children: string }) {
  return (
    <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-gold">
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      {children}
    </h3>
  )
}

function BulletList({ items, tone }: { items: string[]; tone: "gold" | "zinc" }) {
  if (items.length === 0) return null
  return (
    <ul className="space-y-2.5">
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-2.5 text-sm leading-relaxed text-zinc-300">
          <Check
            className={cn("mt-0.5 h-4 w-4 shrink-0", tone === "gold" ? "text-gold" : "text-zinc-500")}
            aria-hidden
          />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

// ------------------------------------------------------------
// Mensajes de venta con botón de copiar
// ------------------------------------------------------------

function SalesMessages({ messages }: { messages: string[] }) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null)

  async function copy(text: string, idx: number) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedIdx(idx)
      toast.success("Mensaje copiado al portapapeles")
      setTimeout(() => setCopiedIdx(null), 2000)
    } catch {
      toast.error("No se pudo copiar el mensaje")
    }
  }

  return (
    <Card className="gap-0 rounded-2xl border-zinc-800 bg-zinc-950/70 p-5">
      <SectionTitle icon={MessageSquareText}>Ejemplos de mensajes de venta</SectionTitle>
      <div className="mt-3 space-y-3">
        {messages.map((msg, i) => (
          <div key={i} className="relative rounded-xl rounded-tl-sm bg-zinc-900/80 p-3.5 pr-11">
            <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-300">{msg}</p>
            <button
              type="button"
              onClick={() => void copy(msg, i)}
              className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-gold-bright"
              aria-label="Copiar mensaje"
            >
              {copiedIdx === i ? (
                <Check className="h-4 w-4 text-emerald-400" aria-hidden />
              ) : (
                <Copy className="h-4 w-4" aria-hidden />
              )}
            </button>
          </div>
        ))}
      </div>
    </Card>
  )
}

// ------------------------------------------------------------
// Ficha completa
// ------------------------------------------------------------

/** Ficha completa. `preview` añade la marca de agua de previsualización. */
export function ServiceFicha({
  service,
  preview = false,
}: {
  service: PartnerServiceDTO
  preview?: boolean
}) {
  const hasCommercial =
    service.benefits.length > 0 ||
    service.features.length > 0 ||
    service.salesArguments.length > 0 ||
    service.salesMessages.length > 0

  return (
    <div className="relative">
      {/* Marca de agua de previsualización */}
      {preview && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center">
          <Badge className="rounded-b-xl border-gold/40 bg-gold/15 text-[10px] font-bold uppercase tracking-[0.2em] text-gold-bright backdrop-blur">
            Vista previa · {service.status === "DRAFT" ? "Borrador" : "Desactivado"}
          </Badge>
        </div>
      )}

      {/* ============ HERO ============ */}
      <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
        <div className="relative aspect-[16/9] w-full overflow-hidden bg-zinc-900 sm:aspect-[21/9]">
          {service.image ? (
            <img
              src={service.image}
              alt={`Imagen de ${service.title}`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-zinc-900 via-zinc-950 to-black text-zinc-600">
              <Zap className="h-10 w-10 text-gold/40" aria-hidden />
              <span className="text-xs font-medium uppercase tracking-widest">ALQEMIA PARTNERS</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/30 to-transparent" aria-hidden />
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              {service.category && (
                <Badge className="border-gold/40 bg-black/60 text-[10px] font-bold uppercase tracking-wider text-gold-bright backdrop-blur">
                  {service.category.name}
                </Badge>
              )}
              {!preview && (
                <Badge className="border-zinc-700 bg-black/60 text-[10px] font-bold uppercase tracking-wider text-zinc-300 backdrop-blur">
                  <Users className="mr-1 h-3 w-3" aria-hidden />
                  {service.views} vistas
                </Badge>
              )}
            </div>
            <h2 className="mt-2 text-2xl font-bold leading-tight text-white sm:text-3xl">
              {service.title}
            </h2>
            {service.tagline && (
              <p className="mt-1 max-w-2xl text-sm text-zinc-300 sm:text-base">{service.tagline}</p>
            )}
          </div>
        </div>

        {/* Franja comercial */}
        <div className="grid grid-cols-2 divide-x divide-zinc-800 border-t border-zinc-800">
          <div className="flex items-center gap-3 p-4 sm:p-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold/15">
              <Wallet className="h-5 w-5 text-gold" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Precio inicial</p>
              <p className="truncate text-lg font-bold text-white">
                {service.priceFrom > 0 ? (
                  <>
                    <span className="text-xs font-medium text-zinc-400">desde </span>
                    {priceLabel(service.priceFrom, service.currency)}
                  </>
                ) : (
                  "A convenir"
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 sm:p-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold/15">
              <Check className="h-5 w-5 text-gold" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Tu comisión</p>
              <p className="truncate text-lg font-bold text-gold-bright">{service.commissionPct}%</p>
            </div>
          </div>
        </div>
      </div>

      {/* ============ DESCRIPCIÓN + CLIENTE IDEAL ============ */}
      {(service.description || service.idealClient) && (
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          {service.description && (
            <Card className="gap-0 rounded-2xl border-zinc-800 bg-zinc-950/70 p-5 lg:col-span-2">
              <SectionTitle icon={Sparkles}>Descripción del servicio</SectionTitle>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-zinc-300">
                {service.description}
              </p>
            </Card>
          )}
          {service.idealClient && (
            <Card className="gap-0 rounded-2xl border-gold/25 bg-gradient-to-b from-gold/10 to-zinc-950/70 p-5">
              <SectionTitle icon={Target}>Perfil de cliente ideal</SectionTitle>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-zinc-300">
                {service.idealClient}
              </p>
            </Card>
          )}
        </div>
      )}

      {/* ============ MATERIAL COMERCIAL ============ */}
      {hasCommercial && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {service.benefits.length > 0 && (
            <Card className="gap-0 rounded-2xl border-zinc-800 bg-zinc-950/70 p-5">
              <SectionTitle icon={Zap}>Beneficios</SectionTitle>
              <div className="mt-3">
                <BulletList items={service.benefits} tone="gold" />
              </div>
            </Card>
          )}
          {service.features.length > 0 && (
            <Card className="gap-0 rounded-2xl border-zinc-800 bg-zinc-950/70 p-5">
              <SectionTitle icon={Sparkles}>Características</SectionTitle>
              <div className="mt-3">
                <BulletList items={service.features} tone="zinc" />
              </div>
            </Card>
          )}
          {service.salesArguments.length > 0 && (
            <Card className="gap-0 rounded-2xl border-zinc-800 bg-zinc-950/70 p-5">
              <SectionTitle icon={MessageSquareQuote}>Argumentos comerciales</SectionTitle>
              <ul className="mt-3 space-y-2">
                {service.salesArguments.map((arg, i) => (
                  <li key={i} className="flex items-start gap-3 rounded-xl bg-zinc-900/80 p-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gold/20 text-[11px] font-bold text-gold-bright">
                      {i + 1}
                    </span>
                    <span className="text-sm leading-relaxed text-zinc-300">{arg}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {service.salesMessages.length > 0 && <SalesMessages messages={service.salesMessages} />}
        </div>
      )}

      {/* ============ OBJECIONES ============ */}
      {service.objections.length > 0 && (
        <Card className="mt-4 gap-0 rounded-2xl border-zinc-800 bg-zinc-950/70 p-5">
          <SectionTitle icon={ShieldCheck}>Manejo de objeciones</SectionTitle>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {service.objections.map((o, i) => (
              <div key={i} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                <p className="text-xs font-semibold text-red-300/90">“{o.objection}”</p>
                {o.response && <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">{o.response}</p>}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* ============ FAQS ============ */}
      {service.faqs.length > 0 && (
        <Card className="mt-4 gap-0 rounded-2xl border-zinc-800 bg-zinc-950/70 p-5">
          <SectionTitle icon={MessageSquareText}>Preguntas frecuentes</SectionTitle>
          <Accordion type="single" collapsible className="mt-2">
            {service.faqs.map((f, i) => (
              <AccordionItem key={i} value={`faq-${i}`} className="border-zinc-800">
                <AccordionTrigger className="text-left text-sm font-medium text-zinc-200 hover:text-gold-bright hover:no-underline">
                  {f.q}
                </AccordionTrigger>
                <AccordionContent className="text-sm leading-relaxed text-zinc-400">
                  {f.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Card>
      )}

      {/* ============ RECURSOS ============ */}
      <Card className="mt-4 gap-0 rounded-2xl border-gold/25 bg-gradient-to-b from-gold/5 to-zinc-950/70 p-5">
        <SectionTitle icon={FolderOpen}>Recursos y material comercial</SectionTitle>
        {service.resources.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">Aún no hay recursos publicados para este servicio.</p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {service.resources.map((r) => {
              const openable = /^https?:\/\//i.test(r.url)
              return (
                <div
                  key={r.id}
                  className="group flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5 transition-colors hover:border-gold/40"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gold/15">
                      <ResourceIcon type={r.type} className="h-4 w-4 text-gold" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-zinc-100">{r.name}</p>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gold/80">
                        {PARTNER_RESOURCE_LABEL[r.type as PartnerResourceType] ?? r.type}
                      </p>
                    </div>
                  </div>
                  {r.description && (
                    <p className="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-zinc-400">
                      {r.description}
                    </p>
                  )}
                  {openable && (
                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      className="mt-3 w-full border-gold/40 text-gold-bright hover:bg-gold/10 hover:text-gold-bright"
                    >
                      <a href={r.url} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                        Abrir recurso
                      </a>
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Card>
    </div>
  )
}
