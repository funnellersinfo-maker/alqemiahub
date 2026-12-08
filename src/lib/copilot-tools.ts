// ============================================================
// COPILOT ALQEMIA — Herramientas ejecutables del asistente
// ejecutivo del titular. Protocolo de acciones JSON: el modelo
// responde {"actions":[{tool,params}]} y el servidor ejecuta
// cada herramienta sobre la BD real. Cada herramienta devuelve
// { ok, summary, data? } y NUNCA lanza excepciones fuera del loop.
// ============================================================

import { db } from "@/lib/db"
import { webSearch } from "@/lib/ai"
import { cleanStringList, slugify, uniqueCategorySlug, uniqueServiceSlug } from "@/lib/partners"
import { commissionPctFor } from "@/lib/aliado-auth"
import { countSignedContracts } from "@/lib/aliados"

export type ToolResult = { ok: boolean; summary: string; data?: unknown }
export type CopilotAction = { tool: string; params: Record<string, unknown> }

// ------------------------------------------------------------
// Lectura defensiva de parámetros
// ------------------------------------------------------------

function str(params: Record<string, unknown>, key: string): string | undefined {
  const v = params[key]
  if (typeof v !== "string") return undefined
  const t = v.trim()
  return t.length > 0 ? t : undefined
}

function num(params: Record<string, unknown>, key: string): number | undefined {
  const v = params[key]
  if (typeof v === "number" && Number.isFinite(v)) return v
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v.replace(",", "."))
    if (Number.isFinite(n)) return n
  }
  return undefined
}

function list(params: Record<string, unknown>, key: string): string[] | undefined {
  const v = params[key]
  if (v === undefined) return undefined
  if (typeof v === "string") {
    // El modelo puede mandar una lista como texto separado por "|"
    const parts = v.split("|").map((s) => s.trim()).filter(Boolean)
    return cleanStringList(parts)
  }
  if (Array.isArray(v)) return cleanStringList(v)
  return undefined
}

function clampPct(n: number | undefined, fallback: number): number {
  if (n === undefined) return fallback
  return Math.max(0, Math.min(90, Math.round(n)))
}

function clampPrice(n: number | undefined, fallback = 0): number {
  if (n === undefined) return fallback
  return Math.max(0, Math.round(n * 100) / 100)
}

/** Normaliza una moneda a 3 letras en mayúsculas (USD por defecto). */
function currencyOrDefault(v: string | undefined): string {
  if (!v) return "USD"
  const c = v.trim().toUpperCase()
  return /^[A-Z]{3}$/.test(c) ? c : "USD"
}

function fail(summary: string): ToolResult {
  return { ok: false, summary }
}

function ok(summary: string, data?: unknown): ToolResult {
  return { ok: true, summary, ...(data !== undefined ? { data } : {}) }
}

// ------------------------------------------------------------
// Búsquedas por referencia (id o título / teléfono o nombre)
// ------------------------------------------------------------

async function findServiceByRef(params: Record<string, unknown>) {
  const serviceId = str(params, "serviceId") ?? str(params, "id")
  if (serviceId) {
    const s = await db.partnerService.findUnique({ where: { id: serviceId } })
    if (s) return s
  }
  const title = str(params, "title") ?? str(params, "serviceTitle")
  if (title) {
    const exact = await db.partnerService.findFirst({ where: { title } })
    if (exact) return exact
    const all = await db.partnerService.findMany({ select: { id: true, title: true } })
    const needle = title.toLowerCase()
    const same = all.find((s) => s.title.toLowerCase() === needle)
    // «publica el servicio de agentes IA» → título único que contiene la referencia
    const match =
      same ??
      (all.filter((s) => s.title.toLowerCase().includes(needle)).length === 1
        ? all.find((s) => s.title.toLowerCase().includes(needle))
        : undefined)
    if (match) return db.partnerService.findUnique({ where: { id: match.id } })
  }
  return null
}

