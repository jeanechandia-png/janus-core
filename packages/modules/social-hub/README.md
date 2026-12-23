# social-hub · redes sociales (LEGO 1.0.0)

Las cuentas de redes del dueño, en orden cronológico y con las cerradas aparte.

- Reconoce la red y la cuenta a partir del enlace y le quita el rastreo (`readSocialUrl`).
- Abierta, cerrada o **por confirmar**: lo que no se sabe no se afirma (`mergeAccount`, `chronological`).
- Comprueba una publicación (texto, límites, foto, cuentas) antes de enseñársela al dueño (`checkPost`).
- Entiende «¿cómo van mis redes?» y «publica en Threads: …»; lo segundo deja un borrador (`parseSocialIntent`).

No publica, no guarda y no importa nada. Publicar es cosa del anfitrión y siempre después de que el dueño confirme.
