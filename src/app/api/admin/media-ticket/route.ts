// ============================================================
// /api/admin/media-ticket — Credencial de medios para el panel
// ------------------------------------------------------------
// El titular puede entrar al panel de dos formas: con la clave
// (se guarda en localStorage) o con su sesión de ADMIN (sin clave).
// El worker de medios (alqemia-media) NO ve la sesión de NextAuth:
// solo acepta la cabecera x-admin-key. Cuando el panel se abrió por
// sesión, el navegador no tiene la clave y toda subida de imágenes
// o vídeos fallaba con 401.
//
// Esta ruta resuelve el ticket: cualquier petición que ya sea de
// admin (clave válida O sesión con rol ADMIN) recibe la clave para
// adjuntarla a las peticiones de medios. Es el mismo permiso que
// escribir la clave a mano — solo que automático.
// ============================================================

import { NextRequest } from "next/server"
import { isAdminRequest, ADMIN_KEY } from "@/lib/admin"
import { errorResponse, handleApiError, ApiError } from "@/lib/api-helpers"

export async function GET(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    return Response.json({ key: ADMIN_KEY })
  } catch (e) {
    return handleApiError(e)
  }
}
