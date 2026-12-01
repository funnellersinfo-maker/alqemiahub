"use client"

// ============================================================
// PORTAL DE ALIADOS — Autenticación (teléfono + clave)
// Los aliados entran con su número de celular como usuario y
// clave por defecto. El registro crea la cuenta en estado
// PENDING y devuelve el código de activación que el aliado
// debe entregar al equipo ALQEMIA. Al autenticarse se escribe
// el resultado en la query ["aliado-me"] y el portal cambia de
// estado automáticamente.
// ============================================================

import { useState, type FormEvent } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { Handshake, Loader2, Smartphone } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import type { AliadoDTO } from "@/lib/types"

// ------------------------------------------------------------
// Estilos dorados (misma identidad que la entrada principal)
// ------------------------------------------------------------

const INPUT_GOLD =
  "h-11 border-zinc-800 bg-zinc-950/70 transition-all focus-visible:border-gold/50 focus-visible:ring-gold/25 focus-visible:shadow-[0_0_20px_-6px_rgba(217,164,65,0.45)]"

function PhoneIcon() {
  return <Smartphone className="h-3.5 w-3.5 text-gold" aria-hidden />
}

// ------------------------------------------------------------
// Componente
// ------------------------------------------------------------

export function AliadoAuth() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<"login" | "register">("login")

  // Ingreso
  const [loginPhone, setLoginPhone] = useState("")
  const [loginPassword, setLoginPassword] = useState("")
  const [loginLoading, setLoginLoading] = useState(false)

  // Registro
  const [regName, setRegName] = useState("")
  const [regPhone, setRegPhone] = useState("")
  const [regEmail, setRegEmail] = useState("")
  const [regLoading, setRegLoading] = useState(false)

  /** Escribe el aliado en la query de sesión: el portal cambia de pantalla solo. */
  function setSession(aliado: AliadoDTO) {
    queryClient.setQueryData(["aliado-me"], aliado)
  }

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const phone = loginPhone.trim()
    if (!/^\d{10,15}$/.test(phone)) {
      toast.error("Ingresa un número de celular válido (10-15 dígitos)")
      return
    }
    setLoginLoading(true)
    try {
      const res = await fetch("/api/aliados/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, password: loginPassword }),
      })
      const data = (await res.json().catch(() => ({}))) as { aliado?: AliadoDTO; error?: string }
      if (!res.ok || !data.aliado) {
        toast.error(data.error ?? "Número o clave incorrectos")
        return
      }
      if (data.aliado.status === "BLOCKED") {
        // El portal mostrará la pantalla de bloqueo
        setSession(data.aliado)
        return
      }
      toast.success(`Bienvenido, ${data.aliado.name.split(" ")[0]}`)
      setSession(data.aliado)
    } catch {
      toast.error("No se pudo iniciar sesión. Intenta de nuevo.")
    } finally {
      setLoginLoading(false)
    }
  }

  async function handleRegister(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const name = regName.trim()
    const phone = regPhone.trim()
    const email = regEmail.trim()
    if (name.length < 2) {
      toast.error("Ingresa tu nombre completo")
      return
    }
    if (!/^\d{10,15}$/.test(phone)) {
      toast.error("Ingresa un número de celular válido (10-15 dígitos)")
      return
    }
    setRegLoading(true)
    try {
      const res = await fetch("/api/aliados/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, email: email || undefined }),
      })
      const data = (await res.json().catch(() => ({}))) as { aliado?: AliadoDTO; error?: string }
      if (!res.ok || !data.aliado) {
        toast.error(data.error ?? "No se pudo crear tu cuenta")
        return
      }
      toast.success("Cuenta creada. Entrega tu código de activación al equipo ALQEMIA.")
      setSession(data.aliado)
    } catch {
      toast.error("No se pudo crear tu cuenta. Intenta de nuevo.")
    } finally {
      setRegLoading(false)
    }
  }

  return (
    <div className="flex w-full flex-1 flex-col items-center justify-center px-4 py-10 sm:py-14">
      <div className="w-full max-w-md">
        {/* Marca de la escena */}
        <div className="mb-6 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-gold-bright">
            <Handshake className="h-3.5 w-3.5" aria-hidden />
            Portal de aliados
          </span>
          <h1 className="mt-3 text-2xl font-bold text-white sm:text-3xl">Vende con ALQEMIA</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-zinc-400">
            Ingresa con tu celular para explorar el catálogo, suscribirte a servicios y firmar
            tus contratos de comisión.
          </p>
        </div>

        {/* Tarjeta-puerta */}
        <div className="gate-card p-5 sm:p-7">
          <Tabs
            value={tab}
            onValueChange={(value) => setTab(value === "register" ? "register" : "login")}
          >
            <TabsList className="grid h-11 w-full grid-cols-2 bg-zinc-950/80">
              <TabsTrigger value="login" className="data-[state=active]:text-gold-bright">
                Ingresar
              </TabsTrigger>
              <TabsTrigger value="register" className="data-[state=active]:text-gold-bright">
                Crear cuenta
              </TabsTrigger>
            </TabsList>

            {/* ============ INGRESAR ============ */}
            <TabsContent value="login" className="mt-4 data-[state=active]:animate-view">
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <Label htmlFor="aliado-login-phone" className="flex items-center gap-1.5">
                    <PhoneIcon />
                    Número de celular
                  </Label>
                  <Input
                    id="aliado-login-phone"
                    type="tel"
                    required
                    inputMode="numeric"
                    autoComplete="username"
                    placeholder="3001234567"
                    className={cn(INPUT_GOLD, "mt-2")}
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(e.target.value.replace(/\D/g, ""))}
                  />
                </div>
                <div>
                  <Label htmlFor="aliado-login-password">Clave</Label>
                  <Input
                    id="aliado-login-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    placeholder="Tu clave (por defecto: tu celular)"
                    className={cn(INPUT_GOLD, "mt-2")}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                  />
                  <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
                    Si nunca cambiaste tu clave, es tu mismo número de celular.
                  </p>
                </div>
                <Button type="submit" className="btn-gold h-11 w-full font-semibold" disabled={loginLoading}>
                  {loginLoading ? <Loader2 className="animate-spin" aria-hidden /> : null}
                  Ingresar al portal
                </Button>
              </form>
            </TabsContent>

            {/* ============ CREAR CUENTA ============ */}
            <TabsContent value="register" className="mt-4 data-[state=active]:animate-view">
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <Label htmlFor="aliado-reg-name">Nombre completo</Label>
                  <Input
                    id="aliado-reg-name"
                    type="text"
                    required
                    autoComplete="name"
                    placeholder="Tu nombre y apellido"
                    className={cn(INPUT_GOLD, "mt-2")}
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="aliado-reg-phone" className="flex items-center gap-1.5">
                    <PhoneIcon />
                    Número de celular
                  </Label>
                  <Input
                    id="aliado-reg-phone"
                    type="tel"
                    required
                    inputMode="numeric"
                    autoComplete="username"
                    placeholder="3001234567"
                    className={cn(INPUT_GOLD, "mt-2")}
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value.replace(/\D/g, ""))}
                  />
                  <p className="mt-1.5 text-[11px] leading-relaxed text-gold/80">
                    Tu número de celular será tu clave de acceso.
                  </p>
                </div>
                <div>
                  <Label htmlFor="aliado-reg-email">
                    Email <span className="font-normal text-zinc-500">(opcional)</span>
                  </Label>
                  <Input
                    id="aliado-reg-email"
                    type="email"
                    autoComplete="email"
                    placeholder="tu@email.com"
                    className={cn(INPUT_GOLD, "mt-2")}
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                  />
                </div>
                <Button type="submit" className="btn-gold h-11 w-full font-semibold" disabled={regLoading}>
                  {regLoading ? <Loader2 className="animate-spin" aria-hidden /> : null}
                  Crear mi cuenta
                </Button>
              </form>
            </TabsContent>
          </Tabs>

          <p className="mt-5 text-center text-[11px] leading-relaxed text-zinc-500">
            Al crear tu cuenta recibirás un código de activación para el equipo ALQEMIA.
          </p>
        </div>
      </div>
    </div>
  )
}
