# KitsunePetApp

## Propósito
Aplicación local de escritorio para recordatorios de hábitos con una mascota kitsune pixel-art.

## Arquitectura actual
React + TypeScript + Vite dentro de Tauri 2. La persistencia provisional usa `localStorage` para que el prototipo sea ejecutable sin servicios externos. El núcleo Rust solo arranca la ventana Tauri.

## Principios
Local-first, sin telemetría, sin cuentas, sin nube, sin Electron. Preferir timers/eventos y dependencias pequeñas. Mantener la mascota pixelada nítida.

## Verificación
`npm run typecheck`, `npm run build` y `npm run tauri:dev`. No se configuraron hooks porque el entorno no expone un sistema de hooks de repositorio soportado.

## Limitaciones conocidas
La primera versión aún no implementa SQLite, bandeja del sistema, ventana transparente separada, notificaciones nativas ni arranque con Windows. Añadirlos cuando el flujo visual y el modelo de tareas estén validados.