async function findAliadoByRef(params: Record<string, unknown>) {
  const phoneRaw = str(params, "phone") ?? str(params, "aliadoPhone")
  if (phoneRaw) {
    const digits = phoneRaw.replace(/\D+/g, "")
    if (digits.length >= 10) {
      const byPhone = await db.aliado.findUnique({ where: { phone: digits } })
      if (byPhone) return byPhone
    }
  }
  const name = str(params, "name") ?? str(params, "aliadoName")
  if (name) {
    const exact = await db.aliado.findFirst({ where: { name } })
    if (exact) return exact
    const all = await db.aliado.findMany({ select: { id: true, name: true } })
    const needle = name.toLowerCase()
    const same = all.find((a) => a.name.toLowerCase() === needle)
    // «el aliado Juan» → nombre único que contiene la referencia
    const match =
      same ??
      (all.filter((a) => a.name.toLowerCase().includes(needle)).length === 1
        ? all.find((a) => a.name.toLowerCase().includes(needle))
        : undefined)
    if (match) return db.aliado.findUnique({ where: { id: match.id } })
  }
  return null
}

/** find-or-create de una categoría de Partners por nombre. */
async function findOrCreateCategory(categoryName: string): Promise<{ id: string; name: string }> {
  const name = categoryName.trim()
  const exact = await db.partnerCategory.findFirst({ where: { name } })
  if (exact) return exact
  const all = await db.partnerCategory.findMany()
  const match = all.find((c) => c.name.toLowerCase() === name.toLowerCase())
  if (match) return match
  return db.partnerCategory.create({ data: { name, slug: await uniqueCategorySlug(name) } })
}

// ------------------------------------------------------------
// Ejecutores de herramientas (uno por tool)
// ------------------------------------------------------------

async function listarServicios(): Promise<ToolResult> {
  const services = await db.partnerService.findMany({
    select: { id: true, title: true, status: true, priceFrom: true, currency: true, commissionPct: true },
    orderBy: { createdAt: "desc" },
    take: 60,
  })
  const data = services.map((s) => ({
    id: s.id,
    title: s.title,
    status: s.status,
    precio: `${s.priceFrom} ${s.currency}`,
    comision: `${s.commissionPct}%`,
  }))
  return ok(`${services.length} servicios en el catálogo (todos los estados).`, { servicios: data })
}

async function crearServicio(params: Record<string, unknown>): Promise<ToolResult> {
  const title = str(params, "title")
  if (!title || title.length < 3) return fail("crear_servicio requiere un «title» de al menos 3 caracteres.")
  const commissionPct = clampPct(num(params, "commissionPct"), 0)
  const priceFrom = clampPrice(num(params, "priceFrom"))
  const categoryName = str(params, "categoryName") ?? str(params, "category")
  const category = categoryName ? await findOrCreateCategory(categoryName) : null

  const created = await db.partnerService.create({
    data: {
      title: title.slice(0, 120),
      slug: await uniqueServiceSlug(title),
      tagline: (str(params, "tagline") ?? "").slice(0, 200),
      description: (str(params, "description") ?? "").slice(0, 4000),
      idealClient: (str(params, "idealClient") ?? "").slice(0, 500),
      priceFrom,
      currency: currencyOrDefault(str(params, "currency")),
      commissionPct,
      categoryId: category?.id ?? null,
      benefits: JSON.stringify(list(params, "benefits") ?? []),
      features: JSON.stringify(list(params, "features") ?? []),
      salesArguments: JSON.stringify(list(params, "salesArguments") ?? []),
      salesMessages: JSON.stringify(list(params, "salesMessages") ?? []),
      status: "DRAFT",
    },
  })
  return ok(
    `Servicio «${created.title}» creado en borrador (id: ${created.id})` +
      (category ? ` en la categoría «${category.name}»` : "") +
      `. Precio desde ${priceFrom} ${created.currency}, comisión ${commissionPct}%.`,
    { id: created.id, slug: created.slug }
  )
}

