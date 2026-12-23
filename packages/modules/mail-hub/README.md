# mail-hub · varios buzones en una bandeja (LEGO 1.0.0)

Bandeja de **solo lectura** con lista prioritaria y seguimiento. Sustituye al prototipo del PR #44, que solo dibujaba cuentas.

- `priorityRule`: una dirección, un dominio o unas palabras del nombre o del asunto.
- `followUp`: nuevo, sin responder (con los días que lleva) o atendido. Responder desde cualquier aparato lo cierra solo.
- `providerOfExchanges`: reconoce quién lleva el correo de un dominio propio por sus MX.
- `htmlToText`: un correo HTML se enseña siempre como texto, sin imágenes remotas ni rastreadores.
- `parseMailIntent`: «¿tengo correos nuevos?», «correos prioritarios», «avísame de los correos de …».

No conecta con nadie, no guarda nada y no trae ninguna dirección. No tiene ninguna función para enviar, borrar o mover.
