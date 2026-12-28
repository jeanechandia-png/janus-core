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
1. En el teléfono: abrir la dirección → Compartir (en iOS 27, dentro de las tres rayitas de la barra) → Añadir a pantalla de inicio → abrir el icono.
2. El código sale solo en la tablet (seis números; 10 minutos; una vez; cinco fallos lo anulan). Solo se enseña en el propio aparato y con el Founder dentro (`apps/pwa/phone-code.js`). También está en ☰ → Conexiones → **Mi teléfono**.
3. Escribirlo en el teléfono y activar Face ID.
4. Quitar: ☰ → Conexiones → Mi teléfono, escribiendo `QUITAR`. El acceso se corta al momento.

La llave privada del teléfono y la de la tablet nunca salen de cada aparato. Mientras la dirección no tenga dueña, el alta solo funciona con una única tablet conectada. La primera tablet que da de alta un teléfono se queda con la dirección; ninguna otra puede ocuparla (`~/.janus-enlace/<dirección>.json` en el hosting).

## Límite que hay que conocer
El tráfico va cifrado con https hasta el hosting y desde el hosting hasta la tablet. Dentro del propio hosting pasa sin cifrar, como en cualquier web alojada: no es cifrado de extremo a extremo.

## Apagarlo
`JANUS_ENLACE_URL=off` en `janus.env`. En un equipo que no sea la tablet está apagado salvo que se ponga la dirección.
