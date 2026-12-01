// ============================================================
// /api/aliados/catalog — Catálogo de servicios Partners (portal aliados)
// GET → { services: PartnerServiceDTO[], categories: PartnerCategoryDTO[] }
// Solo servicios PUBLICADOS; mismas formas que /api/partners.
// Requiere aliado ACTIVO.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { handleApiError } from "@/lib/api-helpers"
import { requireActiveAliado } from "@/lib/aliado-auth"
import { serviceInclude, toCategoryDTO, toResourceDTO, toServiceDTO } from "@/lib/partners"
import type { PartnerCategoryDTO, PartnerServiceDTO } from "@/lib/types"

export async function GET(req: NextRequest) {
  try {
    await requireActiveAliado(req)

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
