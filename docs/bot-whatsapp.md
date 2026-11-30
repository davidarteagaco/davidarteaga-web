# Bot de WhatsApp (API oficial de Meta)

Código: `api/whatsapp.mjs`. Webhook: `https://davidarteaga.co/api/whatsapp`.

## Qué hace
- Saluda y muestra un menú: diagnóstico gratuito, Fábricas de Productividad, gestión comercial, productividad laboral, conferencias y "Hablar con David".
- Si la persona escribe un mensaje largo (sus datos o su necesidad), confirma recibido y puede avisar a otro número de David.
- Valida la firma de Meta en cada mensaje e ignora lo que David escribe desde la app (coexistencia).

## Puesta en marcha (una sola vez)
1. **Meta Business**: en business.facebook.com, verificar el portafolio comercial de David Arteaga®.
2. **App de Meta**: en developers.facebook.com, crear una app tipo "Business" y agregar el producto **WhatsApp**.
3. **Conectar el número 322 534 7242 con coexistencia**: el número debe llevar al menos 7 días activo en la app WhatsApp Business (versión actualizada). En el registro elegir conectar el número existente de la app; así se sigue usando la app en el celular.
4. **Token permanente**: en Configuración del negocio → Usuarios del sistema, crear un usuario del sistema con permisos `whatsapp_business_messaging` y `whatsapp_business_management`, y generar el token.
5. **Variables en Vercel** (Settings → Environment Variables): `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_VERIFY_TOKEN` (texto que tú defines), `WHATSAPP_APP_SECRET`. Opcional: `OWNER_WHATSAPP` (otro número de David para avisos) y `OWNER_TEMPLATE`. Después, hacer "Redeploy".
6. **Webhook**: en la app de Meta → WhatsApp → Configuración: URL `https://davidarteaga.co/api/whatsapp`, token de verificación = `WHATSAPP_VERIFY_TOKEN`, y suscribir el campo `messages`.
7. **Prueba**: escribir "Hola" al número desde otro celular.

## Costos (Meta)
Desde el 1 de octubre de 2026 Meta cobra los mensajes de servicio (respuestas dentro de la ventana de 24 horas), con 1.000 mensajes de servicio gratis por número al mes. Las plantillas de marketing siempre se cobran. Revisar tarifas vigentes para Colombia en la documentación de precios de Meta antes de activar campañas.

## Limitaciones
- El bot no guarda memoria entre mensajes: si estás conversando personalmente con alguien y esa persona escribe un mensaje largo, el bot también responde "Recibí tu mensaje". Si molesta, se puede añadir una base de datos (por ejemplo Vercel KV) para pausar el bot por contacto.
