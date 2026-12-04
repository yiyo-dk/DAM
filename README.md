# DAM — Diálisis Aguda Móvil (Tarea 4 — IIC3585)

> Plataforma web full-stack de coordinación clínica y despacho interactivo en tiempo real para servicios de **Diálisis Aguda Móvil (DAM)** a pedido en clínicas y hospitales, conectando médicos solicitantes, coordinadores de despacho y enfermeros en terreno bajo reglas estrictas de disponibilidad, trazabilidad y aislamiento por institución.

## Integrantes (Grupo 3)

- **Sebastián San Martín** — GitHub: [`@Sasanmartin`](https://github.com/Sasanmartin)
- **Rodrigo Gajardo** — GitHub: [`@yiyo-dk`](https://github.com/yiyo-dk)
- **Manuel Delpiano** — GitHub: [`@ManuelDelpiano`](https://github.com/ManuelDelpiano)

## Enlaces y Entregables

- **Aplicación desplegada:** [grupo-3-two.vercel.app](https://grupo-3-two.vercel.app/)
- **Documentación final (comparación con propuesta):** [`DOCS.md`](./DOCS.md)
- **Propuesta de diseño y planificación:** [`PROPOSAL.md`](./PROPOSAL.md)
- **Sistema visual y guía de diseño:** [`DESIGN.md`](./DESIGN.md)
- **Moodboard, vistas preliminares y wireflow interactivo (Figma):** [Abrir archivo en Figma](https://www.figma.com/design/Aahsj9m3JFIawWhX6AHYY8/Tarea-4?node-id=0-1&t=5sUWiIB6akMGkSf7-1)
- **Esquema y migraciones Supabase (SQL + RLS + RPC + Realtime):** [`supabase/migrations/`](./supabase/migrations/) y [`supabase/seed.sql`](./supabase/seed.sql)
- **Prueba de Concepto técnica (Concurrencia sin solapamiento + RLS):** [`./poc/`](./poc/) — ver guía en [`poc/README.md`](./poc/README.md)

## Funcionalidades implementadas por rol

- **Médico de Institución (`MEDICO`) — Portal Clínico (`DoctorPortal`):**
  - Crea solicitudes de terapia (paciente, cama/unidad, modalidad, prioridad, ventana horaria e indicaciones clínicas) y adjunta exámenes (`PDF`, `PNG`, `JPG` ≤ 5 MB) en el bucket privado `exams`.
  - Edita solicitudes únicamente en estado `SOLICITADA`, adjunta exámenes adicionales antes del inicio (`SOLICITADA`/`ASIGNADA`), cancela con motivo obligatorio liberando recursos y visualiza solo órdenes de su propia institución (RLS).
  - Cuando enfermería marca la terapia como `FINALIZADA`, revisa el reporte clínico y confirma formalmente el cierre (`FINALIZADA → CONFIRMADA`) con comentarios obligatorios.
- **Administrador DAM (`ADMIN_DAM`) — Tablero de Despacho Interactivo (`InteractiveBoard`):**
  - Bandeja priorizada de solicitudes `SOLICITADA` y grilla horaria por enfermero con *drag & drop* (`@dnd-kit/core`), encaje cada 30 minutos, detección preventiva de conflictos de enfermero/máquina y alternativa 100% accesible por teclado (`ContextAssignModal`).
  - Asignación y reasignación atómica vía RPC `assign_therapy` con control optimista (`version`), *advisory locks* y *exclusion constraints* GiST en PostgreSQL, más actualización en vivo con Supabase Realtime.
- **Enfermero/a DAM (`ENFERMERO`) — Agenda en Terreno (`NursePanel`):**
  - Vista *mobile/tablet-first* con pestañas *En turno / Activas* e *Historial*, mostrando solo terapias asignadas a su cuenta.
  - Acceso inmediato a exámenes adjuntos (URLs firmadas temporales), avance secuencial con botón táctil principal (`ASIGNADA → EN_CAMINO → EN_CURSO → FINALIZADA`, exigiendo reporte clínico al finalizar) y bitácora auditable de notas clínicas.

## Tecnologías

- **Frontend:** React 19 + TypeScript + Vite
- **Estilos e identidad visual:** CSS propio mediante variables CSS (*design tokens*) y CSS Modules (dirección artística de instrumentación clínica y sala de despacho descrita en [`DESIGN.md`](./DESIGN.md), sin kits visuales prediseñados)
- **Backend, persistencia y seguridad:** Supabase — PostgreSQL 17 (`btree_gist` *exclusion constraints* + *advisory locks* + *Row Level Security* + funciones transaccionales PL/pgSQL vía RPC), Supabase Auth, Supabase Storage (bucket privado `exams`) y Supabase Realtime
- **Interacción distintiva y librerías:** `@supabase/supabase-js`, `@dnd-kit/core` (tablero de despacho interactivo con soporte de puntero, táctil y navegación accesible por teclado)
- **Pruebas y despliegue:** Vitest (`src/**/*.test.ts`), Node.js Test Runner (`poc/poc.test.mjs`) y Vercel

## Ejecutar aplicación web localmente

```bash
npm install
cp .env.example .env   # Configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
npm run dev
```

Sin variables de entorno la app corre en **modo demo** (datos en memoria con las mismas reglas de negocio y selector de perfil en la barra superior). Con las variables de Supabase configuradas exige inicio de sesión real contra Supabase Auth y sincroniza cambios vía Realtime.

### Cuentas de demostración

Contraseña de todas: `DamDemo2026!`

| Rol | Correo |
| --- | --- |
| Admin DAM | `admin@dam.cl` |
| Médico (Clínica Santa María) | `camila.soto@santamaria.cl` |
| Médico (Hospital Dra. Eloísa Díaz) | `matias.paredes@hlaflorida.cl` |
| Enfermero/a | `ana.lopez@dam.cl`, `carlos.vera@dam.cl`, `valentina.munoz@dam.cl` |

*(Script de creación de usuarios demo en Supabase Cloud: [`scripts/seed-demo-users.mjs`](./scripts/seed-demo-users.mjs)).*

## Pruebas automatizadas

### 1. Suite de reglas de negocio, permisos y contratos API (`Vitest`)

```bash
npm test
```

Ejecuta **4 suites (26 tests)** sobre los escenarios críticos de dominio y acceso:
- [`src/domain/therapyRules.test.ts`](./src/domain/therapyRules.test.ts): máquina de estados completa (`SOLICITADA → CONFIRMADA`, `RECHAZADA`, `CANCELADA`), aislamiento por rol/institución/asignación, bloqueo de edición/adjuntos tras inicio y validación de archivos (`PDF/PNG/JPG`, ≤ 5 MB) y ventanas horarias.
- [`src/utils/slotValidation.test.ts`](./src/utils/slotValidation.test.ts): solapamiento de enfermero/máquina en intervalos semiabiertos `[)`, bloques contiguos válidos, exclusión de máquinas `EN_MANTENCION` y liberación al cancelar/finalizar.
- [`src/api/errors.test.ts`](./src/api/errors.test.ts): mapeo de códigos `DAM_*`, constraints GiST, violaciones RLS, límites de Storage y errores de red.
- [`src/api/therapies.test.ts`](./src/api/therapies.test.ts): contratos RPC contra `SupabaseClient` mockeado (incluyendo limpieza en Storage si falla `register_attachment`), ciclo completo E2E de los 3 roles, aislamiento entre clínicas/enfermeros y control optimista `version`.

### 2. Prueba de Concepto en PostgreSQL (Concurrencia real y RLS)

Valida directamente en PostgreSQL 17 las restricciones de no solapamiento bajo carreras concurrentes (`Promise.all`), *advisory locks*, máquina de estados y bloqueo de DML directo mediante RLS (**14 tests**).

Requisitos: **Node.js 20+** y **PostgreSQL 13+** con permisos para crear la extensión `btree_gist`.

```bash
cd poc
npm install
createdb dam_poc
DATABASE_URL=postgresql:///dam_poc npm test
```

*(Más detalles, opciones de conexión y casos cubiertos en [`poc/README.md`](./poc/README.md)).*

## Scripts del proyecto

```bash
npm run dev       # Servidor de desarrollo local
npm run build     # Verificación TypeScript (tsc -b) + build de producción
npm run preview   # Vista previa del build de producción
npm test          # Ejecución de pruebas automatizadas (Vitest)
```

## Declaración de uso de IA

El equipo puede explicar y defender la propuesta, arquitectura y código entregado.

> [!NOTE]
> Este trabajo contó con asistencia de Inteligencia Artificial para la documentación y planificación de la entrega parcial:
>
> - **Modelo:** Google Gemini
> - **Plataforma:** Google Antigravity
> - **Cómo se usó:** estructuración y redacción de `PROPOSAL.md` (definición del problema, roles, matriz de permisos, reglas de negocio, diagramas Mermaid de flujo, estados, arquitectura y modelo de datos, especificación de dirección artística e interacción principal y planificación del equipo), redacción de `README.md`.
> - **Archivos/partes afectadas:** `PROPOSAL.md` y `README.md`.
> - **Validación humana:** definición por parte del equipo del negocio (**DAM — Diálisis Aguda Móvil**), sus 3 roles, reglas de negocio, estados de terapia y elección del tablero de despacho interactivo; diseño del moodboard, vistas y wireflow en Figma; implementación y ejecución local de la PoC de concurrencia y RLS en PostgreSQL (`poc/`, 14/14 tests aprobados); y revisión manual de cada cambio y Pull Request antes de integrarlo al repositorio.

> [!NOTE]
> Este trabajo contó con asistencia de Inteligencia Artificial para el desarrollo del frontend de la entrega final (sistema visual y tablero de despacho):
>
> - **Modelo:** Google Gemini
> - **Plataforma:** Google Antigravity
> - **Cómo se usó:** definición del sistema visual y tokens CSS (`DESIGN.md`), construcción del shell de aplicación y barra de navegación fija (`AppLayout`, `Navbar`), implementación iterativa del tablero de despacho interactivo (`InteractiveBoard`) con bandeja sticky de solicitudes por asignar (`UnassignedPanel`) y grilla horaria por enfermero con deslizador sincronizado e indicador de hora actual (`CalendarPanel`), componentes propios (`TherapyCard`, `Toast`, `ContextAssignModal`), flujo *drag & drop* con `@dnd-kit/core` (encaje cada 30 minutos, validación de horas pasadas y conflictos de enfermero/máquina, actualización optimista con reversión y alternativa accesible por teclado) e integración con Supabase (`fetchBoardData` y RPC `assign_therapy` con mapeo de errores `DAM_*`).
> - **Archivos/partes afectadas:** `DESIGN.md`, `README.md` y código fuente en `src/` (`src/styles/`, `src/types/`, `src/utils/`, `src/lib/supabase.ts`, `src/api/`, `src/components/` y `src/views/InteractiveBoard/`).
> - **Validación humana:** dirección iterativa etapa por etapa a partir de los mockups y wireflows diseñados por el equipo en Figma; decisiones de experiencia de usuario, paleta y opacidades, comportamiento de scroll vertical/horizontal y adaptación móvil sticky orientada a *drag & drop*; definición de las reglas de negocio y funciones PL/pgSQL del servidor (`poc/schema.sql`); pruebas manuales en navegador y revisión línea por línea del código y compilación (`tsc -b && vite build`) antes de cada commit y Pull Request.

> [!NOTE]
> Este trabajo contó con asistencia de Inteligencia Artificial para los flujos de Médico y Enfermero, contratos de dominio, pruebas automatizadas y documentación final:
>
> - **Modelo:** Google Gemini
> - **Plataforma:** Google Antigravity
> - **Cómo se usó:** implementación de contratos tipados y reglas puras de máquina de estados (`src/types/therapy.ts`, `src/domain/therapyRules.ts`), extensión de la capa API/Storage/errores `DAM_*`, store demo en memoria y datos semilla (`src/api/`, `src/data/seedData.ts`, `supabase/migrations/001_full_schema.sql`, `supabase/seed.sql`), componentes UI accesibles según `DESIGN.md` (`Button`, `Badge`, `Modal` con `<dialog>` nativo, `StateFeedback`, `TherapyTimeline`, `AttachmentList`), vistas completas de `DoctorPortal` y `NursePanel`, suite de pruebas automatizadas en Vitest (`26 tests`) y documentación final (`DOCS.md` y `README.md`).
> - **Archivos/partes afectadas:** `src/types/therapy.ts`, `src/domain/`, `src/api/`, `src/data/seedData.ts`, `src/components/ui/`, `src/views/DoctorPortal/`, `src/views/NursePanel/`, `src/utils/date.ts`, `src/utils/slotValidation.test.ts`, `supabase/migrations/001_full_schema.sql`, `supabase/seed.sql`, `vitest.config.ts`, `DOCS.md` y `README.md`.
> - **Validación humana:** planificación fase por fase siguiendo `PROPOSAL.md` y `DESIGN.md`, revisión de cada PR (`#7`, `#8` y fase de pruebas), verificación de `tsc -b && vite build` y ejecución de toda la suite `npm test` (26/26 tests aprobados).

> [!NOTE]
> Este trabajo contó con asistencia de Inteligencia Artificial para la integración con Supabase de la entrega final:
>
> - **Modelo:** Claude Sonnet 5.5 (Anthropic)
> - **Plataforma:** Claude Code
> - **Cómo se usó:** apoyo en el inicio de sesión con Supabase Auth, la suscripción a Realtime, la migración `002_auth_realtime.sql` y los datos semilla de demostración (`scripts/seed-demo-users.mjs`).
> - **Archivos/partes afectadas:** `src/api/auth.ts`, `src/hooks/useRealtimeRefresh.ts`, `supabase/migrations/002_auth_realtime.sql`, `scripts/seed-demo-users.mjs` y `src/data/demoAccounts.json`.
> - **Validación humana:** el esquema, las políticas RLS y las reglas de negocio vienen del diseño y la PoC del equipo (`poc/`, `PROPOSAL.md`). El proyecto en Supabase Cloud lo creó y lo configuró el equipo: ejecutó las migraciones en el SQL Editor, corrió el seed con sus propias credenciales y probó el inicio de sesión con las cuentas demo de cada rol.
