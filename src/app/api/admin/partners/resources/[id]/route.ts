// ============================================================
// /api/admin/partners/resources/[id] — Editar / eliminar recurso
// PATCH { name?, description?, type?, url?, order? } · DELETE
// Solo admin.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError, ApiError } from "@/lib/api-helpers"
import { toResourceDTO } from "@/lib/partners"
import { PARTNER_RESOURCE_TYPES } from "@/lib/types"

type Ctx = { params: Promise<{ id: string }> }

export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const { id } = await ctx.params
    const existing = await db.partnerResource.findUnique({ where: { id } })
    if (!existing) return errorResponse(404, "Recurso no encontrado")

    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>
    const data: Record<string, unknown> = {}

    if (typeof body.name === "string") {
      const name = body.name.trim()
      if (name.length < 2 || name.length > 150) return errorResponse(400, "Nombre inválido")
      data.name = name
    }
    if (typeof body.description === "string") data.description = body.description.trim().slice(0, 1000)
    if (typeof body.url === "string") data.url = body.url.trim().slice(0, 2000)
    if (typeof body.type === "string" && (PARTNER_RESOURCE_TYPES as readonly string[]).includes(body.type)) {
      data.type = body.type
    }
    if (typeof body.order === "number" && Number.isFinite(body.order)) {
      data.order = Math.max(0, Math.floor(body.order))
    }
    if (Object.keys(data).length === 0) return errorResponse(400, "Nada que actualizar")

    const updated = await db.partnerResource.update({ where: { id }, data })
    return Response.json({ resource: toResourceDTO(updated) })
  } catch (e) {
    return handleApiError(e)
  }
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const { id } = await ctx.params
    await db.partnerResource.delete({ where: { id } })
    return Response.json({ ok: true })
  } catch (e) {
    return handleApiError(e)
  }
}
