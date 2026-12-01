// ============================================================
// /api/aliados/auth/login — Inicio de sesión del portal de aliados
// POST { phone, password } → { aliado: AliadoDTO } + cookie de sesión
// Las cuentas BLOQUEADAS también inician sesión: el portal muestra
// el estado y bloquea la navegación (las demás rutas responden 403).
// accessCode solo se devuelve mientras la cuenta está PENDING.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { ApiError, handleApiError } from "@/lib/api-helpers"
import {
  aliadoSessionCookie,
  createAliadoSessionToken,
  normalizePhone,
} from "@/lib/aliado-auth"
import { toAliadoDTO } from "@/lib/aliados"
import { verifyPassword } from "@/lib/password"

export async function POST(req: NextRequest) {
  try {
    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>

    const phone = normalizePhone(typeof body.phone === "string" ? body.phone : "")
    const password = typeof body.password === "string" ? body.password : ""
    if (!phone || !password) throw new ApiError(401, "Número o clave incorrectos")

    const found = await db.aliado.findUnique({ where: { phone } })
    // Misma respuesta para número inexistente y clave errónea (no filtra usuarios)
    if (!found || !verifyPassword(password, found.passwordHash)) {
      throw new ApiError(401, "Número o clave incorrectos")
    }

    const aliado = await db.aliado.update({
      where: { id: found.id },
      data: { lastActiveAt: new Date() },
    })

    const token = await createAliadoSessionToken(aliado.id)
    const dto = await toAliadoDTO(aliado, { includeCode: aliado.status === "PENDING" })
    return new Response(JSON.stringify({ aliado: dto }), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "set-cookie": aliadoSessionCookie(token),
      },
    })
  } catch (e) {
    return handleApiError(e)
  }
}
