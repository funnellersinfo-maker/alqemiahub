"use client"

// ============================================================
// PROGRAM CARD — tarjeta del catálogo tipo Netflix
// Portada horizontal + pie mínimo (título y metadatos), estado
// como pill en la esquina, barra de avance fina sobre el arte y
// un filete de oro en el borde superior (el "glint"). Sin ruido:
// la descripción vive en el héroe y en la ficha del programa.
// ============================================================

import { Clock, PlayCircle } from "lucide-react"

import { Card } from "@/components/ui/card"
import type { CourseSummary } from "@/lib/types"
import { cn } from "@/lib/utils"

/** Porcentaje de avance de un programa (0–100, redondeado). */
export function courseProgress(course: CourseSummary): number {
  if (course.totalLessons <= 0) return 0
  return Math.min(100, Math.round((course.completedLessons / course.totalLessons) * 100))
}

export function ProgramCard({
  course,
  onOpen,
  className,
}: {
  course: CourseSummary
  onOpen: () => void
  className?: string
}) {
  const pct = courseProgress(course)
  const finished = pct >= 100
  const started = pct > 0 && !finished

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Abrir el programa ${course.title}`}
      className={cn("group shrink-0 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold", className)}
    >
      <Card className="hover-lift gap-0 overflow-hidden rounded-xl border-zinc-800/80 bg-zinc-900/40 p-0 transition-shadow duration-300 group-hover:ring-1 group-hover:ring-gold/40">
        <div className="relative aspect-video overflow-hidden">
          <img
            src={course.cover}
            alt={`Portada del programa ${course.title}`}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          {/* Filete dorado en el borde superior (glint) */}
          <span
            aria-hidden
            className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-gold/60 to-transparent opacity-60"
          />
          {/* Nivel */}
          <span className="absolute left-2 top-2 rounded-full bg-zinc-950/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur">
            {course.level}
          </span>
          {/* Estado */}
          {finished ? (
            <span className="absolute right-2 top-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-300 ring-1 ring-emerald-400/40 backdrop-blur">
              ✓ Completado
            </span>
          ) : started ? (
            <span className="absolute right-2 top-2 rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-gold-bright ring-1 ring-gold/40 backdrop-blur">
              En curso
            </span>
          ) : null}
          {/* Barra de avance sobre el arte */}
          {started ? (
            <span aria-hidden className="absolute inset-x-0 bottom-0 block h-[3px] bg-zinc-950/60">
              <span
                className="block h-full bg-gradient-to-r from-gold to-gold-bright"
                style={{ width: `${pct}%` }}
              />
            </span>
          ) : null}
        </div>
        <div className="p-2.5">
          <h3 className="line-clamp-1 text-sm font-semibold text-zinc-100">{course.title}</h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
            <span className="flex items-center gap-1">
              <PlayCircle className="h-3 w-3 shrink-0" aria-hidden />
              {course.totalLessons} lecciones
            </span>
            <span aria-hidden>·</span>
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3 shrink-0" aria-hidden />
              {course.totalMinutes} min
            </span>
            {started ? (
              <>
                <span aria-hidden>·</span>
                <span className="font-medium text-gold-bright">{pct}%</span>
              </>
            ) : null}
            {!started && !finished ? (
              <>
                <span aria-hidden>·</span>
                <span className="font-medium text-gold">Empezar ahora</span>
              </>
            ) : null}
          </p>
        </div>
      </Card>
    </button>
  )
}

/** Esqueleto de tarjeta mientras carga el catálogo. */
export function ProgramCardSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("shrink-0 overflow-hidden rounded-xl border border-zinc-800/80 bg-zinc-900/40", className)}>
      <div className="aspect-video w-full animate-pulse bg-zinc-800/60" />
      <div className="space-y-1.5 p-2.5">
        <div className="h-3.5 w-4/5 animate-pulse rounded bg-zinc-800/60" />
        <div className="h-2.5 w-3/5 animate-pulse rounded bg-zinc-800/40" />
      </div>
    </div>
  )
}
