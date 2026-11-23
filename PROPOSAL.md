# Propuesta de Producto — DAM (Diálisis Aguda Móvil)

**Curso:** IIC3585 — Diseño Avanzado de Aplicaciones Web (Sección 1)  
**Grupo:** 3  
**Integrantes:**
- **Integrante 1:** Sebastián San Martín — Producto, Reglas de Negocio y Planificación
- **Integrante 2:** *[Nombre Apellido — @github]* — Dirección Artística, UX e Interacción Principal
- **Integrante 3:** *[Nombre Apellido — @github]* — Arquitectura Técnica y Prueba de Concepto (PoC)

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

> **Responsable:** Integrante 2 (*por completar*).
>
> *Incluir aquí:*
> - *Referencias visuales reales y explicación de qué se rescata de cada una (paleta, tipografía, jerarquías, patrones visuales, texturas, animaciones).*
> - *Definición del lenguaje visual propio de DAM (coherente con el contexto clínico-operativo).*
> - *Propuesta preliminar de al menos una vista principal (wireframe, mockup o prototipo; puede enlazarse desde Figma/Miro con acceso público).*

---

## 3.5. Diseño de la interacción principal

> **Responsable:** Integrante 2 (*por completar*).
>
> *Dirección acordada por el equipo: **Tablero de despacho interactivo** para el Administrador DAM (mapa de clínicas/hospitales o timeline de turnos/máquinas con drag & drop o asignación espacial en tiempo real).*
>
> *Incluir aquí:*
> - *Qué interacción/técnica se utilizará y qué problema del producto resuelve.*
> - *Cómo la opera el usuario y cómo se integra al flujo principal.*
> - *Tecnologías/técnicas planeadas y alternativa accesible por teclado.*
> - *Wireflow, storyboard o prototipo paso a paso.*

---

## 3.6. Arquitectura y diseño técnico

> **Responsable:** Integrante 3 (*por completar*).
>
> *Incluir aquí:*
> - *Diagrama general de arquitectura.*
> - *Stack tecnológico, frameworks y servicios (frontend, backend/BaaS, BD, almacenamiento de adjuntos, despliegue).*
> - *Modelo de datos inicial y sus relaciones (Instituciones, Usuarios, Máquinas, Terapias, Adjuntos, Eventos/Comentarios).*
> - *Mecanismo de comunicación frontend-backend.*
> - *Estrategia de autenticación y autorización (verificación en servidor/políticas).*
> - *Ubicación de las principales reglas de negocio definidas en 3.2 y 3.3.*

---

## 3.7. Riesgos y validación técnica

> **Responsable:** Integrante 3 (*por completar*).
>
> *Incluir aquí:*
> - *Identificación del principal desafío técnico (ej. concurrencia/validación de solapamiento en el despacho interactivo, drag & drop fluido con estado en tiempo real, o almacenamiento seguro de exámenes).*
> - *Plan de resolución.*
> - *Enlace o evidencia de la Prueba de Concepto (PoC) funcional que valide la viabilidad técnica.*

---

## 3.8. Organización del trabajo

### Responsabilidades principales por integrante *(propuesta editable)*
| Integrante | Rol en Entrega Parcial (25 nov) | Rol principal en Entrega Final (3 dic) |
| --- | --- | --- |
| **Sebastián San Martín** *(Integrante 1)* | Producto, reglas de negocio, flujos, matriz de permisos y planificación (3.1, 3.2, 3.3, 3.8). | Reglas de negocio, flujos de Médico y Enfermero (creación de órdenes, carga de exámenes, actualización de estados y confirmación), pruebas automatizadas de reglas/permisos y documentación final (`README.md`). |
| **[Integrante 2]** | Dirección artística, moodboard, vista preliminar y diseño de la interacción principal (3.4, 3.5). | Sistema de diseño e identidad visual propia (tokens, estilos y componentes custom), implementación del **Tablero de Despacho Interactivo** (Admin DAM), responsividad y accesibilidad (teclado, foco, `prefers-reduced-motion`). |
| **[Integrante 3]** | Arquitectura, modelo de datos, estrategia de auth y PoC de riesgo técnico (3.6, 3.7). | Infraestructura backend, base de datos, autenticación y autorización (RBAC en servidor), API de terapias/disponibilidad/adjuntos, manejo de concurrencia y despliegue en producción. |

