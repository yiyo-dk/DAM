# Propuesta de Producto — DAM (Diálisis Aguda Móvil)

**Curso:** IIC3585 — Diseño Avanzado de Aplicaciones Web (Sección 1)  
**Grupo:** 3  
**Integrantes:**
- **Integrante 1:** Sebastián San Martín (`@Sasanmartin`) — Producto, Reglas de Negocio y Planificación
- **Integrante 2:** Rodrigo Gajardo (`@yiyo-dk`) — Dirección Artística, UX e Interacción Principal
- **Integrante 3:** Manuel Delpiano (`@ManuelDelpiano`) — Arquitectura Técnica y Prueba de Concepto (PoC)

---

## 3.1. Problema y propuesta de solución

### Problema o necesidad
Los hospitales y clínicas que no cuentan con una unidad propia de diálisis —o cuya capacidad instalada se ve superada ante pacientes críticos— dependen de empresas externas de **Diálisis Aguda Móvil (DAM)** que desplazan equipamiento especializado (máquinas de hemodiálisis/terapia renal) y personal de enfermería capacitado directamente a la cama del paciente.

Actualmente, la coordinación de estos servicios suele realizarse mediante llamadas telefónicas, mensajes de WhatsApp, correos con exámenes adjuntos y planillas manuales. Esto genera problemas críticos en un contexto clínico de urgencia:
- **Información clínica fragmentada:** órdenes médicas incompletas y exámenes dispersos en distintos canales, con riesgo de desactualización o pérdida.
- **Errores de despacho y sobrecarga operativa:** dificultad para visualizar en tiempo real qué enfermeros y máquinas están disponibles, causando choques de horario o tiempos muertos innecesarios.
- **Falta de trazabilidad del servicio:** el médico solicitante y la clínica no saben con certeza si el equipo ya fue asignado, si viene en camino o si la terapia ya finalizó.
- **Cierre administrativo lento:** ausencia de un registro unificado de incidencias clínicas del enfermero y de confirmación formal del médico tratante al terminar el procedimiento.

### Usuarios objetivo
1. **Médicos de instituciones de salud (clínicas y hospitales clientes):** profesionales que indican terapias de diálisis aguda para pacientes hospitalizados y requieren solicitar el servicio rápido, adjuntar antecedentes clínicos/exámenes y validar el término de la prestación.
2. **Administradores DAM (coordinadores de despacho):** equipo operativo de la empresa de diálisis móvil encargado de recibir las solicitudes de distintas instituciones, evaluar prioridades y asignar enfermero, máquina y bloque horario sin conflictos.
3. **Enfermeros/as DAM (equipo clínico en terreno):** especialistas encargados de trasladarse con el equipo, revisar la orden y los exámenes, ejecutar la terapia, actualizar su estado en cada hito y dejar observaciones clínicas/operativas.

### Propuesta de solución
**DAM** es una aplicación web full-stack de gestión y despacho clínico-operativo diseñada específicamente para empresas de Diálisis Aguda Móvil. Centraliza todo el ciclo de vida de una terapia de diálisis a pedido en una única plataforma con control estricto de roles, reglas de negocio verificadas en servidor y un **tablero de despacho interactivo** que permite al Administrador DAM coordinar solicitudes, enfermeros y máquinas de forma visual y en tiempo real.

### Valor que entrega la aplicación
- **Para las instituciones y médicos:** reduce la fricción para solicitar terapias urgentes, centraliza exámenes e indicaciones en un expediente trazable y entrega visibilidad del avance hasta el cierre formal.
- **Para la empresa DAM:** elimina dobles asignaciones de enfermeros y máquinas mediante validaciones automáticas en backend, agiliza el despacho mediante interacción directa y consolida el historial auditable de cada terapia.
- **Para el personal de enfermería:** entrega una agenda clara de terapias asignadas con acceso inmediato a los exámenes del paciente y un flujo rápido para reportar avance e incidencias desde terreno.

### Flujo principal de punta a punta
1. El **Médico** de una institución crea una **Solicitud de Terapia** indicando prioridad, ventana horaria requerida, datos clínicos relevantes y adjuntando exámenes/archivos de respaldo.
2. El **Administrador DAM** recibe la solicitud en el **tablero de despacho interactivo**, revisa los antecedentes y asigna un **Enfermero/a** y una **Máquina** disponibles para ese bloque (o rechaza la solicitud con justificación si no es viable).
3. El **Enfermero/a** asignado revisa la orden y los exámenes adjuntos, y actualiza progresivamente el estado de la terapia (`En camino` → `En curso` → `Finalizada`), registrando comentarios clínicos u operativos en cada etapa.
4. Una vez marcada como `Finalizada`, el **Médico** solicitante revisa el reporte del enfermero y **confirma** la realización de la terapia agregando comentarios de cierre (`Confirmada`), completando el registro auditable del servicio.

---

## 3.2. Actores y funcionalidades

### Descripción de roles
| Rol | Descripción | Alcance de visibilidad y operación |
| --- | --- | --- |
| **Médico de Institución** (`MEDICO`) | Profesional clínico perteneciente a una clínica u hospital cliente. | Solo visualiza y opera sobre terapias pertenecientes a su propia institución. Puede crear solicitudes, adjuntar exámenes, cancelar antes del inicio y confirmar terapias finalizadas. |
| **Administrador DAM** (`ADMIN_DAM`) | Coordinador operativo de la empresa DAM. | Visualiza todas las instituciones, solicitudes, enfermeros y máquinas. Gestiona la asignación/reasignación en el tablero de despacho, controla recursos y puede rechazar o cancelar terapias según las reglas de negocio. |
| **Enfermero/a DAM** (`ENFERMERO`) | Especialista clínico que ejecuta la diálisis en terreno. | Solo visualiza las terapias que tiene asignadas (con sus adjuntos e historial). Actualiza los estados de ejecución y registra comentarios clínicos/operativos. |

### Matriz de permisos
Todas las restricciones siguientes se validan tanto en la interfaz como **efectivamente en el backend / políticas de seguridad** (ningún usuario puede leer ni mutar recursos fuera de su rol, institución o asignación):

