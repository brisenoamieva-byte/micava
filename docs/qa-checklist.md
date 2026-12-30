# Checklist de QA — Sprint 1

Prueba manual en **iPhone Safari** y **Android Chrome**, contra `npm run build && npm run start` o contra el deploy que se esté validando.

El código de barras no forma parte de este cierre. El EAN no da añada ni identidad suficiente, así que el escaneo sigue siendo la foto de la etiqueta.

## Registro

- [ ] `/registro` sin código: la cuenta se crea y entra a `/cava`.
- [ ] El campo dice “Código de invitación (opcional)” y el formulario se envía vacío.
- [ ] `/registro` con un código válido: la cuenta se crea y el código queda canjeado.
- [ ] Un código inválido muestra el error y no crea la cuenta.
- [ ] La landing muestra “Empieza gratis” / “Start free” y no pide invitación.

## Prueba sin cuenta

- [ ] `/try` abre sin sesión, con la cava de ejemplo y el botón de foto.
- [ ] Escanear una etiqueta anónima devuelve la historia.
- [ ] La misma IP, al intentar otra botella el mismo día, ve el aviso de cupo (429). Los topes por IP y día son 2 escaneos y 3 historias, contados aparte.
- [ ] Si la historia falla, “Reintentar historia” la pide otra vez sin repetir la foto.
- [ ] “Guardar en mi cava” lleva a `/registro?from=try`.

## Compartir

- [ ] En la ficha, “Compartir como imagen” abre el menú del teléfono y permite mandar el PNG a WhatsApp. En escritorio, si el navegador no comparte archivos, descarga el PNG.
- [ ] El texto que acompaña la imagen incluye un enlace a `cavatale.com` con `utm_source=whatsapp`, `utm_medium=share` y `utm_campaign=mesa` o `wine`.
- [ ] Compartir la cava pública agrega `ref=<handle>` y `utm_campaign=cellar`.
- [ ] El enlace de invitación lleva `utm_source=invite` y `utm_medium=whatsapp`.

## Cava pública

- [ ] `/u/<handle-que-no-existe>` responde 404 y “Cava no encontrada”.
