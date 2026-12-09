"use client"

// ============================================================
// CLASSROOM — catálogo del gremio tipo Netflix
// Héroe con el programa destacado + filas horizontales con
// flechas + chips de filtro + búsqueda con resultados en
// rejilla. Un solo CTA por tarjeta; el estado (En curso /
// ✓ Completado) como pill en la esquina. La descripción y el
// detalle viven en el programa, no en la tarjeta: simple.
// ============================================================

import { useMemo, useState } from "react"

import { useQuery } from "@tanstack/react-query"
import { GraduationCap, Search, X } from "lucide-react"

import { CourseDetail } from "@/components/alqemia/classroom/course-detail"
import { CatalogHero, CatalogHeroSkeleton } from "@/components/alqemia/classroom/catalog-hero"
import { ProgramCard, courseProgress } from "@/components/alqemia/classroom/program-card"
import { ProgramRow } from "@/components/alqemia/classroom/program-row"
import { AlqemiaLetters } from "@/components/alqemia/fx/alqemia-lettering"
import { EmptyState } from "@/components/alqemia/empty-state"
import { Button } from "@/components/ui/button"
import type { CourseSummary } from "@/lib/types"
import { cn } from "@/lib/utils"

type CoursesResponse = { courses: CourseSummary[] }

async function fetchCourses(): Promise<CoursesResponse> {
  const res = await fetch("/api/courses")
  if (!res.ok) throw new Error("No se pudieron cargar los programas")
  return (await res.json()) as CoursesResponse
}

// Búsqueda sin acentos (como en la referencia: normalizar y comparar)
function norm(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
}

type FilterId = "todo" | "en-curso" | "completados" | string

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "todo", label: "Todo" },
  { id: "en-curso", label: "En curso" },
  { id: "completados", label: "Completados" },
  { id: "Principiante", label: "Principiante" },
  { id: "Intermedio", label: "Intermedio" },
  { id: "Avanzado", label: "Avanzado" },
]