| Operación / Recurso | Médico (`MEDICO`) | Administrador DAM (`ADMIN_DAM`) | Enfermero/a (`ENFERMERO`) |
| --- | :---: | :---: | :---: |
| Iniciar / cerrar sesión y ver perfil propio | Sí | Sí | Sí |
| Crear solicitud de terapia | Sí (solo su institución) | No | No |
| Adjuntar archivos / exámenes a una solicitud | Sí (solo propias y antes de `En curso`) | No | No |
| Ver / descargar exámenes adjuntos | Sí (solo de su institución) | Sí (todas) | Sí (solo terapias asignadas) |
| Listar terapias | Solo de su institución | Todas (con filtros) | Solo asignadas a sí mismo |
| Editar datos de solicitud | Sí (solo en estado `Solicitada`) | No | No |
| Usar tablero de despacho (asignar / reasignar enfermero y máquina) | No | Sí (en `Solicitada` o `Asignada`) | No |
| Rechazar solicitud (`Solicitada` → `Rechazada`) | No | Sí (con motivo obligatorio) | No |
| Cancelar terapia (antes de `En curso`) | Sí (solo propias, con motivo) | Sí (cualquiera, con motivo) | No |
| Actualizar estado operativo (`Asignada` → `En camino` → `En curso` → `Finalizada`) | No | No | Sí (solo terapias asignadas) |
| Agregar comentarios clínicos/operativos durante la terapia | No | No | Sí (solo terapias asignadas, hasta `Finalizada`) |
| Confirmar realización de terapia y comentarios de cierre (`Finalizada` → `Confirmada`) | Sí (solo de su institución) | No | No |
| Gestionar catálogo de recursos (máquinas, estado operativo, instituciones) | No | Sí | Solo lectura de máquina asignada |

### Reglas de negocio principales (validadas en backend)
1. **No solapamiento de recursos:** No se puede asignar un enfermero/a ni una máquina a una terapia si ya tienen otra terapia activa (`Asignada`, `En camino` o `En curso`) en un bloque horario superpuesto, ni asignar una máquina en estado `En mantención`.
2. **Transiciones de estado estrictas:** Las terapias solo pueden avanzar siguiendo la máquina de estados definida en la sección 3.3. Cualquier transición inválida o ejecutada por un rol no autorizado es rechazada por el servidor.
3. **Bloqueo de edición tras inicio:** Una vez que la terapia pasa a `En camino` o `En curso`, el médico no puede modificar la orden ni adjuntar nuevos archivos de solicitud, y la terapia no puede cancelarse unilateralmente.
4. **Cierre condicionado:** Un médico solo puede confirmar una terapia (`Confirmada`) si el enfermero ya la marcó como `Finalizada`.
5. **Liberación automática de recursos:** Si una terapia en estado `Asignada` es cancelada o reasignada, el enfermero y la máquina previamente comprometidos quedan inmediatamente disponibles para ese bloque.
6. **Aislamiento de datos clínicos:** Un médico jamás puede consultar terapias ni descargar archivos de otra institución; un enfermero solo accede a terapias asignadas a su cuenta.
7. **Validación de archivos adjuntos:** Se validan tipo MIME permitido (ej. PDF, PNG, JPG), tamaño máximo y control de acceso autenticado para la descarga.

### Listado y priorización de funcionalidades

#### Obligatorias (MVP — Entrega Final)
- **Autenticación y control de acceso por roles (RBAC):** inicio de sesión real, cuentas demo para los 3 roles y verificación de permisos en servidor.
- **Gestión de solicitudes médicas:** formulario de nueva orden de diálisis (prioridad, modalidad/tipo, ventana horaria, observaciones clínicas) y carga/visualización segura de exámenes adjuntos.
- **Tablero de despacho interactivo (Interacción distintiva):** vista operativa para el Administrador DAM con mapa/timeline de clínicas, turnos, enfermeros y máquinas que permite asignar y reasignar terapias mediante *drag & drop* (con alternativa accesible por teclado) y feedback inmediato ante conflictos de disponibilidad.
- **Panel de ejecución para Enfermero/a:** vista de terapias asignadas, acceso a exámenes adjuntos, avance secuencial de estados (`En camino` → `En curso` → `Finalizada`) y bitácora de comentarios clínicos/operativos.
- **Confirmación y cierre médico:** vista de seguimiento en tiempo real/actualizado del estado de cada solicitud y flujo de confirmación final con comentarios de cierre del médico.
- **Historial y trazabilidad de eventos:** línea de tiempo auditable con quién realizó cada cambio de estado, fecha/hora y comentarios asociados.
- **Gestión básica de recursos (Admin DAM):** listado y estado operativo de máquinas (`Disponible` / `En mantención`) y enfermeros.
- **Pruebas automatizadas críticas:** tests sobre transiciones de estado, detección de solapamiento de recursos y restricciones de autorización por rol.

#### Deseables (si el alcance y tiempo lo permiten)
- Actualización en vivo en tiempo real (WebSockets / suscripciones) reflejada automáticamente entre los tres roles sin recargar.
- Exportación de un resumen imprimible/PDF de la terapia confirmada para ficha clínica o respaldo administrativo.
- Filtros avanzados y búsqueda por institución, rango de fechas, prioridad y estado.
- Notificaciones in-app cuando se asigna una terapia a un enfermero o cuando una terapia queda lista para confirmación del médico.

### Funcionalidades explícitamente fuera de alcance
- **Facturación, pagos y cobranza:** emisión de facturas electrónicas, integración con pasarelas de pago o convenios Fonasa/Isapre.
- **Ficha clínica electrónica completa (EHR) o integración HL7/FHIR** con sistemas internos de hospitales.
- **Rastreo GPS continuo en tiempo real** de ambulancias/vehículos en ruta (el traslado se modela mediante el estado `En camino`).
- **Chat libre de mensajería instantánea** entre roles (la comunicación queda estructurada en la bitácora oficial de comentarios de cada terapia).
- **Gestión de inventario de insumos médicos** (filtros, líneas, soluciones) ni control de remuneraciones/turnos legales de RRHH.
- **Aplicación móvil nativa** (la web app será responsiva para uso cómodo en tablet/móvil por parte del enfermero en terreno).

---

## 3.3. Flujo de negocio

### Diagrama del flujo principal de interacción
El siguiente diagrama muestra cómo interactúan los tres roles con la plataforma **DAM** a lo largo de una solicitud de terapia completa:

