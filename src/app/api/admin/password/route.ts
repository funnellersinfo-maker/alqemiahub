// ============================================================
// /api/admin/password — Cambio de clave de entrada
// ------------------------------------------------------------
// Dos modos:
//  1) Cuenta propia (cualquier usuario con sesión): envía
//     { currentPassword, newPassword }. Se verifica la clave
//     actual antes de guardar la nueva — la clave de la puerta
//     principal se cambia desde el propio panel (Ajustes).
//  2) Titular (clave x-admin-key o sesión ADMIN): envía
//     { email, newPassword } para resetear la clave de
//     cualquier cuenta sin conocer la anterior.
//
// Comparación de la clave actual en tiempo constante (scrypt
// vía verifyPassword). La nueva clave se guarda con scrypt.
// ============================================================

import { NextRequest } from "next/server"
import { isAdminRequest } from "@/lib/admin"
import { getSessionUser } from "@/lib/api-helpers"
import { ApiError, handleApiError } from "@/lib/api-helpers"
import { db } from "@/lib/db"
import { hashPassword, verifyPassword } from "@/lib/password"

const MIN_LEN = 6

export async function POST(req: NextRequest) {
  try {
    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : ""
    if (newPassword.length < MIN_LEN) {
      throw new ApiError(400, `La nueva clave debe tener al menos ${MIN_LEN} caracteres`)
    }

    // ---- Modo 2: titular resetea la clave de una cuenta por email ----
    const email = typeof body.email === "string" ? body.email.toLowerCase().trim() : ""
    if (email) {
      if (!(await isAdminRequest(req))) {
        throw new ApiError(401, "Acceso restringido al titular")
      }
      const target = await db.user.findUnique({ where: { email } })
      if (!target) throw new ApiError(404, "No existe ninguna cuenta con ese email")
      await db.user.update({
        where: { id: target.id },
        data: { passwordHash: hashPassword(newPassword) },
      })
      return Response.json({ ok: true, mode: "reset" })
    }

    // ---- Modo 1: la cuenta propia, verificando la clave actual ----
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : ""
    if (!currentPassword) {
      throw new ApiError(400, "Ingresa tu clave actual para confirmar el cambio")
    }

    const user = await getSessionUser()
    if (!user) throw new ApiError(401, "Inicia sesión para cambiar tu clave")
    if (!user.passwordHash) throw new ApiError(400, "Tu cuenta no tiene clave de entrada")

    if (!verifyPassword(currentPassword, user.passwordHash)) {
      throw new ApiError(401, "Tu clave actual no es correcta")
    }
    if (currentPassword === newPassword) {
      throw new ApiError(400, "La nueva clave debe ser distinta de la actual")
    }

    await db.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(newPassword) },
    })
    return Response.json({ ok: true, mode: "self" })
  } catch (e) {
    return handleApiError(e)
  }
}
