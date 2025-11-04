# Despliegue del backend (Render / Railway / Heroku)

Este backend está listo para ser desplegado en plataformas como **Render** o **Railway**.

Pasos rápidos (Render):
1. Crear nuevo servicio Web, conectar repo o subir ZIP.
2. Establecer `PORT` si es necesario (Render lo asigna automáticamente).
3. Añadir variables de entorno opcionales o reemplazar `vapidKeys.json` con tus claves VAPID reales.
4. Ejecutar `npm install` y `npm start`.

**Generar claves VAPID** (local):
- Instala web-push globalmente o usa node:
```js
const webpush = require('web-push');
console.log(webpush.generateVAPIDKeys());
```

Copia las claves y reemplaza `backend/vapidKeys.json` con:
```json
{ "publicKey": "...", "privateKey": "...", "contact": "mailto:tu-email@example.com" }
```

Luego despliega. El backend guardará suscripciones en `db.json` (almacenamiento local). Para producción, conecta una base de datos real o cloud storage.
