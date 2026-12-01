"use client"

// ============================================================
// SIGNATURE PAD — Lienzo de firma dibujada a mano (mouse/táctil).
// Lo usan el aliado (firmar contrato) y el titular (firma admin).
// Exporta la firma como dataURL PNG listo para la BD.
// ============================================================

import { useCallback, useEffect, useRef, useState } from "react"
import { Eraser } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function SignaturePad({
  onChange,
  className,
  disabled = false,
}: {
  /** Recibe el dataURL PNG de la firma (null cuando el lienzo queda vacío) */
  onChange: (dataUrl: string | null) => void
  className?: string
  disabled?: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const last = useRef<{ x: number; y: number } | null>(null)
  const hasInk = useRef(false)
  const [isEmpty, setIsEmpty] = useState(true)

  // Ajusta el lienzo a su tamaño CSS real (soporte retina x2)
  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    // Conserva el trazo actual al redimensionar
    const snapshot = hasInk.current ? canvas.toDataURL("image/png") : null
    canvas.width = Math.max(1, Math.round(rect.width * dpr))
    canvas.height = Math.max(1, Math.round(rect.height * dpr))
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.scale(dpr, dpr)
    ctx.lineCap = "round"
    ctx.lineJoin = "round"
    ctx.lineWidth = 2.4
    ctx.strokeStyle = "#f7d97a"
    if (snapshot) {
      const img = new Image()
      img.onload = () => {
        ctx.drawImage(img, 0, 0, rect.width, rect.height)
      }
      img.src = snapshot
    }
  }, [])

  useEffect(() => {
    resizeCanvas()
    window.addEventListener("resize", resizeCanvas)
    return () => window.removeEventListener("resize", resizeCanvas)
  }, [resizeCanvas])

  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  function start(e: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled) return
    const canvas = canvasRef.current
    const p = point(e)
    if (!canvas || !p) return
    canvas.setPointerCapture(e.pointerId)
    drawing.current = true
    last.current = p
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || disabled) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    const p = point(e)
    if (!canvas || !ctx || !p) return
    ctx.beginPath()
    ctx.moveTo(last.current?.x ?? p.x, last.current?.y ?? p.y)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    last.current = p
    if (!hasInk.current) {
      hasInk.current = true
      setIsEmpty(false)
    }
  }

  function end() {
    drawing.current = false
    last.current = null
    if (hasInk.current) onChange(exportPng())
  }

  function exportPng(): string | null {
    const canvas = canvasRef.current
    if (!canvas || !hasInk.current) return null
    // El trazo dorado se compone sobre fondo oscuro para que la
    // firma siempre sea legible en el contrato.
    const out = document.createElement("canvas")
    out.width = canvas.width
    out.height = canvas.height
    const ctx = out.getContext("2d")
    if (!ctx) return null
    ctx.fillStyle = "#0a0a0a"
    ctx.fillRect(0, 0, out.width, out.height)
    ctx.drawImage(canvas, 0, 0)
    return out.toDataURL("image/png")
  }

  function clear() {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    hasInk.current = false
    setIsEmpty(true)
    onChange(null)
  }

  return (
    <div className={cn("overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/60", className)}>
      <canvas
        ref={canvasRef}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerLeave={end}
        className={cn(
          "block h-40 w-full touch-none",
          disabled ? "cursor-not-allowed opacity-50" : "cursor-crosshair"
        )}
        aria-label="Lienzo para dibujar tu firma"
      />
      <div className="flex items-center justify-between gap-2 border-t border-zinc-800 px-3 py-2">
        <p className="text-[11px] text-zinc-500">
          {isEmpty ? "Dibuja tu firma con el dedo o el mouse" : "Firma registrada"}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs text-zinc-400 hover:text-gold-bright"
          onClick={clear}
          disabled={disabled || isEmpty}
        >
          <Eraser className="mr-1 h-3.5 w-3.5" aria-hidden /> Limpiar
        </Button>
      </div>
    </div>
  )
}
