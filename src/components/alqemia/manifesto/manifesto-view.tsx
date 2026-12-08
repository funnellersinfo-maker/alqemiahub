"use client"

// ============================================================
// MANIFIESTO ALQEMIA — El área donde toda la comunidad comparte
// el mismo idioma: la propuesta única de valor, la misión, la
// visión, los siete valores de marca, los siete pilares del
// ecosistema y el glosario común de la economía colaborativa.
// Es la brújula conceptual: aprender, implementar, conectar y
// crecer dentro de una misma arquitectura de marca.
// ============================================================

import {
  Compass,
  DoorOpen,
  GraduationCap,
  Handshake,
  HeartHandshake,
  Lightbulb,
  Quote,
  RefreshCw,
  Rocket,
  ScrollText,
  Store,
  TrendingUp,
  Users,
  Wrench,
  Zap,
} from "lucide-react"

import {
  AlqemiaLetters,
} from "@/components/alqemia/fx/alqemia-lettering"
import {
  BRAND_ECOSYSTEM_INTRO,
  BRAND_IDIOMA as IDIOMA,
  BRAND_LINE,
  BRAND_MISION as MISION,
  BRAND_PILARES,
  BRAND_PROMISE,
  BRAND_PUV as PUV,
  BRAND_VALORES,
  BRAND_VISION as VISION,
} from "@/lib/brand"
import { cn } from "@/lib/utils"

// ------------------------------------------------------------
// Glifos por valor y por pilar (el texto vive en lib/brand.ts)
// ------------------------------------------------------------

const VALOR_ICONOS: Record<string, typeof Zap> = {
  Transformación: RefreshCw,
  Innovación: Lightbulb,
  Colaboración: HeartHandshake,
  Autonomía: Compass,
  Accesibilidad: DoorOpen,
  Integridad: ScrollText,
  Crecimiento: TrendingUp,
}

const PILAR_ICONOS: Record<string, typeof GraduationCap> = {
  Academy: GraduationCap,
  Community: Users,
  Market: Store,
  Tools: Wrench,
  Projects: Rocket,
  Growth: TrendingUp,
  Partners: Handshake,
}

// ------------------------------------------------------------
// Sección editorial reutilizable
// ------------------------------------------------------------

function Section({
  n,
  titulo,
  children,
}: {
  n: string
  titulo: string
  children: React.ReactNode
}) {
  return (
    <section aria-label={titulo} className="scroll-mt-24 space-y-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="font-mono text-[11px] font-semibold tracking-[0.3em] text-gold/70"
        >
          {n}
        </span>
        <h2 className="text-lg font-bold tracking-tight text-zinc-50 sm:text-xl">{titulo}</h2>
        <span className="gold-hairline h-px flex-1" aria-hidden />
      </div>
      {children}
    </section>
  )
}

// ------------------------------------------------------------
// Vista completa (Hub principal — pestaña «Manifiesto»)
// ------------------------------------------------------------

