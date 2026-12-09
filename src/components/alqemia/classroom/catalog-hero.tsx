"use client"

// ============================================================
// CATALOG HERO — programa destacado del Classroom
// Portada grande con degradado hacia el negro, meta mínima y
// UN solo CTA dorado (como el hero de un panel tipo Netflix).
// Elige automáticamente el programa con más avance pendiente.
// ============================================================

import { Clock, PlayCircle, Sparkle } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { CourseSummary } from "@/lib/types"

import { courseProgress } from "./program-card"

export function CatalogHero({
  course,
  onOpen,
}: {
  course: CourseSummary
  onOpen: () => void
}) {
  const pct = courseProgress(course)
  const finished = pct >= 100
  const started = pct > 0 && !finished
  const cta = finished ? "Repasar programa" : started ? "Continuar" : "Empezar ahora"

  return (
    <section
      aria-label="Programa destacado"
      className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-zinc-800/80 sm:aspect-[21/9]"
    >
      <img
        src={course.cover}
        alt=""
        aria-hidden
        className="absolute inset-0 h-full w-full object-cover"
      />
      {/* Degradado: desde abajo en móvil, desde la izquierda en escritorio */}
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/65 to-zinc-950/10 sm:bg-gradient-to-r sm:from-zinc-950 sm:via-zinc-950/70 sm:to-transparent"
      />
      {/* Filete dorado superior */}
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-gold/70 to-transparent opacity-70"
      />
      <div className="absolute inset-x-0 bottom-0 p-4 pb-5 sm:p-7 sm:pb-8 lg:p-8">
        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-gold/90">
          <Sparkle className="h-3 w-3" aria-hidden />
          Programa destacado
        </p>
        <h2 className="mt-1.5 line-clamp-2 font-display text-xl font-bold leading-tight text-white drop-shadow-lg sm:line-clamp-1 sm:text-3xl lg:text-4xl">
          {course.title}
        </h2>
        <p className="mt-1.5 hidden max-w-xl line-clamp-2 text-sm text-zinc-300 sm:block sm:text-base">
          {course.description}
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
          <span className="rounded-full bg-zinc-950/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur">
            {course.level}
          </span>
          <span className="flex items-center gap-1">
            <PlayCircle className="h-3.5 w-3.5" aria-hidden />
            {course.totalLessons} lecciones
          </span>
          <span aria-hidden>·</span>
          <span className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden />
            {course.totalMinutes} min
          </span>
          {started ? (
            <>
              <span aria-hidden>·</span>
              <span className="font-medium text-gold-bright">
                {course.completedLessons} de {course.totalLessons} · {pct}%
              </span>
            </>
          ) : null}
        </p>
        {started ? (
          <div className="mt-2.5 h-1.5 max-w-[220px] overflow-hidden rounded-full bg-zinc-800/80">
            <div
              className="h-full rounded-full bg-gradient-to-r from-gold to-gold-bright"
              style={{ width: `${pct}%` }}
            />
          </div>
        ) : null}
        <Button
          type="button"
          onClick={onOpen}
          size="lg"
          className="mt-4 rounded-xl bg-gradient-to-b from-gold-bright to-gold-deep px-6 text-sm font-semibold text-zinc-950 shadow-[0_10px_30px_-8px_rgba(217,164,65,0.6)] hover:opacity-90"
        >
          {cta}
        </Button>
      </div>
    </section>
  )
}

/** Esqueleto del héroe mientras carga el catálogo. */
export function CatalogHeroSkeleton() {
  return (
    <div
      aria-hidden
      className="aspect-[16/10] w-full animate-pulse rounded-2xl border border-zinc-800/80 bg-zinc-900/50 sm:aspect-[21/9]"
    />
  )
}
