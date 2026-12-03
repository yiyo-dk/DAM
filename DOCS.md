# Documentación Final — Comparación con `PROPOSAL.md`

Este documento resume qué se implementó finalmente en **DAM (Diálisis Aguda Móvil)**, qué quedó parcial o fuera frente a [`PROPOSAL.md`](./PROPOSAL.md) y qué decisiones técnicas guiaron la construcción.

## 1. Resumen ejecutivo

El producto entrega el **flujo clínico-operativo completo de punta a punta** entre los 3 roles (`MEDICO`, `ADMIN_DAM`, `ENFERMERO`), con persistencia real en Supabase/PostgreSQL, autorización verificada en servidor (RLS + RPC), identidad visual propia ([`DESIGN.md`](./DESIGN.md)), el **Tablero de Despacho Interactivo** con alternativa accesible por teclado, **actualización en tiempo real** (inicialmente marcada como deseable) y **40 pruebas automatizadas** entre Vitest y PostgreSQL.

## 2. Comparación `PROPOSAL.md` vs. Producto Final

| Área / Funcionalidad propuesta | Estado | Evidencia en el repositorio y observaciones |
| --- | :---: | --- |
| **Autenticación y RBAC real (3 roles + cuentas demo)** | Cumplido | [`src/views/Login/`](./src/views/Login/), [`src/api/auth.ts`](./src/api/auth.ts), [`src/data/demoAccounts.json`](./src/data/demoAccounts.json), [`scripts/seed-demo-users.mjs`](./scripts/seed-demo-users.mjs). |
| **Persistencia, RLS y reglas de negocio en servidor** | Cumplido | [`supabase/migrations/001_full_schema.sql`](./supabase/migrations/001_full_schema.sql) y [`002_auth_realtime.sql`](./supabase/migrations/002_auth_realtime.sql): bloqueo de DML directo sobre `therapies`/`therapy_events`/`attachments`; todas las mutaciones pasan por RPCs `SECURITY DEFINER`. |
| **No solapamiento concurrente de enfermero y máquina** | Cumplido | *Exclusion constraints* `btree_gist` sobre `tstzrange('[)')` + `pg_advisory_xact_lock` en `assign_therapy` + control optimista `version`. |
| **Portal del Médico (`MEDICO`)** | Cumplido | [`src/views/DoctorPortal/`](./src/views/DoctorPortal/): vista maestro-detalle, filtros por estado/prioridad, creación y edición en `SOLICITADA`, adjunto/descarga de exámenes (`PDF/PNG/JPG` ≤ 5 MB) en bucket privado `exams`, cancelación con motivo y confirmación de cierre en `FINALIZADA`. |
| **Tablero de Despacho Interactivo (`ADMIN_DAM`)** | Cumplido | [`src/views/InteractiveBoard/`](./src/views/InteractiveBoard/) + [`src/components/board/`](./src/components/board/): bandeja *sticky* `Por asignar`, timeline horario por enfermero, *drag & drop* con `@dnd-kit/core`, validación en vivo, actualización optimista con rollback y asignación 100% por teclado (`ContextAssignModal`). |
| **Panel de Enfermería en Terreno (`ENFERMERO`)** | Cumplido | [`src/views/NursePanel/`](./src/views/NursePanel/): diseño *mobile/tablet-first*, pestañas *Activas/Historial*, descarga de exámenes, botón principal de avance (`ASIGNADA → EN_CAMINO → EN_CURSO → FINALIZADA` con reporte obligatorio) y bitácora clínica (`add_therapy_comment`). |
| **Trazabilidad auditable de eventos** | Cumplido | Tabla `therapy_events` + componente [`TherapyTimeline`](./src/components/ui/TherapyTimeline/) integrado en Médico y Enfermero. |
| **Identidad visual propia y accesibilidad** | Cumplido | [`DESIGN.md`](./DESIGN.md), [`src/styles/`](./src/styles/) y componentes propios en [`src/components/ui/`](./src/components/ui/) (`<dialog>` nativo, contraste WCAG AA, `:focus-visible`, `aria-live`, `prefers-reduced-motion`). |
| **Actualización en tiempo real *(Deseable en 3.2)*** | Cumplido | [`src/hooks/useRealtimeRefresh.ts`](./src/hooks/useRealtimeRefresh.ts) + publicación `supabase_realtime` (`therapies`, `therapy_events`, `machines`) conectada a los 3 roles. |
| **Pruebas automatizadas críticas** | Cumplido | 26 tests en Vitest ([`src/**/*.test.ts`](./src/)) + 14 tests de concurrencia y RLS en PostgreSQL ([`poc/poc.test.mjs`](./poc/poc.test.mjs)). |
| **Gestión visual de catálogo de recursos (`ADMIN_DAM`)** | Parcial | Las pestañas `Recursos` y `Terapias` están montadas en `Navbar` como *placeholder* en [`src/App.tsx`](./src/App.tsx). Las máquinas y su estado `EN_MANTENCION` operan desde BD/SQL y se validan en el tablero y en `assign_therapy`, pero sin pantalla CRUD dedicada. |
| **Drawer de detalle, rechazo y cancelación desde `InteractiveBoard`** | Parcial | Las RPCs `reject_therapy` y `cancel_therapy` están implementadas y testeadas en SQL, [`src/api/therapies.ts`](./src/api/therapies.ts) y Vitest; en la UI de `ADMIN_DAM` se priorizó el flujo de asignación/reasignación en el tablero. |
| **Exportación a PDF y centro persistente de notificaciones *(Deseables)*** | No implementado | Priorizamos estabilidad del flujo core, Realtime y cobertura de pruebas; el feedback en vivo se entrega mediante `Toast` y refresco automático Realtime. |