export function ManifestoView() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-12 px-4 py-6 sm:px-6 sm:py-8">
      {/* ============ HERO ============ */}
      <header className="relative overflow-hidden rounded-3xl border border-gold/20 bg-gradient-to-b from-zinc-900/60 via-zinc-950 to-zinc-950 px-5 py-12 text-center sm:px-8 sm:py-16">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-24 h-48 bg-[radial-gradient(ellipse_at_center,rgba(217,164,65,0.14),transparent_65%)]"
        />
        <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-gold/80">
          Manifiesto · Ecosistema de emprendimiento digital
        </p>
        <div className="mt-6 flex justify-center">
          <AlqemiaLetters text="ALQEMIA" strokeWidth={13} className="text-3xl sm:text-5xl" shine />
        </div>
        <p className="mt-5 font-display text-xl font-semibold tracking-tight text-zinc-100 sm:text-2xl">
          Aprende. <span className="text-gold">Implementa.</span> Conecta.{" "}
          <span className="text-gold">Crece.</span>
        </p>
        <p className="mx-auto mt-6 max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
          {BRAND_ECOSYSTEM_INTRO}
        </p>
      </header>

      {/* ============ 01 · PUV ============ */}
      <Section n="01" titulo="Propuesta única de valor">
        <figure className="alq-card relative rounded-2xl border border-white/[0.06] bg-zinc-950/70 p-6 sm:p-8">
          <Quote className="absolute right-5 top-5 h-6 w-6 text-gold/25" aria-hidden />
          <blockquote className="max-w-3xl font-display text-lg font-medium leading-relaxed text-zinc-100 sm:text-xl">
            {PUV}
          </blockquote>
        </figure>
      </Section>

      {/* ============ 02 · MISIÓN / VISIÓN ============ */}
      <Section n="02" titulo="Misión y visión">
        <div className="grid gap-4 md:grid-cols-2">
          <article className="alq-card rounded-2xl border border-white/[0.06] bg-zinc-950/70 p-6">
            <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.2em] text-gold-bright">
              <Compass className="h-4 w-4" aria-hidden />
              Misión
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">{MISION}</p>
          </article>
          <article className="alq-card rounded-2xl border border-white/[0.06] bg-zinc-950/70 p-6">
            <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.2em] text-gold-bright">
              <Rocket className="h-4 w-4" aria-hidden />
              Visión
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">{VISION}</p>
          </article>
        </div>
      </Section>

      {/* ============ 03 · VALORES ============ */}
      <Section n="03" titulo="Los siete valores de marca">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {BRAND_VALORES.map(({ nombre, significado }) => {
            const Icon = VALOR_ICONOS[nombre] ?? Zap
            return (
            <article
              key={nombre}
              className="alq-card rounded-2xl border border-white/[0.06] bg-zinc-950/70 p-4"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold/10 ring-1 ring-gold/30">
                <Icon className="h-4 w-4 text-gold-bright" aria-hidden />
              </span>
              <h3 className="mt-3 text-sm font-bold text-zinc-50">{nombre}</h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">{significado}</p>
            </article>
            )
          })}
          {/* El séptimo espacio: cierre conceptual */}
          <article className="flex items-center justify-center rounded-2xl border border-dashed border-gold/30 bg-gold/[0.04] p-4 text-center">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-gold/80">
              Siete valores ·
              <br />
              un mismo idioma
            </p>
          </article>
        </div>
      </Section>

      {/* ============ 04 · PILARES ============ */}
      <Section n="04" titulo="Los siete pilares del ecosistema">
        <p className="max-w-3xl text-sm leading-relaxed text-zinc-400">
          Siete unidades conectadas de una misma marca — no siete negocios independientes. Cada
          pilar vive dentro de la plataforma: esta es la arquitectura que te permite evolucionar de
          estudiante a emprendedor.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {BRAND_PILARES.map(({ nombre, esencia, viveEn }, i) => {
            const Icon = PILAR_ICONOS[nombre] ?? Compass
            return (
            <article
              key={nombre}
              className="alq-card group relative rounded-2xl border border-white/[0.06] bg-zinc-950/70 p-4"
            >
              <span
                aria-hidden
                className="absolute right-4 top-4 font-mono text-[10px] font-semibold text-zinc-700"
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold/10 ring-1 ring-gold/30">
                <Icon className="h-4 w-4 text-gold-bright" aria-hidden />
              </span>
              <h3 className="mt-3 font-display text-sm font-bold text-zinc-50">{nombre}</h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">{esencia}</p>
              <p className="mt-3 border-t border-white/[0.06] pt-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-gold/70">
                Vive en → {viveEn}
              </p>
            </article>
            )
          })}
        </div>
      </Section>

      {/* ============ 05 · EL IDIOMA COMÚN ============ */}
      <Section n="05" titulo="El idioma común: economía colaborativa">
        <div className="rounded-2xl border border-gold/25 bg-gradient-to-b from-gold/[0.07] to-transparent p-6 sm:p-8">
          <h3 className="font-display text-base font-bold text-zinc-50 sm:text-lg">
            Aquí todos hablamos el mismo idioma
          </h3>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-300">
            La economía colaborativa es nuestra forma de operar: el conocimiento se comparte, las
            herramientas se ponen al alcance de todos y las oportunidades se reparten entre quienes
            las hacen posible. Cuando un aliado vende, el ecosistema crece; cuando el ecosistema
            crece, todos crecen. Estas son las palabras que definen nuestra cultura:
          </p>
          <dl className="mt-5 grid gap-3 sm:grid-cols-2">
            {IDIOMA.map(({ termino, definicion }) => (
              <div
                key={termino}
                className="rounded-xl border border-white/[0.06] bg-zinc-950/70 px-4 py-3.5"
              >
                <dt className="text-xs font-bold uppercase tracking-[0.16em] text-gold-bright">
                  {termino}
                </dt>
                <dd className="mt-1.5 text-xs leading-relaxed text-zinc-400">{definicion}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Section>

      {/* ============ CIERRE ============ */}
      <footer className="relative overflow-hidden rounded-3xl border border-gold/30 bg-gradient-to-b from-zinc-900/70 to-zinc-950 px-6 py-12 text-center sm:py-16">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -bottom-24 h-48 bg-[radial-gradient(ellipse_at_center,rgba(217,164,65,0.12),transparent_65%)]"
        />
        <p className="font-display text-xl font-bold leading-snug tracking-tight text-zinc-50 sm:text-3xl">
          {BRAND_PROMISE.split(". ")[0]}.
          <br />
          <span className="bg-gradient-to-r from-gold-bright via-gold to-gold-deep bg-clip-text text-transparent">
            {BRAND_PROMISE.split(". ")[1]}
          </span>
        </p>
        <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.4em] text-gold/70">
          Ecosistema de emprendimiento digital
        </p>
      </footer>
    </div>
  )
}

// ------------------------------------------------------------
// Esencia compacta (para el portal externo de Aliados)
// ------------------------------------------------------------

export function ManifestoEssence({ className }: { className?: string }) {
  return (
    <section
      aria-label="El idioma común de ALQEMIA"
      className={cn(
        "relative overflow-hidden rounded-2xl border border-gold/25 bg-gradient-to-br from-zinc-900/80 to-zinc-950 p-5 sm:p-6",
        className
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-16 h-32 bg-[radial-gradient(ellipse_at_center,rgba(217,164,65,0.12),transparent_65%)]"
      />
      <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-gold/80">
        El idioma común · Economía colaborativa
      </p>
      <p className="mt-3 font-display text-lg font-bold tracking-tight text-zinc-50 sm:text-xl">
        {BRAND_LINE.split(" · ").join(". ")}.
      </p>
      <p className="mt-2 max-w-2xl text-xs leading-relaxed text-zinc-400 sm:text-sm">
        ALQEMIA no vende cursos: construye un ecosistema donde el conocimiento se transmuta en
        negocios. Los aliados somos la parte que conecta esas oportunidades con el mercado — cuando
        vendes, la red entera crece contigo.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {["Transformación", "Colaboración", "Autonomía", "Crecimiento"].map((v) => (
          <span
            key={v}
            className="rounded-full border border-gold/30 bg-gold/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-gold-bright"
          >
            {v}
          </span>
        ))}
      </div>
      <p className="mt-4 border-t border-white/[0.06] pt-3 text-[10px] font-semibold uppercase tracking-[0.25em] text-gold/70">
        No vendemos conocimiento · construimos oportunidades
      </p>
    </section>
  )
}
