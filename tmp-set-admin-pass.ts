// Script temporal: fija la contraseña del usuario ADMIN local a 4le2andr0
import { PrismaClient } from "@prisma/client"
import { hashPassword } from "./src/lib/password"

const db = new PrismaClient()

const admin = await db.user.findFirst({ where: { role: "ADMIN" } })
if (!admin) {
  console.log("SIN-USUARIO-ADMIN")
  process.exit(1)
}
await db.user.update({
  where: { id: admin.id },
  data: { passwordHash: hashPassword("4le2andr0") },
})
console.log("OK:", admin.email, "-> 4le2andr0")
await db.$disconnect()
