// ============================================================
// /api/aliados/auth/me — Aliado de la sesión actual
// GET → { aliado: AliadoDTO }
// Funciona para PENDING y BLOCKED (el portal decide la pantalla
// según el estado). accessCode solo se expone mientras está PENDING.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { ApiError, handleApiError } from "@/lib/api-helpers"
import { getAliadoSession } from "@/lib/aliado-auth"
import { toAliadoDTO } from "@/lib/aliados"

export async function GET(req: NextRequest) {
  try {
    const session = await getAliadoSession(req)
    if (!session) throw new ApiError(401, "Sesión de aliado requerida")

    const aliado = await db.aliado.findUnique({ where: { id: session.id } })
    if (!aliado) throw new ApiError(401, "Sesión inválida")

    // Registra la actividad sin alterar la respuesta
    await db.aliado.update({ where: { id: aliado.id }, data: { lastActiveAt: new Date() } })

    return Response.json({ aliado: await toAliadoDTO(aliado, { includeCode: aliado.status === "PENDING" }) })
  } catch (e) {
    return handleApiError(e)
  }
}
