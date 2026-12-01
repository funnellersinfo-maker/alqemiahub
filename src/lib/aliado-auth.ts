// ============================================================
// ALIADO AUTH — Sesión independiente para el portal externo de
// aliados (NO usa NextAuth: no tienen acceso a la plataforma).
// Cookie firmada HMAC: {aliadoId}.{expiry}.{firma}
// Su número de celular es la clave por defecto del panel.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { ApiError } from "@/lib/api-helpers"
import { ADMIN_KEY } from "@/lib/admin"

export const ALIADO_COOKIE = "alqemia-aliado"
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60 // 30 días

function secret(): string {
  return process.env.ALIADO_SESSION_SECRET ?? ADMIN_KEY
}

async function hmacHex(message: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  )
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message))
  let hex = ""
  for (const b of new Uint8Array(sig)) hex += b.toString(16).padStart(2, "0")
  return hex
}

/** Normaliza un número de celular: solo dígitos (10-15). */
export function normalizePhone(raw: string): string {
  return raw.replace(/\D+/g, "")
}

export function validPhone(phone: string): boolean {
  return phone.length >= 10 && phone.length <= 15
}

/** Código de activación legible: ALI-XXXXXX (sin caracteres ambiguos). */
export function generateAccessCode(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789" // sin I, L, O, 0, 1
  let out = "ALI-"
  for (let i = 0; i < 6; i++) {
    out += alphabet[crypto.getRandomValues(new Uint32Array(1))[0] % alphabet.length]
  }
  return out
}

/** Crea el valor de la cookie de sesión de un aliado. */
export async function createAliadoSessionToken(aliadoId: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS
  return `${aliadoId}.${exp}.${await hmacHex(`${aliadoId}|${exp}`)}`
}

/** Cabecera Set-Cookie para la sesión del aliado. */
export function aliadoSessionCookie(token: string): string {
  return `${ALIADO_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; SameSite=Lax${
    process.env.NODE_ENV === "production" ? "; Secure" : ""
  }`
}

export function clearAliadoCookie(): string {
  return `${ALIADO_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`
}

/** Aliado de la sesión (o null si no hay cookie válida). */
export async function getAliadoSession(req: NextRequest): Promise<{ id: string } | null> {
  const raw = req.cookies.get(ALIADO_COOKIE)?.value
  if (!raw) return null
  const parts = decodeURIComponent(raw).split(".")
  if (parts.length !== 3) return null
  const [id, expStr, sig] = parts
  const exp = Number(expStr)
  if (!id || !Number.isFinite(exp) || exp < Date.now() / 1000) return null
  if ((await hmacHex(`${id}|${exp}`)) !== sig) return null
  return { id }
}

/** Exige sesión de aliado; lanza 401. */
export async function requireAliadoSession(req: NextRequest) {
  const session = await getAliadoSession(req)
  if (!session) throw new ApiError(401, "Sesión de aliado requerida")
  const aliado = await db.aliado.findUnique({ where: { id: session.id } })
  if (!aliado) throw new ApiError(401, "Sesión inválida")
  if (aliado.status === "BLOCKED") {
    throw new ApiError(403, "Tu cuenta está bloqueada. Contacta al equipo ALQEMIA.")
  }
  return aliado
}

/** Exige aliado ACTIVO (las cuentas pendientes no pueden operar). */
export async function requireActiveAliado(req: NextRequest) {
  const aliado = await requireAliadoSession(req)
  if (aliado.status !== "ACTIVE") {
    throw new ApiError(403, "Tu cuenta aún no está activada. Entrega tu código al equipo ALQEMIA.")
  }
  return aliado
}

// ------------------------------------------------------------
// Nivel de comisión — 30% normal · 40% tras 50 ventas firmadas
// ------------------------------------------------------------

export const COMMISSION_BASE_PCT = 30
export const COMMISSION_TOP_PCT = 40
export const COMMISSION_TOP_THRESHOLD = 50

export function commissionPctFor(signedContracts: number): number {
  return signedContracts >= COMMISSION_TOP_THRESHOLD ? COMMISSION_TOP_PCT : COMMISSION_BASE_PCT
}
