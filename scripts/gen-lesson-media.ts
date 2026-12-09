// ============================================================
// GENERADOR DE VÍDEOS DE LECCIÓN (desarrollo / seed)
// ------------------------------------------------------------
// Los enlaces externos de muestra (Google bucket) devuelven 403 y
// eran películas enteras (158-170 MB) → el vídeo del aula nunca
// arrancaba. Este script genera, con ffmpeg, UN VÍDEO PROPIO por
// lección, optimizado para reproducción instantánea:
//
//   · 960x540 @ 24 fps, H.264 profile main, CRF 26  → ~0,5-1,5 MB
//   · -movflags +faststart → el átomo moov va AL PRINCIPIO del
//     archivo → el reproductor puede empezar sin bajar el resto.
//   · Portada (poster) extraída del propio vídeo.
//
// Uso:  bun run scripts/gen-lesson-media.ts [soloPrimerN]
// Salida: .data/media/lessons/{id}.mp4 + .data/media/posters/{id}.jpg
// y actualiza lesson.videoUrl / lesson.poster en la base de datos.
// ============================================================

import { mkdirSync, writeFileSync, existsSync, statSync } from "node:fs"
import { spawn } from "node:child_process"
import { db } from "../src/lib/db"

const DUR = 45 // segundos por lección
const FONT_SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
const FONT_SANS_B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
const FONT_SERIF_B = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"

const TXT_DIR = "/tmp/alqemia-txt"
const OUT_DIR = ".data/media/lessons"
const POSTER_DIR = ".data/media/posters"

/** Trocea un título en ≤3 líneas de ≤30 caracteres. */
function wrapTitle(title: string): string[] {
  const words = title.split(/\s+/)
  const lines: string[] = []
  let cur = ""
  for (const w of words) {
    if ((cur + " " + w).trim().length > 30 && cur) {
      lines.push(cur)
      cur = w
    } else {
      cur = (cur + " " + w).trim()
    }
  }
  if (cur) lines.push(cur)
  return lines.slice(0, 3)
}

function run(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "ignore", "pipe"] })
    let err = ""
    p.stderr.on("data", (d) => {
      err += d.toString()
    })
    p.on("error", reject)
    p.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}: ${err.slice(-400)}`))))
  })
}

async function main() {
  const onlyFirst = process.argv[2] ? Number(process.argv[2]) : Infinity

  const lessons = await db.lesson.findMany({
    orderBy: [{ courseId: "asc" }, { order: "asc" }],
    select: { id: true, title: true, order: true, course: { select: { title: true } } },
  })

  mkdirSync(TXT_DIR, { recursive: true })
  mkdirSync(OUT_DIR, { recursive: true })
  mkdirSync(POSTER_DIR, { recursive: true })

  const targets = lessons
    .slice(0, Number.isFinite(onlyFirst) ? onlyFirst : lessons.length)
    .filter((l) => !existsSync(`${OUT_DIR}/${l.id}.mp4`))

  console.log(`Generando ${targets.length} de ${lessons.length} lecciones (${DUR} s c/u)…`)

  let done = 0
  const CONC = 2 // núcleos disponibles
  let cursor = 0
  let failure: unknown = null

  async function worker() {
    while (cursor < targets.length && !failure) {
      const l = targets[cursor++]
      const id = l.id
      const course = l.course.title.toUpperCase().slice(0, 34)
      const lines = wrapTitle(l.title)
      const titleY = 300 - lines.length * 29 // centra el bloque del título

      const tBrand = `${TXT_DIR}/${id}-brand.txt`
      const tCourse = `${TXT_DIR}/${id}-course.txt`
      const tTitle = `${TXT_DIR}/${id}-title.txt`
      writeFileSync(tBrand, "A L Q E M I A")
      writeFileSync(tCourse, course)
      writeFileSync(tTitle, lines.join("\n"))

      const src =
        `gradients=s=960x540:r=24:d=${DUR}:n=4:speed=0.045:` +
        "c0=0x0A0A10:c1=0x191308:c2=0x0E0C08:c3=0x2B2213"

      const vf =
        "format=yuv420p,vignette=PI/5," +
        `drawtext=fontfile=${FONT_SANS}:textfile=${tBrand}:fontcolor=0xC9A94E:fontsize=15:x=48:y=44,` +
        `drawtext=fontfile=${FONT_SANS}:textfile=${tCourse}:fontcolor=0x73737E:fontsize=13:x=w-tw-48:y=48,` +
        `drawbox=x=444:y=${titleY - 30}:w=72:h=3:color=0xD4A24C@1:t=fill,` +
        `drawtext=fontfile=${FONT_SERIF_B}:textfile=${tTitle}:fontcolor=0xF5F2EA:fontsize=40:x=(w-text_w)/2:y=${titleY}:line_spacing=14,` +
        `drawtext=fontfile=${FONT_SANS}:textfile=${tCourse}:fontcolor=0xB08D4A:fontsize=15:x=(w-text_w)/2:y=412,` +
        "drawbox=x=0:y=528:w=960:h=12:color=0x13131A@1:t=fill," +
        `drawbox=x=0:y=528:w='960*t/${DUR}':h=12:color=0xD4A24C@1:t=fill`

      const af =
        "[1:a][2:a][3:a]amix=inputs=3:duration=first," +
        "lowpass=f=700,volume=0.035,tremolo=f=0.25:d=0.85," +
        "aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=mono[a]"

      try {
        await run("ffmpeg", [
          "-y", "-hide_banner", "-loglevel", "error",
          "-f", "lavfi", "-i", src,
          "-f", "lavfi", "-i", `sine=f=110:d=${DUR}`,
          "-f", "lavfi", "-i", `sine=f=220:d=${DUR}`,
          "-f", "lavfi", "-i", `sine=f=330:d=${DUR}`,
          "-filter_complex", `[0:v]${vf}[v];${af}`,
          "-map", "[v]", "-map", "[a]",
          "-c:v", "libx264", "-profile:v", "main", "-preset", "veryfast",
          "-crf", "26", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
          "-c:a", "aac", "-b:a", "32k", "-ar", "44100", "-ac", "1",
          "-t", String(DUR),
          `${OUT_DIR}/${id}.mp4`,
        ])
        // Poster: fotograma a los 3 s del vídeo ya generado
        await run("ffmpeg", [
          "-y", "-hide_banner", "-loglevel", "error",
          "-ss", "3", "-i", `${OUT_DIR}/${id}.mp4`,
          "-frames:v", "1", "-q:v", "4",
          `${POSTER_DIR}/${id}.jpg`,
        ])
        done++
        const size = statSync(`${OUT_DIR}/${id}.mp4`).size
        console.log(`  [${done}/${targets.length}] ${l.title} — ${(size / 1024).toFixed(0)} KB`)
      } catch (e) {
        failure = e
        console.error(`FALLO «${l.title}»:`, e)
      }
    }
  }

  await Promise.all(Array.from({ length: CONC }, () => worker()))
  if (failure) throw failure

  // ---- Actualizar la base de datos ----
  for (const l of lessons) {
    if (!existsSync(`${OUT_DIR}/${l.id}.mp4`)) continue
    await db.lesson.update({
      where: { id: l.id },
      data: {
        videoUrl: `/api/media/lessons/${l.id}.mp4`,
        poster: `/api/media/posters/${l.id}.jpg`,
      },
    })
  }
  console.log(`BD actualizada: ${lessons.length} lecciones → /api/media/lessons/{{id}}.mp4`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