*(Las exclusiones explícitas de `PROPOSAL.md §3.2` —facturación, EHR/HL7, GPS continuo, chat libre, inventario de insumos y app móvil nativa— se mantuvieron fuera de alcance tal como se acordó).*

## 3. Cómo se realizó y ajustes técnicos clave

1. **Backend SQL-first sobre Supabase (sin servidor intermedio):** Concentrar RLS, *exclusion constraints* `btree_gist` y máquina de estados en funciones PL/pgSQL (`001_full_schema.sql`) eliminó duplicación de backend y permitió comprobar en PostgreSQL que ningún cliente puede alterar estados por fuera de las RPCs.
2. **Mitigación real de *deadlocks* bajo concurrencia:** Durante la PoC se detectó que dos asignaciones simultáneas podían producir `deadlock detected` al actualizar ambos índices GiST. Se resolvió adquiriendo `pg_advisory_xact_lock` en orden canónico (`least/greatest` de `nurse` y `machine`) dentro de `assign_therapy`.
3. **Migración incremental `002_auth_realtime.sql`:** Al conectar Supabase Auth y Realtime se refinaron las políticas `SELECT` de `institutions` y `profiles` (para que enfermería vea la clínica asignada y todos los roles vean los nombres de actores en `therapy_events`), se habilitó la publicación `supabase_realtime` y se revocó `EXECUTE` de funciones públicas a `anon`/`public`.
4. **Modo dual (Supabase real vs. Demo local):** Cuando `.env` está configurado, [`src/App.tsx`](./src/App.tsx) monta `AuthGate` + `Login` contra Supabase. Si faltan credenciales en desarrollo local, activa automáticamente [`src/api/demoStore.ts`](./src/api/demoStore.ts) con las mismas reglas puras de [`src/domain/therapyRules.ts`](./src/domain/therapyRules.ts), permitiendo desarrollar y probar los 3 roles en paralelo sin bloqueos.
5. **Sistema visual propio y estándares web modernos:** Todos los estilos se escribieron con CSS Modules y tokens en `src/styles/tokens.css` (sin librerías UI externas), usando `<dialog>` nativo con `closedby="any"` (+ fallback para Safari) y validación accesible diferida tras interacción.

## 4. Verificación final

- **`npm test` (Vitest):** 4 suites, **26/26 tests aprobados** (máquina de estados, permisos/aislamiento por institución y enfermero, solapamientos, mapeo `DAM_*`, contratos RPC, limpieza en Storage y flujo E2E completo).
- **`poc/` (PostgreSQL 17 + Node):** **14/14 tests aprobados** (20 carreras concurrentes `Promise.all`, *advisory locks*, RLS y bloqueo de `INSERT`/`UPDATE` directo).
- **`npm run build` (`tsc -b && vite build`):** compilación limpia sin errores de tipado ni empaquetado.
