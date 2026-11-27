#!/bin/bash
# Lanzador de Carlos Mario 64 (con control por celular).
# Doble clic aquí para jugar: levanta el servidor y abre el navegador.
# El PC y el celular deben estar en la MISMA red WiFi para usar el control.
# Modo 2 JUGADORES (pantalla dividida): conecta DOS celulares al mismo QR;
# el primero será JUGADOR 1 (izquierda) y el segundo JUGADOR 2 (derecha).

cd "$(dirname "$0")" || exit 1

# Busca un puerto libre a partir del 8000
PORT=8000
while lsof -i :"$PORT" >/dev/null 2>&1; do
  PORT=$((PORT + 1))
done

URL="http://localhost:$PORT/index.html"

# Detecta la IP de red local (para el control del celular)
IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "127.0.0.1")

echo ""
echo "  🏁  CARLOS MARIO 64"
echo "  -------------------------------------------"
echo "  Juego (este PC):    $URL"
echo "  Control (celular):  http://$IP:$PORT/control"
echo "  -------------------------------------------"
echo "  📱 En el juego sale un QR: escanéalo con el celular"
echo "     (celular y PC en la MISMA red WiFi)."
echo ""
echo "  🎮 2 JUGADORES: en MODE SELECT elige '2 JUGADORES' y conecta"
echo "     DOS celulares al mismo QR (1º = izquierda, 2º = derecha)."
echo "     Sin celular: J1 con flechas+Espacio, J2 con WASD+F."
echo ""
echo "  👉 DEJA ESTA VENTANA ABIERTA mientras juegas."
echo "  👉 Para cerrar el juego: cierra esta ventana o pulsa Ctrl+C."
echo "  -------------------------------------------"
echo ""

# Abre el navegador cuando el servidor ya esté listo
( sleep 1; open "$URL" ) &

if command -v node >/dev/null 2>&1; then
  # Servidor Node: juego + control del celular
  node control-server.js "$PORT"
else
  echo "  ⚠️  No encontré Node.js — arranco sin control de celular."
  echo "     Instala Node (https://nodejs.org) para usar el control."
  echo ""
  python3 -m http.server "$PORT"
fi
