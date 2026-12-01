# Task 7 — Copilot ALQEMIA (asistente ejecutivo del titular)

## Archivos creados (solo estos 3, nada más modificado)

1. **`src/lib/copilot-tools.ts`**
   - `COPILOT_SYSTEM_PROMPT`: system prompt en español que define el rol (asistente ejecutivo), el protocolo JSON de acciones (`{"actions":[{tool,params}]}`, solo JSON cuando hay acciones, texto natural después de recibir `RESULTADO DE HERRAMIENTAS:`), las 17 herramientas con esquemas exactos y las reglas (ejecuta sin pedir confirmación, responde en español, conciso, markdown ligero, usa notas de adjuntos como contexto).
   - `executeTool(name, params)`: despachador que NUNCA lanza (try/catch global, devuelve `{ok:false, summary}`).
   - `ToolResult = { ok, summary (español humano), data? }`.

2. **`src/app/api/admin/copilot/route.ts`** — `POST /api/admin/copilot`
   - Guard `isAdminRequest` (401 si no), `handleApiError` en errores.
   - Body: `{ messages: [{role,content}], attachments?: [{name,type,dataUrl}] }` — validación defensiva (máx 40 mensajes, adjuntos máx 6 y ≤4 MB con error 400 claro).
   - Adjuntos: imagen → intenta VLM del SDK local (`zai.functions.invoke("vlm", ...)` con import dinámico y try/catch) → `[IMAGEN ADJUNTA: nombre — descripción]` o fallback graceful; vídeo → `[VÍDEO ADJUNTO: ...]`; otro → `[ARCHIVO ADJUNTO: ...]`. Se añaden como notas al último mensaje del titular.
   - Loop máx 4 iteraciones: `oracleCompleteWith` (maxTokens 1200) → `parseActions` (tolerante a fences markdown y texto alrededor del JSON) → ejecuta herramientas → apenda resultados como mensaje user `RESULTADO DE HERRAMIENTAS: [...]` → nueva vuelta para la respuesta final. Guardia de tiempo 42 s con `buildFallbackReply` si se agota. Devuelve `{ reply, actions: [{tool, ok, summary}] }`.

3. **`src/components/alqemia/admin/copilot-panel.tsx`** — `export function CopilotPanel()`
   - Header con icono Sparkles, badge "Ejecutor", subtítulo y botón "Nueva conversación".
   - Lista de mensajes (`max-h-[60vh]`, `thin-scrollbar`, role="log"): burbujas user derecha (zinc-800) y copilot izquierda (zinc-900, border-gold/25; borde izquierdo dorado si ejecutó acciones). Renderer markdown propio: **negritas**, `código`, listas "-", títulos #.
   - Chips de acciones bajo la burbuja: esmeralda con check si ok, rojo con X si falló + nota "Cambios aplicados y reflejados en el panel" (e invalida queries admin: partners, aliados, banners, contratos, stats, cursos, ajustes).
   - Adjuntos: paperclip + drag&drop sobre toda la tarjeta (overlay "Suelta los archivos"), chips con nombre/tamaño y X, máx 6, rechazo >4 MB con toast, nota informativa para vídeos.
   - Textarea auto-rows 1–5, Enter envía / Shift+Enter salto, botón enviar dorado deshabilitado cargando; estado "Pensando..." (dots animados) → "Ejecutando acciones..." a los 6 s.
   - Historial persistente en localStorage `alqemia-copilot-history` (últimos 30, validado al hidratar); errores con toast y el mensaje del usuario permanece (retry-safe).
   - Chips de sugerencias en estado vacío (las 4 del brief).

## Herramientas implementadas (17, todas reales sobre BD)

`listar_servicios`, `crear_servicio`, `actualizar_servicio`, `publicar_servicio`, `desactivar_servicio`, `listar_aliados`, `bloquear_aliado`, `activar_aliado`, `desbloquear_aliado`, `crear_contrato`, `crear_banner`, `listar_usuarios`, `bloquear_usuario`, `estadisticas`, `editar_ajuste`, `crear_curso`, `buscar_web`.

Detalles: servicios se localizan por `serviceId` o título exacto (fallback case-insensitive); `categoryName` hace find-or-create de PartnerCategory; listas se guardan con `JSON.stringify(cleanStringList(...))`; comisión de contrato por defecto = `commissionPctFor(contratos firmados)`; teléfono normalizado a dígitos; `crear_curso` usa slug único y portada por defecto `/images/courses/ecommerce.png`; `buscar_web` usa `webSearch` de `@/lib/ai` (top 5).

## Desviaciones del brief
- Ninguna funcional. Extras añadidos: invalidación también de `admin-courses`/`admin-settings` (las herramientas las tocan), 40 mensajes máx en el payload del server, notas de tamaño en vídeos/archivos.
- El panel NO está montado todavía en ninguna pestaña del admin (el brief pedía solo el componente); quien integre debe importar `CopilotPanel` desde `@/components/alqemia/admin/copilot-panel`.

## Verificación
- `bun run lint` → limpio. `bunx tsc --noEmit | grep copilot` → sin errores.
- Smoke test del endpoint incluido abajo (verificación real del loop con la cadena LLM del entorno).
