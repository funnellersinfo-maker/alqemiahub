// ============================================================
// ADMIN — COPILOT ALQEMIA: asistente ejecutivo del titular.
// Protocolo de acciones JSON: el modelo responde
// {"actions":[{tool,params}]} → el servidor ejecuta las
// herramientas sobre la BD real → devuelve los resultados al
// modelo → este escribe la respuesta final en lenguaje natural.
// Acepta adjuntos (imágenes con descripción VLM, vídeos y
// archivos como contexto nominal). Solo para el admin.
// ============================================================

import { isAdminRequest } from "@/lib/admin"
import { ApiError, handleApiError } from "@/lib/api-helpers"
import { oracleCompleteWith } from "@/lib/ai"
import { COPILOT_SYSTEM_PROMPT, executeTool, type CopilotAction, type ToolResult } from "@/lib/copilot-tools"

export const dynamic = "force-dynamic"

type ChatMessage = { role: "user" | "assistant"; content: string }
type AttachmentIn = { name: string; type: string; dataUrl: string }

const MAX_ITERATIONS = 4
/** Total de ejecuciones por solicitud (evita ráfagas si el modelo se repite). */
const MAX_TOTAL_ACTIONS = 10
const MAX_TOKENS = 1200
/** Presupuesto total del loop: por debajo del límite de ~50 s de Workers. */
const TIME_BUDGET_MS = 42_000
const MAX_ATTACHMENTS = 6
const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024

// ------------------------------------------------------------
// Validación del body
// ------------------------------------------------------------

function parseBody(body: unknown): {
  messages: ChatMessage[]
  attachments: AttachmentIn[]
} {
  const b = (body ?? {}) as Record<string, unknown>
  if (!Array.isArray(b.messages) || b.messages.length === 0) {
    throw new ApiError(400, "El copilot necesita al menos un mensaje.")
  }
  if (b.messages.length > 40) {
    throw new ApiError(400, "Demasiados mensajes en la conversación. Inicia una conversación nueva.")
  }

  const messages: ChatMessage[] = []
  for (const raw of b.messages) {
    const m = raw as { role?: unknown; content?: unknown }
    const role = m?.role === "assistant" ? "assistant" : "user"
    const content = typeof m?.content === "string" ? m.content.trim().slice(0, 8000) : ""
    if (content) messages.push({ role, content })
  }
  if (messages.length === 0) {
    throw new ApiError(400, "El mensaje está vacío.")
  }

  const attachments: AttachmentIn[] = []
  if (b.attachments !== undefined) {
    if (!Array.isArray(b.attachments)) {
      throw new ApiError(400, "Formato de adjuntos inválido.")
    }
    if (b.attachments.length > MAX_ATTACHMENTS) {
      throw new ApiError(400, `Máximo ${MAX_ATTACHMENTS} adjuntos por mensaje.`)
    }
    for (const raw of b.attachments) {
      const a = raw as { name?: unknown; type?: unknown; dataUrl?: unknown }
      const dataUrl = typeof a?.dataUrl === "string" ? a.dataUrl : ""
      if (!dataUrl.startsWith("data:")) continue
      const name = typeof a?.name === "string" && a.name.trim() ? a.name.trim().slice(0, 120) : "archivo"
      const type = typeof a?.type === "string" && a.type.trim() ? a.type.trim().slice(0, 100) : "application/octet-stream"
      // Tamaño aproximado del binario a partir del base64
      const b64 = dataUrl.split(",")[1] ?? ""
      const approxBytes = Math.ceil((b64.length * 3) / 4)
      if (approxBytes > MAX_ATTACHMENT_BYTES) {
        throw new ApiError(400, `El archivo «${name}» supera el límite de 4 MB.`)
      }
      attachments.push({ name, type, dataUrl })
    }
  }

  return { messages, attachments }
}

// ------------------------------------------------------------
// Adjuntos — contexto para el modelo (siempre graceful)
// ------------------------------------------------------------

/** Extrae texto de cualquier forma de respuesta del SDK/VLM. */
function extractText(out: unknown): string {
  if (typeof out === "string") return out.trim()
  if (out && typeof out === "object") {
    const o = out as Record<string, unknown>
    for (const key of ["content", "text", "response", "description", "result"]) {
      const v = o[key]
      if (typeof v === "string" && v.trim()) return v.trim()
    }
    const choices = o["choices"] as { message?: { content?: unknown } } | undefined
    const c = choices?.message?.content
    if (typeof c === "string" && c.trim()) return c.trim()
  }
  return ""
}

