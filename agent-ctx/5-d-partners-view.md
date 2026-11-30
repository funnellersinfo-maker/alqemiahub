# Task 5-d — Partners portal: `PartnersView` (read-only catalog for aliados)

Agent: partners-view (Z.ai Code)
Project: ALQEMIA HUB — /home/z/my-project (Next.js 16 App Router + TS + Tailwind 4 + shadcn/ui + TanStack Query)

## Scope
ONLY one file created. No other file modified. No API routes added.

### CREATED `src/components/alqemia/partners/partners-view.tsx`
`export function PartnersView()` — the "ALQEMIA PARTNERS" portal view members see in the hub navigation. Read-only catalog of PUBLISHED partner services.

**Data**
- `useQuery<PartnersCatalogResponse>` with `queryKey: ["partners-catalog"]`, `staleTime: 60_000`, `retry: 1`.
- Plain `fetch("/api/partners")` (member session cookie, no admin key). Parses `{ error }` JSON on `!res.ok` and throws; falls back to "No se pudo cargar el catálogo de partners".
- Types imported from `@/lib/types`: `PartnerServiceDTO`, `PartnerCategoryDTO`.

**1. Hero header (premium)**
- `header` with `rounded-2xl border border-gold/20 bg-zinc-950 bg-[radial-gradient(ellipse_at_top,rgba(212,175,55,0.15),transparent_60%)]`.
- "Portal de aliados" pill (Handshake icon, gold outline).
- `<h1>` with `<AlqemiaLetters text="ALQEMIA PARTNERS" strokeWidth={9} animate shine glow />` sized `text-3xl sm:text-4xl lg:text-5xl` (the SVG scales down proportionally on narrow screens via its built-in aspect-ratio).
- Subtitle: "Catálogo de servicios para aliados · Vende con comisión y material comercial listo para usar".
- 3 quick stat chips (`StatChip`, `role="list"`): Servicios (Package), Categorías (LayoutGrid), Comisión as "hasta X%" (Percent) where X = `max(commissionPct)` over the loaded services. Values show "—" until data resolves.
- Bottom `gold-sheen` 1px line as decorative accent.

**2. Category chips row**
- `role="group" aria-label="Filtrar por categoría"`, horizontally scrollable (`thin-scrollbar overflow-x-auto`), chips `shrink-0 whitespace-nowrap`.
- "Todos" + one chip per category (`aria-pressed`). Selected = solid gold gradient (`from-gold-bright to-gold text-zinc-950 border-gold-deep` + gold glow). Unselected = zinc outline, hover gold border.
- Filtering is client-side: `categoryId === "" ? services : services.filter(s => s.categoryId === categoryId)`.

**3. Services grid** — `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4`, inside `<section aria-label="Catálogo de servicios" aria-busy>` with a small "Catálogo" heading and live count ("N servicio/s").
- `ServiceCard` (a `<button>` with `aria-label="Ver ficha de {title}"`), styling copied from marketplace-view: `rounded-2xl border-zinc-800 bg-zinc-950/70 hover:border-gold/40 hover:shadow-[0_0_28px_-10px_rgba(212,175,55,0.4)]` plus focus-visible ring.
  - 16:9 image (`group-hover:scale-105`) or gold placeholder (Zap icon + "ALQEMIA PARTNERS" text, same gradient as the ficha placeholder).
  - Category Badge overlay (top-left, gold on black/70 backdrop-blur).
  - Title (`line-clamp-1`, turns gold on hover), tagline (`line-clamp-2`).
  - Footer strip `border-t`: "desde {currency} {price}" (or "A convenir" when priceFrom = 0) and "{commissionPct}% comisión" gold pill.

**4. Ficha dialog**
- `Dialog` open when `selectedId` matches; the DTO already loaded in the list is used (no extra fetch).
- `DialogContent showCloseButton={false} className="gap-0 border-zinc-800 bg-zinc-950 p-0 sm:max-w-4xl"`.
- Inner wrapper `thin-scrollbar max-h-[90vh] overflow-y-auto p-3 sm:p-5` renders `<ServiceFicha service={selected} />` (shared ficha, not duplicated).
- Custom `DialogClose` button (X, 44px on mobile / 40px on sm+) absolutely positioned `right-3 top-3 z-20` OUTSIDE the scroll wrapper so it stays fixed over the ficha hero while scrolling; dark blurred circle with gold border for contrast over the image.
- `DialogHeader className="sr-only"` with `DialogTitle`/`DialogDescription` for Radix a11y (no visible duplicate title — the ficha hero is the visual header).

**5. States**
- Loading → 6 × `ServiceCardSkeleton` (aspect-video skeleton + text lines) in the same grid.
- Error → `EmptyState` (AlertTriangle) "No se pudo cargar el catálogo" with the actual error message and a "Reintentar" outline-gold Button calling `refetch()`, wrapped in `Card`.
- Empty catalog → `EmptyState` (Handshake) "Próximamente más servicios".
- Filter with no results → `EmptyState` (SearchX) "No hay servicios en esta categoría" + "Ver todos los servicios" button that resets the filter.

**Conventions**
- `"use client"`, strict TS, no `any`, Spanish UI text, no emojis, mobile-first responsive, semantic `header`/`section`/`h1`/`h2`, ARIA roles/labels, 44px close target on mobile.
- Imports: `Badge`, `Button`, `Card`, `Dialog*`, `Skeleton` from `@/components/ui`; `EmptyState`, `AlqemiaLetters`, `ServiceFicha`, `cn`.
- No `sonner` toast on load errors (inline EmptyState with the error message is the feedback; avoided StrictMode double-toasts from effects).

## Verification
- `cd /home/z/my-project && bun run lint` → clean (no errors/warnings).
- `bunx tsc --noEmit 2>&1 | grep partners-view` → 0 matches. Remaining project-wide TS errors are pre-existing and unrelated (src/lib/edge-drm.ts BigInt target, workers, mini-services, examples, lib/db.ts).
- dev.log: `GET / 200` repeatedly, no compile errors. (Component is not yet imported by app-shell; the integration agent wires it into navigation.)

## Notes for the app-shell integration agent
- Import: `import { PartnersView } from "@/components/alqemia/partners/partners-view"`. Component takes no props and is self-contained (own query, filter and dialog state).
- Query key to invalidate after admin publishes/edits a service: `["partners-catalog"]`.
- Visual container is `mx-auto w-full max-w-5xl` (same as MarketplaceView) so it drops into the existing main content area as-is.