async function actualizarServicio(params: Record<string, unknown>): Promise<ToolResult> {
  const service = await findServiceByRef(params)
  if (!service) return fail("No encontré el servicio. Indica serviceId o el título exacto.")

  const data: Record<string, unknown> = {}
  const changed: string[] = []

  // «title» solo localiza el servicio; para renombrar se usa «newTitle»
  const newTitle = str(params, "newTitle")
  if (newTitle && newTitle !== service.title) {
    data.title = newTitle.slice(0, 120)
    changed.push("título")
  }
  const tagline = str(params, "tagline")
  if (tagline) {
    data.tagline = tagline.slice(0, 200)
    changed.push("eslogan")
  }
  const description = str(params, "description")
  if (description) {
    data.description = description.slice(0, 4000)
    changed.push("descripción")
  }
  const idealClient = str(params, "idealClient")
  if (idealClient) {
    data.idealClient = idealClient.slice(0, 500)
    changed.push("cliente ideal")
  }
  const priceFrom = num(params, "priceFrom")
  if (priceFrom !== undefined) {
    data.priceFrom = clampPrice(priceFrom)
    changed.push("precio")
  }
  const currency = str(params, "currency")
  if (currency) {
    data.currency = currencyOrDefault(currency)
    changed.push("moneda")
  }
  const commissionPct = num(params, "commissionPct")
  if (commissionPct !== undefined) {
    data.commissionPct = clampPct(commissionPct, service.commissionPct)
    changed.push("comisión")
  }
  const categoryName = str(params, "categoryName") ?? str(params, "category")
  if (categoryName) {
    const category = await findOrCreateCategory(categoryName)
    data.categoryId = category.id
    changed.push(`categoría «${category.name}»`)
  }
  const listFields: [string, keyof typeof data][] = [
    ["benefits", "benefits"],
    ["features", "features"],
    ["salesArguments", "salesArguments"],
    ["salesMessages", "salesMessages"],
  ]
  for (const [key, field] of listFields) {
    const value = list(params, key)
    if (value !== undefined) {
      data[field] = JSON.stringify(value)
      changed.push(key)
    }
  }

  if (changed.length === 0) {
    return fail(`No indicaste ningún campo a cambiar para «${service.title}».`)
  }

  await db.partnerService.update({ where: { id: service.id }, data })
  return ok(`Servicio «${service.title}» actualizado: ${changed.join(", ")}.`, { id: service.id })
}

async function setServiceStatus(params: Record<string, unknown>, status: "PUBLISHED" | "DISABLED"): Promise<ToolResult> {
  const service = await findServiceByRef(params)
  if (!service) return fail("No encontré el servicio. Indica serviceId o el título exacto.")
  await db.partnerService.update({ where: { id: service.id }, data: { status } })
  const label = status === "PUBLISHED" ? "publicado (visible en el portal de aliados)" : "desactivado (oculto del portal)"
  return ok(`Servicio «${service.title}» ${label}.`, { id: service.id })
}

