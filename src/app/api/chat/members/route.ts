// ============================================================
// GET /api/chat/members — Miembros del gremio para "nuevo chat"
// (búsqueda de destinatarios en la mensajería interna).
// ============================================================

import { requireActiveUser, handleApiError } from "@/lib/api-helpers"
import { db } from "@/lib/db"

export async function GET() {
  try {
    await requireActiveUser()
    const members = await db.user.findMany({
      where: { status: "ACTIVE" },
      select: {
        id: true,
        name: true,
        image: true,
        avatarColor: true,
        verified: true,
        role: true,
        lastActiveAt: true,
      },
      orderBy: [{ lastActiveAt: "desc" }],
      take: 300,
    })
    return Response.json({ members })
  } catch (e) {
    return handleApiError(e)
  }
}
