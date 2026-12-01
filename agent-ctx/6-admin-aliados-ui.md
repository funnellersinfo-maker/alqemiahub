# Task 6 — Agent: Pestaña admin ALIADOS (gestión de aliados, banners, contratos, términos)

Registro de trabajo del agente `admin-aliados-ui` (Task ID 6).

## Archivos creados (solo bajo `src/components/alqemia/admin/`)

1. `aliados-manager.tsx` — `export function AliadosManager()` (lo que debe cablear la pestaña).
   Cabecera "Gestión de Aliados" + formulario de activación por código (POST
   `/api/admin/aliados/activate`, input en mayúsculas, toast "Aliado activado: {nombre}") +
   4 chips de estado (Total / Activos / Pendientes / Bloqueados) + `Tabs` interno:
   **Aliados · Banners · Contratos · Términos**.
   - Tab Aliados: tarjetas (grid 1 / sm:2 / xl:3) con avatar, nombre, teléfono (mono), email,
     badge de estado (Pendiente ámbar con código `accessCode` destacado + botón copiar ·
     Activo esmeralda · Bloqueado rojo), nota interna, 4 métricas (suscripciones, firmados,
     comisión generada, nivel 30% / 40% "Vara Alta") y barra de progreso hacia las 50 ventas.
     Acciones: Activar (PENDING), Bloquear (AlertDialog) / Desbloquear, Editar (nombre, email,
     nota), Eliminar (AlertDialog con aviso de borrado en cascada). Historial desplegable por
     aliado: "Ver suscripciones" (servicio + fecha de aceptación) y "Contratos" (lista desde la
     query de contratos filtrada por `aliadoId`; clic abre `ViewContractDialog`).
   - Tab Términos: editor (`min-h-60`, `whitespace-pre-line`) con versión, contador de
     caracteres (100–20 000), "Guardar términos" (PUT) y "Restaurar texto legal por defecto"
     (refetch GET + remount del editor con el texto del servidor).