### División inicial de tareas para la entrega final (26 nov – 3 dic)
1. **Fase 1 — Base técnica y diseño (26 – 27 nov):**
   - *Integrante 3:* Setup de repositorio, base de datos, esquema inicial, autenticación y middleware/políticas RBAC con cuentas demo.
   - *Integrante 2:* Tokens visuales (paleta, tipografía, espaciados), layout base y componentes UI propios.
   - *Integrante 1:* Definición de contratos de API (DTOs, códigos de error, máquina de estados) y datos semilla realistas (clínicas, máquinas, enfermeros, médicos).
2. **Fase 2 — Flujo principal de negocio e interacción distintiva (28 – 30 nov):**
   - *Integrante 3:* Endpoints/servicios de solicitudes, validación de no solapamiento de enfermero/máquina, transiciones de estado y almacenamiento seguro de exámenes adjuntos.
   - *Integrante 1:* Vistas y flujos completos del **Médico** (crear solicitud, adjuntar exámenes, seguir estado, confirmar cierre) y del **Enfermero/a** (agenda asignada, visor de exámenes, avance de estados y comentarios).
   - *Integrante 2:* Implementación del **Tablero de Despacho Interactivo** del Administrador DAM (asignación/reasignación visual, feedback de conflictos y alternativa por teclado).
3. **Fase 3 — Integración, calidad y despliegue (1 – 3 dic):**
   - *Integrante 1:* Suite de pruebas automatizadas sobre reglas críticas (transiciones inválidas, doble asignación, aislamiento de roles) y pruebas de flujo end-to-end.
   - *Integrante 2:* Pulido visual, estados de carga/vacío/error/éxito, verificación de accesibilidad y responsividad en distintos tamaños de pantalla.
   - *Integrante 3:* Despliegue productivo, verificación de variables de entorno/secretos, cuentas demo funcionales y chequeo de estabilidad.

### Dependencias críticas entre funcionalidades
- **Modelo de datos + Autenticación/RBAC → todos los flujos de rol:** las vistas de Médico, Admin DAM y Enfermero dependen de contar con los endpoints autenticados y el contrato de estados desde la Fase 1.
- **Validación de disponibilidad en backend → Tablero de Despacho Interactivo:** el tablero puede desarrollarse en paralelo con datos mockeados contra el contrato acordado, pero su cierre depende del endpoint de asignación con chequeo de solapamiento.
- **Almacenamiento seguro de adjuntos → flujo Médico y Enfermero:** la subida desde Médico y la descarga autenticada desde Enfermero/Admin comparten el mismo servicio de archivos.
- **Flujo completo integrado → pruebas automatizadas y despliegue final:** la validación end-to-end y el despliegue con cuentas demo requieren todas las transiciones (`Solicitada` → `Confirmada`) conectadas a la base de datos real.

### Estrategia de colaboración mediante Git y GitHub
- **Ramas:**
  - `main`: rama estable y desplegable (entrega parcial y final). No se hacen commits directos a `main`.
  - Ramas de trabajo por funcionalidad o corrección: `feat/<modulo>` (ej. `feat/dispatch-board`, `feat/therapy-state-machine`), `fix/<descripcion>` y `docs/<seccion>`.
- **Flujo de Pull Requests:** cada cambio se integra vía Pull Request hacia `develop` con descripción breve de qué cambia y cómo probarlo, requiriendo al menos **1 revisión (approval)** de otro integrante antes del merge.
- **Convención de commits:** uso de prefijos claros (*Conventional Commits*): `feat:`, `fix:`, `docs:`, `style:`, `refactor:`, `test:`, `chore:`.
- **Coordinación y trazabilidad:** seguimiento de tareas y dependencias mediante **GitHub Issues** (asignados por integrante y etiquetados por módulo/prioridad) y sincronizaciones breves diarias para destrabar contratos frontend-backend.
- **Seguridad:** secretos y credenciales fuera del repositorio (`.env` en `.gitignore` y plantilla `.env.example` documentada).
