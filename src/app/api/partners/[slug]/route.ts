// ============================================================
// /api/partners/[slug] — Ficha pública de un servicio Partners
// GET → detalle de un servicio PUBLICADO (para los aliados).
// Con la clave de admin (x-admin-key) también devuelve
// BORRADOR / DESACTIVADO → previsualización antes de publicar.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { requireActiveUser, handleApiError, ApiError } from "@/lib/api-helpers"
import { loadServiceDTO } from "@/lib/partners"

type Ctx = { params: Promise<{ slug: string }> }

export async function GET(req: NextRequest, ctx: Ctx) {
  try {
    const { slug } = await ctx.params
    const isAdmin = await isAdminRequest(req)
    if (!isAdmin) await requireActiveUser() // los aliados necesitan sesión activa

    const found = await db.partnerService.findUnique({ where: { slug }, select: { id: true, status: true } })
    if (!found) return Response.json({ error: "Servicio no encontrado" }, { status: 404 })

    // Los aliados solo ven servicios publicados; el admin previsualiza cualquier estado
    if (found.status !== "PUBLISHED" && !isAdmin) {
      return Response.json({ error: "Servicio no encontrado" }, { status: 404 })
    }

    const service = await loadServiceDTO(found.id)
    if (!service) return Response.json({ error: "Servicio no encontrado" }, { status: 404 })

    // Contador de visitas solo para aliados (no en previsualización del admin)
    if (!isAdmin) {
      await db.partnerService
        .update({ where: { id: found.id }, data: { views: { increment: 1 } } })
        .catch(() => {})
      service.views += 1
    }

    return Response.json({ service })
  } catch (e) {
    return handleApiError(e)
  }
}
