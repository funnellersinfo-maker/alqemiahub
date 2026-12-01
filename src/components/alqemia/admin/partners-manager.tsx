"use client"

// ============================================================
// ADMIN — GESTIÓN DE PARTNERS
// Gestor del catálogo de servicios de ALQEMIA PARTNERS:
// CRUD completo de servicios, categorías, recursos comerciales
// por servicio, estados de publicación (Borrador/Publicado/
// Desactivado) y previsualización en vivo de la ficha pública.
// ============================================================

import { useMemo, useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Ban,
  Check,
  ExternalLink,
  Eye,
  File,
  FileText,
  FolderOpen,
  GraduationCap,
  Handshake,
  Image as ImageIcon,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  MessageSquareQuote,
  MessageSquareText,
  Pencil,
  PlayCircle,
  Plus,
  Presentation,
  Search,
  Send,
  Tags,
  Trash2,
  TriangleAlert,
  Upload,
  Users,
  X,
} from "lucide-react"
import { toast } from "sonner"

import {
  PARTNER_RESOURCE_LABEL,
  PARTNER_RESOURCE_TYPES,
  PARTNER_STATUS_LABEL,
  type PartnerCategoryDTO,
  type PartnerFaq,
  type PartnerObjection,
  type PartnerResourceDTO,
  type PartnerResourceType,
  type PartnerServiceDTO,
  type PartnerServiceStatus,
} from "@/lib/types"
import { uploadImageAsAdmin } from "@/lib/media-client"
import { compressImageToBlob, MAX_UPLOAD_BYTES } from "@/lib/image-utils"
import { useAppStore } from "@/lib/store"
import { cn } from "@/lib/utils"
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
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { EmptyState } from "@/components/alqemia/empty-state"
import { ServiceFicha } from "@/components/alqemia/partners/service-ficha"
import { adminFetch, isLockedError } from "@/components/alqemia/admin/admin-fetch"
import { mediaKeyFromUrl } from "@/components/alqemia/admin/video-upload"

// ============================================================
// Constantes y utilidades
// ============================================================

const QUERY_KEY = ["admin-partners"] as const

/** Límite ~400 KB tras comprimir la imagen (el backend rechaza más). */
const MAX_IMAGE_BYTES = 400 * 1024

const CURRENCIES = ["USD", "EUR", "COP", "MXN"] as const

const VALID_STATUSES: PartnerServiceStatus[] = ["DRAFT", "PUBLISHED", "DISABLED"]

type StatusFilter = "ALL" | PartnerServiceStatus

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "ALL", label: "Todos" },
  { value: "DRAFT", label: "Borradores" },
  { value: "PUBLISHED", label: "Publicados" },
  { value: "DISABLED", label: "Desactivados" },
]

type PartnersPayload = {
  services: PartnerServiceDTO[]
  categories: PartnerCategoryDTO[]
}

/** Par genérico para el editor de FAQs y objeciones. */
type Pair = { first: string; second: string }

/** Normaliza un texto: minúsculas y sin tildes (búsqueda tolerante). */
function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
}

function statusOf(status: string): PartnerServiceStatus {
  return VALID_STATUSES.includes(status as PartnerServiceStatus)
    ? (status as PartnerServiceStatus)
    : "DRAFT"
}

const RESOURCE_ICONS: Record<PartnerResourceType, typeof File> = {
  DRIVE_FOLDER: FolderOpen,
  LINK: Link2,
  PRESENTATION: Presentation,
  PDF: FileText,
  VIDEO: PlayCircle,
  DOCUMENT: File,
  SCRIPT: MessageSquareText,
  IMAGE: ImageIcon,
  TRAINING: GraduationCap,
}

function ResourceIcon({ type, className }: { type: string; className?: string }) {
  const Icon = RESOURCE_ICONS[type as PartnerResourceType] ?? Link2
  return <Icon className={className} aria-hidden />
}

function resourceLabel(type: string): string {
  return PARTNER_RESOURCE_LABEL[type as PartnerResourceType] ?? type
}

/** Insignia de estado con código de color (Borrador/Publicado/Desactivado). */
function StatusBadge({ status }: { status: string }) {
  const s = statusOf(status)
  return (
    <Badge
      className={cn(
        "rounded-full border text-[10px] font-bold uppercase tracking-wide",
        s === "PUBLISHED"
          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
          : s === "DISABLED"
            ? "border-red-500/40 bg-red-500/15 text-red-300"
            : "border-zinc-700 bg-zinc-800 text-zinc-300"
      )}
    >
      {PARTNER_STATUS_LABEL[s]}
    </Badge>
  )
}

// ============================================================
// Estados de query (mismo patrón que el resto del panel)
// ============================================================

function LockedNotice() {
  const setAdminGateOpen = useAppStore((s) => s.setAdminGateOpen)
  return (
    <Card className="gap-0 rounded-2xl p-0">
      <EmptyState
        icon={Lock}
        title="Sesión de admin finalizada"
        description="Vuelve a desbloquear el panel con tu clave."
        action={
          <Button variant="outline" size="sm" onClick={() => setAdminGateOpen(true)}>
            Desbloquear panel
          </Button>
        }
      />
    </Card>
  )
}

function QueryErrorView({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <Card className="gap-0 rounded-2xl p-0">
      <EmptyState
        icon={TriangleAlert}
        title="No se pudo cargar"
        description={error.message}
        action={
          <Button variant="outline" size="sm" onClick={onRetry}>
            Reintentar
          </Button>
        }
      />
    </Card>
  )
}

// ============================================================
// Editor de listas (beneficios, características, argumentos…)
// ============================================================

