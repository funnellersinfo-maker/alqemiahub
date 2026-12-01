// ============================================================
// /api/admin/aliados/banners — Banners del portal de aliados
// GET  → todos los banners (URLs de medios firmadas)
// POST → crea un banner (imagen/vídeo del almacén de medios + CTA)
// Solo admin.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError, ApiError } from "@/lib/api-helpers"
import { signBanner, toBannerDTO } from "@/lib/aliados"
import type { PartnerBannerDTO } from "@/lib/types"

// Rutas internas del almacén de medios (la query de firma se descarta antes de validar)
const INTERNAL_MEDIA_RE = /^\/api\/media\/[A-Za-z0-9._/-]+$/

function isInternalMediaUrl(url: string): boolean {
  return INTERNAL_MEDIA_RE.test(url.split("?")[0])
}

function isCtaUrl(url: string): boolean {
  return url.startsWith("/") || /^https?:\/\//.test(url)
}

export async function GET(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const rows = await db.partnerBanner.findMany({ orderBy: { order: "asc" } })
    const banners: PartnerBannerDTO[] = await Promise.all(rows.map((b) => signBanner(toBannerDTO(b))))
    return Response.json({ banners })
  } catch (e) {
    return handleApiError(e)
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>

    // ---- Título y subtítulo ----
    const title = typeof body.title === "string" ? body.title.trim() : ""
    if (!title || title.length > 120) {
      return errorResponse(400, "El título debe tener entre 1 y 120 caracteres")
    }
    const subtitle = typeof body.subtitle === "string" ? body.subtitle.trim().slice(0, 200) : ""

    // ---- Imagen: archivo del almacén de medios (/api/media/…) ----
    let imageUrl: string | null = null
    if (body.imageUrl !== undefined && body.imageUrl !== null) {
      const raw = typeof body.imageUrl === "string" ? body.imageUrl.trim() : ""
      if (raw) {
        if (!isInternalMediaUrl(raw)) {
          return errorResponse(400, "Imagen inválida: súbela con el botón de cargar imagen")
        }
        imageUrl = raw
      }
    }

    // ---- Vídeo: almacén de medios o enlace externo https:// ----
    let videoUrl: string | null = null
    if (body.videoUrl !== undefined && body.videoUrl !== null) {
      const raw = typeof body.videoUrl === "string" ? body.videoUrl.trim() : ""
      if (raw) {
        if (!isInternalMediaUrl(raw) && !/^https:\/\//.test(raw)) {
          return errorResponse(400, "Vídeo inválido: usa un archivo del almacén o un enlace https://")
        }
        videoUrl = raw
      }
    }

    // ---- Botón (CTA) ----
    let ctaLabel: string | null = null
    if (body.ctaLabel !== undefined && body.ctaLabel !== null) {
      const raw = typeof body.ctaLabel === "string" ? body.ctaLabel.trim() : ""
      if (raw.length > 60) return errorResponse(400, "El texto del botón es demasiado largo (máx. 60)")
      ctaLabel = raw || null
    }
    let ctaUrl: string | null = null
    if (body.ctaUrl !== undefined && body.ctaUrl !== null) {
      const raw = typeof body.ctaUrl === "string" ? body.ctaUrl.trim() : ""
      if (raw && !isCtaUrl(raw)) {
        return errorResponse(400, "El enlace del botón debe ser http(s) o una ruta interna")
      }
      ctaUrl = raw || null
    }

    const active = typeof body.active === "boolean" ? body.active : true

    // Orden siguiente al último banner existente
    const maxOrder = await db.partnerBanner.aggregate({ _max: { order: true } })
    const created = await db.partnerBanner.create({
      data: {
        title,
        subtitle,
        imageUrl,
        videoUrl,
        ctaLabel,
        ctaUrl,
        active,
        order: (maxOrder._max.order ?? 0) + 1,
      },
    })
    return Response.json({ banner: toBannerDTO(created) })
  } catch (e) {
    return handleApiError(e)
  }
}
