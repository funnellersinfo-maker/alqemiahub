"use client"

// ============================================================
// PORTAL DE ALIADOS — Raíz de la mini-app externa
// Máquina de estados sin router: consulta la sesión del aliado
// (GET /api/aliados/auth/me) y decide la pantalla:
//   sin sesión  → <AliadoAuth />            (ingreso / registro)
//   PENDING     → <PendingActivation />     (código de activación)
//   BLOCKED     → pantalla de bloqueo
//   ACTIVE      → <AliadoDashboard />       (banners, catálogo, contratos)
// Layout propio (sin la navegación del hub): fondo zinc-950 con
// brillo radial dorado, cabecera con logo y menú de usuario
// (cambiar clave / cerrar sesión) y footer fijado con mt-auto.
// ============================================================

import { useState, type FormEvent } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  Ban,
  ChevronDown,
  KeyRound,
  Loader2,
  LogOut,
  RotateCcw,
  UserRound,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/alqemia/empty-state"
import { cn } from "@/lib/utils"
import type { AliadoDTO } from "@/lib/types"
import { AliadoAuth } from "@/components/alqemia/aliados/aliado-auth"
import { PendingActivation } from "@/components/alqemia/aliados/pending-activation"
import { AliadoDashboard } from "@/components/alqemia/aliados/aliado-dashboard"

// ------------------------------------------------------------
// Pantalla de cuenta bloqueada
// ------------------------------------------------------------

function BlockedScreen({ aliado, onLogout, loggingOut }: { aliado: AliadoDTO; onLogout: () => void; loggingOut: boolean }) {
  return (
    <div className="flex w-full flex-1 flex-col items-center justify-center px-4 py-10 sm:py-14">
      <Card className="w-full max-w-lg gap-0 rounded-2xl border-red-500/25 bg-gradient-to-b from-red-500/10 via-zinc-950/80 to-zinc-950/80 p-6 text-center sm:p-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/15">
          <Ban className="h-8 w-8 text-red-400" aria-hidden />
        </div>
        <h1 className="mt-5 text-xl font-bold text-white sm:text-2xl">Cuenta bloqueada</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-zinc-400">
          Tu cuenta ({aliado.phone}) está bloqueada y no puedes acceder al portal de aliados.
          Comunícate con el equipo ALQEMIA para revisar tu situación.
        </p>
        <Button
          type="button"
          variant="outline"
          className="mt-6 h-11 w-full border-zinc-800 text-zinc-300 hover:border-gold/40 hover:text-gold-bright"
          onClick={onLogout}
          disabled={loggingOut}
        >
          {loggingOut ? <Loader2 className="animate-spin" aria-hidden /> : <LogOut aria-hidden />}
          Cerrar sesión
        </Button>
      </Card>
    </div>
  )
}

// ------------------------------------------------------------
// Diálogo: cambiar clave
// ------------------------------------------------------------

const INPUT_GOLD =
  "h-11 border-zinc-800 bg-zinc-950/70 transition-all focus-visible:border-gold/50 focus-visible:ring-gold/25 focus-visible:shadow-[0_0_20px_-6px_rgba(217,164,65,0.45)]"

