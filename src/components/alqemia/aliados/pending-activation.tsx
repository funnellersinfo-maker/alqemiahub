"use client"

// ============================================================
// PORTAL DE ALIADOS — Pantalla de activación pendiente
// La cuenta se crea en estado PENDING: el aliado debe entregar
// su código de activación al titular, quien lo valida desde el
// panel interno. Aquí se muestra el código en grande (con copia
// al portapapeles), se recuerda que la clave es el celular y se
// ofrece un botón para reverificar el estado (por si el equipo
// ya activó la cuenta mientras tanto).
// ============================================================

import { useState } from "react"
import { Check, Clock, Copy, KeyRound, Loader2, LogOut, RefreshCw, ShieldCheck } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import type { AliadoDTO } from "@/lib/types"

export function PendingActivation({
  aliado,
  onRefresh,
  refreshing,
  onLogout,
  loggingOut,
}: {
  aliado: AliadoDTO
  /** Vuelve a consultar /api/aliados/auth/me por si el titular ya activó la cuenta */
  onRefresh: () => void
  refreshing: boolean
  onLogout: () => void
  loggingOut: boolean
}) {
  const [copied, setCopied] = useState(false)

  async function copyCode() {
    if (!aliado.accessCode) return
    try {
      await navigator.clipboard.writeText(aliado.accessCode)
      setCopied(true)
      toast.success("Código copiado al portapapeles")
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("No se pudo copiar el código")
    }
  }

  return (
    <div className="flex w-full flex-1 flex-col items-center justify-center px-4 py-10 sm:py-14">
      <Card className="w-full max-w-lg gap-0 rounded-2xl border-gold/25 bg-gradient-to-b from-gold/10 via-zinc-950/80 to-zinc-950/80 p-6 text-center sm:p-8">
        {/* Icono */}
        <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-gold/30 bg-gold/15">
          <ShieldCheck className="h-8 w-8 text-gold" aria-hidden />
          <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border border-gold/40 bg-zinc-950">
            <Clock className="h-3.5 w-3.5 text-gold-bright" aria-hidden />
          </span>
        </div>

        <h1 className="mt-5 text-xl font-bold text-white sm:text-2xl">
          Cuenta creada · pendiente de activación
        </h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-zinc-400">
          Entrega este código al equipo ALQEMIA para activar tu cuenta. Tu clave es tu número
          de celular.
        </p>

        {/* Código de acceso */}
        <div className="mt-6 rounded-2xl border border-gold/30 bg-zinc-950/80 p-4 sm:p-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-zinc-500">
            Código de activación
          </p>
          <div className="mt-2 flex items-center justify-center gap-3">
            <p
              className="select-all font-mono text-2xl font-bold tracking-[0.3em] text-gold-bright sm:text-4xl"
              aria-label={`Código de activación ${aliado.accessCode ?? ""}`}
            >
              {aliado.accessCode ?? "— — — —"}
            </p>
            {aliado.accessCode && (
              <Button
                type="button"
                size="icon"
                variant="outline"
                onClick={() => void copyCode()}
                className="h-10 w-10 shrink-0 border-gold/40 text-gold-bright hover:bg-gold/10 hover:text-gold-bright"
                aria-label="Copiar código de activación"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-400" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              </Button>
            )}
          </div>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
            <KeyRound className="h-3.5 w-3.5 text-gold/70" aria-hidden />
            Tu clave: tu número de celular ({aliado.phone})
          </p>
        </div>

        {/* Acciones — apiladas en móvil, con texto que nunca se corta */}
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <Button
            type="button"
            className="btn-gold h-11 min-w-0 flex-1 whitespace-normal px-4 font-semibold leading-tight"
            onClick={onRefresh}
            disabled={refreshing || loggingOut}
          >
            {refreshing ? <Loader2 className="shrink-0 animate-spin" aria-hidden /> : <RefreshCw className="shrink-0" aria-hidden />}
            Revisar de nuevo
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 min-w-0 flex-1 whitespace-normal border-zinc-800 px-4 leading-tight text-zinc-300 hover:border-gold/40 hover:text-gold-bright"
            onClick={onLogout}
            disabled={refreshing || loggingOut}
          >
            {loggingOut ? <Loader2 className="shrink-0 animate-spin" aria-hidden /> : <LogOut className="shrink-0" aria-hidden />}
            Cerrar sesión
          </Button>
        </div>

        <p className="mt-5 text-[11px] leading-relaxed text-zinc-600">
          La activación la realiza el titular de ALQEMIA desde el panel interno. Mientras tanto
          puedes cerrar sesión y volver más tarde.
        </p>
      </Card>
    </div>
  )
}
