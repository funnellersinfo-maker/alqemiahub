// ============================================================
// /api/aliados/contracts/[id]/sign — Firma del aliado en un contrato
// POST { signature: dataURL } → { contract: ContractDTO }
// El contrato debe pertenecer al aliado y estar PENDING. Se guarda la
// firma dibujada con su fecha; si el titular ya firmó, pasa a SIGNED.
// Requiere aliado ACTIVO.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { ApiError, handleApiError } from "@/lib/api-helpers"
import { requireActiveAliado } from "@/lib/aliado-auth"
import { contractInclude, isValidSignatureDataUrl, toContractDTO } from "@/lib/aliados"

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const aliado = await requireActiveAliado(req)
    const { id } = await params

    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>
    const signature = typeof body.signature === "string" ? body.signature : ""
    if (!isValidSignatureDataUrl(signature)) throw new ApiError(400, "Firma inválida")

    // Solo contratos propios (404 para cualquier otro caso)
    const contract = await db.contract.findFirst({ where: { id, aliadoId: aliado.id } })
    if (!contract) throw new ApiError(404, "Contrato no encontrado")
    if (contract.status !== "PENDING") throw new ApiError(400, "Este contrato no está pendiente de tu firma")

    const updated = await db.contract.update({
      where: { id: contract.id },
      data: {
        aliadoSignature: signature,
        aliadoSignedAt: new Date(),
        // Ambas partes firmaron → contrato cerrado
        ...(contract.adminSignature ? { status: "SIGNED" } : {}),
      },
      include: contractInclude,
    })
    return Response.json({ contract: toContractDTO(updated) })
  } catch (e) {
    return handleApiError(e)
  }
}
