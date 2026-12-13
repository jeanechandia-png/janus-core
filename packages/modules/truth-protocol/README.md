# Protocolo de la Verdad — LEGO 1.0.0

Fuente única de las funciones de evidencia, citas, verificación textual y renderizado de respuestas auditadas que antes estaban repartidas en el orquestador y Core. Los puntos de entrada originales reexportan las mismas funciones; se conservan las pruebas y los contratos previos. La planificación, prompts, búsqueda y llamadas a proveedores siguen en el orquestador.

Importar desde `src/index.ts`. No depende de JANUS, proveedores, bases de datos, UI ni red. El host debe suministrar evidencia auténtica y respetar sus propios ámbitos y permisos. Nunca confundir cita literal con implicación semántica; dominios distintos no garantizan independencia editorial. La comprobación de frescura, contradicción y entidades, y las evaluaciones independientes siguen siendo necesarias.

Nuevo contrato `auditActionEvidence`: contexto de operación, recibo autenticado por el host y lectura posterior independiente del mismo destino. Sin ambos no se declara completada una acción. El contrato comprueba concordancia y cronología, no autentica por sí mismo el proveedor, no ejecuta nada ni concede permisos. Su adopción en cada adaptador externo queda pendiente; no afirmar cobertura transversal automática.

Estado de integración: el orquestador y Core usan las funciones extraídas mediante reexportaciones; no se ha sustituido la lógica del navegador histórico ni se certifican todos los canales. No se crean otra memoria ni otro orquestador.
