"use client"

// ============================================================
// ADMIN — BANNERS DEL PORTAL DE ALIADOS
// Banners de marketing que ven los aliados al entrar a su portal:
// imagen (drag & drop, recorte centrado 21:9), vídeo (subida por
// trozos hasta 1,5 GB o enlace externo), botón de acción (CTA),
// orden del carrusel y visibilidad.
// ============================================================

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  FileVideo,
  Image as ImageIcon,
  ImagePlus,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react"
import { toast } from "sonner"

import type { PartnerBannerDTO } from "@/lib/types"
import { uploadImageAsAdmin, uploadVideoChunked } from "@/lib/media-client"
import { compressImageToBlob, MAX_UPLOAD_BYTES } from "@/lib/image-utils"
import { cn } from "@/lib/utils"
import { adminFetch, isLockedError } from "@/components/alqemia/admin/admin-fetch"
import {
  ALIADOS_QK,
  LockedNotice,
  QueryErrorView,
  cleanMediaUrl,
} from "@/components/alqemia/admin/aliados-shared"
import { EmptyState } from "@/components/alqemia/empty-state"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"

// ============================================================
// Constantes y utilidades
// ============================================================

/** Límite ~400 KB tras comprimir la imagen. */
const MAX_IMAGE_BYTES = 400 * 1024

/** Tope por vídeo: 1,5 GB (subida por trozos, sin límite de petición). */
const MAX_VIDEO_BYTES = 1.5 * 1024 * 1024 * 1024
const VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"])
const EXT_FOR_TYPE: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
}
const VIDEO_ACCEPT = "video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"

type BannersPayload = { banners: PartnerBannerDTO[] }

function isInternalMedia(url: string): boolean {
  return url.startsWith("/api/media/")
}

/** ¿La URL apunta a un vídeo reproducible en un <video>? */
function isDirectVideoUrl(url: string): boolean {
  return isInternalMedia(url) || /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url)
}

function isCtaUrl(url: string): boolean {
  return url.startsWith("/") || /^https?:\/\//.test(url)
}

/** Vista previa: <video> para archivos, iframe para YouTube, enlace para el resto. */
function VideoPreview({ url, title, poster }: { url: string; title: string; poster?: string | null }) {
  if (isDirectVideoUrl(url)) {
    return (
      <video
        src={url}
        poster={poster ?? undefined}
        controls
        playsInline
        preload="metadata"
        className="aspect-[21/9] max-h-[22rem] w-full bg-black object-contain"
        aria-label={title}
      />
    )
  }
  const yt = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/i.exec(url)
  if (yt) {
    return (
      <div className="relative w-full" style={{ aspectRatio: "16 / 9" }}>
        <iframe
          src={`https://www.youtube.com/embed/${yt[1]}`}
          title={title}
          className="absolute inset-0 h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          loading="lazy"
        />
      </div>
    )
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="flex items-center gap-3 px-4 py-4 text-sm font-medium text-gold-bright transition-colors hover:text-gold"
    >
      <FileVideo className="h-5 w-5 shrink-0" aria-hidden />
      <span className="truncate">{url}</span>
      <ExternalLink className="ml-auto h-4 w-4 shrink-0" aria-hidden />
    </a>
  )
}

function BannersSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-5 w-56" />
          <Skeleton className="h-3 w-72 max-w-full" />
        </div>
        <Skeleton className="h-10 w-36 rounded-md" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-80 rounded-2xl" />
        ))}
      </div>
    </div>
  )
}

// ============================================================
// Tarjeta de banner (vista previa + visibilidad + orden + acciones)
// ============================================================