2. `aliados-banners.tsx` — `AliadosBannersTab`. Grid de banners (md:2 / xl:3): vista previa
   `<video>` (poster = imageUrl) o imagen o placeholder 21:9, título, subtítulo, CTA, `Switch`
   activo en línea, orden ↑/↓ (PATCH `order` intercambiando banners contiguos), Editar y
   Eliminar (AlertDialog). Diálogo Nuevo/Editar: título, subtítulo, **drop-zone de imagen**
   (mismo patrón que partners-manager: `processImageFile` → `compressImageToBlob(file,
   { maxWidth: 1600, aspect: 21/9, quality: 0.82 })` → `uploadImageAsAdmin` con clave
   `banners/{uuid}.jpg`, `data-drop-zone="banner"`, resaltado dorado), **vídeo** (input
   mp4/webm/quicktime → `uploadVideoChunked` con clave `banners/{uuid}.{mp4|webm|mov}`, barra de
   progreso, botón Cancelar con AbortController, tope 1,5 GB) **o** enlace externo (YouTube /
   https://), ctaLabel, ctaUrl, Switch de visibilidad. Solo se envían `imageUrl`/`videoUrl` al
   API si el admin los tocó (URL limpia sin firma).
3. `aliados-contracts.tsx` — `AliadosContractsTab({ aliados })`, `ViewContractDialog`,
   (también se exporta `ContractStatusBadge` desde shared). Toolbar: "Nuevo contrato", chips de
   filtro por estado con recuento, búsqueda por aliado/título/servicio, Expandir/Contraer todo.
   **Historial agrupado por aliado** (cabecera desplegable: nombre, teléfono, nº de contratos,
   comisión en cartera) con tarjetas de contrato (título, servicio, monto, comisión % + importe
   en dorado, badge de estado, fecha, estado de ambas firmas). Acciones: Ver contrato (solo
   lectura: todos los campos + las dos firmas con fecha), Editar (solo si no hay
   `aliadoSignature`), Enviar a firma (DRAFT→PENDING), Firmar como ALQEMIA (PENDING → diálogo con
   resumen + `<SignaturePad />` → POST sign-admin; toast distinto si queda SIGNED), Anular
   (→CANCELLED, confirm), Eliminar (solo DRAFT, confirm). Editor: aliado (nombre + teléfono),
   servicio opcional (catálogo Partners vía `GET /api/admin/partners/services`), título, monto,
   moneda, comisión (por defecto el nivel del aliado al seleccionarlo, hint "30% normal · 40% tras
   50 ventas", comisión estimada en vivo), alcance, forma de pago, fecha de inicio, vigencia,
   extras.
4. `aliados-shared.tsx` — constantes de query keys (`ALIADOS_QK`), tipos `AdminAliadoItem` /
   `AdminAliadosPayload`, `norm`, `aliadoStatusOf`, `contractStatusOf`, badges
   `AliadoStatusBadge` / `ContractStatusBadge`, formateadores (`formatDate`, `formatDateTime`,
   `formatUtcDate`, `dateInputToIso`, `isoToDateInput`, `formatMoney`, `formatNumber`),
   `cleanMediaUrl`, `LockedNotice`, `QueryErrorView`, `initialOf`.

## Convenciones seguidas

- `adminFetch` para todas las llamadas; `isLockedError` → `LockedNotice` (desbloquear panel).
- Claves TanStack exactas: `["admin-aliados"]`, `["admin-aliados-banners"]`,
  `["admin-aliados-contracts"]`, `["admin-aliados-terms"]`; invalidación tras cada mutación.
  Las mutaciones de contratos invalidan también `admin-aliados` (firmados / comisión cambian).
  La query de contratos vive en `AliadosManager` (historial por aliado) y la pestaña Contratos
  reutiliza la misma clave (sin petición duplicada).
- Toasts con sonner, `AlertDialog` para todo lo destructivo, skeletons + `EmptyState`,
  `thin-scrollbar` en listas con `max-h-* overflow-y-auto`, español, sin emojis, sin azul/índigo.
- Patrón visual de `partners-manager.tsx` (chips de filtro, diálogos `border-zinc-800 bg-zinc-950`,
  botones `btn-gold`, badges redondeados).

## Desviaciones / decisiones

- Se crearon 4 archivos en lugar de 1–2: pestañas Banners y Contratos en ficheros propios y un
  pequeño módulo compartido (`aliados-shared.tsx`) para evitar duplicar helpers entre los tres.
- Imagen de banner: si el resultado a 1600 px supera los 400 KB, se reintenta a 1280 px / q0.72
  antes de mostrar error (el pipeline principal es el indicado: 1600 · 21:9 · 0.82).
- "Restaurar texto legal por defecto" descarta la edición local y recarga el texto vigente del
  servidor (GET), tal y como indicaba la especificación.
- Fecha de inicio del contrato: se envía a mediodía UTC (`YYYY-MM-DDT12:00:00Z`) y se muestra en
  UTC para que el día de calendario no se desplace por zona horaria.
- El botón "Editar" del contrato se oculta si el aliado ya firmó (el API lo rechaza); "Firmar
  como ALQEMIA" solo aparece en PENDING sin firma admin.

## Nota de integración (importante)

- La ruta de medios en desarrollo (`src/app/api/media/admin/[...action]/route.ts`) **solo acepta
  claves `muro/*`, `posters/*`, `posts/*` y `lessons/*`** (`keyKnown` / `IMAGE_RE`). Las claves
  `banners/{uuid}.jpg` y `banners/{uuid}.mp4` indicadas en el contrato de la tarea serán
  rechazadas con "Clave inválida" hasta que esa ruta (y el worker R2 de producción) añada
  `banners/` a su lista blanca. No se modificó por la regla de no tocar otros archivos.

## Verificación

- `bunx tsc --noEmit` → sin errores en los 4 archivos (corregido un `query.data` posiblemente
  undefined en Términos).
- `bun run lint` → limpio.
- `dev.log` sin errores de compilación.
