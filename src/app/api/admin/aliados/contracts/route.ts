// ============================================================
// /api/admin/aliados/contracts — Contratos digitales con aliados
// GET  → todos los contratos (todos los estados)
// POST → crea un contrato en estado BORRADOR; la comisión por
//        defecto depende del nivel del aliado (30% normal,
//        40% a partir de 50 contratos firmados)
// Solo admin.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError, ApiError } from "@/lib/api-helpers"
import { contractInclude, countSignedContracts, toContractDTO } from "@/lib/aliados"
import { commissionPctFor } from "@/lib/aliado-auth"

export async function GET(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const rows = await db.contract.findMany({
      include: contractInclude,
      orderBy: { createdAt: "desc" },
    })
    return Response.json({ contracts: rows.map((c) => toContractDTO(c)) })
  } catch (e) {
    return handleApiError(e)
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>

    // ---- Aliado (obligatorio) ----
    const aliadoId = typeof body.aliadoId === "string" ? body.aliadoId.trim() : ""
    if (!aliadoId) return errorResponse(400, "Debes seleccionar un aliado")
    const aliado = await db.aliado.findUnique({ where: { id: aliadoId } })
    if (!aliado) return errorResponse(404, "Aliado no encontrado")

    // ---- Servicio del catálogo (opcional) ----
    let serviceId: string | null = null
    if (typeof body.serviceId === "string" && body.serviceId.trim()) {
      const service = await db.partnerService.findUnique({ where: { id: body.serviceId.trim() } })
      if (!service) return errorResponse(404, "Servicio no encontrado")
      serviceId = service.id
    }

    // ---- Título ----
    const title = typeof body.title === "string" ? body.title.trim() : ""
    if (title.length < 3 || title.length > 150) {
      return errorResponse(400, "El título debe tener entre 3 y 150 caracteres")
    }

    // ---- Monto y moneda ----
    const amountRaw = typeof body.amount === "number" ? body.amount : Number(body.amount)
    if (!Number.isFinite(amountRaw) || amountRaw < 0) {
      return errorResponse(400, "El monto debe ser un número mayor o igual a 0")
    }
    const amount = Math.round(amountRaw * 100) / 100

    let currency = "USD"
    if (typeof body.currency === "string" && body.currency.trim()) {
      currency = body.currency.trim().toUpperCase()
      if (!/^[A-Z]{3}$/.test(currency)) return errorResponse(400, "La moneda debe ser un código de 3 letras")
    }

    // ---- Comisión: por defecto la del nivel actual del aliado ----
    let commissionPct: number
    if (body.commissionPct === undefined || body.commissionPct === null || body.commissionPct === "") {
      commissionPct = commissionPctFor(await countSignedContracts(aliadoId))
    } else {
      const pct = typeof body.commissionPct === "number" ? body.commissionPct : Number(body.commissionPct)
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        return errorResponse(400, "La comisión debe estar entre 0 y 100")
      }
      commissionPct = Math.round(pct)
    }

    // ---- Textos del contrato (recortados; con límite de longitud) ----
    const scope = typeof body.scope === "string" ? body.scope.trim() : ""
    if (scope.length > 4000) return errorResponse(400, "El alcance es demasiado largo (máx. 4000 caracteres)")
    const paymentTerms = typeof body.paymentTerms === "string" ? body.paymentTerms.trim() : ""
    if (paymentTerms.length > 2000) {
      return errorResponse(400, "La forma de pago es demasiado larga (máx. 2000 caracteres)")
    }
    const duration = typeof body.duration === "string" ? body.duration.trim() : ""
    if (duration.length > 120) return errorResponse(400, "La vigencia es demasiado larga (máx. 120 caracteres)")
    const extras = typeof body.extras === "string" ? body.extras.trim() : ""
    if (extras.length > 4000) {
      return errorResponse(400, "Las cláusulas adicionales son demasiado largas (máx. 4000 caracteres)")
    }

    // ---- Fecha de inicio (ISO o null) ----
    let startDate: Date | null = null
    if (typeof body.startDate === "string" && body.startDate.trim()) {
      const d = new Date(body.startDate)
      if (Number.isNaN(d.getTime())) return errorResponse(400, "Fecha de inicio inválida")
      startDate = d
    }

    const created = await db.contract.create({
      data: {
        aliadoId,
        serviceId,
        title,
        amount,
        currency,
        commissionPct,
        scope,
        paymentTerms,
        startDate,
        duration,
        extras,
        status: "DRAFT",
      },
      include: contractInclude,
    })
    return Response.json({ contract: toContractDTO(created) })
  } catch (e) {
    return handleApiError(e)
  }
}
