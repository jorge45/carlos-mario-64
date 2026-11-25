#!/bin/bash
# Lanzador de Carlos Mario 64.
# Doble clic aquí para jugar: levanta un servidor local y abre el navegador.
# (El juego NO funciona bien abriendo index.html directo con doble clic,
#  porque el navegador bloquea las texturas 3D de archivos locales.)

cd "$(dirname "$0")" || exit 1

# Busca un puerto libre a partir del 8000
PORT=8000
while lsof -i :"$PORT" >/dev/null 2>&1; do
  PORT=$((PORT + 1))
done

URL="http://localhost:$PORT/index.html"

echo ""
echo "  🏁  CARLOS MARIO 64"
echo "  -------------------------------------------"
echo "  Servidor corriendo en: $URL"
echo "  Se abrirá el navegador solo en un momento…"
echo ""
echo "  👉 DEJA ESTA VENTANA ABIERTA mientras juegas."
echo "  👉 Para cerrar el juego: cierra esta ventana o pulsa Ctrl+C."
echo "  -------------------------------------------"
echo ""

# Abre el navegador cuando el servidor ya esté listo
( sleep 1; open "$URL" ) &

# Arranca el servidor (se queda corriendo hasta que cierres la ventana)
python3 -m http.server "$PORT"
