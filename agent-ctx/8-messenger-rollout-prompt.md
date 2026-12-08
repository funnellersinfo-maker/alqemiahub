# PROMPT — Despliegue del Messenger interno (para Chat/Z GLM)

> Copia y pega el bloque de abajo en una sesión con GLM sobre el repo del proyecto.
> La funcionalidad ya está codificada, probada y versionada en este mismo repo;
> el prompt guía el despliegue sobre la infraestructura existente SIN dañar nada.

---

PROMPT PARA CHAT/Z GLM:

## CONTEXTO (no modificar nada de lo existente)
- Repo: `funnellersinfo-maker/alqemiahub` (GitHub). Plataforma ALQEMIA (Next.js 16 App Router, TypeScript, Tailwind 4, Prisma 6, NextAuth).
- Producción: Cloudflare Workers con OpenNext (`bunx opennextjs-cloudflare build` + `bunx wrangler deploy`), base de datos SQLite en un Durable Object (`db-worker`), medios en `media-worker` (alqemia-media) y el portal enruta `/api/media/*` al media-worker.
- La MENSAJERÍA INTERNA ya está implementada y probada de extremo a extremo en el sandbox:
  - Modelos Prisma `DmConversation` / `DmParticipant` / `DmMessage` (DMs eternos + hilo de soporte con el titular).
  - APIs REST: `/api/chat/token|conversations|messages|read|members` + `/api/admin/chat` (bandeja del titular con modo "Toda la comunidad" para moderación).
  - Motor de tiempo real: mini-servicio socket.io `mini-services/chat-service` (puerto 3003, solo retransmite; la app es la única escritora de la BD). Sin socket, TODO sigue funcionando por REST con sondeo — degradación elegante, cero pérdida de mensajes.
  - UI Messenger: botón flotante dorado + ventana (móvil a pantalla completa, escritorio flotante), "Enviar mensaje" en cada perfil, hilo "Soporte ALQEMIA" fijado, emojis alquímicos `[a:xxx]`, stickers del gremio (`public/images/stickers/*`), tipografía editable (tamaño/familia/color de burbuja + acento por conversación, persistido en el equipo), "visto", "escribiendo…", no leídos, toasts.
  - `db-worker/schema.sql` YA incluye las tablas del messenger (sección v3, `CREATE TABLE IF NOT EXISTS` — idempotente y aditiva).
  - `media-worker` v2.2: los rangos abiertos del reproductor (`bytes=0-`) se sirven por trozos de ~3 MB → vídeo fluido sin pixelarse (arreglo definitivo para los vídeos lentos).

## TU MISIÓN (solo agregar; nunca alterar ni borrar)
1. **BD de producción (db-worker):** despliega el `db-worker` con el schema actual. El DO aplica `schema.sql` de forma idempotente al inicializar: las tablas nuevas del messenger se crean solas (`IF NOT EXISTS`). NUNCA hagas `DROP` ni `ALTER` de tablas ajenas; las tablas del messenger son 100% aditivas.
2. **Secretos compartidos:** define `CHAT_SECRET` y `CHAT_INTERNAL_KEY` (vars/secrets de wrangler) con el MISMO valor en la app Next y en el chat-service; si no se definen, el código usa los valores por defecto de desarrollo. El token del socket lo firma `GET /api/chat/token` (HMAC userId|exp, 24 h) y lo verifica el chat-service con la misma clave.
3. **Despliega la app y los workers:** `bunx opennextjs-cloudflare build` y `CLOUDFLARE_API_TOKEN=<token> bunx wrangler deploy` (app) + deploy de `db-worker` + deploy de `media-worker` (v2.2 con el streaming por trozos). Antes de commitear: `chmod 644` sobre los archivos que toques.
4. **Tiempo real (recomendado):** el chat-service es Node/Bun (socket.io) y NO vive en Workers. Opción A: hospédalo en un host Node (Fly.io/Railway/VPS) con las mismas vars de secretos y `cors: { origin: "*" }`; conéctalo al navegador vía la misma ruta `/` del gateway (o dominio propio). Opción B: sin host — la mensajería funciona igual por sondeo (10-12 s) desde el primer día; el decide depende del presupuesto. El historial, la bandeja, el soporte y los stickers NO dependen del socket.
5. **Verifica en producción (golden path):**
   a. Inicia sesión como miembro → aparece el botón flotante dorado (Messenger).
   b. Abre "Soporte ALQEMIA" → envía un mensaje (con emojis `[a:sol]` y un sticker).
   c. Entra al Panel del titular → pestaña "Soporte" → responde al hilo → confirma que el miembro lo recibe, con "visto" y (si hay socket) "escribiendo…".
   d. En el perfil de otro miembro → "Enviar mensaje" → conversación eterna.
   e. "Toda la comunidad" (moderación): ve todos los chats entre miembros en solo lectura.
   f. Reproduce el vídeo de una lección en el MÓVIL: debe arrancar al instante y verse fluido (respuestas 206 con `content-range` de ~3 MB).
   g. `GET /api/chat/conversations` con sesión activa debe responder 200 JSON.
6. **Rollback seguro:** nada nuevo toca datos ni tablas ajenas; revertir = redeploy del commit anterior. No toques la BD para el rollback (las tablas nuevas son aditivas e inofensivas).

## REGLAS DE MARCA (innegociables)
- Oro `#d9a441 → #f7d97a` sobre negro `#050505`; Sora (display) + Inter (cuerpo). Sin azules/índigos (única excepción: el chulito verificado).
- No cambies APIs, modelos ni estilos existentes. Solo AGREGAR.
- Si algo falla en producción: revierte el despliegue de la app (la BD queda como esté — las tablas del messenger son inertes si la app anterior no las usa).

## CREDENCIALES DE TRABAJO (las del proyecto)
- Admin: `admin@alqemia.com` / `4le2andr0` · x-admin-key: `4le2andr0` · CF token: en variables del entorno del proyecto (cfut_...).
