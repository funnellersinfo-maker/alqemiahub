// ============================================================
// /api/admin/aliados/banners/[id] — Un banner
// PATCH  → editar título, medios, CTA, orden y visibilidad
// DELETE → eliminar el banner
// Solo admin.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError, ApiError } from "@/lib/api-helpers"
import { toBannerDTO } from "@/lib/aliados"

type Ctx = { params: Promise<{ id: string }> }

// Rutas internas del almacén de medios (la query de firma se descarta antes de validar)
const INTERNAL_MEDIA_RE = /^\/api\/media\/[A-Za-z0-9._/-]+$/

function isInternalMediaUrl(url: string): boolean {
  return INTERNAL_MEDIA_RE.test(url.split("?")[0])
}

function isCtaUrl(url: string): boolean {
  return url.startsWith("/") || /^https?:\/\//.test(url)
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const { id } = await ctx.params
    const existing = await db.partnerBanner.findUnique({ where: { id } })
    if (!existing) return errorResponse(404, "Banner no encontrado")

    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>
    const data: Record<string, unknown> = {}

    // ---- Título y subtítulo ----
    if (body.title !== undefined) {
      const title = typeof body.title === "string" ? body.title.trim() : ""
      if (!title || title.length > 120) {
        return errorResponse(400, "El título debe tener entre 1 y 120 caracteres")
      }
      data.title = title
    }
    if (body.subtitle !== undefined) {
      data.subtitle = typeof body.subtitle === "string" ? body.subtitle.trim().slice(0, 200) : ""
    }

    // ---- Imagen: archivo del almacén de medios (/api/media/…) ----
    if (body.imageUrl !== undefined) {
      if (body.imageUrl === null) {
        data.imageUrl = null
      } else if (typeof body.imageUrl === "string") {
        const raw = body.imageUrl.trim()
        if (!raw) {
          data.imageUrl = null
        } else {
          if (!isInternalMediaUrl(raw)) {
            return errorResponse(400, "Imagen inválida: súbela con el botón de cargar imagen")
          }
          data.imageUrl = raw
        }
      } else {
        return errorResponse(400, "Imagen inválida")
      }
    }

    // ---- Vídeo: almacén de medios o enlace externo https:// ----
    if (body.videoUrl !== undefined) {
      if (body.videoUrl === null) {
        data.videoUrl = null
      } else if (typeof body.videoUrl === "string") {
        const raw = body.videoUrl.trim()
        if (!raw) {
          data.videoUrl = null
        } else {
          if (!isInternalMediaUrl(raw) && !/^https:\/\//.test(raw)) {
            return errorResponse(400, "Vídeo inválido: usa un archivo del almacén o un enlace https://")
          }
          data.videoUrl = raw
        }
      } else {
        return errorResponse(400, "Vídeo inválido")
      }
    }

    // ---- Botón (CTA) ----
    if (body.ctaLabel !== undefined) {
      if (body.ctaLabel === null) {
        data.ctaLabel = null
      } else if (typeof body.ctaLabel === "string") {
        const raw = body.ctaLabel.trim()
        if (raw.length > 60) return errorResponse(400, "El texto del botón es demasiado largo (máx. 60)")
        data.ctaLabel = raw || null
      } else {
        return errorResponse(400, "Texto del botón inválido")
      }
    }
    if (body.ctaUrl !== undefined) {
      if (body.ctaUrl === null) {
        data.ctaUrl = null
      } else if (typeof body.ctaUrl === "string") {
        const raw = body.ctaUrl.trim()
        if (raw && !isCtaUrl(raw)) {
          return errorResponse(400, "El enlace del botón debe ser http(s) o una ruta interna")
        }
        data.ctaUrl = raw || null
      } else {
        return errorResponse(400, "Enlace del botón inválido")
      }
    }

    // ---- Orden y visibilidad ----
    if (typeof body.order === "number" && Number.isFinite(body.order)) {
      data.order = Math.max(0, Math.floor(body.order))
    }
    if (typeof body.active === "boolean") data.active = body.active

    if (Object.keys(data).length === 0) return errorResponse(400, "Nada que actualizar")

    const updated = await db.partnerBanner.update({ where: { id }, data })
    return Response.json({ banner: toBannerDTO(updated) })
  } catch (e) {
    return handleApiError(e)
  }
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const { id } = await ctx.params
    const existing = await db.partnerBanner.findUnique({ where: { id } })
    if (!existing) return errorResponse(404, "Banner no encontrado")
    await db.partnerBanner.delete({ where: { id } })
    return Response.json({ ok: true })
  } catch (e) {
    return handleApiError(e)
  }
}
