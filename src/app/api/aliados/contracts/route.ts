// ============================================================
// /api/aliados/contracts — Contratos digitales del aliado
// GET → { contracts: ContractDTO[] } (solo los propios, recientes primero)
// Requiere aliado ACTIVO.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { handleApiError } from "@/lib/api-helpers"
import { requireActiveAliado } from "@/lib/aliado-auth"
import { contractInclude, toContractDTO } from "@/lib/aliados"

export async function GET(req: NextRequest) {
  try {
    const aliado = await requireActiveAliado(req)
    const rows = await db.contract.findMany({
      where: { aliadoId: aliado.id },
      include: contractInclude,
      orderBy: { createdAt: "desc" },
    })
    return Response.json({ contracts: rows.map((c) => toContractDTO(c)) })
  } catch (e) {
    return handleApiError(e)
  }
}