function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [confirm, setConfirm] = useState("")
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (next.length < 6) {
      toast.error("La nueva clave debe tener al menos 6 caracteres")
      return
    }
    if (next !== confirm) {
      toast.error("La confirmación no coincide con la nueva clave")
      return
    }
    setSaving(true)
    try {
      const res = await fetch("/api/aliados/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current, next }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        toast.error(data.error ?? "No se pudo cambiar tu clave")
        return
      }
      toast.success("Clave actualizada correctamente")
      setCurrent("")
      setNext("")
      setConfirm("")
      onOpenChange(false)
    } catch {
      toast.error("No se pudo cambiar tu clave. Intenta de nuevo.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 border-zinc-800 bg-zinc-950 p-5 sm:max-w-sm sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-lg text-gold-bright">Cambiar clave</DialogTitle>
          <DialogDescription className="text-zinc-400">
            Tu clave actual es tu número de celular, salvo que ya la hayas cambiado.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <Label htmlFor="aliado-pwd-current">Clave actual</Label>
            <Input
              id="aliado-pwd-current"
              type="password"
              required
              autoComplete="current-password"
              className={cn(INPUT_GOLD, "mt-2")}
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="aliado-pwd-next">Nueva clave</Label>
            <Input
              id="aliado-pwd-next"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              className={cn(INPUT_GOLD, "mt-2")}
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="aliado-pwd-confirm">Confirmar nueva clave</Label>
            <Input
              id="aliado-pwd-confirm"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              className={cn(INPUT_GOLD, "mt-2")}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
          <Button type="submit" className="btn-gold h-11 w-full font-semibold" disabled={saving}>
            {saving ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />}
            Actualizar clave
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ------------------------------------------------------------
// Portal (raíz)
// ------------------------------------------------------------

export function AliadosPortal() {
  const queryClient = useQueryClient()
  const [pwdOpen, setPwdOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  // Sesión del aliado: null = sin sesión (401); error de red = pantalla de reintento
  const meQuery = useQuery<AliadoDTO | null>({
    queryKey: ["aliado-me"],
    queryFn: async () => {
      const res = await fetch("/api/aliados/auth/me")
      if (res.status === 401) return null
      if (!res.ok) throw new Error("No se pudo verificar tu sesión")
      const data = (await res.json()) as { aliado: AliadoDTO }
      return data.aliado
    },
    retry: false,
    staleTime: 60_000,
  })

  const aliado = meQuery.data ?? null
  const status = aliado?.status

  /** Cierra la sesión y limpia todas las queries del portal. */
  async function handleLogout() {
    setLoggingOut(true)
    try {
      await fetch("/api/aliados/auth/logout", { method: "POST" })
    } catch {
      // Incluso si falla la red, limpiamos el estado local
    } finally {
      queryClient.removeQueries({
        predicate: (q) => typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("aliado-"),
      })
      queryClient.setQueryData(["aliado-me"], null)
      setPwdOpen(false)
      setLoggingOut(false)
      toast.success("Sesión cerrada")
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col bg-[#050505]">
      {/* Brillo radial dorado superior */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,rgba(217,164,65,0.14),transparent_65%)]"
      />

      {/* ============ CABECERA ============ */}
      <header className="relative z-10 border-b border-zinc-900 bg-[#050505]/80 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <a href="/" className="flex min-w-0 items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50" aria-label="ALQEMIA PARTNERS · Portal de Aliados">
            <img src="/images/logo-mark.png" alt="Logo de ALQEMIA" className="h-8 w-8 shrink-0" />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[11px] font-bold uppercase tracking-[0.18em] text-gold-bright sm:text-xs">
                ALQEMIA PARTNERS
              </span>
              <span className="block truncate text-[10px] font-medium text-zinc-500 sm:text-[11px]">
                Portal de Aliados
              </span>
            </span>
          </a>

          {/* Menú de usuario (solo con sesión) */}
          {aliado && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 gap-2 border-zinc-800 bg-zinc-950/70 pl-2 pr-3 text-zinc-200 hover:border-gold/40 hover:bg-zinc-900 hover:text-gold-bright"
                  aria-label={`Menú de ${aliado.name}`}
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold/15 text-[11px] font-bold text-gold-bright">
                    {aliado.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="hidden max-w-32 truncate text-sm font-medium sm:inline">{aliado.name.split(" ")[0]}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-zinc-500" aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-60 border-zinc-800 bg-zinc-950 text-zinc-200"
              >
                <DropdownMenuLabel className="flex items-center gap-2">
                  <UserRound className="h-4 w-4 text-gold" aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-zinc-100">{aliado.name}</span>
                    <span className="block truncate text-[11px] font-normal text-zinc-500">{aliado.phone}</span>
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="bg-zinc-800" />
                <DropdownMenuItem
                  className="cursor-pointer text-zinc-300 focus:bg-gold/10 focus:text-gold-bright"
                  onSelect={() => setPwdOpen(true)}
                >
                  <KeyRound className="mr-2 h-4 w-4" aria-hidden />
                  Cambiar clave
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="cursor-pointer text-red-300 focus:bg-red-500/10 focus:text-red-200"
                  onSelect={() => void handleLogout()}
                >
                  <LogOut className="mr-2 h-4 w-4" aria-hidden />
                  Cerrar sesión
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      {/* ============ CONTENIDO ============ */}
      <main className="relative z-10 flex flex-1 flex-col">
        {meQuery.isLoading ? (
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16" role="status" aria-label="Verificando sesión">
            <span className="sr-only">Verificando tu sesión…</span>
            <div className="w-full space-y-4">
              <Skeleton className="mx-auto h-16 w-16 rounded-2xl" />
              <Skeleton className="mx-auto h-5 w-48" />
              <Skeleton className="mx-auto h-3 w-64" />
              <Skeleton className="h-40 w-full rounded-2xl" />
            </div>
          </div>
        ) : meQuery.isError ? (
          <div className="mx-auto w-full max-w-md px-4 py-16">
            <Card className="gap-0 rounded-2xl p-0">
              <EmptyState
                icon={AlertTriangle}
                title="No se pudo verificar tu sesión"
                description={
                  meQuery.error instanceof Error
                    ? meQuery.error.message
                    : "Hubo un problema al consultar el servidor. Intenta de nuevo en unos segundos."
                }
                action={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="border-gold/40 text-gold-bright hover:bg-gold/10 hover:text-gold-bright"
                    onClick={() => void meQuery.refetch()}
                  >
                    <RotateCcw aria-hidden />
                    Reintentar
                  </Button>
                }
              />
            </Card>
          </div>
        ) : !aliado ? (
          <AliadoAuth />
        ) : status === "PENDING" ? (
          <PendingActivation
            aliado={aliado}
            onRefresh={() => void meQuery.refetch()}
            refreshing={meQuery.isFetching}
            onLogout={() => void handleLogout()}
            loggingOut={loggingOut}
          />
        ) : status === "BLOCKED" ? (
          <BlockedScreen aliado={aliado} onLogout={() => void handleLogout()} loggingOut={loggingOut} />
        ) : (
          <AliadoDashboard aliado={aliado} />
        )}
      </main>

      {/* ============ FOOTER ============ */}
      <footer className="relative z-10 mt-auto border-t border-zinc-900">
        <div className="mx-auto w-full max-w-6xl px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center">
          <p className="text-[11px] leading-relaxed text-zinc-600">
            © {new Date().getFullYear()} ALQEMIA · Marketing &amp; Ecommerce — Portal de Aliados
          </p>
          <p className="mt-1 text-[10px] text-zinc-700">
            Vende con comisión · Los clientes y las implementaciones pertenecen a ALQEMIA
          </p>
        </div>
      </footer>

      {/* Diálogo de cambio de clave (menú de usuario) */}
      <ChangePasswordDialog open={pwdOpen} onOpenChange={setPwdOpen} />
    </div>
  )
}