```mermaid
flowchart TD
    Start(["Necesidad clínica en clínica/hospital"]) --> M1["Médico: Crea solicitud de terapia y adjunta exámenes"]
    M1 --> B1{"Backend valida datos, archivos e institución"}
    B1 -- "Error" --> M1
    B1 -- "Válido" --> S1["Terapia registrada en estado: Solicitada"]

    S1 --> A1["Admin DAM: Revisa solicitud en Tablero de Despacho"]
    A1 --> A2{"¿Es viable atender la solicitud?"}
    A2 -- "No" --> A3["Admin DAM: Rechaza solicitud con motivo obligatorio"]
    A3 --> EndRej(["Estado final: Rechazada"])

    A2 -- "Sí" --> A4["Admin DAM: Arrastra/asigna Enfermero y Máquina en bloque horario"]
    A4 --> B2{"Backend valida disponibilidad sin solapamiento"}
    B2 -- "Conflicto de horario o recurso" --> A4
    B2 -- "Disponible" --> S2["Estado: Asignada (recursos reservados)"]

    S2 --> C1{"¿Médico o Admin cancela antes del traslado?"}
    C1 -- "Sí" --> C2["Backend libera Enfermero y Máquina"]
    C2 --> EndCan(["Estado final: Cancelada"])

    C1 -- "No" --> E1["Enfermero/a: Revisa orden y exámenes, marca 'En camino'"]
    E1 --> E2["Enfermero/a: Inicia procedimiento, marca 'En curso' y registra notas"]
    E2 --> E3["Enfermero/a: Termina terapia, ingresa reporte clínico y marca 'Finalizada'"]
    E3 --> M2["Médico: Revisa reporte del enfermero y confirma realización con comentarios"]
    M2 --> EndOk(["Estado final: Confirmada"])
```

### Diagrama de estados de la entidad principal (`Terapia`)
La entidad central del sistema es la **Terapia (Orden de Diálisis)**. Sus transiciones válidas y los actores autorizados para dispararlas se definen a continuación:

```mermaid
stateDiagram-v2
    [*] --> Solicitada : Médico crea orden + exámenes

    Solicitada --> Asignada : Admin DAM asigna enfermero y máquina
    Solicitada --> Rechazada : Admin DAM rechaza (con motivo)
    Solicitada --> Cancelada : Médico o Admin DAM cancela (con motivo)

    Asignada --> Asignada : Admin DAM reasigna enfermero/máquina
    Asignada --> EnCamino : Enfermero/a inicia traslado
    Asignada --> Cancelada : Médico o Admin DAM cancela (libera recursos)

    state "En camino" as EnCamino
    state "En curso" as EnCurso

    EnCamino --> EnCurso : Enfermero/a inicia diálisis
    EnCamino --> Cancelada : Admin DAM cancela por contingencia (con motivo)

    EnCurso --> Finalizada : Enfermero/a termina terapia y registra comentarios

    Finalizada --> Confirmada : Médico confirma realización con comentarios

    Rechazada --> [*]
    Cancelada --> [*]
    Confirmada --> [*]
```

#### Resumen de reglas por transición
| Transición | Rol autorizado | Condición / efecto en backend |
| --- | --- | --- |
| `[*] → Solicitada` | `MEDICO` | Valida campos obligatorios, ventana horaria futura y archivos adjuntos permitidos. |
| `Solicitada → Asignada` | `ADMIN_DAM` | Verifica que enfermero y máquina estén disponibles y sin solapamiento en el bloque; bloquea edición de la orden. |
| `Solicitada → Rechazada` | `ADMIN_DAM` | Requiere motivo obligatorio; estado terminal. |
| `Solicitada / Asignada → Cancelada` | `MEDICO` (propia) / `ADMIN_DAM` | Requiere motivo obligatorio; si estaba `Asignada`, libera enfermero y máquina inmediatamente. |
| `Asignada → En camino` | `ENFERMERO` (asignado) | Registra timestamp de salida a terreno. |
| `En camino → Cancelada` | `ADMIN_DAM` | Solo ante contingencia (ej. paciente trasladado o descompensado); requiere motivo y libera recursos. |
| `En camino → En curso` | `ENFERMERO` (asignado) | Registra hora de inicio real; impide cancelaciones posteriores. |
| `En curso → Finalizada` | `ENFERMERO` (asignado) | Requiere comentario/reporte de cierre clínico del enfermero; habilita confirmación médica. |
| `Finalizada → Confirmada` | `MEDICO` (institución) | Requiere confirmación explícita y comentario de cierre; marca la terapia como cerrada e inmutable. |

---

## 3.4. Dirección artística y moodboard

