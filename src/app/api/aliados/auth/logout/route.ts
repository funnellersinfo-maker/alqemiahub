// ============================================================
// /api/aliados/auth/logout — Cierra la sesión del portal de aliados
// POST → { ok: true } (limpia la cookie de sesión)
// ============================================================

import { handleApiError } from "@/lib/api-helpers"
import { clearAliadoCookie } from "@/lib/aliado-auth"

export async function POST() {
  try {
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "set-cookie": clearAliadoCookie(),
      },
    })
  } catch (e) {
    return handleApiError(e)
  }
}
