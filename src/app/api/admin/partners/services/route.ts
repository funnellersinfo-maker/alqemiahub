// ============================================================
// /api/admin/partners/services — Gestión de servicios Partners
// GET  → todos los servicios (todos los estados) + categorías
// POST → crea un servicio nuevo en estado BORRADOR
// Solo admin (clave x-admin-key o rol ADMIN).
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError, ApiError } from "@/lib/api-helpers"
import {
  loadServiceDTO,
  toCategoryDTO,
  serviceInclude,
  toServiceDTO,
  toResourceDTO,
  uniqueServiceSlug,
} from "@/lib/partners"
import type { PartnerServiceDTO, PartnerCategoryDTO } from "@/lib/types"

export async function GET(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const [services, categories] = await Promise.all([
      db.partnerService.findMany({
        include: serviceInclude,
        orderBy: [{ order: "asc" }, { createdAt: "desc" }],
      }),
      db.partnerCategory.findMany({ orderBy: { order: "asc" } }),
    ])
    const dtos: PartnerServiceDTO[] = await Promise.all(
      services.map((s) => toServiceDTO({ ...s, resources: s.resources.map(toResourceDTO) }))
    )
    return Response.json({
      services: dtos,
      categories: categories.map(toCategoryDTO) as PartnerCategoryDTO[],
    })
  } catch (e) {
    return handleApiError(e)
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>

    const title = typeof body.title === "string" ? body.title.trim() : ""
    if (title.length < 3) return errorResponse(400, "El nombre del servicio debe tener al menos 3 caracteres")
    if (title.length > 120) return errorResponse(400, "El nombre es demasiado largo (máx. 120)")

    let categoryId: string | null = null
    if (typeof body.categoryId === "string" && body.categoryId) {
      const cat = await db.partnerCategory.findUnique({ where: { id: body.categoryId } })
      if (!cat) return errorResponse(400, "La categoría no existe")
      categoryId = cat.id
    }

    const maxOrder = await db.partnerService.aggregate({ _max: { order: true } })
    const created = await db.partnerService.create({
      data: {
        title,
        slug: await uniqueServiceSlug(title),
        categoryId,
        order: (maxOrder._max.order ?? 0) + 1,
        ...(typeof body.tagline === "string" ? { tagline: body.tagline.trim().slice(0, 200) } : {}),
      },
      include: serviceInclude,
    })
    return Response.json({
      service: await toServiceDTO({ ...created, resources: created.resources.map(toResourceDTO) }),
    })
  } catch (e) {
    return handleApiError(e)
  }
}
