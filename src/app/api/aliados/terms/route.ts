// ============================================================
// /api/aliados/terms — Términos y condiciones del programa de aliados
// GET → { terms: { version, text } }
// Texto editable por el titular (Setting) con versión registrada al
// aceptar. Requiere sesión de aliado (cualquier estado no bloqueado).
// ============================================================

import { NextRequest } from "next/server"
import { handleApiError } from "@/lib/api-helpers"
import { requireAliadoSession } from "@/lib/aliado-auth"
import { getAliadosTerms } from "@/lib/aliados"

export async function GET(req: NextRequest) {
  try {
    await requireAliadoSession(req)
    return Response.json({ terms: await getAliadosTerms() })
  } catch (e) {
    return handleApiError(e)
  }
}
