// ============================================================
// /api/admin/aliados/contracts/[id]/sign-admin — Firma del titular
// en un contrato Pendiente. Si el aliado ya firmó, el contrato
// queda en estado FIRMADO (firmas de ambas partes).
// Solo admin.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError, ApiError } from "@/lib/api-helpers"
import { contractInclude, isValidSignatureDataUrl, toContractDTO } from "@/lib/aliados"

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const { id } = await ctx.params

    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>
    const signature = typeof body.signature === "string" ? body.signature : ""
    if (!isValidSignatureDataUrl(signature)) return errorResponse(400, "Firma inválida")

    const existing = await db.contract.findUnique({ where: { id } })
    if (!existing) return errorResponse(404, "Contrato no encontrado")
    if (existing.status !== "PENDING") {
      return errorResponse(400, "Envía el contrato al aliado antes de firmar (estado Pendiente)")
    }

    // Con la firma de ambas partes el contrato queda FIRMADO
    const status = existing.aliadoSignature ? "SIGNED" : "PENDING"
    const updated = await db.contract.update({
      where: { id },
      data: { adminSignature: signature, adminSignedAt: new Date(), status },
      include: contractInclude,
    })
    return Response.json({ contract: toContractDTO(updated) })
  } catch (e) {
    return handleApiError(e)
  }
}
