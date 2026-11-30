# Task 4 — Partners Manager (admin)

Agent: partners-manager (admin component)
File created: `src/components/alqemia/admin/partners-manager.tsx` (single file, ~1480 lines)
No other file was modified.

## What it exports
- `export function PartnersManager()` — "use client", no props. Drop into `admin-view.tsx` inside the admin tabs (another agent handles integration).

## What it does
1. **Header** inside a Card: title "Gestión de Partners" + subtitle; buttons "Categorías" (opens category manager dialog) and "Nuevo servicio".
2. **Services list** (`GET /api/admin/partners/services`, queryKey `["admin-partners"]`): responsive card grid `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`. Each card: 16:9 image thumb (or gold Handshake placeholder), title, tagline, category badge (gold), status badge (DRAFT zinc / PUBLISHED emerald / DISABLED red), "desde {price} {currency}", "{pct}% comisión", resource count, views. Filter chips with live counts (Todos/Borradores/Publicados/Desactivados) + diacritics-tolerant title search. Card actions: Editar, Previsualizar (PreviewDialog with shared `ServiceFicha`), quick Publicar/Desactivar toggle (PATCH status), Eliminar (AlertDialog; best-effort cleanup of the orphan image via `/api/admin/media` DELETE using `mediaKeyFromUrl`).
3. **CategoryManagerDialog**: create (input + submit), inline rename with check/X buttons (PATCH name), delete with AlertDialog explaining services keep existing but lose the category; shows per-category service count and slug. List uses `max-h-96 overflow-y-auto thin-scrollbar`.
4. **ServiceEditorDialog** (max-w-4xl, flex column, inner scroll area `min-h-0 flex-1 overflow-y-auto`, sticky header/footer, exit-animation-safe unmount via 220ms timeout) with Tabs:
   - **General**: title (required 3–120), tagline (200 char counter), category Select ("Sin categoría" + list, sentinel value "none"), order input, description Textarea (max 8000), image uploader (hidden input + click area, type/size validation, `compressImageToBlob` 1280/16:9/q0.82, rejects >400KB, uploads with `uploadImageAsAdmin` to `posters/{uuid}.jpg`, stores clean URL for PATCH and signed URL for preview, "Quitar imagen", hint "Recomendado: 1280×720 (16:9)").
   - **Comercial**: priceFrom number, currency Select (USD/EUR/COP/MXN + current value if different), commissionPct 0–100 with % suffix, idealClient Textarea "Perfil de cliente ideal".
   - **Argumentario**: `ListEditor` (numbered items + delete + add input, Enter adds; multiline variant for Mensajes de venta with Shift+Enter newline) for Beneficios/Características/Argumentos/Mensajes; `PairListEditor` (editable first/second inputs per item + delete + add) for FAQs and Objeciones.
   - **Recursos**: tab disabled + notice for unsaved services; otherwise ResourcesSection with add form (name, type Select over PARTNER_RESOURCE_TYPES/PARTNER_RESOURCE_LABEL, url, description; POST) and ResourceRow list with inline edit dialog (PATCH) + AlertDialog delete.
   - **Vista previa**: builds a draft `PartnerServiceDTO` from CURRENT unsaved form state (image = signed URL of pending upload) and renders `<ServiceFicha preview />`.
   - **Footer**: status segmented control (Borrador/Publicado/Desactivado, aria-pressed) + Cancelar + "Guardar cambios" (PATCH all fields at once; `image` only sent when touched to avoid resending signed URLs) or "Crear servicio" (POST title/categoryId/tagline as DRAFT, then immediately PATCH the rest; on partial failure switches to edit mode with a descriptive error). Toasts via sonner; every mutation invalidates `["admin-partners"]`.
5. Loading = Skeleton grid; error = EmptyState (Lock notice on 401 via `isLockedError`, retry view otherwise); empty catalog and "no filter matches" EmptyStates.

## Deviations / notes
- Pair editors (FAQs/objections) allow inline editing of each saved pair (better UX than delete-and-retype); string lists follow the spec (display + add + Enter).
- Preview from a card passes `preview={status !== "PUBLISHED"}` so published services preview without the "Borrador/Desactivado" watermark; the editor's Vista previa tab always passes `preview` per spec.
- `image` is only included in the PATCH payload when the user changed it (`imageTouched` flag), since stored `service.image` may be a signed URL.
- Resources reorder (`order` field) not exposed in UI (not required by spec); service-level `order` is editable in the General tab.
- All UI text in Spanish, no emojis. `bun run lint` clean; `bunx tsc --noEmit` shows no errors for this file.
