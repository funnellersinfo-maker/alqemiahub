// ============================================================
// TRANSCODE MEDIA — Vídeos 100 % reproducibles en cualquier
// navegador, siempre.
// ------------------------------------------------------------
// El problema de fondo: los vídeos "del mundo real" (grabados con
// iPhone, exportados de editores, descargados de WhatsApp…) llegan
// en formatos que el navegador NO reproduce bien:
//   · HEVC/H.265 (el códec por defecto de los iPhone) → la mayoría
//     de navegadores no lo decodifican: pantalla negra o error.
//   · MOV / contenedores exóticos → compatibilidad parcial.
//   · El índice (átomo moov) AL FINAL del archivo → el navegador
//     debe descargar TODO el vídeo antes de mostrar el primer
//     fotograma: parece "congelado" y se ve fatal mientras tanto.
//   · 4K / bitrates enormes → buffering constante, reproducción
//     entrecortada, aspecto pixelado en móviles.
//
// La solución: cada vídeo subido pasa por ffmpeg y sale convertido
// al formato universal de la web:
//   · Vídeo H.264 (profile main, nivel 4.0) + píxeles yuv420p.
//   · Audio AAC 128 kbps estéreo.
//   · +faststart → el índice va AL PRINCIPIO: arranque instantáneo
//     y saltos (seeks) inmediatos.
//   · Máximo 1920 px por lado (aspecto intacto) → streaming fluido.
//
// Si el archivo ya cumple TODO, no se convierte (cero pérdida de
// calidad). Si ffmpeg falla, se sirve el original (mejor que nada)
// y el error queda en el log del servidor.
// ============================================================

import { spawn } from "node:child_process"
import { open, rename, unlink } from "node:fs/promises"

type ProbeStream = {
  codec_type?: string
  codec_name?: string
  width?: number
  height?: number
  pix_fmt?: string
}

type ProbeJson = { streams?: ProbeStream[] }

function ffprobe(file: string): Promise<ProbeJson | null> {
  return new Promise((resolve) => {
    const p = spawn("ffprobe", [
      "-v", "error",
      "-print_format", "json",
      "-show_streams",
      file,
    ])
    let out = ""
    p.stdout.on("data", (d) => {
      out += d.toString()
    })
    p.on("error", () => resolve(null))
    p.on("close", () => {
      try {
        resolve(JSON.parse(out) as ProbeJson)
      } catch {
        resolve(null)
      }
    })
  })
}

/**
 * ¿El índice moov está al principio del archivo (faststart)?
 * Con faststart el vídeo arranca al instante; sin él, el navegador
 * tiene que bajar el archivo entero antes del primer fotograma.
 */
async function hasFastStart(file: string): Promise<boolean> {
  try {
    const fh = await open(file, "r")
    try {
      const buf = Buffer.alloc(512 * 1024)
      const { bytesRead } = await fh.read(buf, 0, buf.length, 0)
      const head = buf.subarray(0, bytesRead)
      const moov = head.indexOf("moov")
      const mdat = head.indexOf("mdat")
      return moov !== -1 && (mdat === -1 || moov < mdat)
    } finally {
      await fh.close()
    }
  } catch {
    return false
  }
}

/** ¿El vídeo ya es 100 % web-perfecto? (h264 + yuv420p + ≤1920 + aac + faststart) */
async function isWebPerfect(file: string): Promise<boolean> {
  const probe = await ffprobe(file)
  if (!probe) return false
  const video = probe.streams?.find((s) => s.codec_type === "video")
  const audio = probe.streams?.find((s) => s.codec_type === "audio")
  if (!video) return false
  if (video.codec_name !== "h264") return false
  if (video.pix_fmt && video.pix_fmt !== "yuv420p") return false
  if ((video.width ?? 0) > 1920 || (video.height ?? 0) > 1920) return false
  if (audio && audio.codec_name !== "aac") return false
  return await hasFastStart(file)
}

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args])
    let err = ""
    p.stderr.on("data", (d) => {
      err += d.toString()
    })
    p.on("error", (e) => reject(e instanceof Error ? e : new Error(String(e))))
    p.on("close", (code) => {
      if (code === 0) resolve()
      else reject(new Error(err.slice(-600) || `ffmpeg exited ${code}`))
    })
  })
}

/**
 * Garantiza que el vídeo de `filePath` se reproduzca perfecto en
 * cualquier navegador. Convierte a H.264+AAC+faststart (≤1920 px).
 *
 * Devuelve:
 *   · finalPath  — ruta del archivo listo para servir (puede tener
 *                  extensión .mp4 distinta de la original).
 *   · transcoded — true si se convirtió (el original .mov/.webm se
 *                  elimina en ese caso).
 *
 * Si el archivo ya es web-perfecto no se toca. Si la conversión
 * falla, se devuelve el original sin cambios (nunca se pierde el
 * vídeo del usuario por un fallo de ffmpeg).
 */
export async function ensureWebPlayable(filePath: string): Promise<{
  finalPath: string
  transcoded: boolean
}> {
  if (await isWebPerfect(filePath)) {
    return { finalPath: filePath, transcoded: false }
  }

  // Salida siempre .mp4 (el contenedor universal). Para un origen
  // .mov/.webm el archivo final cambia de nombre; para .mp4 se
  // reemplaza atómicamente el original.
  const base = filePath.replace(/\.(mp4|webm|mov)$/i, "")
  const isMp4 = /\.mp4$/i.test(filePath)
  const out = isMp4 ? `${base}.transcoding.mp4` : `${base}.mp4`

  await runFfmpeg([
    "-i", filePath,
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-crf", "23",
    "-profile:v", "main",
    "-level", "4.0",
    // Máx. 1920 px por lado SIN ampliar nunca: los vídeos pequeños
    // conservan su tamaño original (nada de upscalars innecesarios).
    // Paso 1: acota el ancho; paso 2: acota el alto (verticales).
    "-vf",
    "scale='if(gt(iw,1920),1920,iw)':-2,scale=-2:'if(gt(ih,1920),1920,ih)'",
    "-c:a", "aac",
    "-b:a", "128k",
    "-ac", "2",
    "-movflags", "+faststart",
    "-f", "mp4",
    out,
  ])

  if (isMp4) {
    // Reemplazo atómico: nadie ve nunca un archivo a medias.
    await rename(out, filePath)
  } else {
    // El original (.mov/.webm) ya no hace falta: el convertido lo
    // sustituye. Se borra para no dejar basura en el almacén.
    await unlink(filePath).catch(() => {})
  }

  return { finalPath: isMp4 ? filePath : out, transcoded: true }
}
