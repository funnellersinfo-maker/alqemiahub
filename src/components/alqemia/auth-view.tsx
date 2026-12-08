"use client"

// ============================================================
// ALQEMIA — La Primera Puerta (AuthView)
// Entrada dopaminérgica: portal dorado orbitando, polvo de oro
// ascendente, wordmark cinético, tarjeta-puerta con borde cónico
// giratorio, botones con sheen y cinta de códice al final.
// ============================================================

import { useCallback, useEffect, useState, type FormEvent } from "react"
import { signIn } from "next-auth/react"
import {
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Loader2,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"

import { AlchemyBackground } from "@/components/alqemia/fx/alchemy-background"
import { GoldenPortal } from "@/components/alqemia/fx/golden-portal"
import { KineticWordmark } from "@/components/alqemia/fx/kinetic-wordmark"
import { Marquee } from "@/components/alqemia/fx/marquee"
import { RegisterEducation } from "@/components/alqemia/register-education"
import { BRAND_PROMISE } from "@/lib/brand"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import type { ApiErrorShape } from "@/lib/types"

// ----------------------------------------------------------------
// Logos de la escena
// ----------------------------------------------------------------

const ORBIT_CHIPS: { icon: LucideIcon; label: string; className: string; delay: string }[] = [
  { icon: Users, label: "Comunidad activa", className: "-left-48 top-4", delay: "0.6s" },
  { icon: GraduationCap, label: "Programas grabados", className: "-right-52 top-16", delay: "1.6s" },
  { icon: Wrench, label: "Herramientas IA", className: "-left-44 bottom-0", delay: "2.6s" },
]

const MARQUEE_ITEMS = [
  "TRANSMUTA CLICKS EN VENTAS",
  "COMUNIDAD · PROGRAMAS · HERRAMIENTAS",
  "EL ORO SE FORJA EN PÚBLICO",
  "NUEVO NIVEL, NUEVA ALQUIMIA",
]

const INPUT_GOLD =
  "h-9 border-white/[0.08] bg-zinc-950/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] transition-all hover:border-white/[0.14] focus-visible:border-gold/50 focus-visible:ring-gold/25 focus-visible:shadow-[0_0_20px_-6px_rgba(217,164,65,0.45)] sm:h-11"

/**
 * Modo inteligente en tiempo real: el tamaño del portal dorado se
 * adapta al viewport actual (altura × anchura) para que la puerta
 * completa —marquee y cierre incluidos— viva en una sola pantalla
 * en cualquier dispositivo. Responde a resize y rotación al instante.
 */
function usePortalSize(active: boolean) {
  const [size, setSize] = useState(112)
  useEffect(() => {
    const calc = () => {
      const h = window.innerHeight
      const w = window.innerWidth
      const mobile = w < 640
      let next: number
      if (h < 700) next = mobile ? 72 : 92
      else if (h < 900) next = mobile ? 88 : 116
      else next = mobile ? 104 : 148
      setSize(next)
    }
    calc()
    window.addEventListener("resize", calc)
    window.addEventListener("orientationchange", calc)
    return () => {
      window.removeEventListener("resize", calc)
      window.removeEventListener("orientationchange", calc)
    }
  }, [active])
  return active ? Math.round(size * 0.6) : size
}

/** Interruptor ojito para ver/ocultar contraseñas y claves. */
function SecretInput({
  id,
  autoComplete,
  placeholder,
  value,
  onChange,
  required = true,
  minLength,
}: {
  id: string
  autoComplete: string
  placeholder: string
  value: string
  onChange: (v: string) => void
  required?: boolean
  minLength?: number
}) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? "text" : "password"}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className={cn(INPUT_GOLD, "mt-2 pr-10")}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
        aria-pressed={show}
        className="absolute right-2 top-1/2 mt-1 -translate-y-1/2 rounded-md p-1.5 text-zinc-500 transition hover:text-gold"
      >
        {show ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
      </button>
    </div>
  )
}

