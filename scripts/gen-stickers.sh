#!/bin/bash
# Genera los stickers del gremio (ALQEMIA Messenger) — estilo dorado sobre negro
cd /home/z/my-project
mkdir -p public/images/stickers

S="die-cut sticker, metallic gold gradient line art on very dark charcoal background, glossy outline sticker, esoteric alchemy aesthetic, minimal, high quality, centered"

z-ai image -p "Cute golden sun alchemical symbol with smiling face, $S" -o public/images/stickers/sol.png -s 1024x1024
z-ai image -p "Golden crescent moon alchemical symbol with sleepy serene face, $S" -o public/images/stickers/luna.png -s 1024x1024
z-ai image -p "Golden triangle alchemical fire symbol with rising flame, $S" -o public/images/stickers/ignis.png -s 1024x1024
z-ai image -p "Golden ouroboros serpent dragon eating its own tail in a circle, $S" -o public/images/stickers/ouroboros.png -s 1024x1024
z-ai image -p "Golden alchemical furnace athanor with golden flames, $S" -o public/images/stickers/athanor.png -s 1024x1024
z-ai image -p "Golden elixir potion bottle with sparkles and stars, $S" -o public/images/stickers/elixir.png -s 1024x1024
z-ai image -p "Golden phoenix rising with spread wings, $S" -o public/images/stickers/phoenix.png -s 1024x1024
z-ai image -p "Golden ornate key with alchemical crown on top, $S" -o public/images/stickers/clavis.png -s 1024x1024

echo "STICKERS DONE"
