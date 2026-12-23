# payments-watch · pagos y consumos (LEGO 1.0.0)

Lista de herramientas y suscripciones con su próximo cobro, su importe y su consumo.

- Avisos **2 días y 1 día antes** (`planReminders`), con identificadores estables para cualquier agenda.
- Lo que se cobra solo avanza al ciclo siguiente; lo que paga el dueño queda atrasado hasta marcarlo.
- Lee citas «Pago · Servicio · importe» del calendario que le pase el anfitrión (`paymentsFromCalendar`).
- Entiende «¿qué tengo que pagar?», «Claude se paga el día 5, 21,99 euros» y «ya pagué iCloud» (`parsePaymentIntent`).

No guarda nada, no importa nada y no trae fechas ni precios: lo desconocido se queda sin fecha.