> **Material visual completo en Figma (Moodboard, sistema visual y vistas preliminares):**  
> [Abrir archivo de diseño en Figma — Tarea 4 (DAM)](https://www.figma.com/design/Aahsj9m3JFIawWhX6AHYY8/Tarea-4?node-id=0-1&t=5sUWiIB6akMGkSf7-1)

### Propuesta estética: *Instrumentación Clínica y Sala de Despacho Operativo*
Dado que **DAM** opera en la intersección entre medicina crítica (unidades de paciente crítico/intermedio) y logística de respuesta rápida, descartamos tanto la estética de *dashboard* SaaS genérico como el estilo corporativo hospitalario tradicional. La dirección artística propone una interfaz inspirada en **instrumentación médica moderna y tableros de control de despacho**, priorizando precisión visual, lectura instantánea bajo presión, jerarquía estricta de estados y ausencia de ruido decorativo.

### Investigación visual y referencias rescatadas
En el moodboard alojado en [Figma](https://www.figma.com/design/Aahsj9m3JFIawWhX6AHYY8/Tarea-4?node-id=0-1&t=5sUWiIB6akMGkSf7-1) se recopilaron referencias reales de sistemas clínicos, herramientas operativas de alta densidad y diseño técnico editorial, rescatando elementos concretos de cada una:

1. **Monitores clínicos multiparámetro (ej. *Philips IntelliVue* / *Dräger Infinity*):**
   - *Qué se rescata:* Codificación semántica inequívoca para niveles de urgencia y estados activos; reserva estricta de colores saturados únicamente para señales que requieren atención inmediata (`URGENTE`, conflictos de horario, terapia `EN_CURSO`), evitando fatiga visual en turnos largos.
2. **Sistemas de planificación y operación de alta densidad (*Linear*, *FlightRadar / centros de despacho logístico*):**
   - *Qué se rescata:* Uso de grillas compactas bien delimitadas, bordes sutiles de 1px para estructurar paneles sin abuso de sombras difusas, atajos visibles de teclado y transiciones rápidas de foco que refuerzan sensación de herramienta profesional de precisión.
3. **Diseño técnico suizo (*International Typographic Style*) y fichas técnicas de equipamiento médico:**
   - *Qué se rescata:* Jerarquía tipográfica clara entre etiquetas de campo (en caja alta con *tracking* amplio), contenido clínico legible y datos operativos críticos (ventanas horarias, códigos de máquina `M-01`, folios y marcas de tiempo) alineados con numeración tabular.

### Definición del lenguaje visual propio
- **Paleta de colores:**
  - *Superficies y fondos:* Base neutra clínica de alto contraste (tonos pizarra/fríos limpios y paneles diferenciados por elevación cromática sutil en lugar de sombras pesadas) que garantiza contraste accesible WCAG AA/AAA en lectura prolongada.
  - *Acentos semánticos funcionales:* Colores reservados con significado único en todo el producto: rojo coral/ámbar para prioridades `URGENTE` y `ALTA` o errores de solapamiento; azul clínico/cian técnico para recursos asignados y acciones primarias de despacho; verde esmeralda para terapias `EN_CURSO` / `CONFIRMADA` y máquinas `DISPONIBLE`; gris neutro atenuado con trama sutil para máquinas `EN_MANTENCION` o terapias `CANCELADA`/`RECHAZADA`.
- **Tipografía:**
  - Combinación de una tipografía *sans-serif* neo-grotesca de alta legibilidad para títulos, nombres de instituciones y notas clínicas, junto con una tipografía **monoespaciada** (o `font-variant-numeric: tabular-nums`) para bloques horarios (`10:00–14:00`), códigos de máquinas (`M-01`), identificadores y cronología de eventos.
- **Composición, patrones y componentes propios:**
  - Implementación íntegra mediante **variables CSS (design tokens propios)** y **CSS Modules**, sin librerías de componentes prediseñados (sin MUI, Bootstrap ni Ant Design).
  - Uso de *badges* técnicos tipo indicador de estado, tarjetas de orden con franja lateral de prioridad, divisores nítidos y paneles maestro-detalle para inspeccionar órdenes y exámenes sin perder de vista el tablero.
- **Animaciones y accesibilidad visual:**
  - Micro-transiciones funcionales (< 200 ms) para reflejar enganche de tarjetas en bloques horarios, rebote/alerta controlada ante conflicto de disponibilidad y cambios de estado en la línea de tiempo, desactivando desplazamientos no esenciales cuando el usuario tiene activo `prefers-reduced-motion: reduce`.

### Propuesta preliminar de vista principal
En el enlace de [Figma](https://www.figma.com/design/Aahsj9m3JFIawWhX6AHYY8/Tarea-4?node-id=0-1&t=5sUWiIB6akMGkSf7-1) se incluye el diseño preliminar de la vista principal de **Despacho Operativo (`ADMIN_DAM`)** y vistas asociadas del flujo, articulando:
1. **Cola lateral priorizada de solicitudes entrantes** (`SOLICITADA`) con etiqueta de prioridad, clínica solicitante y ventana horaria requerida.
2. **Lienzo central de programación temporal (Timeline de Enfermeros y Máquinas)** donde se visualizan bloques ocupados, bloques libres y equipos en mantención.
3. **Panel contextual de detalle clínico y auditoría**, desde donde se inspeccionan notas médicas, exámenes adjuntos y el historial de eventos de la terapia seleccionada.

---

## 3.5. Diseño de la interacción principal

> **Wireflow y prototipo visual de la interacción en Figma:**  
> [Ver secuencia interactiva y wireframes en Figma](https://www.figma.com/design/Aahsj9m3JFIawWhX6AHYY8/Tarea-4?node-id=0-1&t=5sUWiIB6akMGkSf7-1)

### Técnica interactiva elegida
**Tablero de Despacho Interactivo basado en línea de tiempo y manipulación directa (*drag & drop* espacial + resaltado reactivo de factibilidad + operación completa por teclado).**

### Problema concreto del producto que resuelve
En una empresa de Diálisis Aguda Móvil, asignar una terapia no es simplemente elegir un nombre en un `select`: requiere cruzar simultáneamente **tres dimensiones restringidas** —la ventana horaria clínica pedida por el médico (`window_start`–`window_end`), la agenda en terreno de cada enfermero/a y la disponibilidad física de cada máquina de diálisis— bajo presión de tiempo y con posibles cambios concurrentes. Resolver esto con formularios CRUD tradicionales obliga al coordinador a abrir múltiples tablas y probar combinaciones a ciegas hasta encontrar una válida.

### Experiencia desde la perspectiva del usuario (`ADMIN_DAM`)
1. **Exploración y enganche (*pickup*):** El coordinador toma una tarjeta de solicitud pendiente desde la bandeja de órdenes `SOLICITADA` (o toma una terapia `ASIGNADA` ya ubicada en la grilla para reprogramarla).
2. **Guía visual en vivo durante el arrastre:** Apenas comienza el arrastre, el tablero:
   - Resalta sobre el eje temporal la **ventana horaria solicitada** por el médico para esa orden.
   - Bloquea visualmente con trama diagonal las máquinas en estado `EN_MANTENCION` y los tramos horarios donde un enfermero o máquina ya posee otra terapia activa (`ASIGNADA`, `EN_CAMINO` o `EN_CURSO`).
   - Muestra un indicador de encaje válido (*drop preview*) en verde/azul cuando el puntero se posiciona sobre un bloque libre compatible, o en rojo con tooltip explicativo si hay solapamiento.
3. **Confirmación de par Enfermero + Máquina y validación atómica:** Al soltar la orden sobre el tramo horario deseado y seleccionar/confirmar la dupla `(enfermero, máquina)`, la interfaz aplica el cambio de forma optimista y ejecuta la operación transaccional en backend.
   - Si la asignación es válida, la tarjeta queda anclada en el timeline como `ASIGNADA` y se notifica el cambio en tiempo real.
   - Si otro administrador ocupó ese mismo enfermero o máquina milisegundos antes, el backend rechaza la operación (`DAM_OVERLAP_NURSE`, `DAM_OVERLAP_MACHINE` o `DAM_STALE_VERSION`), la tarjeta revierte su posición suavemente y se despliega una alerta contextual indicando exactamente qué recurso entró en conflicto.
4. **Alternativa accesible mediante teclado:** Para garantizar accesibilidad completa (requisito 2.6), toda operación del tablero puede ejecutarse sin ratón: el usuario navega con `Tab` hasta una solicitud, presiona `Espacio`/`Enter` para entrar en modo asignación, desplaza el bloque horario y recorre recursos disponibles con las teclas de flecha (con anuncios `aria-live` del estado de disponibilidad), confirma con `Enter` o cancela con `Escape`, además de contar con un diálogo estructurado de asignación rápida por teclado.

### Integración en el flujo principal de negocio
Esta interacción no es un componente aislado ni decorativo: constituye **el paso central de coordinación del flujo principal** (transición `SOLICITADA → ASIGNADA` y reasignación `ASIGNADA → ASIGNADA`). Sin pasar por el despacho, ninguna orden médica puede ser ejecutada por enfermería ni posteriormente confirmada por el médico solicitante.

### Tecnologías y técnicas a utilizar
- **Frontend:** React + TypeScript con **CSS Grid** parametrizado por minutos/horas para posicionar bloques proporcionales a `tstzrange(scheduled_start, scheduled_end)`.
- **Manipulación directa accesible:** `@dnd-kit/core` configurando sensores de puntero, táctil (`TouchSensor`) y teclado (`KeyboardSensor`), colisiones personalizadas por carril/horario y regiones `aria-live`.
- **Sincronización en vivo:** **Supabase Realtime** (`postgres_changes` sobre `therapies` y `machines`) para refrescar instantáneamente el tablero cuando otro coordinador asigna un recurso o un enfermero avanza una terapia en terreno.
- **Respaldo de integridad en servidor:** Función RPC `assign_therapy` en PostgreSQL con control optimista de versión (`version`), *advisory locks* y *exclusion constraints* GiST.

### Wireflow de la interacción principal
Además del diseño visual paso a paso en [Figma](https://www.figma.com/design/Aahsj9m3JFIawWhX6AHYY8/Tarea-4?node-id=0-1&t=5sUWiIB6akMGkSf7-1), la secuencia lógica e interactiva del tablero funciona así:

```mermaid
sequenceDiagram
    actor Admin as Admin DAM
    participant UI as Tablero de Despacho (React)
    participant RPC as Supabase RPC (assign_therapy)
    participant RT as Supabase Realtime

    Admin->>UI: Selecciona o arrastra solicitud SOLICITADA (puntero o teclado)
    UI->>UI: Resalta ventana médica [window_start, window_end] y bloquea recursos ocupados/mantención
    Admin->>UI: Suelta tarjeta en bloque horario + confirma dupla (Enfermero, Máquina)
    UI->>UI: Estado optimista "Asignando..." con feedback visual
    UI->>RPC: assign_therapy(id, nurse_id, machine_id, start, end, expected_version)
    alt Recursos disponibles y versión vigente
        RPC-->>UI: OK (nueva versión, estado ASIGNADA)
        RPC-->>RT: Evento postgres_changes en therapies
        RT-->>UI: Sincroniza tableros abiertos y agenda del Enfermero
        UI->>Admin: Ancla bloque en timeline + confirmación accesible (aria-live / toast)
    else Choque concurrente o versión desactualizada
        RPC-->>UI: Error (DAM_OVERLAP_NURSE | DAM_OVERLAP_MACHINE | DAM_STALE_VERSION)
        UI->>UI: Revierte posición optimista y refresca bloques ocupados
        UI->>Admin: Destaca recurso en conflicto y explica motivo exacto
    end
```

---

## 3.6. Arquitectura y diseño técnico

### Diagrama general de arquitectura
Optamos por una arquitectura moderna basada en **React + TypeScript (Vite)** en el cliente y **Supabase (PostgreSQL + Auth + PostgREST/RPC + Storage + Realtime)** como *Backend-as-a-Service (BaaS)*, concentrando todas las reglas críticas de negocio, permisos y control de concurrencia directamente dentro de **PostgreSQL** mediante *Row Level Security (RLS)*, funciones transaccionales `SECURITY DEFINER` y *constraints* de exclusión temporal.

```mermaid
flowchart LR
    subgraph Cliente["Frontend SPA (Vercel)"]
        UI["React + TypeScript + Vite (CSS Tokens propios)"]
        Board["Tablero de Despacho (@dnd-kit + CSS Grid)"]
        SDK["Cliente @supabase/supabase-js"]
        UI --> Board
        UI --> SDK
        Board --> SDK
    end

    subgraph Backend["Supabase (Infraestructura Backend)"]
        Auth["Supabase Auth (JWT + sesiones por rol)"]
        API["PostgREST + RPC (Consultas y mutaciones)"]
        RT["Supabase Realtime (WebSockets)"]
        Storage["Supabase Storage (Bucket privado exams)"]

        subgraph PG["PostgreSQL 17"]
            RLS["Políticas RLS (app_role / app_institution_id)"]
            Fn["Funciones RPC PL/pgSQL (create, assign, reject, cancel, advance, confirm)"]
            Locks["Integridad: Advisory Locks + GiST Exclusion (btree_gist)"]
            Tables[("Tablas: institutions, profiles, machines, therapies, attachments, therapy_events")]
        end

        Auth --> API
        Auth --> Storage
        Auth --> RT
        API --> RLS
        API --> Fn
        Fn --> Locks
        Locks --> Tables
        RLS --> Tables
        Tables --> RT
        Storage -. "Valida acceso" .-> RLS
    end

    SDK -- "HTTPS (JWT)" --> Auth
    SDK -- "REST / RPC (HTTPS)" --> API
    SDK -- "URLs firmadas / Upload" --> Storage
    SDK <== "Eventos en vivo" ==> RT
```

### Stack tecnológico, frameworks y servicios
| Capa | Tecnología / Servicio | Justificación en el proyecto |
| --- | --- | --- |
| **Frontend** | React 19 + TypeScript + Vite | Arquitectura modular tipada, carga rápida y modelado estricto de estados clínicos y errores de negocio. |
| **Estilos e identidad** | CSS propio (Variables CSS + CSS Modules) | Control total sobre la dirección artística de instrumentación clínica sin depender de kits prediseñados. |
| **Interacción avanzada** | `@dnd-kit/core` + CSS Grid | *Drag & drop* performante con soporte nativo de sensores de teclado, táctil y anuncios de accesibilidad. |
| **Base de datos y reglas** | PostgreSQL (en Supabase) + `btree_gist` | Soporta *exclusion constraints* sobre rangos temporales (`tstzrange`) y *advisory locks* para impedir solapamientos incluso bajo concurrencia. |
| **Autenticación y RBAC** | Supabase Auth + PostgreSQL RLS | Gestión segura de sesiones JWT e imposición de aislamiento por rol e institución directamente en el motor de datos. |
| **Archivos adjuntos** | Supabase Storage (bucket privado `exams`) | Almacenamiento seguro de PDFs e imágenes de exámenes con validación de tipo/tamaño y descarga mediante permisos RLS / URLs firmadas. |
| **Tiempo real** | Supabase Realtime | Sincronización inmediata del tablero de despacho y estados de terapias entre `MEDICO`, `ADMIN_DAM` y `ENFERMERO`. |
| **Pruebas y Despliegue** | Node Test Runner / Vitest + Vercel | Pruebas automatizadas de reglas de negocio/permisos y despliegue continuo accesible públicamente desde `main`. |

### Modelo de datos inicial y sus relaciones
El esquema relacional separa instituciones clientes, perfiles de usuario vinculados a `auth.users`, máquinas de diálisis, órdenes de terapia, archivos de exámenes adjuntos y una bitácora inmutable de eventos (`therapy_events`) para trazabilidad clínica completa:

```mermaid
erDiagram
    INSTITUTIONS ||--o{ PROFILES : "emplea (MEDICO)"
    INSTITUTIONS ||--o{ THERAPIES : "solicita"
    PROFILES ||--o{ THERAPIES : "crea (requested_by)"
    PROFILES ||--o{ THERAPIES : "ejecuta (nurse_id)"
    MACHINES ||--o{ THERAPIES : "asignada_a"
    THERAPIES ||--o{ ATTACHMENTS : "incluye_examenes"
    PROFILES ||--o{ ATTACHMENTS : "sube (uploaded_by)"
    THERAPIES ||--o{ THERAPY_EVENTS : "registra_historial"
    PROFILES ||--o{ THERAPY_EVENTS : "ejecuta_accion (actor_id)"

    INSTITUTIONS {
        uuid id PK
        text name
        text address
        text contact_phone
        timestamptz created_at
    }

    PROFILES {
        uuid id PK "FK auth.users"
        text full_name
        text email
        text role "MEDICO | ADMIN_DAM | ENFERMERO"
        uuid institution_id FK "nullable (solo MEDICO)"
        boolean active
        timestamptz created_at
    }

    MACHINES {
        uuid id PK
        text code UK "ej. M-01"
        text model
        text status "DISPONIBLE | EN_MANTENCION"
        timestamptz created_at
    }

    THERAPIES {
        uuid id PK
        uuid institution_id FK
        uuid requested_by FK
        uuid nurse_id FK "nullable"
        uuid machine_id FK "nullable"
        text patient_ref "identificador clínico acotado"
        text modality "ej. Hemodiálisis convencional / SLED"
        text clinical_notes
        text status "SOLICITADA..CONFIRMADA | RECHAZADA | CANCELADA"
        text priority "URGENTE | ALTA | NORMAL"
        timestamptz window_start
        timestamptz window_end
        timestamptz scheduled_start "nullable"
        timestamptz scheduled_end "nullable"
        text closing_comment "nullable"
        int version "control optimista"
        timestamptz created_at
    }

    ATTACHMENTS {
        uuid id PK
        uuid therapy_id FK
        uuid uploaded_by FK
        text file_name
        text storage_path UK
        text mime_type "application/pdf | image/png | image/jpeg"
        int size_bytes
        timestamptz created_at
    }

    THERAPY_EVENTS {
        uuid id PK
        uuid therapy_id FK
        uuid actor_id FK
        text event_type "STATUS_CHANGE | ASSIGNMENT | COMMENT"
        text from_status
        text to_status
        text comment
        timestamptz created_at
    }
```

### Mecanismo de comunicación entre frontend y backend
1. **Lecturas autenticadas con filtrado automático (PostgREST + RLS):** El frontend consulta vistas y tablas (`therapies`, `therapy_events`, `attachments`, `machines`) mediante `@supabase/supabase-js` enviando el JWT de sesión; PostgreSQL filtra automáticamente las filas según las políticas RLS del usuario autenticado.
2. **Escrituras y transiciones de negocio vía RPC transaccional (`supabase.rpc`):** Ningún cliente tiene permisos para ejecutar `INSERT`, `UPDATE` ni `DELETE` libremente sobre `therapies` o `therapy_events`. Todas las mutaciones pasan por funciones PL/pgSQL específicas (`create_therapy`, `assign_therapy`, `reject_therapy`, `cancel_therapy`, `advance_therapy`, `confirm_therapy`, `add_therapy_comment`) que validan rol, estado actual, invariantes del dominio y registran el evento de auditoría en la misma transacción.
3. **Errores de dominio tipados:** Las funciones RPC levantan códigos semánticos estandarizados (`DAM_FORBIDDEN`, `DAM_INVALID_TRANSITION`, `DAM_OVERLAP_NURSE`, `DAM_OVERLAP_MACHINE`, `DAM_MACHINE_UNAVAILABLE`, `DAM_STALE_VERSION`, `DAM_REASON_REQUIRED`, `DAM_COMMENT_REQUIRED`) que el frontend traduce en mensajes claros y acciones de recuperación en la UI.
4. **Archivos y eventos en vivo:** La carga y descarga de exámenes usa Supabase Storage con URLs firmadas de corta duración, y los cambios en `therapies` se propagan por WebSockets mediante Supabase Realtime.

### Estrategia de autenticación y autorización
- **Autenticación:** Supabase Auth con correo y contraseña (incluyendo cuentas de demostración preconfiguradas para `MEDICO` de distintas clínicas, `ADMIN_DAM` y `ENFERMERO` para evaluación en el entorno desplegado).
- **Autorización en lectura (RLS):**
  - `ADMIN_DAM`: lectura global de instituciones, perfiles, máquinas, terapias, adjuntos y eventos.
  - `MEDICO`: `institution_id = app_institution_id()` (aislamiento estricto multi-institución: un médico de Clínica A recibe 0 filas al consultar recursos de Clínica B).
  - `ENFERMERO`: `nurse_id = auth.uid()` (solo ve las terapias actualmente asignadas a su cuenta, junto con sus exámenes y bitácora).
- **Autorización en escritura (RPC `SECURITY DEFINER` + ausencia de políticas DML directas):** Al no definir políticas `FOR INSERT/UPDATE/DELETE` para el rol `authenticated` en `therapies` ni `therapy_events`, cualquier intento de modificar estados saltándose la UI (por consola o llamadas HTTP directas a PostgREST) es bloqueado por PostgreSQL.

### Ubicación de las principales reglas de negocio
| Regla de negocio | Validación en Frontend (UX preventiva) | Imposición real en Backend (fuente de verdad) |
| --- | --- | --- |
| No solapamiento de enfermero ni máquina | Bloqueo visual de franjas ocupadas en el tablero de despacho | `assign_therapy` + *advisory locks* + `EXCLUDE USING gist` (`therapies_no_nurse_overlap`, `therapies_no_machine_overlap`) |
| Prohibición de asignar máquinas en mantención | Máquinas `EN_MANTENCION` deshabilitadas para *drop* | Chequeo transaccional en `assign_therapy` (`DAM_MACHINE_UNAVAILABLE`) |
| Máquina de estados y roles autorizados | Botones contextuales según rol y estado actual | Funciones RPC `create/assign/reject/cancel/advance/confirm` + `CHECK` constraints |
| Comentarios/motivos obligatorios al rechazar, cancelar, finalizar o confirmar | Validación de formularios en cliente | Validación `coalesce(trim(...), '') <> ''` dentro de cada RPC |
| Liberación inmediata de recursos al cancelar | Refresco inmediato del carril en el tablero | Condición parcial `WHERE (status IN ('ASIGNADA', 'EN_CAMINO', 'EN_CURSO'))` en los *exclusion constraints* |
| Aislamiento multi-institución y por enfermero asignado | Rutas y vistas adaptadas por rol | Políticas RLS en tablas y en `storage.objects` (bucket `exams`) |
| Validación de exámenes adjuntos | `accept=".pdf,.png,.jpg,.jpeg"` y tope de peso en cliente | Configuración de MIME types y límite de tamaño del bucket `exams` + validación en registro de `attachments` |

---

## 3.7. Riesgos y validación técnica

### Principal desafío técnico identificado
El riesgo técnico más crítico de **DAM** combina **concurrencia en la asignación de recursos escasos** con **arquitectura serverless/BaaS sin backend intermedio propio**:

1. **Condiciones de carrera y solapamiento temporal:** Si dos coordinadores `ADMIN_DAM` arrastran simultáneamente distintas órdenes urgentes hacia el mismo enfermero o la misma máquina en bloques horarios parcialmente superpuestos (p. ej. `10:00–12:00` y `11:00–13:00`), una verificación ingenua con `SELECT COUNT(*)` previa al `UPDATE` falla bajo aislamiento *Read Committed* y permite **dobles asignaciones clínicas**. Además, validar dos *exclusion constraints* GiST al mismo tiempo bajo alta contención puede disparar errores `deadlock detected` en PostgreSQL si dos transacciones bloquean índices en distinto orden.
2. **Seguridad real en BaaS:** Al comunicarnos desde el navegador directamente con Supabase, debemos demostrar que la autorización y la máquina de estados son **inquebrantables en la base de datos**, impidiendo tanto fugas de datos entre clínicas como `UPDATE` directos desde el cliente.

### Plan de resolución validado
Resolvimos ambos riesgos directamente en PostgreSQL combinando cuatro mecanismos complementarios:
1. **Restricciones de exclusión temporal parciales (`btree_gist`):** Dos constraints `EXCLUDE USING gist` sobre `therapies` que cruzan igualdad de `nurse_id` (y respectivamente `machine_id`) con intersección `&&` de rangos semiabiertos `tstzrange(scheduled_start, scheduled_end, '[)')`, filtradas únicamente a estados que retienen recursos (`WHERE status IN ('ASIGNADA', 'EN_CAMINO', 'EN_CURSO')`). Gracias al intervalo semiabierto `[)`, bloques contiguos como `[10:00, 12:00)` y `[12:00, 14:00)` son válidos sin fricción, y al pasar a `CANCELADA` o `FINALIZADA` el recurso queda libre automáticamente.
2. **Serialización ordenada sin deadlocks con *Advisory Locks*:** Dentro de `assign_therapy`, antes del `UPDATE`, se calculan dos llaves de hash (`nurse:<uuid>` y `machine:<uuid>`) y se adquieren `pg_advisory_xact_lock(least(k1, k2))` seguido de `pg_advisory_xact_lock(greatest(k1, k2))`. Adquirir siempre los candados en orden canónico elimina los *deadlocks* en carreras paralelas y hace que la segunda transacción espere limpiamente hasta recibir `DAM_OVERLAP_NURSE` o `DAM_OVERLAP_MACHINE`.
3. **Control optimista de concurrencia (`version`):** Cada mutación incrementa `therapies.version`; si el tablero de un coordinador intenta reasignar una orden con una versión obsoleta, `assign_therapy` aborta con `DAM_STALE_VERSION`.
4. **RLS + bloqueo de DML directo:** Políticas `SELECT` por rol/institución y denegación total de `INSERT`/`UPDATE` directo sobre `therapies`, obligando a pasar por funciones RPC `SECURITY DEFINER`.

### Evidencia: Prueba de Concepto (PoC) funcional en el repositorio
Implementamos y ejecutamos una PoC aislada y automatizada disponible en la carpeta [`./poc/`](./poc/) del repositorio:
- [`poc/schema.sql`](./poc/schema.sql): esquema ejecutable en PostgreSQL con `btree_gist`, *exclusion constraints*, políticas RLS y funciones RPC (`create_therapy`, `assign_therapy`, `cancel_therapy`, `advance_therapy`, `confirm_therapy`).
- [`poc/poc.test.mjs`](./poc/poc.test.mjs): suite automatizada en Node.js (`node:test` + `pg`) que simula sesiones autenticadas por usuario/rol (`SET LOCAL ROLE authenticated` + `request.jwt.claim.sub`) y somete el modelo a pruebas secuenciales y de concurrencia real.
- [`poc/README.md`](./poc/README.md): instrucciones paso a paso de reproducción, hallazgos técnicos (incluyendo la corrección de *deadlocks* mediante *advisory locks* ordenados) y alcance/limitaciones de la PoC.

#### Casos validados en la PoC (14/14 tests aprobados en PostgreSQL 17 + Node 24)
| # | Escenario de riesgo validado | Resultado comprobado por test automatizado |
| :---: | --- | --- |
| **1** | Mismo enfermero asignado en bloques superpuestos (`[10,12)` y `[11,13)`) | Rechazado con `DAM_OVERLAP_NURSE`; la 2ª terapia permanece `SOLICITADA`. |
| **2** | Misma máquina asignada en bloques superpuestos (`[10,12)` y `[11,13)`) | Rechazado con `DAM_OVERLAP_MACHINE`. |
| **3** | Dos asignaciones simultáneas al mismo recurso (bloqueo determinista + 20 carreras con `Promise.all`) | Exactamente **1 transacción gana** en el 100% de las iteraciones y la otra falla limpiamente con `DAM_OVERLAP_NURSE` (0 *deadlocks*). |
| **4** | Bloques contiguos `[10:00, 12:00)` y `[12:00, 14:00)` para el mismo enfermero y máquina | Permitidos correctamente gracias al rango semiabierto `[)`. |
| **5** | Cancelación de una terapia `ASIGNADA` | Libera al instante a la máquina y al enfermero para otra orden en el mismo bloque. |
| **6** | Reasignación con `expected_version` desactualizada | Rechazada con `DAM_STALE_VERSION` hasta refrescar la versión actual. |
| **7** | Reglas de transición, roles no autorizados, máquina `EN_MANTENCION` y flujo completo `SOLICITADA → CONFIRMADA` | Bloquea roles/estados inválidos, exige comentarios de cierre y registra los 6 eventos auditables en `therapy_events`. |
| **8** | Aislamiento RLS multi-institución y por asignación | Médico de Clínica B ve 0 terapias/eventos de Clínica A; Enfermero 2 ve 0 terapias asignadas a Enfermero 1. |
| **9** | Intento de `UPDATE` o `INSERT` directo del cliente sobre `therapies` saltándose RPC | Bloqueado por RLS (0 filas afectadas en `UPDATE`, excepción RLS en `INSERT`), incluso para `ADMIN_DAM`. |

---

## 3.8. Organización del trabajo

### Responsabilidades principales por integrante
| Integrante | Rol en Entrega Parcial (25 nov) | Rol principal en Entrega Final (3 dic) |
| --- | --- | --- |
| **Sebastián San Martín** (`@Sasanmartin`) | Producto, reglas de negocio, flujos, matriz de permisos y planificación (3.1, 3.2, 3.3, 3.8). | Reglas de negocio, flujos de Médico y Enfermero (creación de órdenes, carga de exámenes, actualización de estados y confirmación), pruebas automatizadas de reglas/permisos y documentación final (`README.md`). |
| **Rodrigo Gajardo** (`@yiyo-dk`) | Dirección artística, moodboard, vista preliminar y diseño de la interacción principal en Figma (3.4, 3.5). | Sistema de diseño e identidad visual propia (tokens, estilos y componentes custom), implementación del **Tablero de Despacho Interactivo** (Admin DAM), responsividad y accesibilidad (teclado, foco, `prefers-reduced-motion`). |
| **Manuel Delpiano** (`@ManuelDelpiano`) | Arquitectura en Supabase/PostgreSQL, modelo de datos, estrategia de auth/RLS y PoC funcional de concurrencia (3.6, 3.7). | Infraestructura Supabase (migraciones SQL, RLS, funciones RPC, Storage bucket `exams`, Realtime), integración de autenticación/autorización con cuentas demo y despliegue productivo. |

### División inicial de tareas para la entrega final (26 nov – 3 dic)
1. **Fase 1 — Base técnica y diseño (26 – 27 nov):**
   - *Manuel Delpiano:* Proyecto en Supabase Cloud, migración del esquema completo (`schema.sql` extendido con `attachments` y `reject_therapy`), políticas de Storage y cuentas demo por rol.
   - *Rodrigo Gajardo:* Inicialización de frontend (React + TS + Vite), tokens visuales en CSS, layout base y componentes propios de la identidad visual.
   - *Sebastián San Martín:* Contratos tipados de cliente/RPC, manejo estandarizado de errores `DAM_*` y carga de datos semilla realistas (clínicas, máquinas, enfermeros y médicos).
2. **Fase 2 — Flujo principal de negocio e interacción distintiva (28 – 30 nov):**
   - *Manuel Delpiano:* Integración de Supabase Auth, políticas de descarga segura de exámenes (`exams`), suscripciones Realtime y soporte de endpoints RPC adicionales.
   - *Sebastián San Martín:* Vistas y flujos completos del **Médico** (crear solicitud, adjuntar exámenes, seguir estado, confirmar cierre) y del **Enfermero/a** (agenda asignada, visor de exámenes, avance de estados y comentarios).
   - *Rodrigo Gajardo:* Implementación del **Tablero de Despacho Interactivo** del Administrador DAM (*drag & drop* con `@dnd-kit`, validación visual de conflictos, actualización optimista y operación completa por teclado).
3. **Fase 3 — Integración, calidad y despliegue (1 – 3 dic):**
   - *Sebastián San Martín:* Suite de pruebas automatizadas sobre reglas críticas (transiciones inválidas, doble asignación, aislamiento de roles) y validación del flujo completo de punta a punta.
   - *Rodrigo Gajardo:* Pulido estético, estados de carga/vacío/error/éxito, `prefers-reduced-motion`, contraste y adaptabilidad móvil/tablet/escritorio.
   - *Manuel Delpiano:* Despliegue productivo en Vercel conectado a Supabase, configuración segura de variables de entorno, verificación de cuentas de demostración y merge final a `main`.

### Dependencias críticas entre funcionalidades
- **Modelo de datos + Autenticación/RBAC → todos los flujos de rol:** las vistas de Médico, Admin DAM y Enfermero dependen del proyecto Supabase configurado con RLS y las funciones RPC base (ya validadas en `poc/`).
- **RPC `assign_therapy` + Realtime → Tablero de Despacho Interactivo:** el tablero puede maquetarse en paralelo contra contratos tipados, pero su integración definitiva depende de `assign_therapy` y la suscripción a `therapies`.
- **Bucket privado `exams` + tabla `attachments` → flujo Médico y Enfermero:** la carga de exámenes al solicitar y la visualización por parte del enfermero asignado comparten las mismas políticas de Storage.
- **Flujo completo integrado → pruebas finales y despliegue en `main`:** la verificación con cuentas de demostración requiere todas las transiciones (`SOLICITADA` → `CONFIRMADA`) operativas en el entorno desplegado.

### Estrategia de colaboración mediante Git y GitHub
- **Ramas:**
  - `main`: rama estable de entrega oficial (entrega parcial y entrega final desplegada). No se realizan commits directos sobre `main`.
  - `develop`: rama de integración continua del equipo donde convergen las funcionalidades revisadas antes de cada hito.
  - Ramas de trabajo por tarea: `feat/<modulo>` (ej. `feat/poc-asignacion-concurrente`, `feat/dispatch-board`), `fix/<descripcion>` y `docs/<seccion>`.
- **Flujo de Pull Requests:** cada funcionalidad se integra mediante Pull Request hacia `develop` (y desde `develop` hacia `main` en cada entrega) con descripción clara de cambios y pasos de prueba, requiriendo al menos **1 revisión (approval)** de otro integrante.
- **Convención de commits:** uso de *Conventional Commits* (`feat:`, `fix:`, `docs:`, `style:`, `refactor:`, `test:`, `chore:`).
- **Coordinación y trazabilidad:** división de pendientes en **GitHub Issues** por módulo/integrante y sincronizaciones breves diarias para alinear contratos entre UI y funciones RPC.
- **Seguridad:** credenciales y llaves fuera del repositorio (`.env` ignorado en Git, plantilla `.env.example` documentada y uso exclusivo de llave pública `anon` en frontend respaldada por RLS en servidor).
