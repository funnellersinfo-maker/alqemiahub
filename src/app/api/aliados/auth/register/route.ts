// ============================================================
// /api/aliados/auth/register — Registro de un aliado (portal externo)
// POST { name, phone, email? } → { aliado: AliadoDTO } (con accessCode)
// El número de celular (normalizado) es su clave por defecto.
// Se crea en estado PENDING con un código de activación que el
// aliado entrega al titular. Queda con sesión iniciada de inmediato.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { ApiError, handleApiError } from "@/lib/api-helpers"
import {
  aliadoSessionCookie,
  createAliadoSessionToken,
  generateAccessCode,
  normalizePhone,
  validPhone,
} from "@/lib/aliado-auth"
import { toAliadoDTO } from "@/lib/aliados"
import { hashPassword } from "@/lib/password"

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** ¿El error es una violación de restricción única de Prisma? */
function isUniqueViolation(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002"
}

/** Código de activación único (reintenta hasta 5 veces ante colisión). */
async function uniqueAccessCode(): Promise<string> {
  let code = generateAccessCode()
  for (let i = 0; i < 5; i++) {
    const taken = await db.aliado.findUnique({ where: { accessCode: code }, select: { id: true } })
    if (!taken) return code
    code = generateAccessCode()
  }
  return code
}

export async function POST(req: NextRequest) {
  try {
    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>

    const name = typeof body.name === "string" ? body.name.trim() : ""
    if (name.length < 2 || name.length > 80) {
      throw new ApiError(400, "Ingresa tu nombre (entre 2 y 80 caracteres)")
    }

    const phone = normalizePhone(typeof body.phone === "string" ? body.phone : "")
    if (!validPhone(phone)) {
      throw new ApiError(400, "Ingresa un número de celular válido (10-15 dígitos)")
    }

    let email: string | null = null
    if (typeof body.email === "string" && body.email.trim()) {
      email = body.email.trim().toLowerCase()
      if (email.length > 120 || !EMAIL_RE.test(email)) {
        throw new ApiError(400, "Ingresa un correo válido")
      }
    }

    const existing = await db.aliado.findUnique({ where: { phone }, select: { id: true } })
    if (existing) throw new ApiError(409, "Ya existe una cuenta con ese número")

    let created
    try {
      created = await db.aliado.create({
        data: {
          name,
          phone,
          email,
          passwordHash: hashPassword(phone), // clave por defecto = número
          accessCode: await uniqueAccessCode(),
          status: "PENDING",
        },
      })
    } catch (e) {
      // Carrera: otro registro tomó el número entre la validación y la creación
      if (isUniqueViolation(e)) throw new ApiError(409, "Ya existe una cuenta con ese número")
      throw e
    }

    const token = await createAliadoSessionToken(created.id)
    const aliado = await toAliadoDTO(created, { includeCode: true })
    return new Response(JSON.stringify({ aliado }), {
      status: 201,
      headers: {
        "content-type": "application/json",
        "set-cookie": aliadoSessionCookie(token),
      },
    })
  } catch (e) {
    return handleApiError(e)
  }
}
