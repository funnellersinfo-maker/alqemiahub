// ============================================================
// ALIADOS — helpers compartidos: DTOs de aliado, contrato y
// banner; nivel de comisión (30% → 40% tras 50 ventas); términos.
// ============================================================

import { db } from "@/lib/db"
import { signMediaUrl } from "@/lib/media-token"
import { ALIADO_TERMS_DEFAULT, type AliadoDTO, type ContractDTO, type PartnerBannerDTO } from "@/lib/types"
import { commissionPctFor, COMMISSION_TOP_THRESHOLD } from "@/lib/aliado-auth"

export const ALIADO_TERMS_VERSION = "v1"
export const ALIADO_TERMS_SETTING_KEY = "aliados_terms"

/** Texto vigente de términos (Setting editable por el titular; default si no hay). */
export async function getAliadosTerms(): Promise<{ version: string; text: string }> {
  const setting = await db.setting.findUnique({ where: { key: ALIADO_TERMS_SETTING_KEY } })
  return { version: ALIADO_TERMS_VERSION, text: setting?.value?.trim() || ALIADO_TERMS_DEFAULT }
}

export async function countSignedContracts(aliadoId: string): Promise<number> {
  return db.contract.count({ where: { aliadoId, status: "SIGNED" } })
}

export async function toAliadoDTO(a: {
  id: string
  name: string
  phone: string
  email: string | null
  status: string
  accessCode: string
  note: string | null
  createdAt: Date
  activatedAt: Date | null
}, opts: { includeCode?: boolean; includeNote?: boolean } = {}): Promise<AliadoDTO> {
  const [subscriptionsCount, signedContractsCount] = await Promise.all([
    db.aliadoSubscription.count({ where: { aliadoId: a.id } }),
    countSignedContracts(a.id),
  ])
  const totalCommissionEarned = await db.contract.aggregate({
    where: { aliadoId: a.id, status: "SIGNED" },
    _sum: { amount: true },
  })
  const signed = await db.contract.findMany({
    where: { aliadoId: a.id, status: "SIGNED" },
    select: { amount: true, commissionPct: true },
  })
  const commissionSum = signed.reduce((sum, c) => sum + (c.amount * c.commissionPct) / 100, 0)
  void totalCommissionEarned
  return {
    id: a.id,
    name: a.name,
    phone: a.phone,
    email: a.email,
    status: a.status,
    ...(opts.includeCode ? { accessCode: a.accessCode } : {}),
    ...(opts.includeNote ? { note: a.note } : {}),
    createdAt: a.createdAt.toISOString(),
    activatedAt: a.activatedAt ? a.activatedAt.toISOString() : null,
    subscriptionsCount,
    signedContractsCount,
    totalCommissionEarned: Math.round(commissionSum * 100) / 100,
    commissionPct: commissionPctFor(signedContractsCount),
    nextTierAt: COMMISSION_TOP_THRESHOLD,
  }
}

export async function loadAliadoDTO(id: string, opts: { includeCode?: boolean; includeNote?: boolean } = {}): Promise<AliadoDTO | null> {
  const a = await db.aliado.findUnique({ where: { id } })
  if (!a) return null
  return toAliadoDTO(a, opts)
}

export function toBannerDTO(b: {
  id: string
  title: string
  subtitle: string
  imageUrl: string | null
  videoUrl: string | null
  ctaLabel: string | null
  ctaUrl: string | null
  order: number
  active: boolean
}): PartnerBannerDTO {
  return {
    id: b.id,
    title: b.title,
    subtitle: b.subtitle,
    imageUrl: b.imageUrl,
    videoUrl: b.videoUrl,
    ctaLabel: b.ctaLabel,
    ctaUrl: b.ctaUrl,
    order: b.order,
    active: b.active,
  }
}

/** Firma las URLs de medios de un banner (imagen/vídeo del almacén). */
export async function signBanner(b: PartnerBannerDTO): Promise<PartnerBannerDTO> {
  return {
    ...b,
    imageUrl: await signMediaUrl(b.imageUrl),
    videoUrl: await signMediaUrl(b.videoUrl),
  }
}

export function toContractDTO(c: {
  id: string
  aliadoId: string
  serviceId: string | null
  title: string
  amount: number
  currency: string
  commissionPct: number
  scope: string
  paymentTerms: string
  startDate: Date | null
  duration: string
  extras: string
  status: string
  aliadoSignedAt: Date | null
  aliadoSignature: string | null
  adminSignedAt: Date | null
  adminSignature: string | null
  createdAt: Date
  updatedAt: Date
  aliado?: { id: string; name: string; phone: string } | null
  service?: { id: string; title: string } | null
}): ContractDTO {
  return {
    id: c.id,
    aliadoId: c.aliadoId,
    aliado: c.aliado ?? null,
    serviceId: c.serviceId,
    service: c.service ?? null,
    title: c.title,
    amount: c.amount,
    currency: c.currency,
    commissionPct: c.commissionPct,
    commissionAmount: Math.round(c.amount * c.commissionPct) / 100,
    scope: c.scope,
    paymentTerms: c.paymentTerms,
    startDate: c.startDate ? c.startDate.toISOString() : null,
    duration: c.duration,
    extras: c.extras,
    status: c.status,
    aliadoSignedAt: c.aliadoSignedAt ? c.aliadoSignedAt.toISOString() : null,
    aliadoSignature: c.aliadoSignature,
    adminSignedAt: c.adminSignedAt ? c.adminSignedAt.toISOString() : null,
    adminSignature: c.adminSignature,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  }
}

export const contractInclude = {
  aliado: { select: { id: true, name: true, phone: true } },
  service: { select: { id: true, title: true } },
} as const

/** Valida un dataURL de firma dibujada (PNG/JPEG, máx ~1 MB). */
export function isValidSignatureDataUrl(s: string): boolean {
  return /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length < 1_500_000
}
