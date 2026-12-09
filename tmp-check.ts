import { PrismaClient } from "@prisma/client"
import { verifyPassword } from "./src/lib/password"
const db = new PrismaClient()
const u = await db.user.findUnique({ where: { email: "admin@alqemia.com" } })
if (!u) { console.log("NO USER"); process.exit(1) }
console.log("hash:", u.passwordHash?.slice(0, 20), "...")
console.log("4le2andr0 ok?", verifyPassword("4le2andr0", u.passwordHash ?? ""))
console.log("PruebaClave2026 ok?", verifyPassword("PruebaClave2026", u.passwordHash ?? ""))
await db.$disconnect()
