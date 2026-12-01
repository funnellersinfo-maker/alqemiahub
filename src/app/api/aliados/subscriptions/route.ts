// ============================================================
// /api/aliados/subscriptions — Suscripciones del aliado a servicios
// GET  → { subscriptions: AliadoSubscriptionDTO[] } (las propias)
// POST { serviceId, acceptTerms: true } → { subscription } (201)
// El servicio debe estar PUBLICADO; un aliado solo se suscribe una
// vez por servicio. Se registra la versión de términos aceptada.
// Requiere aliado ACTIVO.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { ApiError, handleApiError } from "@/lib/api-helpers"
import { requireActiveAliado } from "@/lib/aliado-auth"
import { getAliadosTerms } from "@/lib/aliados"
import { signMediaUrl } from "@/lib/media-token"
import type { AliadoSubscriptionDTO } from "@/lib/types"

const subscriptionInclude = {
  service: {
    include: {
      category: { select: { id: true, name: true } },
    },
  },
} as const

type SubscriptionRow = {
  id: string
  termsAcceptedAt: Date
  termsVersion: string
  service: {
    id: string
    title: string
    slug: string
    tagline: string
    image: string | null
    commissionPct: number
    category: { id: string; name: string } | null
  }
}

/** Convierte una suscripción (con servicio) al DTO del portal; firma la imagen. */
async function toSubscriptionDTO(row: SubscriptionRow): Promise<AliadoSubscriptionDTO> {
  return {
    id: row.id,
    acceptedAt: row.termsAcceptedAt.toISOString(),
    termsVersion: row.termsVersion,
    service: {
      id: row.service.id,
      title: row.service.title,
      slug: row.service.slug,
      tagline: row.service.tagline,
      image: await signMediaUrl(row.service.image),
      commissionPct: row.service.commissionPct,
      category: row.service.category ? { id: row.service.category.id, name: row.service.category.name } : null,
    },
  }
}

function isUniqueViolation(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002"
}

export async function GET(req: NextRequest) {
  try {
    const aliado = await requireActiveAliado(req)
    const rows = await db.aliadoSubscription.findMany({
      where: { aliadoId: aliado.id },
      include: subscriptionInclude,
      orderBy: { createdAt: "desc" },
    })
    const subscriptions = await Promise.all(rows.map((r) => toSubscriptionDTO(r as SubscriptionRow)))
    return Response.json({ subscriptions })
  } catch (e) {
    return handleApiError(e)
  }
}

export async function POST(req: NextRequest) {
  try {
    const aliado = await requireActiveAliado(req)
    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>

    if (body.acceptTerms !== true) throw new ApiError(400, "Debes aceptar los términos y condiciones")

    const serviceId = typeof body.serviceId === "string" ? body.serviceId.trim() : ""
    // Misma respuesta si no existe o no está publicado (no revela borradores)
    const service = serviceId
      ? await db.partnerService.findFirst({ where: { id: serviceId, status: "PUBLISHED" }, select: { id: true } })
      : null
    if (!service) throw new ApiError(404, "Servicio no disponible")

    const existing = await db.aliadoSubscription.findUnique({
      where: { aliadoId_serviceId: { aliadoId: aliado.id, serviceId: service.id } },
      select: { id: true },
    })
    if (existing) throw new ApiError(409, "Ya estás suscrito a este servicio")

    const terms = await getAliadosTerms()
    let created
    try {
      created = await db.aliadoSubscription.create({
        data: { aliadoId: aliado.id, serviceId: service.id, termsVersion: terms.version },
        include: subscriptionInclude,
      })
    } catch (e) {
      // Carrera: doble envío del formulario
      if (isUniqueViolation(e)) throw new ApiError(409, "Ya estás suscrito a este servicio")
      throw e
    }

    return Response.json({ subscription: await toSubscriptionDTO(created as SubscriptionRow) }, { status: 201 })
  } catch (e) {
    return handleApiError(e)
  }
}
