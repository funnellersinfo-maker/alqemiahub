// ============================================================
// ADMIN — RADAR DEL DIRECTOR: digest proactivo de la plataforma.
// Lee el estado REAL de la BD (hub, marketplace, partners,
// aliados, contratos, banners) y genera métricas + alertas +
// recomendaciones accionables para el titular. Cada recomendación
// trae un «action» (instrucción lista para el Copilot) que el
// panel ejecuta con un clic. Solo para el admin.
// ============================================================

import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { isAdminRequest } from "@/lib/admin"
import { errorResponse, handleApiError } from "@/lib/api-helpers"

export const dynamic = "force-dynamic"

const DAY_MS = 24 * 60 * 60 * 1000

type RadarAlert = {
  level: "info" | "warn" | "good"
  text: string
  action?: string
}

export type RadarResponse = {
  generatedAt: string
  metrics: {
    usuarios: number
    usuariosNuevos7d: number
    activos7d: number
    posts: number
    posts7d: number
    leccionesCompletadas7d: number
    xpTotal: number
    productos: number
    ventasConfirmadas: number
    ventasPendientes: number
    ingresosConfirmados: number
    serviciosPublicados: number
    serviciosBorrador: number
    aliadosActivos: number
    aliadosPendientes: number
    suscripciones: number
    contratosFirmados: number
    contratosBorrador: number
    bannersActivos: number
  }
  alerts: RadarAlert[]
}

export async function GET(req: NextRequest) {
  try {
    if (!(await isAdminRequest(req))) return errorResponse(401, "No autorizado")

    const now = new Date()
    const sevenDaysAgo = new Date(now.getTime() - 7 * DAY_MS)

    const [
      usuarios,
      usuariosNuevos7d,
      activos7d,
      posts,
      posts7d,
      leccionesCompletadas7d,
      xpAgg,
      productos,
      ventasConfirmadasAgg,
      ventasPendientes,
      serviciosPublicados,
      serviciosBorrador,
      aliadosActivos,
      aliadosPendientes,
      suscripciones,
      contratosFirmados,
      contratosBorrador,
      bannersActivos,
    ] = await Promise.all([
      db.user.count({ where: { status: "ACTIVE" } }),
      db.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
      db.user.count({ where: { status: "ACTIVE", lastActiveAt: { gte: sevenDaysAgo } } }),
      db.post.count(),
      db.post.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
      db.lessonProgress.count({ where: { completedAt: { gte: sevenDaysAgo } } }),
      db.user.aggregate({ _sum: { xp: true } }),
      db.product.count({ where: { status: "ACTIVE" } }),
      db.sale.aggregate({ where: { status: "CONFIRMED" }, _count: true, _sum: { amount: true } }),
      db.sale.count({ where: { status: "PENDING" } }),
      db.partnerService.count({ where: { status: "PUBLISHED" } }),
      db.partnerService.count({ where: { status: "DRAFT" } }),
      db.aliado.count({ where: { status: "ACTIVE" } }),
      db.aliado.count({ where: { status: "PENDING" } }),
      db.aliadoSubscription.count(),
      db.contract.count({ where: { status: "SIGNED" } }),
      db.contract.count({ where: { status: "DRAFT" } }),
      db.partnerBanner.count({ where: { active: true } }),
    ])

    const metrics: RadarResponse["metrics"] = {
      usuarios,
      usuariosNuevos7d,
      activos7d,
      posts,
      posts7d,
      leccionesCompletadas7d,
      xpTotal: xpAgg._sum.xp ?? 0,
      productos,
      ventasConfirmadas: ventasConfirmadasAgg._count,
      ventasPendientes,
      ingresosConfirmados: ventasConfirmadasAgg._sum.amount ?? 0,
      serviciosPublicados,
      serviciosBorrador,
      aliadosActivos,
      aliadosPendientes,
      suscripciones,
      contratosFirmados,
      contratosBorrador,
      bannersActivos,
    }

    // ---- Motor de recomendaciones (determinista, sobre datos reales) ----
    const alerts: RadarAlert[] = []

    if (aliadosPendientes > 0) {
      alerts.push({
        level: "warn",
        text: `Tienes ${aliadosPendientes} ${aliadosPendientes === 1 ? "aliado esperando" : "aliados esperando"} activación. Actívalos para que puedan vender.`,
        action: "Lista los aliados pendientes de activación y actívalos todos.",
      })
    }
    if (contratosBorrador > 0) {
      alerts.push({
        level: "warn",
        text: `${contratosBorrador} ${contratosBorrador === 1 ? "contrato está" : "contratos están"} en borrador sin enviarse a firma.`,
        action: "Muéstrame los contratos en borrador pendientes de enviar.",
      })
    }
    if (serviciosBorrador > 0) {
      alerts.push({
        level: "info",
        text: `${serviciosBorrador} ${serviciosBorrador === 1 ? "servicio sigue" : "servicios siguen"} en borrador en el catálogo Partners.`,
        action: "Lista los servicios en borrador y publícalos.",
      })
    }
    if (ventasPendientes > 0) {
      alerts.push({
        level: "warn",
        text: `${ventasPendientes} ${ventasPendientes === 1 ? "venta necesita" : "ventas necesitan"} confirmación en el Marketplace.`,
        action: "Dame el detalle de las ventas pendientes por confirmar.",
      })
    }
    if (bannersActivos === 0 && serviciosPublicados > 0) {
      alerts.push({
        level: "info",
        text: "El portal de aliados no tiene banners activos: es el momento de promocionar un servicio.",
        action: "Crea un banner activo para el servicio más vendido del catálogo Partners.",
      })
    }
    if (usuariosNuevos7d === 0 && usuarios > 0) {
      alerts.push({
        level: "warn",
        text: "Sin registros nuevos en los últimos 7 días. Un lanzamiento o código de invitación podría reactivar la captación.",
        action: "Dame 3 ideas de contenido para el muro que impulsen registros esta semana.",
      })
    }
    if (posts7d === 0 && usuarios > 1) {
      alerts.push({
        level: "info",
        text: "El muro está en silencio esta semana. Publica una activación para despertar a la comunidad.",
        action: "Redacta un post corto de activación para el muro con un reto de 24 horas.",
      })
    }
    if (activos7d > 0 && usuarios > 0) {
      const ratio = Math.round((activos7d / usuarios) * 100)
      if (ratio < 30) {
        alerts.push({
          level: "info",
          text: `Solo ${ratio}% de los miembros se activaron en 7 días. Considera una campaña de reactivación.`,
          action: "Sugiéreme una campaña de reactivación por WhatsApp para miembros inactivos.",
        })
      }
    }
    if (ventasConfirmadasAgg._count > 0) {
      alerts.push({
        level: "good",
        text: `El Marketplace movió ${metrics.ingresosConfirmados.toFixed(0)} USD en ventas confirmadas. Los aliados están monetizando.`,
      })
    }
    if (contratosFirmados > 0) {
      alerts.push({
        level: "good",
        text: `${contratosFirmados} ${contratosFirmados === 1 ? "contrato formalizado" : "contratos formalizados"} con aliados: la red comercial está creciendo.`,
      })
    }
    if (alerts.length === 0) {
      alerts.push({
        level: "good",
        text: "Todo en orden: sin aliados pendientes, sin contratos estancados y catálogo al día.",
      })
    }

    const body: RadarResponse = { generatedAt: now.toISOString(), metrics, alerts: alerts.slice(0, 5) }
    return Response.json(body, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    return handleApiError(e)
  }
}
