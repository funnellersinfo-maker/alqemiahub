// ============================================================
// /api/aliados/auth/password — Cambio de clave del aliado
// POST { current, next } → { ok: true }
// Requiere sesión (no bloqueada). La clave nueva: 6-30 caracteres.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { ApiError, handleApiError } from "@/lib/api-helpers"
import { requireAliadoSession } from "@/lib/aliado-auth"
import { hashPassword, verifyPassword } from "@/lib/password"

export async function POST(req: NextRequest) {
  try {
    const aliado = await requireAliadoSession(req)
    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>

    const current = typeof body.current === "string" ? body.current : ""
    const next = typeof body.next === "string" ? body.next : ""

    if (!current || !verifyPassword(current, aliado.passwordHash)) {
      throw new ApiError(400, "Clave actual incorrecta")
    }
    if (next.length < 6 || next.length > 30) {
      throw new ApiError(400, "La nueva clave debe tener entre 6 y 30 caracteres")
    }

    await db.aliado.update({ where: { id: aliado.id }, data: { passwordHash: hashPassword(next) } })
    return Response.json({ ok: true })
  } catch (e) {
    return handleApiError(e)
  }
}
