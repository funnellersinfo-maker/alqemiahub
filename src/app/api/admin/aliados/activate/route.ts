// ============================================================
// /api/admin/aliados/activate — Activa un aliado por su código
// de activación (el aliado se registra y entrega su código
// ALI-XXXXXX al titular, quien lo valida aquí).
// Solo admin.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError, ApiError } from "@/lib/api-helpers"
import { toAliadoDTO } from "@/lib/aliados"

export async function POST(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>

    // Código normalizado: sin espacios y en mayúsculas
    const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : ""
    if (!code) return errorResponse(400, "Código de activación requerido")

    const aliado = await db.aliado.findUnique({ where: { accessCode: code } })
    if (!aliado) return errorResponse(404, "Código no encontrado")
    if (aliado.status === "ACTIVE") return errorResponse(400, "Este aliado ya está activo")

    const updated = await db.aliado.update({
      where: { id: aliado.id },
      data: { status: "ACTIVE", activatedAt: new Date(), blockedAt: null },
    })
    return Response.json({ aliado: await toAliadoDTO(updated, { includeNote: true }) })
  } catch (e) {
    return handleApiError(e)
  }
}
