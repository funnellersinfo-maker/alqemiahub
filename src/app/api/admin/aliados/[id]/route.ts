// ============================================================
// /api/admin/aliados/[id] — Un aliado
// PATCH  → editar estado (activar / bloquear / pendiente),
//          nombre, correo y nota interna
// DELETE → eliminar al aliado (borra en cascada sus
//          suscripciones y contratos)
// Solo admin.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError, ApiError } from "@/lib/api-helpers"
import { toAliadoDTO } from "@/lib/aliados"

type Ctx = { params: Promise<{ id: string }> }

const ALIADO_STATUSES = ["PENDING", "ACTIVE", "BLOCKED"]

export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const { id } = await ctx.params
    const existing = await db.aliado.findUnique({ where: { id } })
    if (!existing) return errorResponse(404, "Aliado no encontrado")

    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>
    const data: Record<string, unknown> = {}

    // ---- Estado (activar / bloquear / volver a pendiente) ----
    if (body.status !== undefined) {
      const status = typeof body.status === "string" ? body.status.trim().toUpperCase() : ""
      if (!ALIADO_STATUSES.includes(status)) return errorResponse(400, "Estado inválido")
      data.status = status
      if (status === "BLOCKED") {
        data.blockedAt = new Date()
      } else if (status === "ACTIVE") {
        data.blockedAt = null
        if (!existing.activatedAt) data.activatedAt = new Date()
      }
    }

    // ---- Nombre ----
    if (body.name !== undefined) {
      const name = typeof body.name === "string" ? body.name.trim() : ""
      if (name.length < 2 || name.length > 80) {
        return errorResponse(400, "El nombre debe tener entre 2 y 80 caracteres")
      }
      data.name = name
    }

    // ---- Correo (null o texto vacío → se limpia) ----
    if (body.email !== undefined) {
      if (body.email === null) {
        data.email = null
      } else if (typeof body.email === "string") {
        const email = body.email.trim()
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return errorResponse(400, "Correo inválido")
        }
        data.email = email || null
      } else {
        return errorResponse(400, "Correo inválido")
      }
    }

    // ---- Nota interna del titular (null o texto vacío → se limpia) ----
    if (body.note !== undefined) {
      if (body.note === null) {
        data.note = null
      } else if (typeof body.note === "string") {
        const note = body.note.trim()
        if (note.length > 500) return errorResponse(400, "La nota es demasiado larga (máx. 500 caracteres)")
        data.note = note || null
      } else {
        return errorResponse(400, "Nota inválida")
      }
    }

    if (Object.keys(data).length === 0) return errorResponse(400, "Nada que actualizar")

    const updated = await db.aliado.update({ where: { id }, data })
    return Response.json({ aliado: await toAliadoDTO(updated, { includeNote: true }) })
  } catch (e) {
    return handleApiError(e)
  }
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const { id } = await ctx.params
    const existing = await db.aliado.findUnique({ where: { id } })
    if (!existing) return errorResponse(404, "Aliado no encontrado")
    await db.aliado.delete({ where: { id } })
    return Response.json({ ok: true })
  } catch (e) {
    return handleApiError(e)
  }
}
