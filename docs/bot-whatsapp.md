# Bot de WhatsApp del ecosistema David Arteaga®

Código: `api/whatsapp.mjs` · Pruebas: `node --test tests/whatsapp.test.mjs` · Webhook: `https://www.davidarteaga.co/api/whatsapp`

## Arquitectura

```
Instagram (bio, historias, reels) ─┐
Web (formulario, calculadoras)  ───┼─► wa.me / davidarteaga.co/whatsapp|diagnostico|agendar
Google, tarjetas, firma de correo ─┘                     │
                                                         ▼
                              WhatsApp 322 534 7242 (app Business + Cloud API, coexistencia)
                                                         │  webhook firmado por Meta
                                                         ▼
                              Vercel · api/whatsapp.mjs (flujos sin IA generativa)
                                 │            │                 │
                       Aviso a David   Registro de contactos   Pausa del bot cuando
                       (WhatsApp)      (Redis y/o Hoja)        David responde desde la app
```

- **Sin IA generativa**: flujos estructurados (menú, diagnóstico, agenda, derivación). Cumple la política de Meta vigente desde el 15-ene-2026, que prohíbe asistentes de propósito general y permite bots de atención, agenda y calificación de contactos.
- **Coexistencia**: David sigue usando la app WhatsApp Business en su celular. Cuando escribe a un contacto, el bot se calla en ese chat 12 horas (requiere Redis).
- **Sin base de datos obligatoria**: el diagnóstico guarda las respuestas en el id de cada botón. Redis y la Hoja de contactos son opcionales.

## Entradas al bot

| Enlace | Texto prellenado | Flujo |
|---|---|---|
| `davidarteaga.co/whatsapp` (bio de Instagram) | Hola | Bienvenida y menú |
| `davidarteaga.co/diagnostico` (historias, reels, firma) | Quiero el diagnóstico rápido | Diagnóstico |
| `davidarteaga.co/agendar` | Quiero agendar una sesión | Agenda |
| Botón en cada calculadora de `/finanzas` | Quiero revisar mi resultado de … | Revisión de resultado y aviso a David |
| Formulario de asesoría de la web | Datos del formulario | Registro de solicitud y aviso a David |

Palabras que también activan flujos: diagnóstico, agendar/cita/sábado, herramienta/calculadora, fábricas/programa, Instagram/redes, conferencia/taller, productividad, ventas, «hablar con David», «menú».

## Flujos

1. **Diagnóstico rápido (7 preguntas)**: sector, personas vinculadas, medición de ventas por cliente, conversión, productividad por trabajador, procesos y metas, reto principal. Entrega: nivel de brecha en ventas y productividad, por dónde empezar, 2 o 3 calculadoras según el reto y una lectura de requisitos básicos de Fábricas de Productividad (sector y mínimo 4 personas). Aclara que es una lectura preliminar.
2. **Agendar sesión**: sábado presencial en Medellín, Caucasia u otro municipio de Antioquia, o videollamada de 2 horas cualquier día; franja mañana o tarde. David confirma fecha y hora. Si se configura `CALENDAR_URL`, se ofrece el enlace de agenda.
3. **Información**: Fábricas de Productividad, gestión comercial (7 servicios), productividad laboral (6 servicios), conferencias, herramientas gratuitas, redes. Los servicios son los mismos de `/catalogo/` (listas `COMERCIAL`, `PRODUCTIVIDAD` y `BANCA` en `api/whatsapp.mjs`).
4. **Banca comercial (Banco Agrario)**: lista de 10 productos (empresas, vivienda, personas). Cada ficha pide nombre, ciudad, tipo de cliente y monto aproximado, avisa a David y aclara que todo crédito está sujeto a estudio del banco. El bot nunca da tasas.
5. **Derivación a David**: «Hablar con David», mensajes largos, audios, fotos o documentos. Con `DAVID_WA`, el cliente recibe el enlace al WhatsApp personal de David; se le avisa y el bot se pausa en ese chat.
6. **Registro de contactos**: cada diagnóstico, agenda o solicitud se guarda con fecha, número, nombre de perfil, motivo y texto.

## Puesta en marcha (una sola vez)