export function AuthView() {
  const [tab, setTab] = useState<"login" | "register">("login")

  // Login con email
  const [loginEmail, setLoginEmail] = useState("")
  const [loginPassword, setLoginPassword] = useState("")
  const [loginLoading, setLoginLoading] = useState(false)

  // Registro con email + código de invitación
  const [regName, setRegName] = useState("")
  const [regEmail, setRegEmail] = useState("")
  const [regPassword, setRegPassword] = useState("")
  const [regInvite, setRegInvite] = useState("")
  const [regLoading, setRegLoading] = useState(false)

  // Educación gamificada tras sellar la invitación (El Códice)
  const [education, setEducation] = useState<null | { name: string; email: string; password: string }>(null)
  const [unlocking, setUnlocking] = useState(false)
  // Modo inteligente: el portal mide según el viewport real, en tiempo real
  const portalSize = usePortalSize(education !== null)

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoginLoading(true)
    try {
      const result = await signIn("credentials", {
        email: loginEmail.trim(),
        password: loginPassword,
        redirect: false,
      })
      if (result?.error) toast.error("Email o contraseña incorrectos")
      // Si el login es correcto, la sesión actualiza y el padre re-renderiza.
    } catch {
      toast.error("No se pudo iniciar sesión. Intenta de nuevo.")
    } finally {
      setLoginLoading(false)
    }
  }

  async function handleRegister(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const name = regName.trim()
    const email = regEmail.trim()
    if (regPassword.length < 6) {
      toast.error("La contraseña debe tener al menos 6 caracteres")
      return
    }
    if (!regInvite.trim()) {
      toast.error("Ingresa tu código de invitación")
      return
    }
    setRegLoading(true)
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password: regPassword,
          inviteCode: regInvite.trim(),
        }),
      })
      if (!res.ok) {
        const errorData = (await res.json().catch(() => null)) as ApiErrorShape | null
        toast.error(errorData?.error ?? "No se pudo crear tu cuenta")
        return
      }
      // Invitación sellada → El Códice educa al prospecto antes de entrar
      setEducation({ name, email, password: regPassword })
    } catch {
      toast.error("No se pudo crear tu cuenta. Intenta de nuevo.")
    } finally {
      setRegLoading(false)
    }
  }

  /** Al terminar el Códice: cruce dopaminérgico de la puerta */
  const handleUnlock = useCallback(async () => {
    if (!education) return
    setUnlocking(true)
    try {
      const result = await signIn("credentials", {
        email: education.email,
        password: education.password,
        redirect: false,
      })
      if (result?.error) {
        toast.success("Cuenta creada. Ingresa desde la pestaña Ingresar.")
        setEducation(null)
        setTab("login")
      }
      // Si el login es correcto, la sesión actualiza y el Hub toma el relevo.
    } catch {
      toast.error("No se pudo ingresar. Usa la pestaña Ingresar.")
      setEducation(null)
      setTab("login")
    } finally {
      setUnlocking(false)
    }
  }, [education])

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-[#050505]">
      {/* Fondo vivo: auroras + polvo de oro + retícula */}
      <AlchemyBackground density={1.15} />
      {/* Grano fino de película sobre toda la escena */}
      <div className="alq-noise" aria-hidden="true" />

      {/* ============ ESCENA ============ */}
      <main className="relative z-10 flex flex-1 flex-col items-center px-4 pb-4 pt-[clamp(0.75rem,2.4dvh,2.5rem)] sm:pb-6">
        <div
          className={cn(
            "flex w-full flex-1 flex-col items-center justify-center",
            education
              ? "gap-4 sm:gap-5"
              : "gap-[clamp(0.9rem,2.2dvh,1.6rem)] sm:gap-[clamp(1.1rem,2.8dvh,2.25rem)]"
          )}
        >
          {/* El Portal Dorado con chips orbitando (escena compacta durante el Códice) */}
          <div className="relative">
            <GoldenPortal size={tab === "register" ? Math.round(portalSize * 0.85) : portalSize} />
            {!education &&
              ORBIT_CHIPS.map((chip) => (
              <div
                key={chip.label}
                aria-hidden="true"
                className={cn(
                  "animate-float absolute hidden items-center gap-2 rounded-full border border-gold/25 bg-zinc-950/85 px-4 py-2 text-xs font-medium text-zinc-300 shadow-[0_8px_30px_-10px_rgba(217,164,65,0.35)] backdrop-blur-md lg:flex",
                  chip.className
                )}
                style={{ animationDelay: chip.delay }}
              >
                <chip.icon className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                {chip.label}
              </div>
            ))}
          </div>

          {/* Wordmark cinético + promesa */}
          <div className="animate-fade-up text-center [animation-delay:0.6s]">
            <KineticWordmark className={education ? "text-lg sm:text-xl" : "text-xl sm:text-2xl lg:text-3xl"} />
            <p
              className={cn(
                "mt-2 max-w-xs text-balance text-sm leading-relaxed text-zinc-400 sm:mt-3 sm:max-w-none",
                education ? "hidden" : "sm:text-base",
                !education && tab === "register" && "[@media(max-height:699px)]:hidden"
              )}
            >
              Donde el marketing se{" "}
              <span className="gold-text font-semibold">transmuta</span> en ventas
            </p>
            {/* Línea de marca: el método del gremio, en dorado susurrado */}
            {!education && (
              <div
                className={cn(
                  "mt-2.5 flex items-center justify-center gap-3 sm:mt-4",
                  tab === "register" && "[@media(max-height:699px)]:hidden"
                )
                }
                aria-hidden="true"
              >
                <span className="h-px w-10 bg-gradient-to-r from-transparent to-gold/40 sm:w-14" />
                <p className="text-[10px] font-medium uppercase tracking-[0.32em] text-zinc-500 sm:text-[11px]">
                  Aprende · Implementa · Conecta ·{" "}
                  <span className="text-gold/90">Crece</span>
                </p>
                <span className="h-px w-10 bg-gradient-to-l from-transparent to-gold/40 sm:w-14" />
              </div>
            )}
          </div>

          {/* ============ LA PUERTA ============ */}
          {education ? (
            <RegisterEducation
              key={education.email}
              name={education.name}
              unlocking={unlocking}
              onUnlock={() => void handleUnlock()}
            />
          ) : (
          <div className="relative mb-3 w-full max-w-md sm:mb-4">
          <div
            className="gate-card animate-fade-up p-3.5 pb-12 [animation-delay:0.85s] sm:p-6 sm:pb-10"
          >
            <Tabs
              value={tab}
              onValueChange={(value) => setTab(value === "register" ? "register" : "login")}
            >
              <TabsList className="alq-inset h-9 w-full rounded-xl bg-zinc-950/80 sm:h-11">
                <TabsTrigger
                  value="login"
                  data-active={tab === "login"}
                  className="nav-underline rounded-lg text-zinc-400 transition-all hover:text-zinc-200 data-[state=active]:bg-gold/[0.07] data-[state=active]:text-gold-bright"
                >
                  Ingresar
                </TabsTrigger>
                <TabsTrigger
                  value="register"
                  data-active={tab === "register"}
                  className="nav-underline rounded-lg text-zinc-400 transition-all hover:text-zinc-200 data-[state=active]:bg-gold/[0.07] data-[state=active]:text-gold-bright"
                >
                  Crear cuenta
                </TabsTrigger>
              </TabsList>

              <TabsContent value="login" className="mt-2.5 data-[state=active]:animate-view sm:mt-4">
                <form onSubmit={handleLogin} className="space-y-2.5 sm:space-y-4">
                  <div>
                    <Label htmlFor="login-email">Email</Label>
                    <Input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="tu@email.com"
                      className={cn(INPUT_GOLD, "mt-2")}
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="login-password">Contraseña</Label>
                    <SecretInput
                      id="login-password"
                      autoComplete="current-password"
                      placeholder="Tu contraseña"
                      value={loginPassword}
                      onChange={setLoginPassword}
                    />
                  </div>
                  <Button type="submit" className="btn-gold h-10 w-full font-semibold sm:h-11" disabled={loginLoading}>
                    {loginLoading ? (
                      <Loader2 className="animate-spin" aria-hidden="true" />
                    ) : null}
                    Cruzar la puerta
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="register" className="mt-2.5 data-[state=active]:animate-view sm:mt-4">
                <form onSubmit={handleRegister} className="space-y-2.5 sm:space-y-4">
                  <div>
                    <Label htmlFor="register-name">Nombre completo</Label>
                    <Input
                      id="register-name"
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
                    <Label htmlFor="register-email">Email</Label>
                    <Input
                      id="register-email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="tu@email.com"
                      className={cn(INPUT_GOLD, "mt-2")}
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="register-password">Contraseña</Label>
                      <span className="text-xs text-zinc-500">Mínimo 6 caracteres</span>
                    </div>
                    <SecretInput
                      id="register-password"
                      autoComplete="new-password"
                      placeholder="Crea una contraseña"
                      value={regPassword}
                      onChange={setRegPassword}
                      minLength={6}
                    />
                  </div>
                  <div>
                    <Label htmlFor="register-invite" className="flex items-center gap-1.5">
                      <KeyRound className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                      Código de invitación
                    </Label>
                    <Input
                      id="register-invite"
                      type="text"
                      required
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="ALQ-XXXX-XXXX"
                      className={cn(INPUT_GOLD, "mt-2 font-mono tracking-widest uppercase")}
                      value={regInvite}
                      onChange={(e) => setRegInvite(e.target.value.toUpperCase())}
                    />
                    <p className="mt-1.5 hidden text-[11px] leading-relaxed text-zinc-500 [@media(min-height:720px)]:block">
                      El registro es exclusivo: tu código fue emitido por ALQEMIA para este mismo correo.
                    </p>
                  </div>
                  <Button type="submit" className="btn-gold h-10 w-full font-semibold sm:h-11" disabled={regLoading}>
                    {regLoading ? (
                      <Loader2 className="animate-spin" aria-hidden="true" />
                    ) : null}
                    Sellar mi invitación
                  </Button>
                </form>
              </TabsContent>
            </Tabs>

            <div className="gold-hairline mt-4 opacity-50 sm:mt-6" aria-hidden="true" />
            <p className="mt-3 text-center text-[11px] leading-relaxed text-zinc-500 sm:mt-4">
              Al entrar aceptas las reglas del gremio.
              <br />© ALQEMIA · Marketing & Ecommerce
            </p>
          </div>

            {/* ============ CINTA DE CÓDICE ============ */}
            {/* Cinta dorada a todo lo ancho que roza la esquina inferior
                de la Puerta, cruzando la franja reservada bajo el cierre
                (sin pisar jamás el texto de copyright) */}
            <div
              aria-hidden="true"
              className="absolute inset-x-[-50vw] bottom-[-22px] z-20 -rotate-[1.1deg]"
            >
              <Marquee items={MARQUEE_ITEMS} />
            </div>
          </div>
          )}

          {/* ============ MANIFIESTO SUSURRADO ============ */}
          {/* El idioma común se respira antes de cruzar la puerta */}
          {!education && (
            <div className="animate-fade-up flex w-full max-w-md flex-col items-center gap-1.5 text-center [animation-delay:1.1s] sm:max-w-2xl sm:flex-row sm:justify-center sm:gap-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-zinc-500 [@media(max-height:699px)]:hidden">
                El idioma común
              </p>
              <span aria-hidden="true" className="hidden h-px w-8 bg-gradient-to-r from-transparent via-gold/40 to-transparent sm:block" />
              {/* Promesa en dos versos ordenados: gris arriba, oro abajo */}
              <p className="text-xs leading-relaxed text-zinc-400">
                <span className="block">{BRAND_PROMISE.split(". ")[0]}.</span>
                <span className="mt-0.5 block font-semibold text-gold/90">
                  {BRAND_PROMISE.split(". ")[1]}
                </span>
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
