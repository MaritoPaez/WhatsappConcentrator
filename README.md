# WhatsApp Concentrator (Evolution API v2)

Concentrador web multi-línea de WhatsApp open-source para monitorear, auditar y responder manualmente todas tus instancias de **Evolution API v2** desde un solo lugar (PC o celular).

## Características principales

- **Configuración directa desde la interfaz:** pestaña dedicada de **Configuración** para cargar tu `EVOLUTION_API_URL`, `API Key`, `Webhook Secret` y credenciales de acceso sin tener que editar archivos `.env` (con botón **Probar conexión** y recarga en caliente).
- **Rail lateral multi-línea (estilo Discord/Slack):** todas tus instancias con indicador de estado en vivo (`Conectada`, `Conectando`, `Desconectada`), contador de mensajes sin leer y atajos rápidos (`Ctrl+1` a `Ctrl+9`).
- **Panel de Salud:** vista global de líneas activas/caídas, última actividad, reinicio rápido y reconexión escaneando el **QR directo desde la web**.
- **Bandeja Unificada:** agrupá en una sola lista todas las conversaciones de tus líneas conectadas, con filtros de *Sin leer*, *Respuestas de clientes* y por instancia.
- **Visor de chats completo:** leé lo que enviaron tus sistemas de turnos/tickets y respondé manualmente con **texto, imágenes, documentos o notas de voz**.
- **Tiempo real + respaldo automático:** soporta **Webhooks de Evolution API v2** y además incluye sincronización automática (polling) por si lo corrés en tu PC local sin exponer puertos.
- **Login seguro:** acceso protegido por usuario/contraseña con cookies `HttpOnly` firmadas.
- **Modo Demo integrado:** si todavía no conectaste tu Evolution API, arranca con líneas y chats de ejemplo interactivos para probar todo al instante.

---

## 1. Desplegar con Docker en 1 minuto (VPS o local)

No hace falta crear ningún `.env` para empezar:

```bash
git clone https://github.com/MaritoPaez/WhatsappConcentrator.git
cd WhatsappConcentrator
docker compose up -d --build
```

1. Abrí `http://tu-servidor:3001` en el navegador.
2. Ingresá con las credenciales iniciales por defecto: `admin` / `changeme123`.
3. Entrá a la pestaña **Configuración** (ícono de engranaje en la barra lateral izquierda):
   - Elegí **Evolution API v2**, pegá tu URL y Global API Key, hacé clic en **Probar conexión** y luego **Guardar y aplicar**.
   - Cambiá tu usuario y contraseña de acceso en la sección **Acceso al Panel**.

La configuración se guarda automáticamente en `./data/settings.json` (montado como volumen Docker y excluido de git).

---

## 2. Correr en local para desarrollo

```bash
npm install
npm run install:all
npm run dev
```

Abrí `http://localhost:5173` en tu navegador. Si preferís usar variables de entorno en vez de la UI, también podés copiar `.env.example` a `.env`.

---

## 3. Webhook opcional para tiempo real instantáneo

Si desplegás el concentrador en un VPS y querés que los mensajes entrantes, los envíos de tus otras apps y los cambios de conexión aparezcan al instante, copiá la URL desde la pestaña **Configuración** y pegala en el Global Webhook de tu **Evolution API v2**:

```text
https://tu-concentrador.dominio.com/api/webhooks/evolution
```

*(O si comparten red Docker interna: `http://whatsapp-concentrator:3001/api/webhooks/evolution`)*

Eventos recomendados en Evolution API v2:
- `MESSAGES_UPSERT`
- `MESSAGES_UPDATE`
- `CONNECTION_UPDATE`
- `QRCODE_UPDATED`
- `CHATS_UPSERT`
- `CHATS_UPDATE`
