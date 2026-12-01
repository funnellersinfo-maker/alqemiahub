// ============================================================
// /api/admin/aliados — Gestión de aliados (panel del titular)
// GET → todos los aliados con código, nota interna y sus
//       suscripciones a servicios Partners
// Solo admin (clave x-admin-key o rol ADMIN).
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { handleApiError, ApiError } from "@/lib/api-helpers"
import { loadAliadoDTO } from "@/lib/aliados"
import type { AliadoDTO } from "@/lib/types"

type AdminAliadoItem = AliadoDTO & {
  subscriptions: { id: string; serviceId: string; serviceTitle: string; acceptedAt: string }[]
}

export async function GET(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const rows = await db.aliado.findMany({ orderBy: { createdAt: "desc" } })
    const items = await Promise.all(
      rows.map(async (row): Promise<AdminAliadoItem | null> => {
        const [dto, subscriptions] = await Promise.all([
          loadAliadoDTO(row.id, { includeCode: true, includeNote: true }),
          db.aliadoSubscription.findMany({
            where: { aliadoId: row.id },
            orderBy: { createdAt: "asc" },
            include: { service: { select: { id: true, title: true } } },
          }),
        ])
        if (!dto) return null
        return {
          ...dto,
          subscriptions: subscriptions.map((s) => ({
            id: s.id,
            serviceId: s.serviceId,
            serviceTitle: s.service.title,
            acceptedAt: s.termsAcceptedAt.toISOString(),
          })),
        }
      })
    )
    return Response.json({ aliados: items.filter((x): x is AdminAliadoItem => x !== null) })
  } catch (e) {
    return handleApiError(e)
  }
}