/** Intenta describir una imagen con el VLM del SDK local (si existe). */
async function describeImage(name: string, dataUrl: string): Promise<string | null> {
  try {
    // Imágenes muy grandes pueden exceder el límite del VLM: se referencia por nombre
    if (dataUrl.length > 2_000_000) return null
    const spec = ["z-ai", "web-dev-sdk"].join("-")
    const mod = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ spec).catch(() => null)) as {
      default?: {
        create: () => Promise<{
          functions: { invoke: (name: string, args: Record<string, unknown>) => Promise<unknown> }
        }>
      }
    } | null
    if (!mod?.default?.create) return null
    const zai = await mod.default.create()
    const out = await zai.functions.invoke("vlm", {
      image: dataUrl,
      prompt: "Describe esta imagen en detalle en español",
    })
    const text = extractText(out)
    return text ? text.slice(0, 1200) : null
  } catch {
    return null
  }
}

function formatSize(dataUrl: string): string {
  const b64 = dataUrl.split(",")[1] ?? ""
  const bytes = Math.ceil((b64.length * 3) / 4)
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** Notas de contexto de los adjuntos, procesadas en paralelo. */
async function buildAttachmentNotes(attachments: AttachmentIn[]): Promise<string> {
  const notes = await Promise.all(
    attachments.map(async (a) => {
      if (a.type.startsWith("image/")) {
        const description = await describeImage(a.name, a.dataUrl)
        return description
          ? `[IMAGEN ADJUNTA: ${a.name} — ${description}]`
          : `[IMAGEN ADJUNTA: ${a.name} — no pude analizarla visualmente en este entorno]`
      }
      if (a.type.startsWith("video/")) {
        return `[VÍDEO ADJUNTO: ${a.name} (${a.type}, ${formatSize(a.dataUrl)})]`
      }
      return `[ARCHIVO ADJUNTO: ${a.name} (${a.type})]`
    })
  )
  return notes.join("\n")
}

// ------------------------------------------------------------
// Parser de acciones JSON
// ------------------------------------------------------------

/** Extrae el array de acciones si la respuesta del modelo es un JSON de acciones. */
function parseActions(text: string): CopilotAction[] | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  // Quitar fences de markdown si el modelo las añadió
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/, "")
    .trim()
  const candidates = [unfenced]
  const first = unfenced.indexOf("{")
  const last = unfenced.lastIndexOf("}")
  if (first >= 0 && last > first) candidates.push(unfenced.slice(first, last + 1))

  for (const candidate of candidates) {
    try {
      const obj = JSON.parse(candidate) as { actions?: unknown }
      if (!obj || !Array.isArray(obj.actions)) continue
      const actions: CopilotAction[] = []
      for (const raw of obj.actions) {
        const a = raw as { tool?: unknown; params?: unknown }
        if (typeof a?.tool !== "string") continue
        const params =
          a.params && typeof a.params === "object" && !Array.isArray(a.params)
            ? (a.params as Record<string, unknown>)
            : {}
        actions.push({ tool: a.tool, params })
      }
      if (actions.length === 0) continue
      return actions.slice(0, 6)
    } catch {
      // No era JSON: siguiente candidato
    }
  }
  return null
}

/** JSON con claves ordenadas: firma estable de una acción (para detectar repeticiones). */
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`)
      .join(",")}}`
  }
  return JSON.stringify(value) ?? "null"
}

/** true si el texto completo es un objeto JSON (sin acciones válidas). */
function isJsonObject(text: string): boolean {
  const t = text.trim()
  if (!t.startsWith("{") || !t.endsWith("}")) return false
  try {
    const v = JSON.parse(t) as unknown
    return !!v && typeof v === "object" && !Array.isArray(v)
  } catch {
    return false
  }
}

/** Respuesta de respaldo si se agotó el loop o el tiempo sin texto final del modelo. */
function buildFallbackReply(actions: { tool: string; ok: boolean; summary: string }[]): string {
  if (actions.length === 0) {
    return "Procesé tu solicitud, pero no hubo acciones que ejecutar. ¿Quieres que haga algo concreto?"
  }
  const lines = actions.map((a) => `- ${a.ok ? "Hecho" : "Falló"} (${a.tool}): ${a.summary}`)
  return `Ejecuté las acciones sobre la plataforma:\n${lines.join("\n")}`
}

