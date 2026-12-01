// ============================================================
// /api/aliados/banners — Banners publicitarios del portal de aliados
// GET → { banners: PartnerBannerDTO[] }
// Solo banners activos, por orden; los medios del almacén se
// devuelven con URL firmada. Requiere aliado ACTIVO.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { handleApiError } from "@/lib/api-helpers"
import { requireActiveAliado } from "@/lib/aliado-auth"
import { signBanner, toBannerDTO } from "@/lib/aliados"
import type { PartnerBannerDTO } from "@/lib/types"

export async function GET(req: NextRequest) {
  try {
    await requireActiveAliado(req)

    const rows = await db.partnerBanner.findMany({
      where: { active: true },
      orderBy: [{ order: "asc" }, { createdAt: "desc" }],
    })
    const banners: PartnerBannerDTO[] = await Promise.all(rows.map((b) => signBanner(toBannerDTO(b))))
    return Response.json({ banners })
  } catch (e) {
    return handleApiError(e)
  }
}
