// ============================================================
// /api/admin/partners/services/[id] — Un servicio Partners
// GET    → el servicio completo (cualquier estado)
// PATCH  → editar cualquier campo (título, imagen, precio,
//          comisión, listas, estado…)
// DELETE → eliminar el servicio y sus recursos
// Solo admin.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError, ApiError } from "@/lib/api-helpers"
import {
  VALID_SERVICE_STATUSES,
  cleanFaqList,
  cleanObjectionList,
  cleanStringList,
  loadServiceDTO,
  uniqueServiceSlug,
} from "@/lib/partners"

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: NextRequest, ctx: Ctx) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const { id } = await ctx.params
    const service = await loadServiceDTO(id)
    if (!service) return errorResponse(404, "Servicio no encontrado")
    return Response.json({ service })
  } catch (e) {
    return handleApiError(e)
  }
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const { id } = await ctx.params
    const existing = await db.partnerService.findUnique({ where: { id } })
    if (!existing) return errorResponse(404, "Servicio no encontrado")

    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>
    const data: Record<string, unknown> = {}

    // ---- Identidad ----
    if (typeof body.title === "string") {
      const title = body.title.trim()
      if (title.length < 3 || title.length > 120) {
        return errorResponse(400, "El nombre debe tener entre 3 y 120 caracteres")
      }
      data.title = title
      if (existing.title !== title) {
        data.slug = await uniqueServiceSlug(title, id)
      }
    }
    if (typeof body.tagline === "string") data.tagline = body.tagline.trim().slice(0, 200)
    if (typeof body.description === "string") data.description = body.description.trim().slice(0, 8000)
    if (body.categoryId === null || typeof body.categoryId === "string") {
      if (typeof body.categoryId === "string" && body.categoryId) {
        const cat = await db.partnerCategory.findUnique({ where: { id: body.categoryId } })
        if (!cat) return errorResponse(400, "La categoría no existe")
        data.categoryId = cat.id
      } else {
        data.categoryId = null
      }
    }

    // ---- Imagen (almacén de medios existente; URL interna /api/media/…) ----
    if (body.image === null || typeof body.image === "string") {
      if (typeof body.image === "string" && body.image.trim()) {
        const img = body.image.trim().split("?")[0]
        if (!/^\/api\/media\/[A-Za-z0-9._/-]+$/.test(img)) {
          return errorResponse(400, "Imagen inválida: súbela con el botón de cargar imagen")
        }
        data.image = img
      } else {
        data.image = null
      }
    }

    // ---- Comercial ----
    if (typeof body.priceFrom === "number" && Number.isFinite(body.priceFrom)) {
      data.priceFrom = Math.max(0, Math.min(999999, Math.round(body.priceFrom * 100) / 100))
    }
    if (typeof body.currency === "string" && /^[A-Z]{3}$/.test(body.currency.trim().toUpperCase())) {
      data.currency = body.currency.trim().toUpperCase()
    }
    if (typeof body.commissionPct === "number" && Number.isFinite(body.commissionPct)) {
      data.commissionPct = Math.max(0, Math.min(100, Math.round(body.commissionPct)))
    }
    if (typeof body.idealClient === "string") data.idealClient = body.idealClient.trim().slice(0, 4000)

    // ---- Listas (JSON en texto) ----
    if (Array.isArray(body.benefits)) data.benefits = JSON.stringify(cleanStringList(body.benefits))
    if (Array.isArray(body.features)) data.features = JSON.stringify(cleanStringList(body.features))
    if (Array.isArray(body.salesArguments)) {
      data.salesArguments = JSON.stringify(cleanStringList(body.salesArguments))
    }
    if (Array.isArray(body.salesMessages)) {
      data.salesMessages = JSON.stringify(cleanStringList(body.salesMessages))
    }
    if (Array.isArray(body.faqs)) data.faqs = JSON.stringify(cleanFaqList(body.faqs))
    if (Array.isArray(body.objections)) data.objections = JSON.stringify(cleanObjectionList(body.objections))

    // ---- Publicación ----
    if (typeof body.status === "string") {
      if (!VALID_SERVICE_STATUSES.includes(body.status)) return errorResponse(400, "Estado inválido")
      data.status = body.status
    }
    if (typeof body.order === "number" && Number.isFinite(body.order)) {
      data.order = Math.max(0, Math.floor(body.order))
    }

    if (Object.keys(data).length === 0) return errorResponse(400, "Nada que actualizar")

    await db.partnerService.update({ where: { id }, data })
    const service = await loadServiceDTO(id)
    return Response.json({ service })
  } catch (e) {
    return handleApiError(e)
  }
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const { id } = await ctx.params
    await db.partnerService.delete({ where: { id } })
    return Response.json({ ok: true })
  } catch (e) {
    return handleApiError(e)
  }
}
