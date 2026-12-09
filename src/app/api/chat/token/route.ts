// ============================================================
// GET /api/chat/token — Token corto de conexión al motor de
// mensajería en tiempo real (HMAC userId|exp, 24 h).
// ============================================================

import { requireActiveUser, handleApiError } from "@/lib/api-helpers"
import { CHAT_TOKEN_TTL_S, mintChatToken } from "@/lib/chat-shared"

export async function GET() {
  try {
    const user = await requireActiveUser()
    const exp = Math.floor(Date.now() / 1000) + CHAT_TOKEN_TTL_S
    return Response.json({ t: mintChatToken(user.id, exp), e: exp })
  } catch (e) {
    return handleApiError(e)
  }
}
