# Task 5 — Portal de Aliados (frontend mini-app)

Agente: **5-d2-portal-aliados-ui** · Fecha: 2025 (sesión actual)
Scope: SOLO archivos nuevos bajo `src/components/alqemia/aliados/`. Ningún otro archivo fue modificado.

## Archivos creados

1. `src/components/alqemia/aliados/aliados-portal.tsx` — `export function AliadosPortal()`
   - Máquina de estados sin router sobre la query `["aliado-me"]` (GET /api/aliados/auth/me; 401 → `null`).
   - Sin sesión → `<AliadoAuth />`; PENDING → `<PendingActivation />`; BLOCKED → pantalla de bloqueo inline; ACTIVE → `<AliadoDashboard />`.
   - Layout propio: `min-h-dvh flex flex-col bg-[#050505]`, glow radial dorado superior, header con `/images/logo-mark.png` + "ALQEMIA PARTNERS · Portal de Aliados", menú de usuario (DropdownMenu: cambiar clave / cerrar sesión), footer con `mt-auto` y safe-area.
   - `ChangePasswordDialog` vive aquí (current/next/confirm → POST /api/aliados/auth/password).
   - Logout: POST /api/aliados/auth/logout + `removeQueries` de todas las keys `aliado-*` + `setQueryData(["aliado-me"], null)`.

2. `src/components/alqemia/aliados/aliado-auth.tsx` — `AliadoAuth`
   - Tabs "Ingresar" / "Crear cuenta" con estilos dorados (INPUT_GOLD, btn-gold, gate-card).
   - Login: celular + clave. Registro: nombre, celular, email opcional, nota "Tu número de celular será tu clave de acceso".
   - Éxito → `queryClient.setQueryData(["aliado-me"], aliado)`; el portal cambia de pantalla solo. Errores por toast (mensajes del API).

3. `src/components/alqemia/aliados/pending-activation.tsx` — `PendingActivation({ aliado, onRefresh, refreshing, onLogout, loggingOut })`
   - Código de acceso en mono gigante con tracking + botón copiar (clipboard), recordatorio "Tu clave: tu número de celular", botón refrescar (por si el admin activó) y logout.

4. `src/components/alqemia/aliados/aliado-dashboard.tsx` — `AliadoDashboard({ aliado })`
   - Queries: `["aliado-banners"]`, `["aliado-catalog"]`, `["aliado-subscriptions"]`, `["aliado-contracts"]`, `["aliado-terms"]`. Helper `getJson` con manejo de 401 (invalida `["aliado-me"]`).
   - Secciones: banners horizontales (imagen con overlay / video interno `<video controls muted playsInline poster>` / YouTube → iframe embed / enlace externo → botón), saludo + chip "Activo" + chips de cifras + tarjeta de nivel de comisión (progress `signedContractsCount/nextTierAt`, etiqueta "ventas para el 40% (Vara Alta)", estado máximo si ya es 40%), catálogo en grid 1/2/3 con Dialog + `<ServiceFicha />`, TermsDialog (términos scrollables + checkbox obligatorio + POST subscription + invalidaciones), "Mis servicios" (compactas con "Suscrito el {fecha}"), contratos (badges por estado, "Firmar contrato" para PENDING sin firma → SignDialog con `<SignaturePad />` y POST sign; SIGNED → Collapsible "Ver firmas" con ambas imágenes y fechas).
   - Loading: skeletons; errores: `EmptyState` con reintento.

## Verificación

- `bun run lint` → 0 errores, 0 advertencias.
- `bunx tsc --noEmit | grep aliados` → sin errores (los errores restantes del repo son preexistentes en db-worker/examples/src/lib, no tocados).
- `dev.log` sin errores de compilación.

## Desviaciones / notas

- Moneda de "comisión total generada": `AliadoDTO` no trae moneda; se deriva del primer contrato (o primer servicio del catálogo) con fallback "USD".
- La suscripción también invalida `["aliado-me"]` para refrescar `subscriptionsCount`; el sign de contrato invalida `["aliado-me"]` por `signedContractsCount`/nivel.
- Punto de montaje: otro agente cablea la entrada; usar `<AliadosPortal />` desde `src/app/page.tsx` según su integración.
- `Collapsible` (shadcn) envuelve la tarjeta de contrato para mostrar las firmas en flujo normal (no overlay).