// ------------------------------------------------------------
// POST /api/admin/copilot
// ------------------------------------------------------------

export async function POST(req: Request) {
  try {
    if (!(await isAdminRequest(req))) throw new ApiError(401, "No autorizado")

    const { messages, attachments } = parseBody(await req.json().catch(() => null))

    // Contexto de adjuntos: se añaden como notas al último mensaje del titular
    const context: ChatMessage[] = messages.map((m) => ({ ...m }))
    if (attachments.length > 0) {
      const notes = await buildAttachmentNotes(attachments)
      if (notes) {
        const last = context[context.length - 1]
        context[context.length - 1] = { ...last, content: `${last.content}\n\n${notes}` }
      }
    }

    const startedAt = Date.now()
    const executed: { tool: string; ok: boolean; summary: string }[] = []
    // Acciones ya ejecutadas en esta solicitud: si el modelo repite el mismo
    // JSON, no se vuelve a escribir en la BD (evita servicios duplicados).
    const executedSignatures = new Set<string>()
    let reply = ""

    for (let i = 0; i < MAX_ITERATIONS; i++) {
      // Guardia de tiempo: si ya casi agotamos el presupuesto, cerramos con el resumen
      if (Date.now() - startedAt > TIME_BUDGET_MS) break

      let output: string
      try {
        output = await oracleCompleteWith(COPILOT_SYSTEM_PROMPT, context, { maxTokens: MAX_TOKENS })
      } catch (e) {
        // Motor de IA caído: si ya se ejecutaron acciones, se reportan los resultados
        // reales; si no, error claro (503) para que el titular reintente.
        console.error("[copilot] motor de IA no disponible:", e instanceof Error ? e.message : e)
        if (executed.length > 0) {
          reply = buildFallbackReply(executed)
          break
        }
        throw new ApiError(503, "El motor de IA no responde en este momento. Intenta de nuevo en unos segundos.")
      }
      const actions = parseActions(output)

      if (!actions) {
        // Respuesta final en lenguaje natural. Si el modelo devolvió un JSON
        // sin acciones válidas (p. ej. {"actions":[]}), no se muestra el JSON crudo.
        reply = isJsonObject(output) ? buildFallbackReply(executed) : output.trim() || buildFallbackReply(executed)
        break
      }

      // Ejecutar cada herramienta sobre la BD real
      context.push({ role: "assistant", content: output })
      const results: (ToolResult & { tool: string })[] = []
      for (const action of actions) {
        const signature = `${action.tool}:${stableStringify(action.params)}`
        let result: ToolResult
        if (executedSignatures.has(signature)) {
          result = { ok: false, summary: `Acción repetida ignorada: «${action.tool}» ya se ejecutó en esta solicitud.` }
        } else if (executed.length >= MAX_TOTAL_ACTIONS) {
          result = { ok: false, summary: `Límite de ${MAX_TOTAL_ACTIONS} acciones por solicitud alcanzado; no se ejecutó «${action.tool}».` }
        } else {
          executedSignatures.add(signature)
          result = await executeTool(action.tool, action.params)
        }
        executed.push({ tool: action.tool, ok: result.ok, summary: result.summary })
        results.push({
          tool: action.tool,
          ok: result.ok,
          summary: result.summary,
          ...(result.data !== undefined ? { data: result.data } : {}),
        })
      }

      // Si ya no queda tiempo para otra vuelta del modelo, cerramos con el resumen
      if (Date.now() - startedAt > TIME_BUDGET_MS) {
        reply = buildFallbackReply(executed)
        break
      }

      // Devolver los resultados al modelo para que redacte la respuesta final
      context.push({
        role: "user",
        content:
          "RESULTADO DE HERRAMIENTAS: " +
          JSON.stringify(results) +
          ". Redacta ahora la respuesta final para el titular en texto natural (español, markdown ligero), sin JSON.",
      })
    }

    if (!reply) reply = buildFallbackReply(executed)

    return Response.json({ reply, actions: executed })
  } catch (e) {
    return handleApiError(e)
  }
}
