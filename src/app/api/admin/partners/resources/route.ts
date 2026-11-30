// ============================================================
// /api/admin/partners/resources — Recursos comerciales por servicio
// POST → añadir recurso { serviceId, name, description?, type?, url? }
// Solo admin.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError, ApiError } from "@/lib/api-helpers"
import { toResourceDTO } from "@/lib/partners"
import { PARTNER_RESOURCE_TYPES } from "@/lib/types"

export async function POST(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>

    const serviceId = typeof body.serviceId === "string" ? body.serviceId : ""
    if (!serviceId) return errorResponse(400, "Falta el servicio")
    const service = await db.partnerService.findUnique({ where: { id: serviceId }, select: { id: true } })
    if (!service) return errorResponse(404, "Servicio no encontrado")

    const name = typeof body.name === "string" ? body.name.trim() : ""
    if (name.length < 2) return errorResponse(400, "El nombre del recurso debe tener al menos 2 caracteres")
    if (name.length > 150) return errorResponse(400, "El nombre es demasiado largo")

    const type =
      typeof body.type === "string" && (PARTNER_RESOURCE_TYPES as readonly string[]).includes(body.type)
        ? body.type
        : "LINK"
    const url = typeof body.url === "string" ? body.url.trim().slice(0, 2000) : ""

    const maxOrder = await db.partnerResource.aggregate({ where: { serviceId }, _max: { order: true } })
    const created = await db.partnerResource.create({
      data: {
        serviceId,
        name,
        type,
        url,
        order: (maxOrder._max.order ?? 0) + 1,
        ...(typeof body.description === "string"
          ? { description: body.description.trim().slice(0, 1000) }
          : {}),
      },
    })
    return Response.json({ resource: toResourceDTO(created) })
  } catch (e) {
    return handleApiError(e)
  }
}
