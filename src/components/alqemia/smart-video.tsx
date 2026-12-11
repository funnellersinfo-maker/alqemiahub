"use client"

// ============================================================
// SMART VIDEO — Reproductor HD "a prueba de cualquier tamaño"
// ------------------------------------------------------------
// REGLA Nº1 (leída por encima de todo): el <video> NUNCA se
// remonta mientras se reproduce. Ninguna lógica interna (descargas,
// reintentos, cambios de fuente) puede destruir el elemento que el
// usuario está viendo: eso era lo que provocaba el bug clásico
// "el vídeo se para al segundo y no vuelve a reproducirse" (la
// descarga de fondo terminaba, cambiaba el key y React destruía el
// reproductor activo, dejando uno nuevo en pausa).
//   · Fuente SIEMPRE directa (streaming con Range/206 del backend,
//     archivos propios pequeños y verificados). Sin swaps, sin
//     blobs a mitad de reproducción.
//   · Nunca escala el vídeo por encima de su resolución nativa
//     (un vídeo de 640 px se muestra a lo sumo a 640 px).
//   · Los verticales quedan acotados al ~72 % de la altura de la
//     ventana, centrados con fondo negro.
//   · playsInline (iOS) + poster (portada).
//   · offline=true → BÓVEDA SIN INTERNET: botón "Descargar" que
//     guarda el vídeo completo en el dispositivo (Cache Storage);
//     el resto del reproductor no se toca.
//   · Si de verdad hay un error de red → tarjeta de error con
//     botón "Reintentar" EXPLÍCITO (remonte solo a petición del
//     usuario, jamás automático ni en plena reproducción).
// ============================================================