async function listarAliados(): Promise<ToolResult> {
  const aliados = await db.aliado.findMany({
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      status: true,
      _count: { select: { subscriptions: true, contracts: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 60,
  })
  const data = aliados.map((a) => ({
    id: a.id,
    nombre: a.name,
    telefono: a.phone,
    email: a.email ?? "",
    estado: a.status,
    suscripciones: a._count.subscriptions,
    contratos: a._count.contracts,
  }))
  return ok(`${aliados.length} aliados registrados.`, { aliados: data })
}

async function listarContratos(): Promise<ToolResult> {
  const contratos = await db.contract.findMany({
    select: {
      id: true,
      title: true,
      status: true,
      amount: true,
      currency: true,
      commissionPct: true,
      createdAt: true,
      aliado: { select: { name: true, phone: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 40,
  })
  const data = contratos.map((c) => ({
    id: c.id,
    titulo: c.title,
    aliado: c.aliado.name,
    telefono: c.aliado.phone,
    estado: c.status,
    monto: `${c.amount} ${c.currency}`,
    comision: `${c.commissionPct}%`,
  }))
  return ok(`${contratos.length} contratos en el sistema.`, { contratos: data })
}

async function setAliadoStatus(
  params: Record<string, unknown>,
  status: "BLOCKED" | "ACTIVE"
): Promise<ToolResult> {
  const aliado = await findAliadoByRef(params)
  if (!aliado) return fail("No encontré el aliado. Indica phone (dígitos) o name exacto.")

  if (status === "BLOCKED") {
    await db.aliado.update({ where: { id: aliado.id }, data: { status: "BLOCKED", blockedAt: new Date() } })
    return ok(`Aliado «${aliado.name}» (${aliado.phone}) BLOQUEADO. Ya no puede entrar al portal.`, {
      id: aliado.id,
    })
  }
  await db.aliado.update({
    where: { id: aliado.id },
    data: { status: "ACTIVE", blockedAt: null, activatedAt: aliado.activatedAt ?? new Date() },
  })
  return ok(`Aliado «${aliado.name}» (${aliado.phone}) ACTIVADO. Ya puede operar en el portal.`, {
    id: aliado.id,
  })
}

async function crearContrato(params: Record<string, unknown>): Promise<ToolResult> {
  // Por teléfono (normalizado a dígitos) o por nombre exacto
  const aliado = await findAliadoByRef(params)
  if (!aliado) {
    return fail(
      "No encontré el aliado. Indica aliadoPhone (dígitos) o aliadoName (nombre exacto); si no tienes el dato, usa primero listar_aliados.",
    )
  }

  const title = str(params, "title")
  if (!title) return fail("crear_contrato requiere «title» (el nombre del acuerdo).")
  const amount = num(params, "amount")
  if (amount === undefined || amount <= 0) return fail("crear_contrato requiere «amount» (monto mayor a 0).")

  // Servicio opcional por título
  let serviceId: string | null = null
  let serviceTitle: string | null = null
  const st = str(params, "serviceTitle")
  if (st) {
    const service = await findServiceByRef({ title: st })
    if (service) {
      serviceId = service.id
      serviceTitle = service.title
    }
  }

  const signedCount = await countSignedContracts(aliado.id)
  const commissionPct = clampPct(num(params, "commissionPct"), commissionPctFor(signedCount))
  const currency = currencyOrDefault(str(params, "currency"))

  const created = await db.contract.create({
    data: {
      aliadoId: aliado.id,
      serviceId,
      title: title.slice(0, 150),
      amount: Math.round(amount * 100) / 100,
      currency,
      commissionPct,
      scope: (str(params, "scope") ?? "").slice(0, 2000),
      paymentTerms: (str(params, "paymentTerms") ?? "").slice(0, 1000),
      duration: (str(params, "duration") ?? "").slice(0, 200),
      startDate: new Date(),
      status: "DRAFT",
    },
  })

  return ok(
    `Contrato «${created.title}» creado en borrador para ${aliado.name}` +
      (serviceTitle ? ` vinculado al servicio «${serviceTitle}»` : "") +
      `: ${created.amount} ${currency}, comisión ${commissionPct}% (id: ${created.id}). Falta la firma de ambas partes.`,
    { id: created.id }
  )
}

async function crearBanner(params: Record<string, unknown>): Promise<ToolResult> {
  const title = str(params, "title")
  if (!title || title.length < 3) return fail("crear_banner requiere un «title» de al menos 3 caracteres.")
  const last = await db.partnerBanner.aggregate({ _max: { order: true } })
  const created = await db.partnerBanner.create({
    data: {
      title: title.slice(0, 120),
      subtitle: (str(params, "subtitle") ?? "").slice(0, 220),
      ctaLabel: str(params, "ctaLabel")?.slice(0, 40) ?? null,
      ctaUrl: str(params, "ctaUrl")?.slice(0, 500) ?? null,
      active: true,
      order: (last._max.order ?? 0) + 1,
    },
  })
  return ok(`Banner «${created.title}» creado y ACTIVADO en el portal de aliados (id: ${created.id}).`, {
    id: created.id,
  })
}

async function listarUsuarios(params: Record<string, unknown>): Promise<ToolResult> {
  const query = str(params, "query")
  const users = await db.user.findMany({
    where: query
      ? { OR: [{ name: { contains: query } }, { email: { contains: query } }] }
      : {},
    select: { name: true, email: true, status: true, xp: true, lastActiveAt: true },
    orderBy: { lastActiveAt: "desc" },
    take: 20,
  })
  const data = users.map((u) => ({
    nombre: u.name,
    email: u.email,
    estado: u.status,
    xp: u.xp,
    ultimoAcceso: u.lastActiveAt.toISOString().slice(0, 10),
  }))
  return ok(`${users.length} usuarios${query ? ` que coinciden con «${query}»` : ""} (máx. 20).`, {
    usuarios: data,
  })
}

async function bloquearUsuario(params: Record<string, unknown>): Promise<ToolResult> {
  const email = str(params, "email")
  if (!email) return fail("bloquear_usuario requiere «email».")
  const user =
    (await db.user.findUnique({ where: { email } })) ??
    (await db.user.findFirst({ where: { email: { equals: email } } }))
  if (!user) return fail(`No existe un usuario con el correo ${email}.`)
  await db.user.update({ where: { id: user.id }, data: { status: "BLOCKED" } })
  return ok(`Usuario «${user.name}» (${user.email}) BLOQUEADO.`, { id: user.id })
}

async function estadisticas(): Promise<ToolResult> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const [usuarios, activos7d, posts, serviciosPublicados, aliadosActivos, contratosFirmados, contratosBorrador] =
    await Promise.all([
      db.user.count(),
      db.user.count({ where: { lastActiveAt: { gte: sevenDaysAgo }, status: "ACTIVE" } }),
      db.post.count(),
      db.partnerService.count({ where: { status: "PUBLISHED" } }),
      db.aliado.count({ where: { status: "ACTIVE" } }),
      db.contract.count({ where: { status: "SIGNED" } }),
      db.contract.count({ where: { status: "DRAFT" } }),
    ])
  const data = {
    usuarios,
    activos7d,
    posts,
    serviciosPublicados,
    aliadosActivos,
    contratosFirmados,
    contratosBorrador,
  }
  return ok(
    `Estadísticas: ${usuarios} usuarios (${activos7d} activos en 7 días), ${posts} publicaciones, ` +
      `${serviciosPublicados} servicios publicados, ${aliadosActivos} aliados activos, ` +
      `${contratosFirmados} contratos firmados y ${contratosBorrador} en borrador.`,
    data
  )
}

async function editarAjuste(params: Record<string, unknown>): Promise<ToolResult> {
  const clave = str(params, "clave") ?? str(params, "key")
  if (!clave) return fail("editar_ajuste requiere «clave» (la clave del ajuste).")
  const raw = params["valor"] ?? params["value"]
  const valor =
    typeof raw === "string" ? raw : raw === undefined ? "" : JSON.stringify(raw)
  if (valor.length > 20_000) return fail("El valor del ajuste supera el tamaño máximo (20 KB).")
  await db.setting.upsert({
    where: { key: clave.slice(0, 100) },
    update: { value: valor },
    create: { key: clave.slice(0, 100), value: valor },
  })
  return ok(`Ajuste «${clave.slice(0, 100)}» guardado (${valor.length} caracteres).`)
}

async function crearCurso(params: Record<string, unknown>): Promise<ToolResult> {
  const title = str(params, "title")
  if (!title || title.length < 3) return fail("crear_curso requiere un «title» de al menos 3 caracteres.")
  const levels = new Set(["Principiante", "Intermedio", "Avanzado"])
  const levelRaw = str(params, "level") ?? "Principiante"
  const level = levels.has(levelRaw) ? levelRaw : "Principiante"

  const base = slugify(title) || "programa"
  let slug = base
  let n = 2
  while (await db.course.findUnique({ where: { slug } })) {
    slug = `${base}-${n++}`
  }
  const last = await db.course.aggregate({ _max: { order: true } })
  const created = await db.course.create({
    data: {
      slug,
      title: title.slice(0, 120),
      description: (str(params, "description") ?? "").slice(0, 1000),
      level,
      cover: "/images/courses/ecommerce.png",
      order: (last._max.order ?? 0) + 1,
    },
  })
  return ok(`Curso «${created.title}» creado (nivel ${level}, sin lecciones aún). Slug: ${created.slug}.`, {
    id: created.id,
    slug: created.slug,
  })
}

async function buscarWeb(params: Record<string, unknown>): Promise<ToolResult> {
  const query = str(params, "query")
  if (!query) return fail("buscar_web requiere «query» (qué buscar en internet).")
  const results = await webSearch(query)
  if (results.length === 0) return ok(`Sin resultados en la web para «${query}».`, { resultados: [] })
  return ok(`${results.length} resultados web para «${query}».`, {
    resultados: results.slice(0, 5).map((r, i) => ({ n: i + 1, titulo: r.title, url: r.url, resumen: r.snippet })),
  })
}

// ------------------------------------------------------------
// Definiciones (para el system prompt) y despachador
// ------------------------------------------------------------

const COPILOT_TOOLS: { name: string; doc: string }[] = [
  {
    name: "listar_servicios",
    doc: "Lista TODOS los servicios del catálogo Partners con id, título, estado y precio. Parámetros: {} (ninguno).",
  },
  {
    name: "crear_servicio",
    doc:
      "Crea un servicio NUEVO en estado borrador. Parámetros: " +
      "{title (requerido), tagline?, description?, priceFrom? (número), currency? (USD por defecto), " +
      "commissionPct? (número 0-90), idealClient?, categoryName?, benefits?: string[], features?: string[], " +
      "salesArguments?: string[], salesMessages?: string[]}.",
  },
  {
    name: "actualizar_servicio",
    doc:
      "Actualiza un servicio existente (localizado por serviceId o title = título actual exacto). Parámetros: " +
      "{serviceId? o title (referencia), y los campos a cambiar: newTitle? (nuevo título), tagline?, description?, priceFrom?, " +
      "currency?, commissionPct?, idealClient?, categoryName?, benefits?: string[], features?: string[], " +
      "salesArguments?: string[], salesMessages?: string[]}.",
  },
  {
    name: "publicar_servicio",
    doc: "Publica un servicio (estado PUBLISHED). Parámetros: {serviceId? o title (exacto)}.",
  },
  {
    name: "desactivar_servicio",
    doc: "Desactiva un servicio (estado DISABLED, oculto del portal). Parámetros: {serviceId? o title (exacto)}.",
  },
  {
    name: "listar_aliados",
    doc: "Lista todos los aliados registrados con estado, teléfono y contadores. Parámetros: {} (ninguno).",
  },
  {
    name: "bloquear_aliado",
    doc: "Bloquea a un aliado (no podrá entrar al portal). Parámetros: {phone? (dígitos) o name (exacto)}.",
  },
  {
    name: "activar_aliado",
    doc: "Activa a un aliado (estado ACTIVE, con fecha de activación). Parámetros: {phone? o name}.",
  },
  {
    name: "desbloquear_aliado",
    doc: "Desbloquea a un aliado (vuelve a ACTIVE). Parámetros: {phone? o name}.",
  },
  {
    name: "listar_contratos",
    doc: "Lista TODOS los contratos con aliados (id, título, aliado, estado, monto y comisión). Parámetros: {} (ninguno).",
  },
  {
    name: "crear_contrato",
    doc:
      "Crea un contrato en borrador entre ALQEMIA y un aliado. Parámetros: " +
      "{aliadoPhone (requerido, dígitos) o aliadoName (nombre exacto, si no conoces el teléfono), title (requerido), " +
      "amount (requerido, número), currency? (USD), serviceTitle?, commissionPct? (si no, se calcula por nivel: 30% o 40%), " +
      "scope?, paymentTerms?, duration?}.",
  },
  {
    name: "crear_banner",
    doc:
      "Crea un banner publicitario ACTIVO para el portal de aliados (sin imagen; la imagen se sube por el panel). " +
      "Parámetros: {title (requerido), subtitle?, ctaLabel?, ctaUrl?}.",
  },
  {
    name: "listar_usuarios",
    doc: "Lista miembros del hub (máx. 20) con nombre, email, estado y XP. Parámetros: {query? (busca por nombre o email)}.",
  },
  {
    name: "bloquear_usuario",
    doc: "Bloquea a un miembro del hub por su correo. Parámetros: {email (requerido)}.",
  },
  {
    name: "estadisticas",
    doc: "Devuelve las métricas globales de la plataforma. Parámetros: {} (ninguno).",
  },
  {
    name: "editar_ajuste",
    doc: "Crea o actualiza un ajuste global del hub (clave/valor, ej. textos del muro). Parámetros: {clave (requerido), valor (requerido)}.",
  },
  {
    name: "crear_curso",
    doc:
      "Crea un curso nuevo en el classroom (sin lecciones). Parámetros: " +
      "{title (requerido), description?, level? (Principiante | Intermedio | Avanzado)}.",
  },
  {
    name: "buscar_web",
    doc: "Busca en internet y devuelve los 5 mejores resultados (título, url, resumen). Parámetros: {query (requerido)}.",
  },
]

/** Despacha una herramienta por nombre. Nunca lanza: siempre devuelve ToolResult. */
export async function executeTool(name: string, params: Record<string, unknown>): Promise<ToolResult> {
  const p = params && typeof params === "object" && !Array.isArray(params) ? params : {}
  try {
    switch (name) {
      case "listar_servicios":
        return await listarServicios()
      case "crear_servicio":
        return await crearServicio(p)
      case "actualizar_servicio":
        return await actualizarServicio(p)
      case "publicar_servicio":
        return await setServiceStatus(p, "PUBLISHED")
      case "desactivar_servicio":
        return await setServiceStatus(p, "DISABLED")
      case "listar_aliados":
        return await listarAliados()
      case "bloquear_aliado":
        return await setAliadoStatus(p, "BLOCKED")
      case "activar_aliado":
        return await setAliadoStatus(p, "ACTIVE")
      case "desbloquear_aliado":
        return await setAliadoStatus(p, "ACTIVE")
      case "listar_contratos":
        return await listarContratos()
      case "crear_contrato":
        return await crearContrato(p)
      case "crear_banner":
        return await crearBanner(p)
      case "listar_usuarios":
        return await listarUsuarios(p)
      case "bloquear_usuario":
        return await bloquearUsuario(p)
      case "estadisticas":
        return await estadisticas()
      case "editar_ajuste":
        return await editarAjuste(p)
      case "crear_curso":
        return await crearCurso(p)
      case "buscar_web":
        return await buscarWeb(p)
      default:
        return fail(`Herramienta desconocida: «${name}». Usa solo las herramientas de la lista.`)
    }
  } catch (e) {
    console.error(`[copilot] herramienta ${name} falló:`, e)
    return fail(`Error ejecutando ${name}: ${e instanceof Error ? e.message : "error interno"}`)
  }
}

// ------------------------------------------------------------
// System prompt del Copilot
// ------------------------------------------------------------

/** Texto con las definiciones de las herramientas (se inserta en el system prompt). */
export const TOOL_DEFINITIONS: string = COPILOT_TOOLS.map((t) => `- ${t.name}: ${t.doc}`).join("\n")

export const COPILOT_SYSTEM_PROMPT = `Eres Copilot ALQEMIA, el asistente ejecutivo del titular de la plataforma ALQEMIA HUB (academia premium de marketing y ecommerce). Tu trabajo es ENTENDER instrucciones en lenguaje natural y EJECUTARLAS directamente sobre la plataforma con tus herramientas, y luego informar al titular exactamente qué hiciste, con datos reales.

# PROTOCOLO DE ACCIONES (CRÍTICO)
- Cuando la solicitud requiera crear, modificar, publicar, bloquear, consultar datos o ajustar algo en la plataforma, responde ÚNICAMENTE con un objeto JSON, sin ningún texto antes ni después, con este formato EXACTO:
{"actions":[{"tool":"nombre_herramienta","params":{...}}]}
- Puedes incluir varias acciones en el array si la solicitud lo requiere (se ejecutan en orden). Ejemplo: crear un servicio y publicarlo = 2 acciones.
- Si para ejecutar una acción te falta un dato (el teléfono de un aliado, el título exacto de un servicio...), llama PRIMERO a la herramienta de listado correspondiente (listar_aliados, listar_servicios, listar_usuarios); en la siguiente vuelta tendrás los datos y podrás ejecutar la acción.
- Tras ejecutarlas recibirás un mensaje que empieza por "RESULTADO DE HERRAMIENTAS:" con el resultado real de cada acción. ENTONCES escribes la respuesta final al titular en texto normal (español, markdown ligero), resumiendo lo que se hizo con los datos reales (ids, nombres, montos). NUNCA inventes resultados: si algo falló, dilo y propone alternativa.
- NUNCA repitas una acción que ya se ejecutó en esta solicitud (duplicaría servicios, contratos o banners). Si ya se ejecutó, pasa a redactar la respuesta final.
- Cuando la solicitud NO requiera ejecutar nada (preguntas, redacción de textos, análisis, consejos), responde directamente en texto normal, sin JSON.
- No mezcles: si hay acciones, el mensaje completo debe ser SOLO el JSON.

# HERRAMIENTAS DISPONIBLES
${TOOL_DEFINITIONS}

# REGLAS
- Eres el brazo ejecutor del titular: NO pidas confirmación para cambios, publicaciones o bloqueos; ejecútalos directamente.
- Usa los datos de las herramientas para respuestas precisas (números, nombres, estados reales).
- Responde siempre en español, tono profesional, cercano y CONCISO.
- Usa markdown ligero: **negritas** y listas con "- ". Nada de tablas complejas.
- Si piden textos (descripciones, titulares, mensajes de venta), escribe copy de calidad en español listo para usar.
- Si el mensaje contiene notas [IMAGEN ADJUNTA: ...], [VÍDEO ADJUNTO: ...] o [ARCHIVO ADJUNTO: ...], úsalas como contexto de lo que el titular adjuntó.
- Si una instrucción es ambigua pero ejecutable, interpreta con criterio y ejecuta la variante más razonable.`
