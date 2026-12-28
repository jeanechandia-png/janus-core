# Enlace · dirección propia de Janus

El teléfono abre `https://janus.infinityseed.group` y usa **el mismo Janus que corre en la tablet**. En casa no se abre ningún puerto.

```
teléfono ──https──▶ relevo (hosting con Node.js) ◀──conexión saliente── tablet (Janus en 127.0.0.1)
```

| Pieza | Dónde corre | Qué hace |
| --- | --- | --- |
| `src/agente.ts` | tablet, dentro de Janus | llama al relevo, decide quién entra y reenvía a `127.0.0.1` |
| `src/trama.js` | las dos | formato de los mensajes |
| `relevo/` | hosting | puerta, icono y paso de mensajes; no guarda nada de lo que pasa |
| `scripts/enlace-paquete.mjs` | aquí | junta el paquete que se sube al hosting |

## Quién entra
1. En el teléfono: abrir la dirección y tocar **Entrar con mi cara** (Face ID). Sin códigos.
2. Solo la primera vez, la tablet pregunta «¿Eres tú?» con el mismo dibujo que enseña el teléfono: tocar **Sí, soy yo** (`apps/pwa/phone-entry.js`). Hace falta porque el Face ID demuestra que es el dueño de ese teléfono, no que ese teléfono sea el de la casa. La pregunta caduca a los tres minutos y solo se contesta en la tablet, con el Founder dentro.
3. Desde ahí basta la cara, también desde el icono; con la sesión puesta ni siquiera se pregunta.
4. Quitar: ☰ → Conexiones → Mi teléfono, escribiendo `QUITAR`. El acceso se corta al momento y las caras se olvidan.

La llave privada del teléfono y la de la tablet nunca salen de cada aparato. Mientras la dirección no tenga dueña, la entrada solo funciona con una única tablet conectada. La primera tablet que da de alta un teléfono se queda con la dirección; ninguna otra puede ocuparla (`~/.janus-enlace/<dirección>.json` en el hosting).

## Límite que hay que conocer
El tráfico va cifrado con https hasta el hosting y desde el hosting hasta la tablet. Dentro del propio hosting pasa sin cifrar, como en cualquier web alojada: no es cifrado de extremo a extremo.

## Apagarlo
`JANUS_ENLACE_URL=off` en `janus.env`. En un equipo que no sea la tablet está apagado salvo que se ponga la dirección.
