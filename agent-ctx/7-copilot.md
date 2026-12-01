# Task 7 — Copilot ALQEMIA (asistente ejecutivo del titular)

## Archivos (solo estos 3 + este registro; nada más modificado)

1. **`src/lib/copilot-tools.ts`**
   - `COPILOT_SYSTEM_PROMPT` (español): rol de asistente ejecutivo, protocolo de acciones JSON (`{"actions":[{tool,params}]}`, SOLO JSON cuando hay acciones, respuesta natural tras recibir `RESULTADO DE HERRAMIENTAS:`), regla de "lista primero si falta un dato" (teléfono del aliado, título exacto) y prohibición de repetir acciones.
   - `TOOL_DEFINITIONS` (exportado): texto `- nombre: doc` de las 17 herramientas que se inserta en el system prompt.
   - `executeTool(name, params)` → `{ ok, summary (español humano), data? }`. Nunca lanza (try/catch global). Lectura defensiva de parámetros (`str`, `num`, `list` con soporte de string separado por `|`), clamps de comisión (0-90) y precio, moneda normalizada a 3 letras.
   - Búsqueda por referencia: `findServiceByRef` (serviceId / título exacto / título único que contiene la referencia) y `findAliadoByRef` (teléfono normalizado a dígitos / nombre exacto / nombre único que contiene). `findOrCreateCategory` para `categoryName`.

2. **`src/app/api/admin/copilot/route.ts`** — `POST /api/admin/copilot`
   - Guard `isAdminRequest` (401), `handleApiError`.
   - Body `{ messages: [{role,content}], attachments?: [{name,type,dataUrl}] }`: máx 40 mensajes, máx 6 adjuntos, cada dataUrl ≤ 4 MB (estimación base64) → 400 con mensaje claro.
   - Adjuntos: imagen → VLM del SDK local con import dinámico (`["z-ai","web-dev-sdk"].join("-")`, `zai.functions.invoke("vlm", { image, prompt })`, try/catch) → `[IMAGEN ADJUNTA: nombre — descripción]` o fallback sin análisis; vídeo → `[VÍDEO ADJUNTO: nombre (tipo, tamaño)]`; otro → `[ARCHIVO ADJUNTO: nombre (tipo)]`. Se procesan en paralelo y se añaden al último mensaje del titular.
   - Loop máx 4 iteraciones: `oracleCompleteWith(system, history, { maxTokens: 1200 })` → `parseActions` (tolerante a fences y texto alrededor) → `executeTool` → mensaje user `RESULTADO DE HERRAMIENTAS: {json}` → nueva vuelta. Guardia de tiempo 42 s.
   - Protecciones: acciones duplicadas (firma `tool + JSON con claves ordenadas`) se ignoran sin reescribir en BD; máximo 10 ejecuciones por solicitud; si el modelo devuelve un JSON sin acciones válidas no se muestra el JSON crudo (respuesta de respaldo).
   - Motor de IA caído: si ya se ejecutaron acciones → respuesta de respaldo con los resultados reales; si no → 503 "El motor de IA no responde en este momento. Intenta de nuevo en unos segundos." (el panel lo muestra como toast y restaura el texto).
   - Respuesta `{ reply: string, actions: [{ tool, ok, summary }] }`.

3. **`src/components/alqemia/admin/copilot-panel.tsx`** — `export function CopilotPanel()` (`"use client"`)
   - Header "Copilot ALQEMIA" (Sparkles) + badge "Ejecutor" + subtítulo "Pide cualquier cambio en lenguaje natural — lo ejecuta al instante en tu plataforma" + botón "Nueva conversación".
   - Lista `max-h-[60vh] overflow-y-auto` con `thin-scrollbar` (`role="log"`, `aria-live`): usuario derecha zinc-800; copilot izquierda zinc-900 `border-gold/25` (borde izquierdo dorado si ejecutó acciones). Markdown ligero propio: **negritas**, `código`, listas "- ", títulos `#`.
   - Acciones como tarjetas compactas bajo la burbuja: `CircleCheck` esmeralda / `CircleX` rojo + nombre de la herramienta + resumen; nota "Cambios aplicados y reflejados en el panel".
   - Adjuntos: botón paperclip (`input file multiple accept="*/*"`) + drag&drop sobre toda la tarjeta (overlay dorado "Suelta los archivos"). Chips con miniatura (imágenes) o icono (vídeo/archivo), nombre, tamaño y X; máx 6; >4 MB rechazado con toast; nota informativa para vídeos.
   - Textarea auto-rows 1-5 (también al restaurar texto), Enter envía / Shift+Enter salto (ignora IME composing), botón enviar dorado; estado "Pensando…" (3 puntos pulsando) → "Ejecutando acciones…" a los 6 s; envío bloqueado mientras carga.
   - Tras una respuesta con acciones correctas invalida `["admin-partners"]`, `["admin-aliados"]`, `["admin-aliados-banners"]`, `["admin-aliados-contracts"]`, `["admin-stats"]`, `["admin-users"]`, `["admin-courses"]`, `["admin-settings"]`.
   - Historial en localStorage `alqemia-copilot-history` (últimos 30 mensajes, validado al hidratar; la persistencia arranca solo tras hidratar para no borrar el historial). "Nueva conversación" limpia todo. Estado vacío con 4 chips de sugerencias.
   - `adminFetch` POST; en error → toast y el mensaje del usuario vuelve al campo de texto con sus adjuntos para reintentar.