function BannerCard({
  banner,
  index,
  total,
  busy,
  onEdit,
  onToggle,
  onDelete,
  onMove,
}: {
  banner: PartnerBannerDTO
  index: number
  total: number
  /** Hay una mutación en curso sobre este banner */
  busy: boolean
  onEdit: () => void
  onToggle: (active: boolean) => void
  onDelete: () => void
  onMove: (direction: -1 | 1) => void
}) {
  const hasVideo = Boolean(banner.videoUrl)

  return (
    <Card className="gap-0 overflow-hidden rounded-2xl p-0">
      {/* Medio (vídeo > imagen > placeholder) */}
      <div className="relative aspect-[21/9] w-full overflow-hidden border-b border-zinc-800/70 bg-zinc-950/80">
        {hasVideo ? (
          <video
            src={banner.videoUrl ?? undefined}
            poster={banner.imageUrl ?? undefined}
            controls
            playsInline
            preload="metadata"
            className="h-full w-full object-cover"
            aria-label={`Vídeo del banner ${banner.title}`}
          />
        ) : banner.imageUrl ? (
          <img
            src={banner.imageUrl}
            alt={`Imagen del banner ${banner.title}`}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-zinc-600">
            <ImageIcon className="h-7 w-7" aria-hidden />
            <span className="text-xs">Sin imagen ni vídeo</span>
          </div>
        )}
        {hasVideo && (
          <span className="pointer-events-none absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-gold-bright">
            <FileVideo className="h-3 w-3" aria-hidden /> Vídeo
          </span>
        )}
        {!banner.active && (
          <Badge className="absolute left-2 top-2 rounded-full border border-zinc-600 bg-black/70 text-[10px] font-bold uppercase tracking-wide text-zinc-300">
            Inactivo
          </Badge>
        )}
      </div>

      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h4 className="truncate font-semibold leading-tight text-zinc-100">{banner.title}</h4>
            {banner.subtitle ? (
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-400">{banner.subtitle}</p>
            ) : (
              <p className="mt-1 text-xs text-zinc-600">Sin subtítulo</p>
            )}
          </div>
          <Switch
            checked={banner.active}
            disabled={busy}
            onCheckedChange={onToggle}
            aria-label={`Banner «${banner.title}» visible en el portal`}
            className="mt-0.5 data-[state=checked]:bg-gold"
          />
        </div>

        {/* Botón de acción */}
        {banner.ctaLabel ? (
          <div className="flex items-center gap-2 rounded-lg border border-gold/30 bg-gold/10 px-2.5 py-1.5 text-xs">
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden />
            <span className="truncate font-semibold text-gold-bright">{banner.ctaLabel}</span>
            {banner.ctaUrl ? (
              <span className="ml-auto hidden truncate font-mono text-[10px] text-zinc-500 sm:inline">
                {banner.ctaUrl}
              </span>
            ) : null}
          </div>
        ) : null}

        {/* Orden y acciones */}
        <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800/70 pt-3">
          <span className="mr-1 text-[11px] tabular-nums text-zinc-600">#{banner.order}</span>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-8 w-8 border-zinc-800 hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
            disabled={busy || index === 0}
            onClick={() => onMove(-1)}
            aria-label="Subir banner en el orden del carrusel"
            title="Subir en el orden"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-8 w-8 border-zinc-800 hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
            disabled={busy || index === total - 1}
            onClick={() => onMove(1)}
            aria-label="Bajar banner en el orden del carrusel"
            title="Bajar en el orden"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden />
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            className="ml-auto h-8 px-3 text-xs hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
            onClick={onEdit}
          >
            <Pencil aria-hidden /> Editar
          </Button>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="outline"
                aria-label={`Eliminar banner ${banner.title}`}
                title="Eliminar banner"
                className="h-8 w-8 border-zinc-800 text-red-400 hover:bg-red-500/10 hover:text-red-300"
                disabled={busy}
              >
                {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Eliminar el banner «{banner.title}»?</AlertDialogTitle>
                <AlertDialogDescription>
                  Dejará de mostrarse a los aliados en su portal. Esta acción no se puede deshacer.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction className="bg-red-600 text-white hover:bg-red-700" onClick={onDelete}>
                  Eliminar
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </Card>
  )
}

// ============================================================
// Editor de banner (crear / editar) — imagen drag & drop + vídeo
// ============================================================

function BannerDialog({ banner, onClose }: { banner: PartnerBannerDTO | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const isEdit = banner !== null

  // --- Textos ---
  const [title, setTitle] = useState(banner?.title ?? "")
  const [subtitle, setSubtitle] = useState(banner?.subtitle ?? "")

  // --- Imagen (URL limpia para la BD + URL firmada para la vista previa) ---
  const [imageUrl, setImageUrl] = useState(() => (banner?.imageUrl ? cleanMediaUrl(banner.imageUrl) : ""))
  const [imagePreview, setImagePreview] = useState<string | null>(banner?.imageUrl ?? null)
  const [imageTouched, setImageTouched] = useState(false)
  const [processingImage, setProcessingImage] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const imageInputRef = useRef<HTMLInputElement>(null)

  // --- Vídeo (archivo del almacén o enlace externo https://) ---
  const initialVideo = banner?.videoUrl ?? ""
  const initialExternal = initialVideo && !isInternalMedia(initialVideo) ? initialVideo : ""
  const [videoUrl, setVideoUrl] = useState(() => cleanMediaUrl(initialVideo))
  const [videoPreview, setVideoPreview] = useState<string | null>(initialVideo || null)
  const [videoTouched, setVideoTouched] = useState(false)
  const [externalUrl, setExternalUrl] = useState(initialExternal)
  const [videoProgress, setVideoProgress] = useState<number | null>(null)
  const [videoFileName, setVideoFileName] = useState("")
  const videoAbortRef = useRef<AbortController | null>(null)
  const videoInputRef = useRef<HTMLInputElement>(null)
  const uploadingVideo = videoProgress !== null

  // --- CTA y visibilidad ---
  const [ctaLabel, setCtaLabel] = useState(banner?.ctaLabel ?? "")
  const [ctaUrl, setCtaUrl] = useState(banner?.ctaUrl ?? "")
  const [active, setActive] = useState(banner?.active ?? true)

  // Cancela la subida en curso si el diálogo se desmonta
  useEffect(() => {
    return () => {
      videoAbortRef.current?.abort()
    }
  }, [])

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ALIADOS_QK.banners })
  }

  const saveMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      isEdit && banner
        ? adminFetch<{ banner: PartnerBannerDTO }>(`/api/admin/aliados/banners/${banner.id}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : adminFetch<{ banner: PartnerBannerDTO }>("/api/admin/aliados/banners", {
            method: "POST",
            body: JSON.stringify(payload),
          }),
    onSuccess: () => {
      invalidate()
      toast.success(isEdit ? "Banner actualizado" : "Banner creado")
      onClose()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const saving = saveMutation.isPending
  const imageDisplay = imagePreview
  const formLocked = saving || processingImage || uploadingVideo

  // ---------- Imagen ----------

  /** Pipeline único de imagen: lo usan el selector de archivos y el drag & drop. */
  async function processImageFile(file: File) {
    if (!file.type.startsWith("image/")) {
      toast.error("Sube una imagen (JPG, PNG o WebP)")
      return
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error("La imagen supera los 8 MB")
      return
    }
    setProcessingImage(true)
    try {
      // Recorte centrado 21:9 + JPEG a ancho máx. 1600 (banner del portal)
      let blob = await compressImageToBlob(file, { maxWidth: 1600, aspect: 21 / 9, quality: 0.82 })
      if (blob.size > MAX_IMAGE_BYTES) {
        // Segundo intento más ligero antes de rendirnos
        blob = await compressImageToBlob(file, { maxWidth: 1280, aspect: 21 / 9, quality: 0.72 })
      }
      if (blob.size > MAX_IMAGE_BYTES) {
        toast.error("La imagen supera los 400 KB tras comprimirla. Prueba con una más ligera.")
        return
      }
      const key = `banners/${crypto.randomUUID()}.jpg`
      const res = await uploadImageAsAdmin({ key, blob })
      setImageUrl(res.url)
      setImagePreview(res.signed ?? res.url)
      setImageTouched(true)
      toast.success("Imagen lista: guarda los cambios para publicarla")
    } catch (err) {
      // Mostrar el motivo real del servidor cuando exista (401, tamaño, red…)
      toast.error(err instanceof Error && err.message ? err.message : "No se pudo procesar la imagen")
    } finally {
      setProcessingImage(false)
    }
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (file) await processImageFile(file)
  }

  // ---------- Drag & drop (arrastrar y soltar desde la carpeta) ----------

  function onDragOverImage(e: DragEvent) {
    e.preventDefault()
    e.dataTransfer.dropEffect = "copy"
    if (!dragOver) setDragOver(true)
  }

  function onDragLeaveImage(e: DragEvent) {
    e.preventDefault()
    setDragOver(false)
  }

  function onDropImage(e: DragEvent) {
    e.preventDefault()
    setDragOver(false)
    if (processingImage || saving) return
    const file = e.dataTransfer?.files?.[0]
    if (file) void processImageFile(file)
  }

  function removeImage() {
    setImageUrl("")
    setImagePreview(null)
    setImageTouched(true)
  }

  // ---------- Vídeo ----------

  async function onVideoFile(file: File) {
    const type = (file.type || "").toLowerCase()
    if (!VIDEO_TYPES.has(type)) {
      toast.error("Formato no soportado: sube un archivo MP4, WebM o MOV")
      return
    }
    if (file.size > MAX_VIDEO_BYTES) {
      toast.error("El vídeo supera el máximo de 1,5 GB")
      return
    }
    if (uploadingVideo) return
    const ext = EXT_FOR_TYPE[type] ?? "mp4"
    const key = `banners/${crypto.randomUUID()}.${ext}`
    const ctrl = new AbortController()
    videoAbortRef.current = ctrl
    setVideoFileName(file.name)
    setVideoProgress(0)
    try {
      const res = await uploadVideoChunked({
        key,
        file,
        contentType: type,
        onProgress: setVideoProgress,
        signal: ctrl.signal,
      })
      // A la BD va la URL limpia; la firmada solo sirve para la vista previa
      setVideoUrl(res.url)
      setVideoPreview(res.signed ?? res.url)
      setVideoTouched(true)
      setExternalUrl("")
      toast.success("Vídeo subido: guarda los cambios para publicarlo")
    } catch (err) {
      if (!ctrl.signal.aborted) {
        toast.error(err instanceof Error ? err.message : "No se pudo subir el vídeo")
      }
    } finally {
      setVideoProgress(null)
      if (videoAbortRef.current === ctrl) videoAbortRef.current = null
    }
  }

  async function onVideoInput(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (file) await onVideoFile(file)
  }

  function cancelVideoUpload() {
    videoAbortRef.current?.abort()
  }

  /** Enlace externo (YouTube, https://…) sustituye al vídeo subido. */
  function onExternalUrl(value: string) {
    setExternalUrl(value)
    const v = value.trim()
    setVideoUrl(v)
    setVideoPreview(/^https?:\/\//.test(v) ? v : null)
    setVideoTouched(true)
  }

  function removeVideo() {
    setVideoUrl("")
    setVideoPreview(null)
    setExternalUrl("")
    setVideoTouched(true)
  }

  // ---------- Guardado ----------

  function buildPayload(): Record<string, unknown> | null {
    const t = title.trim()
    if (!t || t.length > 120) {
      toast.error("El título debe tener entre 1 y 120 caracteres")
      return null
    }
    if (!imageUrl && !videoUrl) {
      toast.error("Sube una imagen o un vídeo para el banner")
      return null
    }
    const video = videoUrl.trim()
    if (video && !isInternalMedia(video) && !/^https:\/\//.test(video)) {
      toast.error("El vídeo debe ser un archivo subido o un enlace https://")
      return null
    }
    const cta = ctaUrl.trim()
    if (cta && !isCtaUrl(cta)) {
      toast.error("El enlace del botón debe ser https://… o una ruta interna (/…)")
      return null
    }
    const payload: Record<string, unknown> = {
      title: t,
      subtitle: subtitle.trim(),
      ctaLabel: ctaLabel.trim() || null,
      ctaUrl: cta || null,
      active,
    }
    // Solo se envían los medios que cambiaron (no pisa los actuales al editar)
    if (imageTouched) payload.imageUrl = imageUrl || null
    if (videoTouched) payload.videoUrl = video || null
    return payload
  }

  function handleOpenChange(open: boolean) {
    if (!open && uploadingVideo) {
      toast.message("Espera a que termine la subida del vídeo o cancélala")
      return
    }
    if (!open) onClose()
  }

  function submit() {
    const payload = buildPayload()
    if (payload) saveMutation.mutate(payload)
  }

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className="thin-scrollbar max-h-[90vh] overflow-y-auto border-zinc-800 bg-zinc-950 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar banner" : "Nuevo banner"}</DialogTitle>
          <DialogDescription>
            Los banners se muestran en el carrusel del portal de aliados. Si lleva vídeo, el portal lo
            reproduce en lugar de la imagen.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* Textos */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="banner-title">Título</Label>
              <Input
                id="banner-title"
                value={title}
                maxLength={120}
                placeholder="Ej. Paquete de identidad visual"
                className="mt-2 border-zinc-800 bg-zinc-950/70"
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="banner-subtitle">Subtítulo</Label>
              <Input
                id="banner-subtitle"
                value={subtitle}
                maxLength={200}
                placeholder="Frase corta que acompaña al título"
                className="mt-2 border-zinc-800 bg-zinc-950/70"
                onChange={(e) => setSubtitle(e.target.value)}
              />
            </div>
          </div>

          {/* Imagen */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <Label>Imagen del banner</Label>
              {imagePreview ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-red-400 hover:bg-red-500/10 hover:text-red-300"
                  disabled={formLocked}
                  onClick={removeImage}
                >
                  <Trash2 className="mr-1 h-3.5 w-3.5" aria-hidden /> Quitar imagen
                </Button>
              ) : null}
            </div>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void onFile(e)}
              disabled={processingImage || saving}
            />
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              disabled={processingImage || saving}
              onDragOver={onDragOverImage}
              onDragLeave={onDragLeaveImage}
              onDrop={onDropImage}
              className={cn(
                "mt-2 block w-full cursor-pointer overflow-hidden rounded-xl border border-dashed transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50 disabled:cursor-not-allowed disabled:opacity-60",
                dragOver
                  ? "border-gold bg-gold/15 shadow-[0_0_30px_-8px_rgba(212,175,55,0.6)]"
                  : "border-zinc-700 bg-zinc-950/40 hover:border-gold/50 hover:bg-gold/5"
              )}
              aria-label="Imagen del banner: haz clic o arrastra una imagen aquí"
              data-drop-zone="banner"
            >
              {imageDisplay ? (
                <span className="relative block aspect-[21/9] w-full">
                  <img
                    src={imageDisplay}
                    alt="Vista previa de la imagen del banner"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  {(processingImage || dragOver) && (
                    <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/60">
                      {dragOver ? (
                        <>
                          <Upload className="h-6 w-6 text-gold" aria-hidden />
                          <span className="text-xs font-semibold text-gold-bright">
                            Suelta la imagen aquí
                          </span>
                        </>
                      ) : (
                        <Loader2 className="h-5 w-5 animate-spin text-gold" aria-hidden />
                      )}
                    </span>
                  )}
                </span>
              ) : (
                <span className="flex aspect-[21/9] w-full flex-col items-center justify-center gap-1.5 text-zinc-600">
                  {processingImage ? (
                    <Loader2 className="h-6 w-6 animate-spin text-gold" aria-hidden />
                  ) : dragOver ? (
                    <Upload className="h-6 w-6 text-gold" aria-hidden />
                  ) : (
                    <ImagePlus className="h-6 w-6" aria-hidden />
                  )}
                  <span
                    className={cn(
                      "text-xs font-medium",
                      dragOver ? "font-semibold text-gold-bright" : "text-zinc-400"
                    )}
                  >
                    {processingImage
                      ? "Procesando imagen…"
                      : dragOver
                        ? "Suelta la imagen aquí"
                        : "Haz clic o arrastra una imagen aquí"}
                  </span>
                </span>
              )}
            </button>
            <p className="mt-1.5 text-[11px] text-zinc-600">
              Recomendado: 1600×686 (21:9). Se recorta al centro y se comprime automáticamente.
            </p>
          </div>

          {/* Vídeo */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label>Vídeo (opcional)</Label>
              {videoPreview ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-red-400 hover:bg-red-500/10 hover:text-red-300"
                  disabled={formLocked}
                  onClick={removeVideo}
                >
                  <Trash2 className="mr-1 h-3.5 w-3.5" aria-hidden /> Quitar vídeo
                </Button>
              ) : null}
            </div>

            {videoPreview ? (
              <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
                <VideoPreview url={videoPreview} title="Vista previa del vídeo del banner" poster={imagePreview} />
              </div>
            ) : null}

            <input
              ref={videoInputRef}
              type="file"
              accept={VIDEO_ACCEPT}
              className="hidden"
              onChange={(e) => void onVideoInput(e)}
              disabled={uploadingVideo || saving}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="border-zinc-700 hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
                disabled={uploadingVideo || saving}
                onClick={() => videoInputRef.current?.click()}
              >
                {uploadingVideo ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <Upload aria-hidden />
                )}
                {videoPreview && !externalUrl ? "Reemplazar vídeo" : "Subir vídeo"}
              </Button>
              <span className="text-[11px] text-zinc-600">MP4, WebM o MOV · hasta 1,5 GB</span>
            </div>

            {uploadingVideo && (
              <div className="rounded-xl border border-gold/25 bg-gold/5 p-3">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="flex min-w-0 items-center gap-1.5 text-zinc-300">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-gold" aria-hidden />
                    <span className="truncate">{videoFileName || "Subiendo vídeo…"}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-gold-bright">{videoProgress}%</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-gold-deep to-gold-bright transition-all duration-200"
                    style={{ width: `${Math.max(videoProgress ?? 0, 4)}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-[10px] text-zinc-500">
                    Subida por trozos con reintento automático · puedes seguir rellenando el banner
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 shrink-0 px-2 text-xs text-red-400 hover:bg-red-500/10 hover:text-red-300"
                    onClick={cancelVideoUpload}
                  >
                    <XCircle className="mr-1 h-3.5 w-3.5" aria-hidden /> Cancelar
                  </Button>
                </div>
              </div>
            )}

            <div>
              <Label htmlFor="banner-video-url" className="text-xs text-zinc-400">
                O pega un enlace externo (YouTube, https://…)
              </Label>
              <div className="relative mt-1.5">
                <Link2
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                  aria-hidden
                />
                <Input
                  id="banner-video-url"
                  value={externalUrl}
                  placeholder="https://www.youtube.com/watch?v=…"
                  className="border-zinc-800 bg-zinc-950/70 pl-9 font-mono text-xs"
                  disabled={uploadingVideo || saving}
                  onChange={(e) => onExternalUrl(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Botón de acción */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="banner-cta-label">Texto del botón</Label>
              <Input
                id="banner-cta-label"
                value={ctaLabel}
                maxLength={60}
                placeholder="Ej. Ver servicio"
                className="mt-2 border-zinc-800 bg-zinc-950/70"
                onChange={(e) => setCtaLabel(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="banner-cta-url">Enlace del botón</Label>
              <Input
                id="banner-cta-url"
                value={ctaUrl}
                placeholder="/partners/servicio o https://…"
                className="mt-2 border-zinc-800 bg-zinc-950/70 font-mono text-xs"
                onChange={(e) => setCtaUrl(e.target.value)}
              />
              <p className="mt-1 text-[11px] text-zinc-600">Ruta interna (/…) o https://…</p>
            </div>
          </div>

          {/* Visibilidad */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2.5">
            <div>
              <p className="text-sm font-medium text-zinc-200">Visible en el portal</p>
              <p className="text-[11px] text-zinc-500">Los banners inactivos no se muestran a los aliados.</p>
            </div>
            <Switch
              checked={active}
              onCheckedChange={setActive}
              aria-label="Banner visible en el portal"
              className="data-[state=checked]:bg-gold"
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="border-zinc-700"
            disabled={saving}
            onClick={() => handleOpenChange(false)}
          >
            <X aria-hidden /> Cancelar
          </Button>
          <Button
            type="button"
            className="btn-gold font-semibold"
            disabled={formLocked}
            onClick={submit}
          >
            {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
            {isEdit ? "Guardar cambios" : "Crear banner"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ============================================================
// PESTAÑA BANNERS — vista principal
// ============================================================

export function AliadosBannersTab() {
  const queryClient = useQueryClient()
  const [editorOpen, setEditorOpen] = useState(false)
  // null = crear nuevo · string = editar ese banner
  const [editingId, setEditingId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ALIADOS_QK.banners,
    queryFn: () => adminFetch<BannersPayload>("/api/admin/aliados/banners"),
  })
  const banners = query.data?.banners ?? []
  const editing = editingId ? (banners.find((b) => b.id === editingId) ?? null) : null

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ALIADOS_QK.banners })
  }

  function openEditor(banner: PartnerBannerDTO | null) {
    setEditingId(banner?.id ?? null)
    setEditorOpen(true)
  }

  const updateMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown>; okMessage?: string }) =>
      adminFetch<{ banner: PartnerBannerDTO }>(`/api/admin/aliados/banners/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: (_res, vars) => {
      invalidate()
      if (vars.okMessage) toast.success(vars.okMessage)
    },
    onError: (err: Error) => toast.error(err.message),
    onSettled: () => setBusyId(null),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      adminFetch<{ ok: boolean }>(`/api/admin/aliados/banners/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate()
      toast.success("Banner eliminado")
    },
    onError: (err: Error) => toast.error(err.message),
    onSettled: () => setBusyId(null),
  })

  /** Intercambia el orden de dos banners contiguos (si coinciden, los separa). */
  const orderMutation = useMutation({
    mutationFn: async ({ a, b }: { a: PartnerBannerDTO; b: PartnerBannerDTO }) => {
      const orderA = b.order
      const orderB = a.order === b.order ? b.order + 1 : a.order
      await Promise.all([
        adminFetch(`/api/admin/aliados/banners/${a.id}`, {
          method: "PATCH",
          body: JSON.stringify({ order: orderA }),
        }),
        adminFetch(`/api/admin/aliados/banners/${b.id}`, {
          method: "PATCH",
          body: JSON.stringify({ order: orderB }),
        }),
      ])
    },
    onSuccess: () => {
      invalidate()
      toast.success("Orden del carrusel actualizado")
    },
    onError: (err: Error) => toast.error(err.message),
    onSettled: () => setBusyId(null),
  })

  function toggleActive(banner: PartnerBannerDTO, active: boolean) {
    setBusyId(banner.id)
    updateMutation.mutate({
      id: banner.id,
      body: { active },
      okMessage: active ? "Banner visible en el portal" : "Banner oculto del portal",
    })
  }

  function move(banner: PartnerBannerDTO, direction: -1 | 1) {
    const index = banners.findIndex((b) => b.id === banner.id)
    const other = banners[index + direction]
    if (index < 0 || !other) return
    setBusyId(banner.id)
    orderMutation.mutate({ a: banner, b: other })
  }

  function remove(banner: PartnerBannerDTO) {
    setBusyId(banner.id)
    deleteMutation.mutate(banner.id)
  }

  if (query.isLoading) return <BannersSkeleton />

  if (query.error) {
    if (isLockedError(query.error)) return <LockedNotice />
    return <QueryErrorView error={query.error} onRetry={() => void query.refetch()} />
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-display text-base font-bold text-zinc-100">Banners del portal de aliados</h4>
          <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-zinc-500">
            Carrusel de marketing que ven tus aliados al entrar: imagen o vídeo 21:9, texto y botón de
            acción. El orden de las flechas es el orden del carrusel.
          </p>
        </div>
        <Button type="button" className="btn-gold font-semibold" onClick={() => openEditor(null)}>
          <Plus aria-hidden /> Nuevo banner
        </Button>
      </div>

      {banners.length === 0 ? (
        <Card className="gap-0 rounded-2xl p-0">
          <EmptyState
            icon={ImageIcon}
            title="Aún no hay banners"
            description="Crea el primer banner del portal de aliados: sube una imagen 21:9 o un vídeo, añade un texto y un botón de acción."
            action={
              <Button type="button" className="btn-gold font-semibold" onClick={() => openEditor(null)}>
                <Plus aria-hidden /> Nuevo banner
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {banners.map((banner, index) => (
            <BannerCard
              key={banner.id}
              banner={banner}
              index={index}
              total={banners.length}
              busy={busyId === banner.id}
              onEdit={() => openEditor(banner)}
              onToggle={(active) => toggleActive(banner, active)}
              onDelete={() => remove(banner)}
              onMove={(direction) => move(banner, direction)}
            />
          ))}
        </div>
      )}

      {editorOpen && (
        <BannerDialog
          banner={editing}
          onClose={() => {
            setEditorOpen(false)
            setEditingId(null)
          }}
        />
      )}
    </div>
  )
}
