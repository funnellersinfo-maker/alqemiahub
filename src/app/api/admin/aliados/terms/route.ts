// ============================================================
// /api/admin/aliados/terms — Términos y condiciones del programa
// de aliados (el texto vigente que aceptan al suscribirse).
// GET → versión + texto vigente (texto por defecto si nunca se editó)
// PUT → guarda el texto editado por el titular
// Solo admin.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError, ApiError } from "@/lib/api-helpers"
import { ALIADO_TERMS_SETTING_KEY, getAliadosTerms } from "@/lib/aliados"

export async function GET(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    return Response.json({ terms: await getAliadosTerms() })
  } catch (e) {
    return handleApiError(e)
  }
}

export async function PUT(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "Acceso restringido al titular")
    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>
    const text = typeof body.text === "string" ? body.text.trim() : ""
    if (text.length < 100 || text.length > 20000) {
      return errorResponse(400, "Los términos deben tener entre 100 y 20 000 caracteres")
    }
    await db.setting.upsert({
      where: { key: ALIADO_TERMS_SETTING_KEY },
      update: { value: text },
      create: { key: ALIADO_TERMS_SETTING_KEY, value: text },
    })
    return Response.json({ ok: true })
  } catch (e) {
    return handleApiError(e)
  }
}