export function ClassroomView() {
  const [slug, setSlug] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<FilterId>("todo")

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["courses"],
    queryFn: fetchCourses,
  })

  const courses = data?.courses ?? []

  // ---- Listas derivadas ----
  const { inProgress, finished, featured } = useMemo(() => {
    const started = courses
      .filter((c) => courseProgress(c) > 0 && courseProgress(c) < 100)
      .sort((a, b) => courseProgress(b) - courseProgress(a))
    const done = courses.filter((c) => courseProgress(c) >= 100)
    return {
      inProgress: started,
      finished: done,
      featured: started[0] ?? courses[0] ?? null,
    }
  }, [courses])

  const q = norm(query)
  const searching = q.length > 0
  const results = useMemo(() => {
    if (!searching) return []
    return courses.filter((c) => {
      const haystack = norm(`${c.title} ${c.description} ${c.level}`)
      return haystack.includes(q)
    })
  }, [courses, q, searching])

  const filteredByChip = useMemo(() => {
    if (filter === "todo" || filter === "en-curso") return inProgress
    if (filter === "completados") return finished
    return courses.filter((c) => c.level === filter)
  }, [filter, courses, inProgress, finished])

  if (slug) {
    return <CourseDetail slug={slug} onBack={() => setSlug(null)} />
  }

  const open = (courseSlug: string) => setSlug(courseSlug)

  return (
    <div className="mx-auto w-full max-w-6xl pb-20 lg:pb-24">
      {/* ============ Cabecera: título + búsqueda ============ */}
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-5">
        <div className="min-w-0">
          <h1 className="text-2xl">
            <AlqemiaLetters text="Classroom" strokeWidth={8} />
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Programas de formación del gremio. Aprende a tu ritmo.
          </p>
        </div>
        <div className="relative w-full sm:w-auto">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar programa, tema o nivel…"
            aria-label="Buscar programas en el Classroom"
            className="h-10 w-full rounded-full border border-zinc-800 bg-zinc-900/60 pl-9 pr-9 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-gold/50 focus:outline-none sm:w-48 sm:transition-all sm:focus:w-72"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Limpiar la búsqueda"
              className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-800 hover:text-zinc-300"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
      </header>

      {/* ============ Cuerpo ============ */}
      {isLoading ? (
        <div className="space-y-8">
          <CatalogHeroSkeleton />
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i}>
              <div className="h-6 w-44 animate-pulse rounded bg-zinc-800/60" />
              <div className="mt-2 flex gap-3.5 overflow-hidden py-2">
                {Array.from({ length: 6 }).map((_, j) => (
                  <div
                    key={j}
                    className="w-[72vw] max-w-[280px] shrink-0 overflow-hidden rounded-xl border border-zinc-800/80 bg-zinc-900/40 sm:w-[300px]"
                  >
                    <div className="aspect-video w-full animate-pulse bg-zinc-800/60" />
                    <div className="space-y-1.5 p-2.5">
                      <div className="h-3.5 w-4/5 animate-pulse rounded bg-zinc-800/60" />
                      <div className="h-2.5 w-3/5 animate-pulse rounded bg-zinc-800/40" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <EmptyState
          icon={GraduationCap}
          title="No se pudo abrir el aula"
          description="La conexión con el gremio falló. Reintenta en unos segundos."
          action={
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : courses.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="El aula está en preparación"
          description="El gremio está destilando los primeros programas. Vuelve pronto: aparecerán aquí, listos para jugar."
        />
      ) : searching ? (
        /* ============ Resultados de búsqueda ============ */
        <section aria-live="polite">
          <p className="text-sm text-zinc-400">
            {results.length > 0 ? (
              <>
                <span className="font-semibold text-zinc-100">{results.length}</span>{" "}
                {results.length === 1 ? "resultado" : "resultados"} para{" "}
                <span className="font-semibold text-gold-bright">«{query.trim()}»</span>
              </>
            ) : (
              <>
                Nada para <span className="font-semibold text-gold-bright">«{query.trim()}»</span>. Prueba con
                «meta», «copy» o el nombre de un programa.
              </>
            )}
          </p>
          {results.length > 0 ? (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {results.map((course) => (
                <ProgramCard
                  key={course.id}
                  course={course}
                  onOpen={() => open(course.slug)}
                  className="w-full"
                />
              ))}
            </div>
          ) : null}
        </section>
      ) : (
        <div className="space-y-8 sm:space-y-10">
          {/* Héroe: el programa con más avance pendiente (o el primero) */}
          {featured ? <CatalogHero course={featured} onOpen={() => open(featured.slug)} /> : null}

          {/* Chips de filtro */}
          <div
            className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="group"
            aria-label="Filtrar programas"
          >
            {FILTERS.map((f) => {
              const active = filter === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  aria-pressed={active}
                  className={cn(
                    "shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                    active
                      ? "border-transparent bg-gradient-to-b from-gold-bright to-gold-deep text-zinc-950"
                      : "border-zinc-800 bg-zinc-900/40 text-zinc-400 hover:border-gold/40 hover:text-gold-bright"
                  )}
                >
                  {f.label}
                </button>
              )
            })}
          </div>

          {filter === "todo" ? (
            <>
              <ProgramRow
                title="Continúa donde lo dejaste"
                courses={inProgress}
                onOpen={open}
              />
              <ProgramRow title="Todos los programas" courses={courses} onOpen={open} />
              <ProgramRow
                title="Principiante"
                courses={courses.filter((c) => c.level === "Principiante")}
                onOpen={open}
              />
              <ProgramRow
                title="Intermedio"
                courses={courses.filter((c) => c.level === "Intermedio")}
                onOpen={open}
              />
              <ProgramRow
                title="Avanzado"
                courses={courses.filter((c) => c.level === "Avanzado")}
                onOpen={open}
              />
              <ProgramRow title="Completados" courses={finished} onOpen={open} />
            </>
          ) : (
            <ProgramRow
              title={
                FILTERS.find((f) => f.id === filter)?.label === "En curso"
                  ? "Programas en curso"
                  : FILTERS.find((f) => f.id === filter)?.label === "Completados"
                    ? "Programas completados"
                    : (FILTERS.find((f) => f.id === filter)?.label ?? "Programas")
              }
              courses={filteredByChip}
              onOpen={open}
            />
          )}
        </div>
      )}
    </div>
  )
}
