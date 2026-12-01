// ============================================================
// /api/admin/aliados/contracts/[id] — Un contrato
// PATCH  → editar contenido y mover el estado (enviar al aliado,
//          volver a borrador, anular). El estado FIRMADO solo se
//          alcanza con la firma de ambas partes.
// DELETE → eliminar el contrato
// Solo admin.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError, ApiError } from "@/lib/api-helpers"
import { contractInclude, toContractDTO } from "@/lib/aliados"

type Ctx = { params: Promise<{ id: string }> }

// Campos de contenido (su edición se bloquea si el aliado ya firmó)
const CONTENT_FIELDS = [
  "aliadoId",
  "serviceId",
  "title",
  "amount",
  "currency",
  "commissionPct",
  "scope",
  "paymentTerms",
  "startDate",
  "duration",
  "extras",
] as const

export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const { id } = await ctx.params
    const existing = await db.contract.findUnique({ where: { id } })
    if (!existing) return errorResponse(404, "Contrato no encontrado")

    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>
    const hasContentEdits = CONTENT_FIELDS.some((k) => body[k] !== undefined)

    // Un contrato que ya lleva la firma del aliado no se puede editar
    if (hasContentEdits && existing.aliadoSignature) {
      return errorResponse(400, "El contrato ya tiene la firma del aliado; no se puede editar")
    }

    const data: Record<string, unknown> = {}

    // ---- Estado: Borrador → Pendiente (enviar al aliado) / Anulado,
    //      Pendiente → Borrador / Anulado. Firmado solo vía firmas. ----
    if (body.status !== undefined) {
      const status = typeof body.status === "string" ? body.status.trim().toUpperCase() : ""
      if (status === "SIGNED") {
        return errorResponse(400, "El estado Firmado se alcanza al firmar ambas partes")
      }
      if (status !== "DRAFT" && status !== "PENDING" && status !== "CANCELLED") {
        return errorResponse(400, "Estado inválido")
      }
      if (status !== existing.status) {
        const allowed =
          (existing.status === "DRAFT" && (status === "PENDING" || status === "CANCELLED")) ||
          (existing.status === "PENDING" && (status === "DRAFT" || status === "CANCELLED"))
        if (!allowed) return errorResponse(400, "Cambio de estado no permitido")
      }
      data.status = status
    }

    // ---- Contenido (misma validación que al crear) ----
    if (body.aliadoId !== undefined) {
      const aliadoId = typeof body.aliadoId === "string" ? body.aliadoId.trim() : ""
      if (!aliadoId) return errorResponse(400, "Debes seleccionar un aliado")
      const aliado = await db.aliado.findUnique({ where: { id: aliadoId } })
      if (!aliado) return errorResponse(404, "Aliado no encontrado")
      data.aliadoId = aliado.id
    }

    if (body.serviceId !== undefined) {
      if (body.serviceId === null || body.serviceId === "") {
        data.serviceId = null
      } else if (typeof body.serviceId === "string") {
        const service = await db.partnerService.findUnique({ where: { id: body.serviceId.trim() } })
        if (!service) return errorResponse(404, "Servicio no encontrado")
        data.serviceId = service.id
      } else {
        return errorResponse(400, "Servicio inválido")
      }
    }

    if (body.title !== undefined) {
      const title = typeof body.title === "string" ? body.title.trim() : ""
      if (title.length < 3 || title.length > 150) {
        return errorResponse(400, "El título debe tener entre 3 y 150 caracteres")
      }
      data.title = title
    }

    if (body.amount !== undefined) {
      const amountRaw = typeof body.amount === "number" ? body.amount : Number(body.amount)
      if (!Number.isFinite(amountRaw) || amountRaw < 0) {
        return errorResponse(400, "El monto debe ser un número mayor o igual a 0")
      }
      data.amount = Math.round(amountRaw * 100) / 100
    }

    if (body.currency !== undefined) {
      const currency = typeof body.currency === "string" ? body.currency.trim().toUpperCase() : ""
      if (!/^[A-Z]{3}$/.test(currency)) return errorResponse(400, "La moneda debe ser un código de 3 letras")
      data.currency = currency
    }

    if (body.commissionPct !== undefined) {
      const pct = typeof body.commissionPct === "number" ? body.commissionPct : Number(body.commissionPct)
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        return errorResponse(400, "La comisión debe estar entre 0 y 100")
      }
      data.commissionPct = Math.round(pct)
    }

    if (body.scope !== undefined) {
      const scope = typeof body.scope === "string" ? body.scope.trim() : ""
      if (scope.length > 4000) return errorResponse(400, "El alcance es demasiado largo (máx. 4000 caracteres)")
      data.scope = scope
    }
    if (body.paymentTerms !== undefined) {
      const paymentTerms = typeof body.paymentTerms === "string" ? body.paymentTerms.trim() : ""
      if (paymentTerms.length > 2000) {
        return errorResponse(400, "La forma de pago es demasiado larga (máx. 2000 caracteres)")
      }
      data.paymentTerms = paymentTerms
    }
    if (body.duration !== undefined) {
      const duration = typeof body.duration === "string" ? body.duration.trim() : ""
      if (duration.length > 120) return errorResponse(400, "La vigencia es demasiado larga (máx. 120 caracteres)")
      data.duration = duration
    }
    if (body.extras !== undefined) {
      const extras = typeof body.extras === "string" ? body.extras.trim() : ""
      if (extras.length > 4000) {
        return errorResponse(400, "Las cláusulas adicionales son demasiado largas (máx. 4000 caracteres)")
      }
      data.extras = extras
    }

    if (body.startDate !== undefined) {
      if (body.startDate === null || body.startDate === "") {
        data.startDate = null
      } else if (typeof body.startDate === "string") {
        const d = new Date(body.startDate)
        if (Number.isNaN(d.getTime())) return errorResponse(400, "Fecha de inicio inválida")
        data.startDate = d
      } else {
        return errorResponse(400, "Fecha de inicio inválida")
      }
    }

    if (Object.keys(data).length === 0) return errorResponse(400, "Nada que actualizar")

    const updated = await db.contract.update({ where: { id }, data, include: contractInclude })
    return Response.json({ contract: toContractDTO(updated) })
  } catch (e) {
    return handleApiError(e)
  }
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const { id } = await ctx.params
    const existing = await db.contract.findUnique({ where: { id } })
    if (!existing) return errorResponse(404, "Contrato no encontrado")
    await db.contract.delete({ where: { id } })
    return Response.json({ ok: true })
  } catch (e) {
    return handleApiError(e)
  }
}
