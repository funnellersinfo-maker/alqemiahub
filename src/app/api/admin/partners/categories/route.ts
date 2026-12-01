// ============================================================
// /api/admin/partners/categories — Categorías de servicios
// GET  → todas las categorías
// POST → crear categoría { name }
// Solo admin.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError, ApiError } from "@/lib/api-helpers"
import { toCategoryDTO, uniqueCategorySlug } from "@/lib/partners"

export async function GET(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const categories = await db.partnerCategory.findMany({ orderBy: { order: "asc" } })
    return Response.json({ categories: categories.map(toCategoryDTO) })
  } catch (e) {
    return handleApiError(e)
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>
    const name = typeof body.name === "string" ? body.name.trim() : ""
    if (name.length < 2) return errorResponse(400, "El nombre debe tener al menos 2 caracteres")
    if (name.length > 60) return errorResponse(400, "El nombre es demasiado largo (máx. 60)")

    const maxOrder = await db.partnerCategory.aggregate({ _max: { order: true } })
    const created = await db.partnerCategory.create({
      data: { name, slug: await uniqueCategorySlug(name), order: (maxOrder._max.order ?? 0) + 1 },
    })
    return Response.json({ category: toCategoryDTO(created) })
  } catch (e) {
    return handleApiError(e)
  }
}
