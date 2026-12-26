# Encargos a Claude

«Dile a Claude que…», «encárgale a Claude…», «desarrolla…», «implementa…» y «¿qué le he encargado a Claude?».

Usa el disparador por API de una rutina de Claude Code (función en fase experimental de Anthropic: su cabecera `anthropic-beta` puede cambiar).
Cada encargo abre una sesión nueva, consume del plan de Claude del dueño y devuelve el enlace para seguirla.
El módulo no guarda nada: el anfitrión guarda la clave cifrada, pide el visto bueno y conserva la lista.