import { useRef, useState, type SyntheticEvent } from "react"
import { AlertTriangle, Check, CloudDownload, Loader2, RotateCcw, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { useOfflineMedia } from "@/hooks/use-offline-media"

function formatBytes(n: number): string {
  if (n >= 1024 * 1024 * 1024) return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${n} B`
}

/** Barra de la bóveda offline (bajo el reproductor). */
function OfflineVaultBar({
  vault,
}: {
  vault: ReturnType<typeof useOfflineMedia>
}) {
  if (vault.state === "unsupported") return null

  if (vault.state === "downloading") {
    return (
      <div className="mt-2 rounded-xl border border-gold/25 bg-gold/5 p-2.5" role="status" aria-label="Descargando vídeo para ver sin conexión">
        <div className="flex items-center justify-between gap-3 text-[11px]">
          <span className="flex min-w-0 items-start gap-1.5 text-zinc-300">
            <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin text-gold" aria-hidden />
            <span className="min-w-0 leading-snug">Descargando para ver sin internet…</span>
          </span>
          <span className="shrink-0 font-semibold tabular-nums text-gold-bright">
            {vault.progress > 0 ? `${vault.progress}%` : formatBytes(vault.bytes)}
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-gold-deep to-gold-bright transition-all duration-200"
            style={{ width: `${Math.max(vault.progress, 3)}%` }}
          />
        </div>
        <p className="mt-1 text-[10px] text-zinc-500">
          {formatBytes(vault.bytes)} · puedes seguir navegando mientras baja
        </p>
      </div>
    )
  }

  if (vault.state === "ready") {
    return (
      <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3 py-2">
        <span className="flex min-w-0 items-start gap-1.5 text-[11px] font-medium leading-snug text-emerald-300">
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="min-w-0">Disponible sin conexión — se reproduce al instante</span>
        </span>
        <button
          type="button"
          onClick={() => void vault.remove()}
          className="shrink-0 rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
          aria-label="Borrar la descarga y liberar espacio"
          title="Borrar descarga"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={() =>
        void vault.download().then((ok) => {
          if (!ok) toast.error("No se pudo descargar el vídeo ahora")
        })
      }
      className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2.5 text-[11px] font-semibold text-zinc-300 transition-all hover:border-gold/40 hover:bg-gold/5 hover:text-gold-bright focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
    >
      <CloudDownload className="h-4 w-4 text-gold" aria-hidden />
      Descargar para ver sin internet
    </button>
  )
}

export function SmartVideo({
  src,
  poster,
  className,
  videoClassName,
  offline,
}: {
  src: string
  /** Portada (imagen) que se ve antes de dar a reproducir */
  poster?: string | null
  /** Clases del contenedor exterior (fondo negro, redondees…) */
  className?: string
  /** Clases extra para el propio <video> */
  videoClassName?: string
  /** Muestra la bóveda offline (descarga para ver sin internet) */
  offline?: boolean
}) {
  // null = aún sin metadatos → ancho completo mientras carga la portada
  const [maxWidth, setMaxWidth] = useState<number | null>( null )
  const [failed, setFailed] = useState(false)
  /** Mensaje específico del fallo (códec no soportado, red…) */
  const [failReason, setFailReason] = useState("")
  // Solo para el botón manual "Reintentar": remonte EXplícito del
  // usuario, nunca automático ni durante la reproducción.
  const [attempt, setAttempt] = useState(0)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const vault = useOfflineMedia(offline ? src : null)

  function onMetadata(e: SyntheticEvent<HTMLVideoElement>) {
    const v = e.currentTarget
    const vw = v.videoWidth
    const vh = v.videoHeight
    if (!vw || !vh) return
    // 1) Nunca por encima de la resolución nativa (evita el pixelado).
    // 2) En verticales, acotar la altura al 72 % de la ventana.
    const maxH = typeof window === "undefined" ? 720 : window.innerHeight * 0.72
    const byHeight = (vw / vh) * maxH
    setMaxWidth(Math.max(160, Math.min(vw, byHeight)))
  }

  function onError() {
    // Salvaguarda: si el elemento ya está fuera del DOM (desmontaje
    // de React durante la navegación), ignorar el evento por completo
    // — no es un error real de reproducción.
    const v = videoRef.current
    if (v && !v.isConnected) return
    // Diagnóstico honesto: distinguir "códec no soportado" (vídeos
    // HEVC de iPhone en Chrome/Firefox) de un fallo de red genérico,
    // con la acción concreta para cada caso.
    const err = v?.error
    if (err && (err.code === MediaError.MEDIA_ERR_DECODE || err.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED)) {
      setFailReason(
        "Tu navegador no puede decodificar el formato de este vídeo (típicamente HEVC de iPhone). Ábrelo en Safari o súbelo de nuevo exportado en H.264/MP4."
      )
    } else {
      setFailReason("")
    }
    setFailed(true)
  }

  function retry() {
    // Solo a petición del usuario: remonte limpio del <video>
    // (nueva petición Range al backend).
    setAttempt((a) => a + 1)
    setFailed(false)
  }

  if (failed) {
    return (
      <div
        className={cn(
          "relative flex aspect-video w-full items-center justify-center bg-black",
          className
        )}
      >
        {poster ? (
          <img
            src={poster}
            alt=""
            aria-hidden
            className="absolute inset-0 h-full w-full object-cover opacity-40"
          />
        ) : null}
        <div className="relative z-10 flex flex-col items-center gap-3 px-4 text-center">
          <AlertTriangle className="h-8 w-8 text-gold" aria-hidden />
          <p className="text-sm font-medium text-zinc-200">
            {failReason || "No se pudo cargar el vídeo"}
          </p>
          <button
            type="button"
            onClick={retry}
            className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-4 py-2 text-xs font-semibold text-gold-bright transition-colors hover:bg-gold/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            Reintentar
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className={cn("w-full", className)}>
      <div className="relative flex w-full justify-center bg-black">
        <video
          // key SOLO cambia con el reintento manual del usuario. En
          // reproducción normal el elemento es estable de principio
          // a fin: nadie lo destruye a mitad (el bug del "se para al
          // segundo" venía justo de aquí).
          key={attempt}
          ref={videoRef}
          controls
          playsInline
          // Archivos propios pequeños (~1 MB): precarga completa para
          // que el buffer se llene al instante y el vídeo sea inmune
          // a cortes de red. Externos: solo metadatos.
          preload={src.startsWith("/api/media/") ? "auto" : "metadata"}
          src={src}
          poster={poster || undefined}
          onLoadedMetadata={onMetadata}
          onError={onError}
          style={{ width: "100%", maxWidth: maxWidth ?? "100%", maxHeight: "78vh" }}
          className={cn("h-auto bg-black", videoClassName)}
        />
      </div>
      {offline ? <OfflineVaultBar vault={vault} /> : null}
    </div>
  )
}
