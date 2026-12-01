# Task 3 — API del portal de aliados (`/api/aliados/*`)

Agente: api-aliados. Fecha: 2026-12-01.

## Alcance

11 rutas API (App Router, TypeScript estricto, comentarios en espanol) para el
portal externo de aliados. Autenticacion por cookie HMAC (`alqemia-aliado`), sin
NextAuth. Todas envueltas en `try/catch` + `handleApiError`. Cookies via
`new Response(JSON.stringify(...), { headers: { "set-cookie": ... } })`.

| Ruta | Metodo | Auth | Request | Response |
|---|---|---|---|---|
| `src/app/api/aliados/auth/register/route.ts` | POST | publica | `{ name, phone, email? }` | 201 `{ aliado: AliadoDTO }` (includeCode) + Set-Cookie. 400 nombre/correo/telefono, 409 telefono duplicado (incluye P2002 por carrera) |
| `src/app/api/aliados/auth/login/route.ts` | POST | publica | `{ phone, password }` | 200 `{ aliado }` (accessCode solo si PENDING) + Set-Cookie; actualiza lastActiveAt. 401 "Numero o clave incorrectos". BLOCKED tambien inicia sesion (UI muestra estado) |
| `src/app/api/aliados/auth/logout/route.ts` | POST | - | - | 200 `{ ok: true }` + Set-Cookie Max-Age=0 |
| `src/app/api/aliados/auth/me/route.ts` | GET | sesion (PENDING/BLOCKED ok) | - | `{ aliado }` (accessCode solo PENDING); 401 sin cookie / aliado borrado; toca lastActiveAt |
| `src/app/api/aliados/auth/password/route.ts` | POST | requireAliadoSession | `{ current, next }` | `{ ok: true }`; 400 "Clave actual incorrecta" / clave 6-30 |
| `src/app/api/aliados/catalog/route.ts` | GET | requireActiveAliado | - | `{ services: PartnerServiceDTO[], categories }` (solo PUBLISHED, mismas formas que /api/partners) |
| `src/app/api/aliados/subscriptions/route.ts` | GET/POST | requireActiveAliado | POST `{ serviceId, acceptTerms: true }` | GET `{ subscriptions: AliadoSubscriptionDTO[] }`; POST 201 `{ subscription }`. 400 terminos, 404 "Servicio no disponible" (no publicado), 409 duplicado (+P2002) |
| `src/app/api/aliados/terms/route.ts` | GET | requireAliadoSession | - | `{ terms: { version, text } }` |
| `src/app/api/aliados/banners/route.ts` | GET | requireActiveAliado | - | `{ banners: PartnerBannerDTO[] }` (activos, signBanner) |
| `src/app/api/aliados/contracts/route.ts` | GET | requireActiveAliado | - | `{ contracts: ContractDTO[] }` (propios, createdAt desc) |
| `src/app/api/aliados/contracts/[id]/sign/route.ts` | POST | requireActiveAliado | `{ signature: dataURL }` | `{ contract }`; 400 "Firma invalida" / "no esta pendiente"; 404 ajeno. Si adminSignature presente -> SIGNED |

`AliadoSubscriptionDTO.service` = `{ id, title, slug, tagline, image (firmada), commissionPct, category: { id, name } | null }`.

## Verificacion

- `bun run lint` → sin errores. `bunx tsc --noEmit | grep aliados` → 0 errores en archivos propios (los 185 errores restantes son preexistentes: db-worker, media-worker, edge-drm, cf-sql).
- Verificacion funcional directa de los handlers (script temporal, ya eliminado; DB limpia): 60+ aserciones OK — registro, duplicado 409, login correcto/incorrecto, default password = telefono, cambio de clave, /me para PENDING/ACTIVE/BLOCKED, 403 de rutas activas para PENDING y BLOCKED, catalogo excluye borradores, suscripcion 201/409/404, banners solo activos, contratos solo propios, firma valida -> SIGNED, re-firma 400, contrato ajeno 404, logout limpia cookie, /me sin cookie 401.

## Nota importante para otros agentes / el usuario

El dev server (`next dev`, pid arrancado 02:29) tiene en memoria el cliente Prisma
generado ANTES de anadir los modelos `Aliado*`/`Contract`/`PartnerBanner`
(regenerado 03:11). Por eso `db.aliado` es `undefined` en el proceso y las
llamadas HTTP a traves de :3000 devuelven 500 hasta que se REINICIE el dev
server. No lo reinicie (regla: `bun run dev` lo gestiona el sistema). El frontend
del portal debe tenerlo en cuenta si ve 500s: es el servidor, no las rutas.

## Archivos creados

Los 11 `route.ts` listados arriba. No se modifico ningun archivo existente.
