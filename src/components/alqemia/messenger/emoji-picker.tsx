"use client"

// ============================================================
// EMOJI PICKER — Emojis reales de uso cotidiano (los de siempre,
// tipo WhatsApp) presentados con la estética del gremio: oro
// sobre zinc oscuro y pestañas temáticas (la pestaña "Alquimia"
// agrupa los glifos que más representan al gremio). Al elegir
// uno se inserta el carácter Unicode de verdad en el campo de
// escritura: se ve al instante, sin comandos, y al enviar
// viaja tal cual y se pinta en el chat en tiempo real.
// ============================================================

import { useState, type JSX } from "react"

import { Hand, Heart, Shapes, Smile, Sparkles } from "lucide-react"

import { cn } from "@/lib/utils"

type EmojiCategory = {
  id: string
  label: string
  icon: typeof Smile
  emojis: string[]
}

const CARAS = [
  "😀","😃","😄","😁","😆","😅","🤣","😂","🙂","🙃","😉","😊","😇",
  "🥰","😍","🤩","😘","😗","😚","😋","😛","😜","🤪","🤗","🤭","🤫",
  "🤔","🤨","😐","😑","🥱","😴","🤤","😪","🥴","🤢","🤮","🤧","😷",
  "🤒","🤕","🥵","🥶","🤯","🥳","😎","🤓","🧐","😕","🙁","😮","😯",
  "😲","😳","🥺","😢","😭","😱","😖","😣","😞","😤","😡","🤬","😈",
  "💀","💩","🤡","👻","🤖","👽",
]

const MANOS = [
  "👋","🤚","✋","🖖","👌","🤌","🤏","✌️","🤞","🤟","🤘","🤙",
  "👈","👉","👆","👇","☝️","👍","👎","✊","👊","🤛","🤜","👏",
  "🙌","👐","🤲","🤝","🙏","💪",
]

const CORAZONES = [
  "❤️","🧡","💛","💚","💙","💜","🤎","🖤","🤍","💔","❣️",
  "💕","💞","💓","💗","💖","💘","💝","💌",
]

const ALQUIMIA = [
  "☀️","🌞","🌝","🌙","🌛","🌜","⭐","🌟","✨","💫","⚡","☄️","🔥",
  "🌈","🔮","🪄","⚗️","🧪","🧫","🧬","🕯️","🔔","🗝️","🔑","👑",
  "💎","🏆","🌀","🌊","❄️","🌱","🍀",
]

const VARIOS = [
  "🎉","🎊","🎈","🎁","🎯","💡","🔍","📈","📊","⏳","⌛","⏰",
  "💰","💳","🥇","✅","❌","❓","❗","‼️","💯","📌","📍","🔗","⚠️",
  "♻️","🔒","🔓","⚙️","🔧","🎵","🎶","📷","📱","💻","🕶️","⚽","🎮",
]

const EMOJI_CATEGORIES: EmojiCategory[] = [
  { id: "caras", label: "Caras", icon: Smile, emojis: CARAS },
  { id: "manos", label: "Manos", icon: Hand, emojis: MANOS },
  { id: "corazones", label: "Corazones", icon: Heart, emojis: CORAZONES },
  { id: "alquimia", label: "Alquimia", icon: Sparkles, emojis: ALQUIMIA },
  { id: "varios", label: "Varios", icon: Shapes, emojis: VARIOS },
]

export function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }): JSX.Element {
  const [tab, setTab] = useState(EMOJI_CATEGORIES[0].id)
  const active = EMOJI_CATEGORIES.find((c) => c.id === tab) ?? EMOJI_CATEGORIES[0]
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 shadow-2xl">
      <div
        className="flex items-center gap-0.5 border-b border-zinc-800 px-1.5 py-1"
        role="tablist"
        aria-label="Categorías de emojis"
      >
        {EMOJI_CATEGORIES.map((cat) => {
          const Icon = cat.icon
          const selected = cat.id === tab
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setTab(cat.id)}
              title={cat.label}
              aria-label={cat.label}
              className={cn(
                "flex h-8 flex-1 items-center justify-center rounded-lg transition-colors",
                selected ? "bg-gold/15 text-gold-bright" : "text-zinc-500 hover:bg-zinc-800 hover:text-zinc-300"
              )}
            >
              <Icon className="h-4 w-4" />
            </button>
          )
        })}
      </div>
      <div className="thin-scrollbar grid max-h-56 grid-cols-8 gap-0.5 overflow-y-auto p-1.5">
        {active.emojis.map((emoji, i) => (
          <button
            key={`${emoji}-${i}`}
            type="button"
            onClick={() => onPick(emoji)}
            className="flex aspect-square items-center justify-center rounded-lg text-xl leading-none transition-transform hover:scale-125 hover:bg-gold/10"
            aria-label={`Insertar el emoji ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  )
}
