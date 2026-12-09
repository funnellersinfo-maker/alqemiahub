"use client"

// ============================================================
// PROGRAM ROW — fila horizontal tipo Netflix
// Carril con scroll fluido (sin snap), flechas circulares que
// aparecen al pasar el cursor (escritorio) y swipe nativo con
// inercia (móvil). Las flechas se esconden solas cuando el
// carril no desborda o ya llegó a un extremo.
// ============================================================

import { useCallback, useEffect, useRef, useState } from "react"

import { ChevronLeft, ChevronRight } from "lucide-react"

import type { CourseSummary } from "@/lib/types"
import { cn } from "@/lib/utils"

import { ProgramCard, ProgramCardSkeleton } from "./program-card"

const CARD_W = "w-[72vw] max-w-[280px] sm:w-[300px]"

export function ProgramRow({
  title,
  courses,
  onOpen,
  loading = false,
}: {
  title: string
  courses: CourseSummary[]
  onOpen: (slug: string) => void
  loading?: boolean
}) {
  const railRef = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ prev: false, next: false })

  // ¿El carril desborda? → decides si hacen falta las flechas.
  const measure = useCallback(() => {
    const el = railRef.current
    if (!el) return
    setEdges({
      prev: el.scrollLeft > 8,
      next: el.scrollLeft + el.clientWidth < el.scrollWidth - 8,
    })
  }, [])

  useEffect(() => {
    measure()
    const el = railRef.current
    if (!el) return
    el.addEventListener("scroll", measure, { passive: true })
    window.addEventListener("resize", measure)
    return () => {
      el.removeEventListener("scroll", measure)
      window.removeEventListener("resize", measure)
    }
  }, [measure, courses.length, loading])

  if (!loading && courses.length === 0) return null

  function scrollRail(dir: 1 | -1) {
    const el = railRef.current
    if (!el) return
    el.scrollBy({ left: dir * Math.max(el.clientWidth * 0.9, 320), behavior: "smooth" })
  }

  return (
    <section aria-label={title} className="group/row relative">
      <h2 className="text-base font-semibold text-zinc-100 sm:text-lg">{title}</h2>
      <div
        ref={railRef}
        role="list"
        aria-label={`Carril de ${title}`}
        className="mt-1.5 flex gap-3.5 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {loading
          ? Array.from({ length: 6 }).map((_, i) => <ProgramCardSkeleton key={i} className={CARD_W} />)
          : courses.map((course) => (
              <ProgramCard
                key={course.id}
                course={course}
                onOpen={() => onOpen(course.slug)}
                className={CARD_W}
              />
            ))}
      </div>
      {/* Flechas (solo escritorio y solo si el carril desborda) */}
      {edges.prev ? (
        <button
          type="button"
          onClick={() => scrollRail(-1)}
          aria-label={`Desplazar ${title} hacia la izquierda`}
          className="absolute left-0 top-1/2 z-10 hidden h-11 w-11 -translate-y-[calc(50%+14px)] items-center justify-center rounded-full border border-gold/60 bg-zinc-950/90 text-gold-bright shadow-lg backdrop-blur transition-all hover:bg-zinc-900 sm:flex lg:opacity-0 lg:group-hover/row:opacity-100 lg:focus-visible:opacity-100"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
      ) : null}
      {edges.next ? (
        <button
          type="button"
          onClick={() => scrollRail(1)}
          aria-label={`Desplazar ${title} hacia la derecha`}
          className="absolute right-0 top-1/2 z-10 hidden h-11 w-11 -translate-y-[calc(50%+14px)] items-center justify-center rounded-full border border-gold/60 bg-zinc-950/90 text-gold-bright shadow-lg backdrop-blur transition-all hover:bg-zinc-900 sm:flex lg:opacity-0 lg:group-hover/row:opacity-100 lg:focus-visible:opacity-100"
        >
          <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      ) : null}
    </section>
  )
}