1. **Meta Business**: en business.facebook.com, verificar el portafolio comercial de David Arteaga® (documento de la empresa o RUT y dominio davidarteaga.co).
2. **App de Meta**: en developers.facebook.com, crear una app tipo «Business» y agregar el producto **WhatsApp**.
3. **Conectar el 322 534 7242 con coexistencia**: el número debe llevar al menos 7 días activo en la app WhatsApp Business actualizada. En el registro, elegir conectar el número existente de la app.
4. **Token permanente**: Configuración del negocio → Usuarios del sistema → crear usuario con permisos `whatsapp_business_messaging` y `whatsapp_business_management` y generar el token.
5. **Variables en Vercel** (Settings → Environment Variables): `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_VERIFY_TOKEN` (texto que tú defines), `WHATSAPP_APP_SECRET`. Recomendadas: `OWNER_WHATSAPP` (número que recibe los avisos, p. ej. 573225347242 si el bot usa una línea distinta), `DAVID_WA` (número personal al que «Hablar con David» envía al cliente; así toda la atención humana queda en el 322) y Redis de Upstash desde Vercel → Storage → Marketplace (crea `KV_REST_API_URL` y `KV_REST_API_TOKEN`). Opcionales: `OWNER_TEMPLATE`, `CALENDAR_URL`, `LEADS_WEBHOOK_URL`. Luego «Redeploy».
6. **Webhook**: en la app de Meta → WhatsApp → Configuración: URL `https://www.davidarteaga.co/api/whatsapp`, token de verificación = `WHATSAPP_VERIFY_TOKEN`; suscribir los campos `messages` y `smb_message_echoes`.
7. **Aviso a David**: el aviso en texto libre solo llega si el número personal de David escribió al bot en las últimas 24 horas. Para avisos siempre disponibles, crear en Meta una plantilla de utilidad con un parámetro en el cuerpo (p. ej. «Nuevo contacto: {{1}}») y ponerla en `OWNER_TEMPLATE`.
8. **Prueba**: escribir «Hola» al número desde otro celular y recorrer diagnóstico y agenda.

## Paso del número de prueba a la SIM real

1. Comprar la SIM prepago y activarla. No instalar WhatsApp con ese número: Meta solo necesita recibir un SMS o una llamada con el código.
2. En developers.facebook.com → la app → WhatsApp → Configuración de la API → «Agregar número de teléfono»: nombre visible «David Arteaga®», categoría y el número de la SIM. Ingresar el código del SMS.
3. Copiar el nuevo **Phone number ID** y registrar el número (PIN de dos pasos de 6 dígitos que define David).
4. Confirmar que la WABA del número tiene la app suscrita (`POST /{WABA_ID}/subscribed_apps`).
5. Crear el token permanente del usuario del sistema y reemplazar `WHATSAPP_TOKEN`.
6. En Vercel: `WHATSAPP_PHONE_ID` = nuevo ID, `OWNER_WHATSAPP=573225347242`, `DAVID_WA=573225347242`, y Redeploy.
7. Cambiar en `vercel.json` los enlaces `/whatsapp`, `/diagnostico` y `/agendar` al número de la SIM, y en `/catalogo/` los botones «Consultar» si se quiere que pasen primero por el bot.
8. Probar desde otro celular: saludo, banca, diagnóstico, agenda, audio y «Hablar con David».

## Costos (verificar en la tabla oficial de Meta antes de activar)

- Meta cobra por mensaje entregado, en dólares. Tarifas de referencia para Colombia publicadas por proveedores (nov-2026): marketing ≈ USD 0,0125; utilidad y autenticación ≈ USD 0,0008.
- Mensajes de servicio (respuestas dentro de las 24 horas): según SleekFlow (actualizado 11-nov-2026), desde el 1-oct-2026 se cobran por encima de 1.000 gratis por número al mes (≈ USD 0,0008 en Colombia). Otras fuentes aún los muestran gratis. Fuente oficial: https://developers.facebook.com/docs/whatsapp/pricing
- Estimación propia (supuesto: 10 mensajes del bot por contacto): 100 contactos al mes ≈ 1.000 mensajes de servicio, dentro del cupo gratuito o del orden de USD 1.
- Vercel: el plan Hobby está pensado para uso no comercial; para un sitio de servicios profesionales conviene evaluar el plan Pro.

## Limitaciones conocidas

- Sin Redis, el bot no puede pausarse cuando David conversa personalmente; responde a saludos y mensajes largos aunque David esté en la conversación.
- El bot no interpreta audios ni imágenes: los deriva a David.
- Instagram: el bot no responde mensajes directos de Instagram. Instagram lleva tráfico al bot con los enlaces de la tabla y con el botón de WhatsApp del perfil profesional.

## Origen de cada contacto

- **WhatsApp directo**: la persona escribió al 304 sin pasar por la web ni por un enlace de redes.
- **Página web**: `origen.js` (cargado en todas las páginas) agrega al final del mensaje prellenado «Vengo de la página web.». El formulario, las herramientas y el portafolio también se reconocen por su texto.
- **Redes**: los enlaces de las biografías usan `davidarteaga.co/ig`, `/fb`, `/in`, `/tt` y `/yt` (llevan a /enlaces/ con `utm_source`). La web recuerda la red 30 días y el mensaje dice «Vengo de Instagram, por la página web.». Los anuncios de clic a WhatsApp de Meta se reconocen por su `referral`.
- El bot quita esa línea antes de responder, guarda el contacto en Redis (`wa:contactos`), agrega «Origen: …» a cada aviso a David y al paso al 322 («Llegué por: …»).
- **Panel**: `davidarteaga.co/contactos/` (privado, sin indexar). Requiere `PANEL_CLAVE` y Redis de Upstash en Vercel. Muestra contactos por origen, visitas y clics a WhatsApp por red (`/api/origen`, solo conteos diarios, sin datos personales) y descarga en CSV.
- Quien escribe directo al 322 no pasa por el asistente: ese origen solo se puede marcar a mano con etiquetas de WhatsApp Business.
