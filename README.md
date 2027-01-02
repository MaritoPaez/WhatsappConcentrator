# WhatsApp Concentrator (Evolution API v2)

Concentrador web **open-source y auto-alojable (PWA)** para monitorear, auditar y gestionar múltiples líneas de WhatsApp conectadas a **Evolution API v2** desde una sola interfaz moderna (PC o celular).

Pensado para quienes tienen varias líneas de WhatsApp corriendo automatizaciones (turnos, tickets, recordatorios, cobranzas, soporte) y necesitan verificar en segundos si todas están conectadas, revisar qué enviaron sus sistemas, responder manualmente a clientes o reconectar una línea caída por QR sin entrar a múltiples teléfonos.

## Características principales

- **Configuración directa desde la app:** pestaña **Configuración** para cargar tu `EVOLUTION_API_URL`, `Global API Key`, credenciales de acceso y alertas sin tocar archivos `.env` (con **Probar conexión** y recarga en caliente).
- **Rail lateral multi-línea (estilo Discord/Slack):** todas tus instancias con estado en vivo (`Conectada`, `Conectando`, `Desconectada`), contador de no leídos, atajos `Ctrl+1..9`, y opción para **ocultar y reordenar** instancias arrastrando o con flechas.
- **Panel de Salud y reconexión por QR:** vista global de líneas activas/caídas, reinicio rápido y generación/escaneo de código QR directo desde el navegador.
- **Bandeja Unificada + Visor completo:** todas las conversaciones en un solo lugar, envío de **texto, imágenes, videos, documentos y notas de voz**, botón para **iniciar chat nuevo por número**, botón **Marcar todos como leídos** y resolución automática de nombres de contacto (`@lid`) en grupos.
- **Alertas 24/7:** notificaciones del navegador/PWA (al caer una línea o llegar mensajes nuevos) + **alertas opcionales por Telegram** desde el servidor si una línea se desconecta (incluso con la app cerrada).
- **Instalable como App móvil (PWA):** soporta instalación en Android/iOS en pantalla completa y **deslizar hacia abajo para actualizar (pull-to-refresh)**.
- **Modo Demo integrado:** si todavía no conectaste tu Evolution API v2, inicia con líneas y chats de ejemplo interactivos.

---

## 1. Desplegar con Docker en 1 minuto (VPS o local)

No hace falta crear ningún `.env` para empezar:

```bash
git clone https://github.com/MaritoPaez/WhatsappConcentrator.git
cd WhatsappConcentrator
docker compose up -d --build
```

1. Abrí `http://tu-servidor:3001` (o tu subdominio HTTPS con Nginx/Caddy/Traefik).
2. Ingresá con las credenciales iniciales por defecto: `admin` / `changeme123`.
3. Entrá a la pestaña **Configuración** (ícono de engranaje en la barra lateral izquierda):
   - Elegí **Evolution API v2**, pegá tu URL y **Global API Key** (`AUTHENTICATION_API_KEY`), tocá **Probar conexión** y luego **Guardar y aplicar**.
   - Elegí qué instancias mostrar y en qué orden en **Instancias visibles y orden**.
   - Cambiá tu usuario y contraseña en **Acceso al Panel**.
   - *(Opcional)* Activá las notificaciones del navegador y/o cargá tu bot de **Telegram** para recibir alertas si se desconecta una línea.

Toda la configuración se persiste automáticamente en `./data/settings.json` (montado como volumen Docker y excluido de git).

---

## 2. Correr en local para desarrollo

```bash
npm install
npm run install:all
npm run dev
```

Abrí `http://localhost:5173`. Si preferís pre-cargar variables de entorno, también podés copiar `.env.example` a `.env`.

---

## 3. Webhook opcional (tiempo real instantáneo)

Por defecto el concentrador sincroniza automáticamente cada pocos segundos (polling). Si querés que los mensajes y estados lleguen en milisegundos, podés copiar la URL desde **Configuración → Webhook en Tiempo Real** y configurarla como **Global Webhook** en tu Evolution API v2:

```text
https://tu-concentrador.dominio.com/api/webhooks/evolution
```

Eventos recomendados: `MESSAGES_UPSERT`, `MESSAGES_UPDATE`, `CONNECTION_UPDATE`, `QRCODE_UPDATED`, `CHATS_UPSERT`, `CHATS_UPDATE`.
