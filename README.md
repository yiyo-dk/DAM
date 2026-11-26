# DAM — Diálisis Aguda Móvil (Tarea 4 — IIC3585)

> Plataforma web full-stack de coordinación clínica y despacho interactivo en tiempo real para servicios de **Diálisis Aguda Móvil (DAM)** a pedido en clínicas y hospitales, conectando médicos solicitantes, coordinadores de despacho y enfermeros en terreno bajo reglas estrictas de disponibilidad, trazabilidad y aislamiento por institución.

## Integrantes (Grupo 3)

- **Sebastián San Martín** — GitHub: [`@Sasanmartin`](https://github.com/Sasanmartin)
- **Rodrigo Gajardo** — GitHub: [`@yiyo-dk`](https://github.com/yiyo-dk)
- **Manuel Delpiano** — GitHub: [`@ManuelDelpiano`](https://github.com/ManuelDelpiano)

## Enlaces y Entregables

- **Propuesta de diseño y planificación (Entrega Parcial):** [`PROPOSAL.md`](./PROPOSAL.md)
- **Moodboard, vistas preliminares y wireflow interactivo (Figma):** [Abrir archivo en Figma](https://www.figma.com/design/Aahsj9m3JFIawWhX6AHYY8/Tarea-4?node-id=0-1&t=5sUWiIB6akMGkSf7-1)
- **Prueba de Concepto técnica (Concurrencia sin solapamiento + RLS):** [`./poc/`](./poc/) — ver guía en [`poc/README.md`](./poc/README.md)
- **Aplicación desplegada:** *Por publicar en la Entrega Final (jueves 3 de diciembre)*

## Tecnologías

- **Frontend:** React 19 + TypeScript + Vite
- **Estilos e identidad visual:** CSS propio mediante variables CSS (*design tokens*) y CSS Modules (dirección artística de instrumentación clínica y sala de despacho, sin kits visuales prediseñados)
- **Backend, persistencia y seguridad:** Supabase — PostgreSQL 17 (`btree_gist` *exclusion constraints* + *advisory locks* + *Row Level Security* + funciones transaccionales PL/pgSQL vía RPC), Supabase Auth, Supabase Storage (bucket privado `exams`) y Supabase Realtime
- **Interacción distintiva y librerías:** `@supabase/supabase-js`, `@dnd-kit/core` (tablero de despacho interactivo con soporte de puntero, táctil y navegación accesible por teclado)
- **Pruebas y despliegue:** Node.js Test Runner (`node:test`) / Vitest + Vercel

## Ejecutar la Prueba de Concepto (Entrega Parcial)

La PoC valida en PostgreSQL las restricciones de no solapamiento bajo asignaciones concurrentes, la máquina de estados por rol y el aislamiento multi-institución mediante RLS (14 tests automatizados).

Requisitos: **Node.js 20+** y **PostgreSQL 13+** con permisos para crear la extensión `btree_gist`.

```bash
cd poc
npm install
createdb dam_poc
DATABASE_URL=postgresql:///dam_poc npm test
```

*(Más detalles, opciones de conexión y casos cubiertos en [`poc/README.md`](./poc/README.md)).*

## Ejecutar aplicación web localmente *(Entrega Final)*

```bash
npm install
cp .env.example .env   # Configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
npm run dev
```

## Scripts previstos del proyecto

```bash
npm run dev       # Servidor de desarrollo local
npm run build     # Compilación de producción
npm run preview   # Vista previa del build de producción
npm test          # Ejecución de pruebas automatizadas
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