function ListEditor({
  items,
  onChange,
  placeholder,
  addLabel = "Añadir",
  multiline = false,
}: {
  items: string[]
  onChange: (next: string[]) => void
  placeholder: string
  addLabel?: string
  /** true = los ítems son textos largos (mensajes de venta) */
  multiline?: boolean
}) {
  const [draft, setDraft] = useState("")

  function add() {
    const value = draft.trim()
    if (!value) return
    onChange([...items, value])
    setDraft("")
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    if (e.key !== "Enter") return
    if (multiline && e.shiftKey) return // Shift+Enter = nueva línea dentro del borrador
    e.preventDefault()
    add()
  }

  return (
    <div>
      {items.length > 0 ? (
        <ul className="space-y-1.5">
          {items.map((item, i) => (
            <li
              key={`${i}-${item.slice(0, 16)}`}
              className="group flex items-start gap-2 rounded-xl border border-zinc-800 bg-zinc-950/60 py-2 pl-3 pr-1.5"
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gold/15 text-[10px] font-bold text-gold-bright">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 whitespace-pre-line pt-0.5 text-sm leading-relaxed text-zinc-300">
                {item}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Eliminar elemento ${i + 1}`}
                className="h-8 w-8 shrink-0 text-zinc-500 hover:bg-red-500/10 hover:text-red-300"
                onClick={() => onChange(items.filter((_, j) => j !== i))}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-zinc-800 px-3 py-4 text-center text-xs text-zinc-600">
          Aún no hay elementos. Añade el primero abajo.
        </p>
      )}

      <div className="mt-2 flex gap-2">
        {multiline ? (
          <Textarea
            rows={2}
            value={draft}
            placeholder={placeholder}
            aria-label={placeholder}
            className="min-h-0 resize-none border-zinc-800 bg-zinc-950/70 text-sm"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
          />
        ) : (
          <Input
            value={draft}
            placeholder={placeholder}
            aria-label={placeholder}
            className="border-zinc-800 bg-zinc-950/70"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
          />
        )}
        <Button
          type="button"
          variant="outline"
          className="shrink-0 border-zinc-700 hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
          onClick={add}
        >
          <Plus aria-hidden /> {addLabel}
        </Button>
      </div>
      {multiline && (
        <p className="mt-1 text-[11px] text-zinc-600">Enter para añadir · Shift+Enter para nueva línea</p>
      )}
    </div>
  )
}

// ============================================================
// Editor de pares (FAQs: pregunta+respuesta · objeciones)
// ============================================================

function PairListEditor({
  items,
  onChange,
  firstLabel,
  secondLabel,
  firstPlaceholder,
  secondPlaceholder,
  addLabel,
}: {
  items: Pair[]
  onChange: (next: Pair[]) => void
  firstLabel: string
  secondLabel: string
  firstPlaceholder: string
  secondPlaceholder: string
  addLabel: string
}) {
  function update(index: number, field: keyof Pair, value: string) {
    onChange(items.map((it, i) => (i === index ? { ...it, [field]: value } : it)))
  }

  return (
    <div className="space-y-2">
      {items.length === 0 && (
        <p className="rounded-xl border border-dashed border-zinc-800 px-3 py-4 text-center text-xs text-zinc-600">
          Aún no hay elementos. Añade el primero abajo.
        </p>
      )}
      {items.map((item, i) => (
        <div key={i} className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
          <div className="space-y-2">
            <Input
              value={item.first}
              placeholder={firstPlaceholder}
              aria-label={`${firstLabel} ${i + 1}`}
              className="border-zinc-800 bg-zinc-950/70"
              onChange={(e) => update(i, "first", e.target.value)}
            />
            <Textarea
              rows={2}
              value={item.second}
              placeholder={secondPlaceholder}
              aria-label={`${secondLabel} ${i + 1}`}
              className="min-h-0 resize-none border-zinc-800 bg-zinc-950/70 text-sm"
              onChange={(e) => update(i, "second", e.target.value)}
            />
          </div>
          <div className="mt-2 flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-xs text-red-400 hover:bg-red-500/10 hover:text-red-300"
              onClick={() => onChange(items.filter((_, j) => j !== i))}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden /> Eliminar
            </Button>
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9 border-zinc-700 hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
        onClick={() => onChange([...items, { first: "", second: "" }])}
      >
        <Plus aria-hidden /> {addLabel}
      </Button>
    </div>
  )
}

// ============================================================
// Gestor de categorías (diálogo)
// ============================================================

function CategoryRow({
  category,
  count,
  saving,
  onRename,
  onDelete,
}: {
  category: PartnerCategoryDTO
  count: number
  saving: boolean
  onRename: (name: string) => void
  onDelete: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(category.name)

  function submit() {
    const value = name.trim()
    if (value.length < 2 || value.length > 60) {
      toast.error("El nombre debe tener entre 2 y 60 caracteres")
      return
    }
    if (value === category.name) {
      setEditing(false)
      return
    }
    onRename(value)
    setEditing(false)
  }

  return (
    <li className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/60 p-2.5">
      {editing ? (
        <form
          className="flex min-w-0 flex-1 items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <Input
            value={name}
            aria-label={`Renombrar categoría ${category.name}`}
            className="h-8 border-zinc-800 bg-zinc-950/70 text-sm"
            maxLength={60}
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            type="submit"
            size="icon"
            variant="ghost"
            aria-label="Guardar nombre"
            className="h-8 w-8 text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300"
            disabled={saving}
          >
            {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Cancelar edición"
            className="h-8 w-8 text-zinc-400 hover:text-zinc-200"
            onClick={() => {
              setName(category.name)
              setEditing(false)
            }}
          >
            <X aria-hidden />
          </Button>
        </form>
      ) : (
        <>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-zinc-100">{category.name}</span>
            <span className="block truncate text-[11px] text-zinc-600">/{category.slug}</span>
          </span>
          <Badge variant="outline" className="border-zinc-700 text-[10px] text-zinc-400">
            {count} {count === 1 ? "servicio" : "servicios"}
          </Badge>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`Renombrar categoría ${category.name}`}
            className="h-8 w-8 text-zinc-400 hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
            onClick={() => {
              setName(category.name)
              setEditing(true)
            }}
          >
            <Pencil aria-hidden />
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={`Eliminar categoría ${category.name}`}
                className="h-8 w-8 text-zinc-500 hover:bg-red-500/10 hover:text-red-300"
              >
                <Trash2 aria-hidden />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Eliminar la categoría «{category.name}»?</AlertDialogTitle>
                <AlertDialogDescription>
                  Los servicios de esta categoría se conservarán, pero quedarán sin categoría. Esta
                  acción no se puede deshacer.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-red-600 text-white hover:bg-red-700"
                  onClick={onDelete}
                >
                  Eliminar
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </li>
  )
}

function CategoryManagerDialog({
  open,
  onOpenChange,
  categories,
  services,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: PartnerCategoryDTO[]
  services: PartnerServiceDTO[]
}) {
  const queryClient = useQueryClient()
  const [newName, setNewName] = useState("")
  const [renamingId, setRenamingId] = useState<string | null>(null)

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: QUERY_KEY })
  }

  const createMutation = useMutation({
    mutationFn: (name: string) =>
      adminFetch<{ category: PartnerCategoryDTO }>("/api/admin/partners/categories", {
        method: "POST",
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => {
      invalidate()
      toast.success("Categoría creada")
      setNewName("")
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const renameMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      adminFetch(`/api/admin/partners/categories/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => {
      invalidate()
      toast.success("Categoría renombrada")
      setRenamingId(null)
    },
    onError: (err: Error) => {
      toast.error(err.message)
      setRenamingId(null)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      adminFetch<{ ok: boolean }>(`/api/admin/partners/categories/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate()
      toast.success("Categoría eliminada")
    },
    onError: (err: Error) => toast.error(err.message),
  })

  function create() {
    const name = newName.trim()
    if (name.length < 2) {
      toast.error("Escribe un nombre para la categoría (mín. 2 caracteres)")
      return
    }
    createMutation.mutate(name)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto border-zinc-800 bg-zinc-950 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Categorías de servicios</DialogTitle>
          <DialogDescription>
            Agrupa los servicios del catálogo Partners. Los aliados ven estas categorías como filtro
            en su portal.
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            create()
          }}
        >
          <Input
            value={newName}
            placeholder="Ej. Tráfico y publicidad"
            aria-label="Nombre de la nueva categoría"
            maxLength={60}
            className="border-zinc-800 bg-zinc-950/70"
            onChange={(e) => setNewName(e.target.value)}
          />
          <Button
            type="submit"
            className="btn-gold shrink-0 font-semibold"
            disabled={createMutation.isPending}
          >
            {createMutation.isPending ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <Plus aria-hidden />
            )}
            Crear
          </Button>
        </form>

        {categories.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-800 px-3 py-6 text-center text-xs text-zinc-500">
            Aún no hay categorías. Crea la primera con el campo de arriba.
          </p>
        ) : (
          <ul className="thin-scrollbar max-h-96 space-y-2 overflow-y-auto pr-1">
            {categories.map((category) => (
              <CategoryRow
                key={category.id}
                category={category}
                count={services.filter((s) => s.categoryId === category.id).length}
                saving={renamingId === category.id && renameMutation.isPending}
                onRename={(name) => {
                  setRenamingId(category.id)
                  renameMutation.mutate({ id: category.id, name })
                }}
                onDelete={() => deleteMutation.mutate(category.id)}
              />
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ============================================================
// Previsualización de un servicio guardado (desde la tarjeta)
// ============================================================

function PreviewDialog({ service }: { service: PartnerServiceDTO }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={`Previsualizar ${service.title}`}
          className="h-8 border-zinc-700 px-3 text-xs hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
        >
          <Eye aria-hidden /> Previsualizar
        </Button>
      </DialogTrigger>
      <DialogContent className="thin-scrollbar max-h-[85vh] overflow-y-auto border-zinc-800 bg-zinc-950 sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Vista previa de la ficha</DialogTitle>
          <DialogDescription>
            Así verán tus aliados «{service.title}» en el portal Partners.
          </DialogDescription>
        </DialogHeader>
        <ServiceFicha service={service} preview={service.status !== "PUBLISHED"} />
      </DialogContent>
    </Dialog>
  )
}

// ============================================================
// Recursos comerciales por servicio
// ============================================================

function ResourceEditDialog({ resource }: { resource: PartnerResourceDTO }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(resource.name)
  const [type, setType] = useState<PartnerResourceType>(
    (PARTNER_RESOURCE_TYPES as readonly string[]).includes(resource.type)
      ? (resource.type as PartnerResourceType)
      : "LINK"
  )
  const [url, setUrl] = useState(resource.url)
  const [description, setDescription] = useState(resource.description)

  function resetForm() {
    setName(resource.name)
    setType(
      (PARTNER_RESOURCE_TYPES as readonly string[]).includes(resource.type)
        ? (resource.type as PartnerResourceType)
        : "LINK"
    )
    setUrl(resource.url)
    setDescription(resource.description)
  }

  const saveMutation = useMutation({
    mutationFn: () =>
      adminFetch(`/api/admin/partners/resources/${resource.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim(),
          type,
          url: url.trim(),
          description: description.trim(),
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY })
      toast.success("Recurso actualizado")
      setOpen(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  function submit() {
    if (name.trim().length < 2) {
      toast.error("El nombre del recurso debe tener al menos 2 caracteres")
      return
    }
    const u = url.trim()
    if (u && !/^https?:\/\//i.test(u) && !u.startsWith("/api/media/")) {
      toast.error("El enlace debe empezar por http(s)://")
      return
    }
    saveMutation.mutate()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) resetForm()
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={`Editar recurso ${resource.name}`}
          title="Editar recurso"
          className="h-8 w-8 text-zinc-400 hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
        >
          <Pencil aria-hidden />
        </Button>
      </DialogTrigger>
      <DialogContent className="border-zinc-800 bg-zinc-950">
        <DialogHeader>
          <DialogTitle>Editar recurso</DialogTitle>
          <DialogDescription>Material comercial que descargará o abrirá el aliado.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label htmlFor={`res-name-${resource.id}`}>Nombre</Label>
            <Input
              id={`res-name-${resource.id}`}
              value={name}
              maxLength={150}
              className="mt-2 border-zinc-800 bg-zinc-950/70"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor={`res-type-${resource.id}`}>Tipo</Label>
            <Select value={type} onValueChange={(v) => setType(v as PartnerResourceType)}>
              <SelectTrigger
                id={`res-type-${resource.id}`}
                className="mt-2 w-full border-zinc-800 bg-zinc-950/70"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-zinc-800 bg-zinc-950">
                {PARTNER_RESOURCE_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {PARTNER_RESOURCE_LABEL[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor={`res-url-${resource.id}`}>Enlace (URL)</Label>
            <Input
              id={`res-url-${resource.id}`}
              value={url}
              placeholder="https://drive.google.com/…"
              className="mt-2 border-zinc-800 bg-zinc-950/70"
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor={`res-desc-${resource.id}`}>Descripción</Label>
            <Textarea
              id={`res-desc-${resource.id}`}
              rows={2}
              maxLength={1000}
              value={description}
              placeholder="Para qué sirve este material y cómo usarlo…"
              className="mt-2 resize-none border-zinc-800 bg-zinc-950/70"
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" className="border-zinc-700" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            className="btn-gold font-semibold"
            disabled={saveMutation.isPending}
            onClick={submit}
          >
            {saveMutation.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Guardar recurso
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ResourceRow({ resource }: { resource: PartnerResourceDTO }) {
  const queryClient = useQueryClient()

  const deleteMutation = useMutation({
    mutationFn: () =>
      adminFetch<{ ok: boolean }>(`/api/admin/partners/resources/${resource.id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY })
      toast.success("Recurso eliminado")
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const openable = /^https?:\/\//i.test(resource.url)

  return (
    <li className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gold/15">
        <ResourceIcon type={resource.type} className="h-4 w-4 text-gold" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-zinc-100">{resource.name}</p>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-gold/80">
          {resourceLabel(resource.type)}
        </p>
        {resource.description && (
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-500">{resource.description}</p>
        )}
        {openable && (
          <a
            href={resource.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex items-center gap-1 text-[11px] text-zinc-500 underline-offset-2 hover:text-gold-bright hover:underline"
          >
            <ExternalLink className="h-3 w-3" aria-hidden /> Abrir enlace
          </a>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <ResourceEditDialog resource={resource} />
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={`Eliminar recurso ${resource.name}`}
              title="Eliminar recurso"
              className="h-8 w-8 text-zinc-500 hover:bg-red-500/10 hover:text-red-300"
            >
              <Trash2 aria-hidden />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Eliminar «{resource.name}»?</AlertDialogTitle>
              <AlertDialogDescription>
                El recurso desaparecerá de la ficha del servicio para todos los aliados.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                className="bg-red-600 text-white hover:bg-red-700"
                onClick={() => deleteMutation.mutate()}
              >
                Eliminar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </li>
  )
}

function ResourcesSection({ service }: { service: PartnerServiceDTO }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState("")
  const [type, setType] = useState<PartnerResourceType>("LINK")
  const [url, setUrl] = useState("")
  const [description, setDescription] = useState("")

  const addMutation = useMutation({
    mutationFn: () =>
      adminFetch<{ resource: PartnerResourceDTO }>("/api/admin/partners/resources", {
        method: "POST",
        body: JSON.stringify({
          serviceId: service.id,
          name: name.trim(),
          type,
          url: url.trim(),
          description: description.trim(),
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY })
      toast.success("Recurso añadido a la ficha")
      setName("")
      setUrl("")
      setDescription("")
      setType("LINK")
    },
    onError: (err: Error) => toast.error(err.message),
  })

  function add() {
    if (name.trim().length < 2) {
      toast.error("Escribe un nombre para el recurso")
      return
    }
    const u = url.trim()
    if (u && !/^https?:\/\//i.test(u) && !u.startsWith("/api/media/")) {
      toast.error("El enlace debe empezar por http(s)://")
      return
    }
    addMutation.mutate()
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-zinc-500">
        Material comercial que los aliados podrán abrir o descargar desde la ficha del servicio.
      </p>

      {/* Añadir recurso */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4">
        <p className="text-sm font-semibold text-zinc-200">Añadir recurso</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="new-res-name">Nombre</Label>
            <Input
              id="new-res-name"
              value={name}
              maxLength={150}
              placeholder="Ej. Catálogo corporativo 2025"
              className="mt-2 border-zinc-800 bg-zinc-950/70"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="new-res-type">Tipo</Label>
            <Select value={type} onValueChange={(v) => setType(v as PartnerResourceType)}>
              <SelectTrigger id="new-res-type" className="mt-2 w-full border-zinc-800 bg-zinc-950/70">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-zinc-800 bg-zinc-950">
                {PARTNER_RESOURCE_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {PARTNER_RESOURCE_LABEL[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="new-res-url">Enlace (URL)</Label>
            <Input
              id="new-res-url"
              value={url}
              placeholder="https://…"
              className="mt-2 border-zinc-800 bg-zinc-950/70"
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="new-res-desc">Descripción (opcional)</Label>
            <Textarea
              id="new-res-desc"
              rows={2}
              maxLength={1000}
              value={description}
              placeholder="Para qué sirve este material y cómo usarlo…"
              className="mt-2 resize-none border-zinc-800 bg-zinc-950/70"
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
        <Button
          type="button"
          className="btn-gold mt-3 font-semibold"
          disabled={addMutation.isPending}
          onClick={add}
        >
          {addMutation.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />}
          Añadir recurso
        </Button>
      </div>

      {/* Lista de recursos */}
      {service.resources.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-800 px-3 py-8 text-center text-xs text-zinc-600">
          Aún no hay recursos para este servicio.
        </p>
      ) : (
        <ul className="space-y-2">
          {service.resources.map((r) => (
            <ResourceRow key={r.id} resource={r} />
          ))}
        </ul>
      )}
    </div>
  )
}

// ============================================================
// Editor de servicio (diálogo grande con pestañas)
// ============================================================

function ServiceEditorDialog({
  service,
  categories,
  onClose,
  onCreated,
}: {
  /** null = crear servicio nuevo */
  service: PartnerServiceDTO | null
  categories: PartnerCategoryDTO[]
  onClose: () => void
  /** Tras crear: el editor pasa a modo edición con el id nuevo */
  onCreated: (id: string) => void
}) {
  const queryClient = useQueryClient()
  const isCreate = service === null

  const [open, setOpen] = useState(true)
  const [tab, setTab] = useState("general")

  // --- Formulario ---
  const [title, setTitle] = useState(service?.title ?? "")
  const [tagline, setTagline] = useState(service?.tagline ?? "")
  const [description, setDescription] = useState(service?.description ?? "")
  const [categoryId, setCategoryId] = useState(service?.categoryId ?? "")
  const [order, setOrder] = useState(String(service?.order ?? 0))
  const [image, setImage] = useState("") // URL interna limpia ("/api/media/…")
  const [imagePreview, setImagePreview] = useState<string | null>(null) // URL firmada para ver
  const [imageTouched, setImageTouched] = useState(false)
  const [processingImage, setProcessingImage] = useState(false)
  const [dragOverImage, setDragOverImage] = useState(false)

  const [priceFrom, setPriceFrom] = useState(String(service?.priceFrom ?? 0))
  const [currency, setCurrency] = useState(
    service && /^[A-Z]{3}$/.test(service.currency) ? service.currency : "USD"
  )
  const [commissionPct, setCommissionPct] = useState(String(service?.commissionPct ?? 20))
  const [idealClient, setIdealClient] = useState(service?.idealClient ?? "")

  const [benefits, setBenefits] = useState<string[]>(service?.benefits ?? [])
  const [features, setFeatures] = useState<string[]>(service?.features ?? [])
  const [salesArguments, setSalesArguments] = useState<string[]>(service?.salesArguments ?? [])
  const [salesMessages, setSalesMessages] = useState<string[]>(service?.salesMessages ?? [])
  const [faqs, setFaqs] = useState<Pair[]>(() => (service?.faqs ?? []).map((f) => ({ first: f.q, second: f.a })))
  const [objections, setObjections] = useState<Pair[]>(() =>
    (service?.objections ?? []).map((o) => ({ first: o.objection, second: o.response }))
  )

  const [status, setStatus] = useState<PartnerServiceStatus>(statusOf(service?.status ?? "DRAFT"))
  const fileRef = useRef<HTMLInputElement>(null)

  const currencyOptions = useMemo(() => {
    const set = new Set<string>(CURRENCIES)
    set.add(currency)
    return Array.from(set)
  }, [currency])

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
      // Recorte centrado 16:9 + JPEG a ancho máx. 1280
      const blob = await compressImageToBlob(file, { maxWidth: 1280, aspect: 16 / 9, quality: 0.82 })
      if (blob.size > MAX_IMAGE_BYTES) {
        toast.error("La imagen supera los 400 KB tras comprimirla. Prueba con una más ligera.")
        return
      }
      const key = `posters/${crypto.randomUUID()}.jpg`
      const res = await uploadImageAsAdmin({ key, blob })
      setImage(res.url)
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
    if (!dragOverImage) setDragOverImage(true)
  }

  function onDragLeaveImage(e: DragEvent) {
    e.preventDefault()
    setDragOverImage(false)
  }

  function onDropImage(e: DragEvent) {
    e.preventDefault()
    setDragOverImage(false)
    if (processingImage || saving) return
    const file = e.dataTransfer?.files?.[0]
    if (file) void processImageFile(file)
  }

  function removeImage() {
    setImage("")
    setImagePreview(null)
    setImageTouched(true)
  }

  // ---------- Guardado ----------

  const cleanFaqs = useMemo<PartnerFaq[]>(
    () =>
      faqs
        .map((p) => ({ q: p.first.trim(), a: p.second.trim() }))
        .filter((f) => f.q || f.a),
    [faqs]
  )
  const cleanObjections = useMemo<PartnerObjection[]>(
    () =>
      objections
        .map((p) => ({ objection: p.first.trim(), response: p.second.trim() }))
        .filter((o) => o.objection || o.response),
    [objections]
  )

  function buildPayload(): Record<string, unknown> | null {
    const t = title.trim()
    if (t.length < 3 || t.length > 120) {
      toast.error("El título debe tener entre 3 y 120 caracteres")
      return null
    }
    const price = Number(priceFrom)
    if (priceFrom.trim() !== "" && (!Number.isFinite(price) || price < 0)) {
      toast.error("Indica un precio inicial válido (0 o más)")
      return null
    }
    const pct = Number(commissionPct)
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      toast.error("La comisión debe estar entre 0 y 100%")
      return null
    }
    const payload: Record<string, unknown> = {
      title: t,
      tagline: tagline.trim(),
      description: description.trim(),
      categoryId: categoryId || null,
      priceFrom: Number.isFinite(price) ? Math.max(0, price) : 0,
      currency,
      commissionPct: pct,
      idealClient: idealClient.trim(),
      benefits: benefits.map((b) => b.trim()).filter(Boolean),
      features: features.map((f) => f.trim()).filter(Boolean),
      salesArguments: salesArguments.map((a) => a.trim()).filter(Boolean),
      salesMessages: salesMessages.map((m) => m.trim()).filter(Boolean),
      faqs: cleanFaqs,
      objections: cleanObjections,
      status,
      order: Math.max(0, Math.floor(Number(order) || 0)),
    }
    if (imageTouched) payload.image = image || null
    return payload
  }

  const saveMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      if (!service) throw new Error("Servicio no guardado")
      await adminFetch(`/api/admin/partners/services/${service.id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      })
      await queryClient.invalidateQueries({ queryKey: QUERY_KEY })
    },
    onSuccess: () => {
      setImageTouched(false)
      toast.success("Cambios guardados")
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const createMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      // 1) Crear como borrador con lo esencial
      const { service: created } = await adminFetch<{ service: PartnerServiceDTO }>(
        "/api/admin/partners/services",
        {
          method: "POST",
          body: JSON.stringify({
            title: payload.title,
            ...(payload.categoryId ? { categoryId: payload.categoryId } : {}),
            ...(payload.tagline ? { tagline: payload.tagline } : {}),
          }),
        }
      )
      // 2) Volcar el resto del formulario
      try {
        await adminFetch(`/api/admin/partners/services/${created.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        })
      } catch (err) {
        await queryClient.invalidateQueries({ queryKey: QUERY_KEY })
        onCreated(created.id)
        throw new Error(
          `Servicio creado como borrador, pero no se guardaron todos los campos: ${
            err instanceof Error ? err.message : "error inesperado"
          }`
        )
      }
      await queryClient.invalidateQueries({ queryKey: QUERY_KEY })
      return created.id
    },
    onSuccess: (id) => {
      setImageTouched(false)
      onCreated(id)
      toast.success("Servicio creado: ya puedes añadir recursos y publicarlo")
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const saving = saveMutation.isPending || createMutation.isPending

  function submit() {
    const payload = buildPayload()
    if (!payload) return
    if (isCreate) createMutation.mutate(payload)
    else saveMutation.mutate(payload)
  }

  function requestClose() {
    setOpen(false)
    // Espera la animación de salida del diálogo antes de desmontar
    window.setTimeout(onClose, 220)
  }

  // ---------- Ficha borrador para la pestaña "Vista previa" ----------

  const draftService: PartnerServiceDTO = {
    id: service?.id ?? "nuevo",
    title: title.trim() || "Nuevo servicio",
    slug: service?.slug ?? "nuevo",
    tagline: tagline.trim(),
    description: description.trim(),
    image: imagePreview || image || null,
    priceFrom: Number(priceFrom) || 0,
    currency: currency || "USD",
    commissionPct: Math.min(100, Math.max(0, Number(commissionPct) || 0)),
    idealClient: idealClient.trim(),
    benefits: benefits.map((b) => b.trim()).filter(Boolean),
    features: features.map((f) => f.trim()).filter(Boolean),
    salesArguments: salesArguments.map((a) => a.trim()).filter(Boolean),
    salesMessages: salesMessages.map((m) => m.trim()).filter(Boolean),
    faqs: cleanFaqs,
    objections: cleanObjections,
    status,
    order: Math.max(0, Math.floor(Number(order) || 0)),
    views: service?.views ?? 0,
    createdAt: service?.createdAt ?? new Date().toISOString(),
    updatedAt: service?.updatedAt ?? new Date().toISOString(),
    categoryId: categoryId || null,
    category: categories.find((c) => c.id === categoryId) ?? null,
    resources: service?.resources ?? [],
  }

  const imageDisplay = imagePreview || image || service?.image || null

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose()
      }}
    >
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden border-zinc-800 bg-zinc-950 p-0 sm:max-w-4xl">
        <DialogHeader className="border-b border-zinc-800/70 px-5 py-4 pr-12 sm:px-6">
          <DialogTitle className="font-display text-lg text-zinc-100">
            {isCreate ? "Nuevo servicio Partners" : `Editar: ${service?.title}`}
          </DialogTitle>
          <DialogDescription>
            {isCreate
              ? "Crea el servicio como borrador; podrás publicarlo cuando la ficha esté lista."
              : "Edita la ficha comercial, los argumentos de venta y los recursos para tus aliados."}
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={setTab}
          className="flex min-h-0 flex-1 flex-col gap-0"
        >
          <div className="border-b border-zinc-800/70 px-5 pt-3 sm:px-6">
            <TabsList className="thin-scrollbar h-auto w-full justify-start overflow-x-auto bg-zinc-900/70 p-1">
              <TabsTrigger
                value="general"
                className="text-xs data-[state=active]:bg-zinc-800 data-[state=active]:text-gold-bright"
              >
                General
              </TabsTrigger>
              <TabsTrigger
                value="comercial"
                className="text-xs data-[state=active]:bg-zinc-800 data-[state=active]:text-gold-bright"
              >
                Comercial
              </TabsTrigger>
              <TabsTrigger
                value="argumentario"
                className="text-xs data-[state=active]:bg-zinc-800 data-[state=active]:text-gold-bright"
              >
                Argumentario
              </TabsTrigger>
              <TabsTrigger
                value="recursos"
                disabled={isCreate}
                className="text-xs data-[state=active]:bg-zinc-800 data-[state=active]:text-gold-bright"
              >
                Recursos
              </TabsTrigger>
              <TabsTrigger
                value="preview"
                className="text-xs data-[state=active]:bg-zinc-800 data-[state=active]:text-gold-bright"
              >
                Vista previa
              </TabsTrigger>
            </TabsList>
            {isCreate && (
              <p className="pb-2 pt-1.5 text-[11px] text-zinc-600">
                Los recursos comerciales se añaden después de crear el servicio.
              </p>
            )}
          </div>

          <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
            {/* ---------------- GENERAL ---------------- */}
            <TabsContent value="general" className="space-y-5 outline-none">
              <div>
                <Label htmlFor="svc-title">Título del servicio</Label>
                <Input
                  id="svc-title"
                  placeholder="Ej. Campañas de tráfico pagado para lanzamientos"
                  className="mt-2 border-zinc-800 bg-zinc-950/70"
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="svc-tagline">Eslogan corto</Label>
                  <span className="text-[11px] text-zinc-600">{tagline.length}/200</span>
                </div>
                <Input
                  id="svc-tagline"
                  placeholder="Una frase que resuma la promesa del servicio"
                  className="mt-2 border-zinc-800 bg-zinc-950/70"
                  maxLength={200}
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="svc-category">Categoría</Label>
                  <Select
                    value={categoryId || "none"}
                    onValueChange={(v) => setCategoryId(v === "none" ? "" : v)}
                  >
                    <SelectTrigger id="svc-category" className="mt-2 w-full border-zinc-800 bg-zinc-950/70">
                      <SelectValue placeholder="Sin categoría" />
                    </SelectTrigger>
                    <SelectContent className="border-zinc-800 bg-zinc-950">
                      <SelectItem value="none">Sin categoría</SelectItem>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="svc-order">Orden en el catálogo</Label>
                  <Input
                    id="svc-order"
                    type="number"
                    min={0}
                    className="mt-2 border-zinc-800 bg-zinc-950/70"
                    value={order}
                    onChange={(e) => setOrder(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="svc-desc">Descripción</Label>
                <Textarea
                  id="svc-desc"
                  rows={5}
                  maxLength={8000}
                  placeholder="Qué incluye el servicio, cómo trabaja el aliado con ALQEMIA y qué resultados puede esperar…"
                  className="mt-2 resize-y border-zinc-800 bg-zinc-950/70"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <Label>Imagen principal</Label>
                  {imageDisplay && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-xs text-red-400 hover:bg-red-500/10 hover:text-red-300"
                      disabled={processingImage || saving}
                      onClick={removeImage}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden /> Quitar imagen
                    </Button>
                  )}
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void onFile(e)}
                  disabled={processingImage || saving}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={processingImage || saving}
                  onDragOver={onDragOverImage}
                  onDragLeave={onDragLeaveImage}
                  onDrop={onDropImage}
                  className={cn(
                    "mt-2 block w-full max-w-xl cursor-pointer overflow-hidden rounded-xl border border-dashed transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50 disabled:cursor-not-allowed disabled:opacity-60",
                    dragOverImage
                      ? "border-gold bg-gold/15 shadow-[0_0_30px_-8px_rgba(212,175,55,0.6)]"
                      : "border-zinc-700 bg-zinc-950/40 hover:border-gold/50 hover:bg-gold/5"
                  )}
                  aria-label="Subir imagen del servicio: haz clic o arrastra una imagen aquí"
                  data-drop-zone="servicio"
                >
                  {imageDisplay ? (
                    <span className="relative block aspect-video w-full">
                      <img
                        src={imageDisplay}
                        alt="Vista previa de la imagen del servicio"
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                      {(processingImage || dragOverImage) && (
                        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/60">
                          {dragOverImage ? (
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
                    <span className="flex aspect-video w-full flex-col items-center justify-center gap-1.5 text-zinc-600">
                      {processingImage ? (
                        <Loader2 className="h-6 w-6 animate-spin text-gold" aria-hidden />
                      ) : dragOverImage ? (
                        <Upload className="h-6 w-6 text-gold" aria-hidden />
                      ) : (
                        <ImagePlus className="h-6 w-6" aria-hidden />
                      )}
                      <span
                        className={cn(
                          "text-xs font-medium",
                          dragOverImage ? "font-semibold text-gold-bright" : "text-zinc-400"
                        )}
                      >
                        {processingImage
                          ? "Procesando imagen…"
                          : dragOverImage
                            ? "Suelta la imagen aquí"
                            : "Haz clic o arrastra una imagen aquí"}
                      </span>
                    </span>
                  )}
                </button>
                <p className="mt-1.5 text-[11px] text-zinc-600">
                  Recomendado: 1280×720 (16:9). Se recorta al centro y se comprime automáticamente.
                </p>
              </div>
            </TabsContent>

            {/* ---------------- COMERCIAL ---------------- */}
            <TabsContent value="comercial" className="space-y-5 outline-none">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <Label htmlFor="svc-price">Precio desde</Label>
                  <Input
                    id="svc-price"
                    type="number"
                    min={0}
                    step="0.01"
                    className="mt-2 border-zinc-800 bg-zinc-950/70"
                    value={priceFrom}
                    onChange={(e) => setPriceFrom(e.target.value)}
                  />
                  <p className="mt-1 text-[11px] text-zinc-600">Usa 0 si el precio es a convenir.</p>
                </div>
                <div>
                  <Label htmlFor="svc-currency">Moneda</Label>
                  <Select value={currency} onValueChange={setCurrency}>
                    <SelectTrigger id="svc-currency" className="mt-2 w-full border-zinc-800 bg-zinc-950/70">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border-zinc-800 bg-zinc-950">
                      {currencyOptions.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="svc-commission">Comisión para el aliado</Label>
                  <div className="relative mt-2">
                    <Input
                      id="svc-commission"
                      type="number"
                      min={0}
                      max={100}
                      className="border-zinc-800 bg-zinc-950/70 pr-8"
                      value={commissionPct}
                      onChange={(e) => setCommissionPct(e.target.value)}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-zinc-500">
                      %
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <Label htmlFor="svc-ideal">Perfil de cliente ideal</Label>
                <Textarea
                  id="svc-ideal"
                  rows={5}
                  maxLength={4000}
                  placeholder="Describe a quién le sirve este servicio: sector, momento del negocio, dolor principal…"
                  className="mt-2 resize-y border-zinc-800 bg-zinc-950/70"
                  value={idealClient}
                  onChange={(e) => setIdealClient(e.target.value)}
                />
              </div>
            </TabsContent>

            {/* ---------------- ARGUMENTARIO ---------------- */}
            <TabsContent value="argumentario" className="space-y-6 outline-none">
              <section>
                <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gold">
                  <Handshake className="h-4 w-4" aria-hidden /> Beneficios
                </h4>
                <ListEditor
                  items={benefits}
                  onChange={setBenefits}
                  placeholder="Ej. Más clientes cualificados sin aumentar el presupuesto"
                  addLabel="Añadir beneficio"
                />
              </section>

              <section>
                <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gold">
                  <FileText className="h-4 w-4" aria-hidden /> Características
                </h4>
                <ListEditor
                  items={features}
                  onChange={setFeatures}
                  placeholder="Ej. Auditoría inicial incluida"
                  addLabel="Añadir característica"
                />
              </section>

              <section>
                <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gold">
                  <MessageSquareQuote className="h-4 w-4" aria-hidden /> Argumentos comerciales
                </h4>
                <ListEditor
                  items={salesArguments}
                  onChange={setSalesArguments}
                  placeholder="Ej. Es el mismo sistema que usamos en nuestro propio lanzamiento"
                  addLabel="Añadir argumento"
                />
              </section>

              <section>
                <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gold">
                  <MessageSquareText className="h-4 w-4" aria-hidden /> Mensajes de venta
                </h4>
                <ListEditor
                  items={salesMessages}
                  onChange={setSalesMessages}
                  multiline
                  placeholder="Escribe un mensaje listo para copiar y enviar a un cliente…"
                  addLabel="Añadir mensaje"
                />
              </section>

              <section>
                <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gold">
                  <MessageSquareText className="h-4 w-4" aria-hidden /> Preguntas frecuentes
                </h4>
                <PairListEditor
                  items={faqs}
                  onChange={setFaqs}
                  firstLabel="Pregunta"
                  secondLabel="Respuesta"
                  firstPlaceholder="Ej. ¿En cuánto tiempo veo resultados?"
                  secondPlaceholder="Respuesta clara y honesta para el aliado…"
                  addLabel="Añadir pregunta"
                />
              </section>

              <section>
                <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gold">
                  <TriangleAlert className="h-4 w-4" aria-hidden /> Respuestas a objeciones
                </h4>
                <PairListEditor
                  items={objections}
                  onChange={setObjections}
                  firstLabel="Objeción"
                  secondLabel="Respuesta"
                  firstPlaceholder="Ej. «Está muy caro para mi cliente»"
                  secondPlaceholder="Cómo responder para superar la objeción…"
                  addLabel="Añadir objeción"
                />
              </section>
            </TabsContent>

            {/* ---------------- RECURSOS ---------------- */}
            <TabsContent value="recursos" className="outline-none">
              {service ? (
                <ResourcesSection service={service} />
              ) : (
                <p className="rounded-xl border border-dashed border-zinc-800 px-3 py-8 text-center text-xs text-zinc-600">
                  Crea el servicio primero; después podrás añadirle recursos comerciales.
                </p>
              )}
            </TabsContent>

            {/* ---------------- VISTA PREVIA ---------------- */}
            <TabsContent value="preview" className="outline-none">
              <p className="mb-3 text-xs text-zinc-500">
                Así verán tus aliados la ficha con los cambios actuales (aún sin guardar).
              </p>
              <ServiceFicha service={draftService} preview />
            </TabsContent>
          </div>
        </Tabs>

        {/* Pie: estado + acciones */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/70 bg-zinc-950 px-5 py-3 sm:px-6">
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Estado de publicación
            </p>
            <div
              role="group"
              aria-label="Estado de publicación"
              className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-1"
            >
              {VALID_STATUSES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatus(s)}
                  aria-pressed={status === s}
                  className={cn(
                    "cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                    status === s
                      ? s === "PUBLISHED"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : s === "DISABLED"
                          ? "bg-red-500/15 text-red-300"
                          : "bg-zinc-800 text-zinc-100"
                      : "text-zinc-500 hover:text-zinc-200"
                  )}
                >
                  {PARTNER_STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" className="border-zinc-700" onClick={requestClose}>
              Cancelar
            </Button>
            <Button
              type="button"
              className="btn-gold font-semibold"
              disabled={saving || processingImage}
              onClick={submit}
            >
              {saving ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {isCreate ? "Crear servicio" : "Guardar cambios"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ============================================================
// Tarjeta de servicio (lista principal)
// ============================================================

function ServiceCard({
  service,
  onEdit,
}: {
  service: PartnerServiceDTO
  onEdit: () => void
}) {
  const queryClient = useQueryClient()

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: QUERY_KEY })
  }

  const toggleMutation = useMutation({
    mutationFn: (next: PartnerServiceStatus) =>
      adminFetch(`/api/admin/partners/services/${service.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      }),
    onSuccess: (_d, next) => {
      invalidate()
      toast.success(next === "PUBLISHED" ? "Servicio publicado" : "Servicio desactivado")
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteMutation = useMutation({
    mutationFn: () =>
      adminFetch<{ ok: boolean }>(`/api/admin/partners/services/${service.id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      invalidate()
      toast.success("Servicio eliminado")
      // Limpieza best-effort de la imagen huérfana en el almacén de medios
      const key = service.image ? mediaKeyFromUrl(service.image) : ""
      if (key) {
        void adminFetch(`/api/admin/media?key=${encodeURIComponent(key)}`, { method: "DELETE" }).catch(
          () => {}
        )
      }
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const isPublished = service.status === "PUBLISHED"

  return (
    <Card className="gap-0 overflow-hidden rounded-2xl border-zinc-800 bg-zinc-950/60 p-0 transition-colors hover:border-zinc-700">
      {/* Miniatura */}
      <div className="relative aspect-video w-full overflow-hidden bg-zinc-900">
        {service.image ? (
          <img src={service.image} alt={`Imagen de ${service.title}`} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-zinc-900 via-zinc-950 to-black">
            <Handshake className="h-7 w-7 text-gold/40" aria-hidden />
            <span className="text-[10px] font-medium uppercase tracking-widest text-zinc-600">
              Sin imagen
            </span>
          </div>
        )}
        <div className="absolute inset-x-0 top-0 flex flex-wrap gap-1.5 p-2">
          <StatusBadge status={service.status} />
          {service.category && (
            <Badge className="border-gold/40 bg-black/60 text-[10px] font-bold uppercase tracking-wider text-gold-bright backdrop-blur">
              {service.category.name}
            </Badge>
          )}
        </div>
      </div>

      {/* Contenido */}
      <div className="space-y-3 p-4">
        <div>
          <h3 className="truncate text-sm font-semibold text-zinc-100" title={service.title}>
            {service.title}
          </h3>
          {service.tagline && (
            <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-zinc-500">{service.tagline}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-500">
          <span className="font-semibold text-gold-bright">
            desde {service.priceFrom} {service.currency}
          </span>
          <span>{service.commissionPct}% comisión</span>
          <span className="inline-flex items-center gap-1">
            <FolderOpen className="h-3.5 w-3.5" aria-hidden />
            {service.resources.length} {service.resources.length === 1 ? "recurso" : "recursos"}
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5" aria-hidden />
            {service.views} vistas
          </span>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-zinc-800/70 pt-3">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 border-zinc-700 px-3 text-xs hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
            onClick={onEdit}
          >
            <Pencil aria-hidden /> Editar
          </Button>
          <PreviewDialog service={service} />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={toggleMutation.isPending}
            className={cn(
              "h-8 px-3 text-xs",
              isPublished
                ? "border-red-500/40 text-red-400 hover:bg-red-500/10 hover:text-red-300"
                : "border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300"
            )}
            onClick={() => toggleMutation.mutate(isPublished ? "DISABLED" : "PUBLISHED")}
          >
            {toggleMutation.isPending ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : isPublished ? (
              <Ban aria-hidden />
            ) : (
              <Send aria-hidden />
            )}
            {isPublished ? "Desactivar" : "Publicar"}
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="outline"
                aria-label={`Eliminar servicio ${service.title}`}
                title="Eliminar servicio"
                className="h-8 w-8 border-zinc-800 text-red-400 hover:bg-red-500/10 hover:text-red-300"
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <Trash2 aria-hidden />
                )}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Eliminar «{service.title}»?</AlertDialogTitle>
                <AlertDialogDescription>
                  Se eliminarán también sus {service.resources.length} recursos comerciales y la ficha
                  dejará de estar disponible para los aliados. Esta acción no se puede deshacer.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-red-600 text-white hover:bg-red-700"
                  onClick={() => deleteMutation.mutate()}
                >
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
// GESTIÓN DE PARTNERS — vista principal
// ============================================================

export function PartnersManager() {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL")
  const [search, setSearch] = useState("")
  const [catsOpen, setCatsOpen] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  // null = crear nuevo · string = editar ese servicio
  const [editingId, setEditingId] = useState<string | null>(null)

  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => adminFetch<PartnersPayload>("/api/admin/partners/services"),
  })
  const services = query.data?.services ?? []
  const categories = query.data?.categories ?? []

  const editingService = editingId ? (services.find((s) => s.id === editingId) ?? null) : null

  const filtered = useMemo(() => {
    const q = norm(search)
    return services.filter((s) => {
      if (statusFilter !== "ALL" && statusOf(s.status) !== statusFilter) return false
      if (q && !norm(s.title).includes(q)) return false
      return true
    })
  }, [services, statusFilter, search])

  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { ALL: services.length, DRAFT: 0, PUBLISHED: 0, DISABLED: 0 }
    for (const s of services) c[statusOf(s.status)] += 1
    return c
  }, [services])

  function openEditor(service: PartnerServiceDTO | null) {
    setEditingId(service?.id ?? null)
    setEditorOpen(true)
  }

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <Card className="gap-0 rounded-2xl p-4 sm:p-5">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="mt-2 h-4 w-80 max-w-full" />
          <div className="mt-4 flex gap-2">
            <Skeleton className="h-9 w-24 rounded-full" />
            <Skeleton className="h-9 w-28 rounded-full" />
            <Skeleton className="h-9 w-28 rounded-full" />
          </div>
        </Card>
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      </div>
    )
  }

  if (query.error) {
    if (isLockedError(query.error)) return <LockedNotice />
    return <QueryErrorView error={query.error} onRetry={() => void query.refetch()} />
  }

  return (
    <div className="space-y-4">
      {/* Cabecera + filtros */}
      <Card className="gap-0 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-zinc-100 sm:text-xl">
              Gestión de Partners
            </h3>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-zinc-500 sm:text-sm">
              Crea y gestiona el catálogo de servicios de ALQEMIA PARTNERS: ficha comercial, recursos
              para tus aliados y estados de publicación.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="border-zinc-700 hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright"
              onClick={() => setCatsOpen(true)}
            >
              <Tags aria-hidden /> Categorías
            </Button>
            <Button type="button" className="btn-gold font-semibold" onClick={() => openEditor(null)}>
              <Plus aria-hidden /> Nuevo servicio
            </Button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-800/70 pt-4">
          <div className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                aria-pressed={statusFilter === f.value}
                className={cn(
                  "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors",
                  statusFilter === f.value
                    ? "border-gold/50 bg-gold/15 text-gold-bright"
                    : "border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                )}
              >
                {f.label}
                <span
                  className={cn(
                    "text-[10px]",
                    statusFilter === f.value ? "text-gold" : "text-zinc-600"
                  )}
                >
                  {counts[f.value]}
                </span>
              </button>
            ))}
          </div>
          <div className="relative ml-auto w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
              aria-hidden
            />
            <Input
              value={search}
              placeholder="Buscar por título…"
              aria-label="Buscar servicios por título"
              className="border-zinc-800 bg-zinc-950/70 pl-9"
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </Card>

      {/* Listado */}
      {services.length === 0 ? (
        <Card className="gap-0 rounded-2xl p-0">
          <EmptyState
            icon={Handshake}
            title="Aún no hay servicios Partners"
            description="Crea el primer servicio del catálogo con «Nuevo servicio»: define su ficha comercial, sube los recursos para tus aliados y publícalo cuando esté listo."
            action={
              <Button type="button" className="btn-gold font-semibold" onClick={() => openEditor(null)}>
                <Plus aria-hidden /> Nuevo servicio
              </Button>
            }
          />
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="gap-0 rounded-2xl p-0">
          <EmptyState
            icon={Search}
            title="No hay coincidencias"
            description="Ningún servicio coincide con el filtro o la búsqueda actuales."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setStatusFilter("ALL")
                  setSearch("")
                }}
              >
                Limpiar filtros
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((service) => (
            <ServiceCard key={service.id} service={service} onEdit={() => openEditor(service)} />
          ))}
        </div>
      )}

      {/* Diálogos */}
      <CategoryManagerDialog
        open={catsOpen}
        onOpenChange={setCatsOpen}
        categories={categories}
        services={services}
      />
      {editorOpen && (
        <ServiceEditorDialog
          service={editingService}
          categories={categories}
          onClose={() => {
            setEditorOpen(false)
            setEditingId(null)
          }}
          onCreated={(id) => {
            setEditingId(id)
            void queryClient.invalidateQueries({ queryKey: QUERY_KEY })
          }}
        />
      )}
    </div>
  )
}