## Herramientas (17, todas reales sobre BD)

| Tool | Parámetros | Efecto |
|---|---|---|
| `listar_servicios` | {} | id, título, estado, precio, comisión (máx 60) |
| `crear_servicio` | title*, tagline?, description?, priceFrom?, currency?, commissionPct?, idealClient?, categoryName?, benefits?, features?, salesArguments?, salesMessages? | PartnerService DRAFT (slug `uniqueServiceSlug`, categoría find-or-create) |
| `actualizar_servicio` | serviceId? / title (referencia), newTitle?, y los mismos campos opcionales | update (listas como `JSON.stringify`) |
| `publicar_servicio` / `desactivar_servicio` | serviceId? / title | PUBLISHED / DISABLED |
| `listar_aliados` | {} | nombre, teléfono, email, estado, contadores |
| `bloquear_aliado` | phone? / name | BLOCKED (+ blockedAt) |
| `activar_aliado` / `desbloquear_aliado` | phone? / name | ACTIVE (+ activatedAt) |
| `crear_contrato` | aliadoPhone? / aliadoName?, title*, amount*, currency?, serviceTitle?, commissionPct?, scope?, paymentTerms?, duration? | Contract DRAFT; comisión por defecto `commissionPctFor(firmados)` |
| `crear_banner` | title*, subtitle?, ctaLabel?, ctaUrl? | PartnerBanner activo |
| `listar_usuarios` | query? | nombre, email, estado, xp (máx 20) |
| `bloquear_usuario` | email* | User BLOCKED |
| `estadisticas` | {} | usuarios, activos 7d, posts, servicios publicados, aliados activos, contratos firmados / en borrador |
| `editar_ajuste` | clave*, valor* | upsert Setting |
| `crear_curso` | title*, description?, level? | Course (slug único, portada por defecto) |
| `buscar_web` | query* | `webSearch` top 5 |

## Desviaciones del brief
- Extra `activar_aliado` (alias explícito de desbloquear con fecha de activación).
- `crear_contrato` acepta `aliadoName` como alternativa al teléfono; `actualizar_servicio` usa `newTitle` para renombrar (`title` queda solo como referencia).
- Añadidos defensivos: 40 mensajes máx en el payload, 10 ejecuciones máx por solicitud, ignorar acciones duplicadas, 503 amable si el motor de IA no responde, invalidación también de `admin-users`/`admin-courses`/`admin-settings`.
- El panel NO está montado en ninguna pestaña del admin (el brief pedía crear el componente y no tocar otros archivos). Integración: `import { CopilotPanel } from "@/components/alqemia/admin/copilot-panel"` dentro del panel admin (requiere estar bajo el `QueryClientProvider` de la app).

## Verificación
- `bun run lint` → limpio. `bunx tsc --noEmit | rg copilot` → sin errores. Sin errores de compilación en `dev.log`.
- Endpoint real (curl): 401 sin clave; 400 mensaje vacío; 400 adjunto >4 MB; 400 con 7 adjuntos; imagen 1x1 procesada sin romper (VLM en try/catch).
- Herramientas reales sobre la BD (script temporal, datos de prueba borrados después): crear/publicar/actualizar/desactivar servicio, categoría find-or-create, banner, ajuste, curso, listados, rutas de error de validación y "no encontrado"; `buscar_web` degrada a "Sin resultados".
- Loop de acciones verificado con el modelo simulado (bun `mock.module`): 1 acción + respuesta final; acciones duplicadas ignoradas; JSON con fences y texto alrededor; `{"actions":[]}` → respuesta de respaldo; dos vueltas de herramientas (listar → crear) en 3 llamadas; texto directo sin acciones; notas de adjuntos en el último mensaje.
- `CopilotPanel` renderiza (SSR con `QueryClientProvider`): header, subtítulo, 4 sugerencias, input file, botones.
- Limitación del sandbox: `/etc/.z-ai-config` no trae `token` → el SDK responde 401 "missing X-Token header", así que la llamada real al LLM no se pudo ejercitar aquí; el endpoint lo trata como 503 amable. En un entorno con credenciales del SDK/Workers AI el loop funciona tal cual (misma cadena `oracleCompleteWith` que usa El Oráculo).
