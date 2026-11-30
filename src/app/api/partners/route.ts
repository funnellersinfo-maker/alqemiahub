// ============================================================
// /api/partners — Catálogo público de ALQEMIA PARTNERS
// GET → servicios PUBLICADOS con sus recursos y categorías.
// Solo lectura para los miembros del gremio con sesión activa.
// ============================================================

import { db } from "@/lib/db"
import { requireActiveUser, handleApiError } from "@/lib/api-helpers"
import { serviceInclude, toCategoryDTO, toResourceDTO, toServiceDTO } from "@/lib/partners"
import type { PartnerServiceDTO, PartnerCategoryDTO } from "@/lib/types"

export async function GET() {
  try {
    await requireActiveUser()

    const [services, categories] = await Promise.all([
      db.partnerService.findMany({
        where: { status: "PUBLISHED" },
        include: serviceInclude,
        orderBy: [{ order: "asc" }, { createdAt: "desc" }],
      }),
      db.partnerCategory.findMany({ orderBy: { order: "asc" } }),
    ])

    // Solo categorías que tienen al menos un servicio publicado
    const usedCategoryIds = new Set(services.map((s) => s.categoryId).filter(Boolean) as string[])
    const visibleCategories = categories.filter((c) => usedCategoryIds.has(c.id))

    const dtos: PartnerServiceDTO[] = await Promise.all(
      services.map((s) => toServiceDTO({ ...s, resources: s.resources.map(toResourceDTO) }))
    )
    return Response.json({
      services: dtos,
      categories: visibleCategories.map(toCategoryDTO) as PartnerCategoryDTO[],
    })
  } catch (e) {
    return handleApiError(e)
  }
}
