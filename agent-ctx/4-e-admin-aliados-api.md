# Task 4 — Agent E: Admin API de Aliados (activación, bloqueo, banners, contratos)

Registro de trabajo del agente `admin-aliados-api` (Task ID 4).

## Archivos creados (solo rutas API admin, backend)

1. `src/app/api/admin/aliados/route.ts` — GET: lista de aliados + suscripciones
2. `src/app/api/admin/aliados/activate/route.ts` — POST: activación por código
3. `src/app/api/admin/aliados/[id]/route.ts` — PATCH (estado/nombre/email/nota) + DELETE
4. `src/app/api/admin/aliados/banners/route.ts` — GET (firmados) + POST
5. `src/app/api/admin/aliados/banners/[id]/route.ts` — PATCH + DELETE
6. `src/app/api/admin/aliados/contracts/route.ts` — GET + POST (crear en DRAFT)
7. `src/app/api/admin/aliados/contracts/[id]/route.ts` — PATCH (contenido + transiciones de estado) + DELETE
8. `src/app/api/admin/aliados/contracts/[id]/sign-admin/route.ts` — POST firma del titular
9. `src/app/api/admin/aliados/terms/route.ts` — GET + PUT términos del programa

## Convenciones seguidas

- Patrón copiado de `src/app/api/admin/partners/services/route.ts`: guard
  `if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")`
  dentro de try/catch con `handleApiError(e)`.
- `type Ctx = { params: Promise<{ id: string }> }` en rutas dinámicas.
- DTOs desde `@/lib/aliados` (`loadAliadoDTO`, `toAliadoDTO`, `toBannerDTO`, `signBanner`,
  `toContractDTO`, `contractInclude`, `isValidSignatureDataUrl`, `countSignedContracts`,
  `getAliadosTerms`, `ALIADO_TERMS_SETTING_KEY`) y `commissionPctFor` de `@/lib/aliado-auth`.
- Mensajes en español, sin emojis. Comentarios en español.
- No se modificó ningún archivo existente (solo creación de rutas nuevas).

## Decisiones de diseño

- Banner: `imageUrl` debe ser ruta interna `/api/media/...` (query de firma descartada antes
  de validar con regex); `videoUrl` admite almacén interno o `https://` externo.
  POST/PATCH devuelven DTO sin firmar (la lista GET es la que firma con `signBanner`).
- Contrato PATCH: se bloquea la edición de contenido si ya existe `aliadoSignature`
  (cubre PENDING firmado por aliado y SIGNED); los cambios de solo estado siguen permitidos.
- Transiciones permitidas: DRAFT→PENDING, DRAFT→CANCELLED, PENDING→DRAFT, PENDING→CANCELLED.
  SIGNED solo vía firmas (400 con mensaje específico).
- sign-admin: exige estado PENDING; si el aliado ya firmó, el contrato pasa a SIGNED.
- terms PUT: upsert del Setting `aliados_terms` (texto 100–20000 caracteres).

## Verificación

- `bun run lint` y `bunx tsc --noEmit` ejecutados al finalizar; errores corregidos.
