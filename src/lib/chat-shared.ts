// ============================================================
// CHAT SHARED — constantes y utilidades de mensajería (servidor)
// ============================================================

import { createHmac } from "node:crypto"

export const CHAT_SECRET = process.env.CHAT_SECRET ?? "alqemia-dm-2026-secret"
export const CHAT_INTERNAL_KEY = process.env.CHAT_INTERNAL_KEY ?? "alqemia-dm-internal-2026"
export const CHAT_SERVICE_URL = process.env.CHAT_SERVICE_URL ?? "http://127.0.0.1:3003"

/** Duración del token de socket de un miembro (24 h). */
export const CHAT_TOKEN_TTL_S = 24 * 60 * 60

/** Firma `${userId}|${exp}` → hex (SHA-256). */
export function chatHmac(message: string): string {
  return createHmac("sha256", CHAT_SECRET).update(message).digest("hex")
}

/** Token completo de miembro: `${userId}|${exp}|${hmac}`. */
export function mintChatToken(userId: string, exp: number): string {
  return `${userId}|${exp}|${chatHmac(`${userId}|${exp}`)}`
}
