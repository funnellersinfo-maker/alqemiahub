// ============================================================
// /api/admin/partners/categories/[id] — Editar / eliminar categoría
// PATCH  { name?, order? } · DELETE (los servicios quedan sin categoría)
// Solo admin.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError, ApiError } from "@/lib/api-helpers"
import { toCategoryDTO, uniqueCategorySlug } from "@/lib/partners"

type Ctx = { params: Promise<{ id: string }> }

export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const { id } = await ctx.params
    const existing = await db.partnerCategory.findUnique({ where: { id } })
    if (!existing) return errorResponse(404, "Categoría no encontrada")

    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>
    const data: Record<string, unknown> = {}
    if (typeof body.name === "string") {
      const name = body.name.trim()
      if (name.length < 2 || name.length > 60) return errorResponse(400, "Nombre inválido (2-60 caracteres)")
      data.name = name
      if (existing.name !== name) data.slug = await uniqueCategorySlug(name, id)
    }
    if (typeof body.order === "number" && Number.isFinite(body.order)) {
      data.order = Math.max(0, Math.floor(body.order))
    }
    if (Object.keys(data).length === 0) return errorResponse(400, "Nada que actualizar")

    const updated = await db.partnerCategory.update({ where: { id }, data })
    return Response.json({ category: toCategoryDTO(updated) })
  } catch (e) {
    return handleApiError(e)
  }
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const { id } = await ctx.params
    await db.partnerCategory.delete({ where: { id } })
    return Response.json({ ok: true })
  } catch (e) {
    return handleApiError(e)
  }
}
