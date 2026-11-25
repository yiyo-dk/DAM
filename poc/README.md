# PoC — Asignación sin solapamiento y aislamiento por RLS

Prueba de concepto de la sección 3.7 de [`PROPOSAL.md`](../PROPOSAL.md).

**Hipótesis:** con PostgreSQL (la base de Supabase) podemos garantizar, incluso con asignaciones concurrentes, que un enfermero o una máquina nunca queden en dos terapias con bloques superpuestos, y aislar los datos por rol e institución con RLS, sin servidor propio.

## Qué hay aquí

| Archivo | Contenido |
| --- | --- |
| `schema.sql` | Tablas mínimas, *exclusion constraints*, políticas RLS y las funciones RPC (`create_therapy`, `assign_therapy`, `cancel_therapy`, `advance_therapy`, `confirm_therapy`). |
| `poc.test.mjs` | Tests que ejecutan cada caso como un usuario distinto (rol `authenticated` + `request.jwt.claim.sub`, igual que hace Supabase). |

## Cómo correrla

Requisitos: Node 20+ y un PostgreSQL 13+ (se usó 17) donde puedas crear una base y la extensión `btree_gist`.

```bash
cd poc
npm install
createdb dam_poc
DATABASE_URL=postgresql:///dam_poc npm test
```

- `DATABASE_URL` es opcional (por defecto `postgresql:///dam_poc`). Si te pide contraseña, usa el socket con `PGHOST=/var/run/postgresql npm test`, o `postgresql://usuario:clave@localhost/dam_poc`.
- Cada ejecución **borra y recrea** las tablas de esa base (`schema.sql` es re-ejecutable). Usa una base exclusiva para la PoC.
- `schema.sql` crea el rol `authenticated` si no existe (los roles son del clúster completo, no solo de la base).

## Casos cubiertos (numeración de la tabla de 3.7)

| # | Caso | Test |
| --- | --- | --- |
| 1 | Mismo enfermero, bloques superpuestos → `DAM_OVERLAP_NURSE` | `1.` |
| 2 | Misma máquina, bloques superpuestos → `DAM_OVERLAP_MACHINE` | `2.` |
| 3 | Dos asignaciones simultáneas: exactamente una gana | `3a.` (determinista: la 2ª queda bloqueada hasta el commit de la 1ª) y `3b.` (20 carreras con `Promise.all`) |
| 4 | Bloques contiguos `[10,12)` y `[12,14)` son válidos | `4.` |
| 5 | Cancelar una terapia asignada libera el recurso al instante | `5.` |
| 6 | Versión desactualizada → `DAM_STALE_VERSION` | `6.` |
| 7 | Transiciones inválidas y roles no autorizados rechazados (más flujo completo hasta `Confirmada` y máquina en mantención) | `7.` |
| 8 | RLS: un médico no ve terapias ni eventos de otra institución; el enfermero solo las asignadas a él | `8.` |
| 9 | `UPDATE`/`INSERT` directo a `therapies` desde el cliente es rechazado | `9.` |

Resultado de la última ejecución: **14 tests, 14 pasan** (PostgreSQL 17, Node 24).

Hallazgo: con solo las *exclusion constraints*, dos asignaciones simultáneas a veces fallaban con `deadlock detected` en vez de `DAM_OVERLAP_NURSE`. `assign_therapy` ahora toma *advisory locks* (enfermero y máquina, en orden fijo) y el caso 3b pasa de forma estable.

Como verificación de que los tests detectan el problema, al quitar las dos *exclusion constraints* de `schema.sql` fallan los casos 1, 2, 3a, 3b y 5 (los demás no dependen de ellas).

## Limitaciones (qué NO valida esta PoC)

- **Corre sobre PostgreSQL, no sobre Supabase.** La identidad se simula con `auth.uid()` leyendo `request.jwt.claim.sub`. El esquema y las políticas son SQL estándar, pero la integración real con Supabase Auth (JWT, PostgREST, `supabase.rpc`) queda para la entrega final. Al llevar `schema.sql` a Supabase hay que borrar el bloque "Simulación mínima de Supabase Auth".
- **Supabase Storage no está cubierto.** Las políticas del bucket `exams` (descarga de adjuntos por institución) y la validación de MIME/tamaño no se prueban aquí; el caso 8 cubre solo las tablas.
- **Realtime y la interfaz del tablero** (drag & drop, actualización optimista) no forman parte de la PoC.
- Es un modelo reducido: faltan `attachments`, rechazo de solicitudes, edición de la orden, triggers de inmutabilidad de estados terminales y el resto de la matriz de permisos.
