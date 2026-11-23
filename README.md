# Carlos Mario 64

Un homenaje casero a Mario Kart 64, con personajes propios. Corre en el navegador (PC o TV conectada por HDMI), controlado por teclado.

## Cómo jugar

No requiere instalación ni build. Solo necesitas servir la carpeta por HTTP (los navegadores bloquean algunos recursos al abrir `index.html` directo con doble clic):

```bash
python3 -m http.server 8080
```

Luego abre `http://localhost:8080` en el navegador. Para jugar en la TV, conecta el PC por HDMI y pon el navegador en pantalla completa (F11).

## Controles

- **Flechas** o **W A S D**: acelerar / frenar / girar
- **Enter**: confirmar / avanzar de pantalla
- **Esc**: volver a la pantalla anterior

## Flujo actual

1. Portada "Carlos Mario 64" — Enter para continuar
2. Selección de modo (1 Jugador / 2 Jugadores — próximamente)
3. Selección de personaje (8 personajes)
4. Mundo 1: Circuito Carlos Mario — carrera de 3 vueltas con césped que frena y muros

## Estructura

```
index.html          pantallas del juego
style.css           estilos de todas las pantallas
js/data.js          datos de los personajes jugables
js/track.js         definición matemática de la pista (Mundo 1)
js/race.js          motor de la carrera (física, cámara, render en canvas)
js/main.js          máquina de estados y navegación por teclado
assets/characters/  fotos de personajes recortadas a cuadrado
assets/ui/          arte de portada
personajes/         fuentes originales de las fotos (sin procesar)
```

## Próximos pasos

- Modo 2 jugadores (pantalla dividida)
- Más mundos/pistas
- Items (caparazones, bananas, etc.)
- Oponentes controlados por IA
