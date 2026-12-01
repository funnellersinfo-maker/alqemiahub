// ============================================================
// PARTNERS — helpers compartidos por las rutas API del catálogo
// ALQEMIA PARTNERS: mapeo a DTO, validación y slugs únicos.
// ============================================================

import { db } from "@/lib/db"
import { signMediaUrl } from "@/lib/media-token"
import {
  PARTNER_RESOURCE_TYPES,
  type PartnerCategoryDTO,
  type PartnerFaq,
  type PartnerObjection,
  type PartnerResourceDTO,
  type PartnerServiceDTO,
  type PartnerServiceStatus,
} from "@/lib/types"

// ------------------------------------------------------------
// JSON seguro (las listas se guardan como texto en SQLite)
// ------------------------------------------------------------

export function parseStringList(raw: string): string[] {
  try {
    const v = JSON.parse(raw) as unknown
    if (!Array.isArray(v)) return []
    return v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((s) => s.trim())
  } catch {
    return []
  }
}

export function parseFaqList(raw: string): PartnerFaq[] {
  try {
    const v = JSON.parse(raw) as unknown
    if (!Array.isArray(v)) return []
    return v
      .map((x) => ({
        q: typeof (x as PartnerFaq)?.q === "string" ? (x as PartnerFaq).q.trim() : "",
        a: typeof (x as PartnerFaq)?.a === "string" ? (x as PartnerFaq).a.trim() : "",
      }))
      .filter((x) => x.q.length > 0)
  } catch {
    return []
  }
}

export function parseObjectionList(raw: string): PartnerObjection[] {
  try {
    const v = JSON.parse(raw) as unknown
    if (!Array.isArray(v)) return []
    return v
      .map((x) => ({
        objection: typeof (x as PartnerObjection)?.objection === "string" ? (x as PartnerObjection).objection.trim() : "",
        response: typeof (x as PartnerObjection)?.response === "string" ? (x as PartnerObjection).response.trim() : "",
      }))
      .filter((x) => x.objection.length > 0)
  } catch {
    return []
  }
}

/** Normaliza una lista de strings entrante (recorta, quita vacíos, limita). */
export function cleanStringList(input: unknown, max = 30, maxLen = 500): string[] {
  if (!Array.isArray(input)) return []
  return input
    .filter((x): x is string => typeof x === "string")
    .map((s) => s.trim().slice(0, maxLen))
    .filter((s) => s.length > 0)
    .slice(0, max)
}

export function cleanFaqList(input: unknown): { q: string; a: string }[] {
  if (!Array.isArray(input)) return []
  return input
    .map((x) => ({
      q: typeof (x as PartnerFaq)?.q === "string" ? (x as PartnerFaq).q.trim().slice(0, 500) : "",
      a: typeof (x as PartnerFaq)?.a === "string" ? (x as PartnerFaq).a.trim().slice(0, 1000) : "",
    }))
    .filter((x) => x.q.length > 0)
    .slice(0, 30)
}

export function cleanObjectionList(input: unknown): { objection: string; response: string }[] {
  if (!Array.isArray(input)) return []
  return input
    .map((x) => ({
      objection:
        typeof (x as PartnerObjection)?.objection === "string"
          ? (x as PartnerObjection).objection.trim().slice(0, 500)
          : "",
      response:
        typeof (x as PartnerObjection)?.response === "string"
          ? (x as PartnerObjection).response.trim().slice(0, 1000)
          : "",
    }))
    .filter((x) => x.objection.length > 0)
    .slice(0, 30)
}

// ------------------------------------------------------------
// Slugs
// ------------------------------------------------------------

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
}

/** Genera un slug único para un servicio (añade -2, -3… si hace falta). */
export async function uniqueServiceSlug(title: string, excludeId?: string): Promise<string> {
  const base = slugify(title) || "servicio"
  let slug = base
  let n = 2
  while (true) {
    const found = await db.partnerService.findUnique({ where: { slug } })
    if (!found || found.id === excludeId) return slug
    slug = `${base}-${n++}`
  }
}

export async function uniqueCategorySlug(name: string, excludeId?: string): Promise<string> {
  const base = slugify(name) || "categoria"
  let slug = base
  let n = 2
  while (true) {
    const found = await db.partnerCategory.findUnique({ where: { slug } })
    if (!found || found.id === excludeId) return slug
    slug = `${base}-${n++}`
  }
}

// ------------------------------------------------------------
// DTOs
// ------------------------------------------------------------

export const VALID_SERVICE_STATUSES = ["DRAFT", "PUBLISHED", "DISABLED"]

export function toResourceDTO(r: {
  id: string
  name: string
  description: string
  type: string
  url: string
  order: number
}): PartnerResourceDTO {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    type: PARTNER_RESOURCE_TYPES.includes(r.type as never) ? r.type : "LINK",
    url: r.url,
    order: r.order,
  }
}

export async function toServiceDTO(s: {
  id: string
  title: string
  slug: string
  tagline: string
  description: string
  image: string | null
  priceFrom: number
  currency: string
  commissionPct: number
  idealClient: string
  benefits: string
  features: string
  salesArguments: string
  salesMessages: string
  faqs: string
  objections: string
  status: string
  order: number
  views: number
  createdAt: Date
  updatedAt: Date
  categoryId: string | null
  category: { id: string; name: string; slug: string; order: number } | null
  resources: PartnerResourceDTO[]
}): Promise<PartnerServiceDTO> {
  return {
    id: s.id,
    title: s.title,
    slug: s.slug,
    tagline: s.tagline,
    description: s.description,
    image: await signMediaUrl(s.image),
    priceFrom: s.priceFrom,
    currency: s.currency,
    commissionPct: s.commissionPct,
    idealClient: s.idealClient,
    benefits: parseStringList(s.benefits),
    features: parseStringList(s.features),
    salesArguments: parseStringList(s.salesArguments),
    salesMessages: parseStringList(s.salesMessages),
    faqs: parseFaqList(s.faqs),
    objections: parseObjectionList(s.objections),
    status: s.status as PartnerServiceStatus,
    order: s.order,
    views: s.views,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
    categoryId: s.categoryId,
    category: s.category ? { ...s.category } : null,
    resources: [...s.resources].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)),
  }
}

export const serviceInclude = {
  category: { select: { id: true, name: true, slug: true, order: true } },
  resources: true,
} as const

/** Carga un servicio completo y lo convierte a DTO. */
export async function loadServiceDTO(id: string): Promise<PartnerServiceDTO | null> {
  const s = await db.partnerService.findUnique({ where: { id }, include: serviceInclude })
  if (!s) return null
  return toServiceDTO({ ...s, resources: s.resources.map(toResourceDTO) })
}

export function toCategoryDTO(c: { id: string; name: string; slug: string; order: number }): PartnerCategoryDTO {
  return { id: c.id, name: c.name, slug: c.slug, order: c.order }
}
