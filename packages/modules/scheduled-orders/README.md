# scheduled-orders

Entiende una orden con hora, dice cuándo toca y nunca la repite. No ejecuta nada: eso lo hace el anfitrión (`apps/runtime/scheduled-orders-runtime.ts`).

- «Todas las noches a las 11 apaga las luces» · «de lunes a viernes a las 7 enciende la luz del salón» · «apaga la tele en 20 minutos»
- «¿Qué tienes programado?» · «Quita la orden programada de las luces»

Si el aparato estaba apagado a esa hora y han pasado más de 15 minutos, la orden no se cumple tarde: se avisa.
