# Guía de Diseño y Sistema Visual — DAM (Diálisis Aguda Móvil)

Este documento define las reglas visuales, tokens de diseño, patrones de componentes, criterios de interacción, accesibilidad y utilidades CSS para toda la aplicación web **DAM**.

Fuente visual: [Moodboard y Mockups en Figma (Tarea 4 — Grupo 3)](https://www.figma.com/design/Aahsj9m3JFIawWhX6AHYY8/Tarea-4?node-id=0-1&t=5sUWiIB6akMGkSf7-1).

---

## 1. Dirección artística y principios

### Concepto: *Instrumentación Clínica y Sala de Despacho Operativo*
La interfaz se inspira en monitores clínicos multiparámetro y centros de despacho logístico de alta precisión, evitando tanto los *dashboards* SaaS genéricos como la estética hospitalaria corporativa tradicional.

### Referencias del moodboard y su traducción a UI
| Referencia | Qué rescatamos | Aplicación concreta en DAM |
| --- | --- | --- |
| **Nipro — Surdial™ X** | Sobriedad clínica sin ornamentos y paleta hospitalaria (blancos puros, grises técnicos y acentos en azul y carmesí arterial). | Superficies limpias de alto contraste, ausencia de decoración superflua y jerarquía estricta de datos clínicos. |
| **Gotas de Sangre** | Liquidez y naturalidad orgánica del flujo sanguíneo para equilibrar la frialdad clínica. | Micro-transiciones fluidas tipo gota en cambios de estado, enganche de tarjetas y acentos en rojo arterial (`#AF130F`). |
| **Pawel Ludwiczak — Dispatch Center** | Claridad de grilla horaria por recurso, línea de tiempo real, tarjetas con bordes definidos y alertas cromáticas puntuales. | Tablero de despacho del Administrador DAM con filas por enfermero, columnas horarias y validación visual sin solapamientos. |
| **Conflict \| Holiday Booster Shots** | Estética de packaging farmacéutico: base estéril con acentos cromáticos intensos y de alto contraste. | Diferenciación instantánea entre estados de terapia, prioridades y alertas operativas bajo presión. |

### Reglas fundamentales
1. **CSS propio, sin librerías de UI prediseñadas:** Toda la interfaz se construye con variables CSS (*design tokens*) y **CSS Modules**. No usar MUI, Bootstrap, Ant Design ni kits genéricos.
2. **Jerarquía por contraste y bordes, no por sombras:** Las capas visuales se separan mediante cambios de superficie (`#ADC2CB` fondo de app → `#FFFFFF` fondo principal de cada componente → `#DEDAD7` fondo de componentes internos dentro de `#FFFFFF`) y bordes livianos de `1px solid rgba(18, 19, 22, 0.12)`.
3. **Color estrictamente semántico:** Los acentos saturados (`#92C2AD`, `#6FB94D`, `#AF130F`) se reservan para acciones primarias, estados de terapia, confirmaciones y alertas.
4. **Legibilidad bajo urgencia:** Toda hora, código de máquina, duración y estado se muestra con tipografía monoespaciada y cifras tabulares (`tabular-nums`).

---

## 2. Sistema de colores

### Paleta base (oficial del moodboard)
| Token CSS | Hex | Rol en la interfaz |
| --- | --- | --- |
| `--color-bg-app` | `#ADC2CB` | Fondo principal de la aplicación (lienzo base) |
| `--color-bg-surface` | `#FFFFFF` | Fondo principal de cada componente de primer nivel (navbar, paneles, contenedores de vista, modales, fichas) |
| `--color-bg-panel` | `#DEDAD7` | Fondo de componentes internos anidados dentro de superficies blanco puro (`#FFFFFF`) |
| `--color-ink` | `#121316` | Tipografía principal, iconografía y bordes técnicos de `1px` |
| `--color-primary` | `#92C2AD` | Color primario, acciones principales y tarjetas en estado `ASIGNADA` |
| `--color-success` | `#6FB94D` | Confirmaciones, terapias `FINALIZADA`/`CONFIRMADA`, máquina `DISPONIBLE` y zonas de *drop* válidas |
| `--color-danger` | `#AF130F` | Alertas, errores de solapamiento, prioridad `URGENTE`, estado `CANCELADA`/`RECHAZADA` y acentos de transición |

### Derivados funcionales y superficies
| Token CSS | Valor | Uso |
| --- | --- | --- |
| `--color-ink-muted` | `#4A4E57` | Texto secundario, subtítulos, metadatos de apoyo y placeholders |
| `--color-border-strong` | `rgba(18, 19, 22, 0.12)` | Bordes estructurales livianos (12% opacidad) de paneles, tarjetas, botones e inputs |
| `--color-border-subtle` | `rgba(18, 19, 22, 0.08)` | Líneas internas de la grilla horaria y divisores secundarios |
| `--color-primary-hover` | `#7DB39B` | Hover de botones y elementos primarios |
| `--color-success-hover` | `#5DA53D` | Hover de acciones de confirmación |
| `--color-danger-hover` | `#8F0F0C` | Hover de acciones destructivas (cancelar/rechazar) |
| `--color-warning` | `#D97706` | Prioridad `ALTA` y avisos preventivos no bloqueantes |
| `--color-surface-disabled` | `#CFCBC7` | Controles deshabilitados, máquinas `EN_MANTENCION` y franjas bloqueadas |
| `--color-primary-tint` | `rgba(146, 194, 173, 0.28)` | Resaltado de ventana médica `[window_start, window_end]` en el timeline |
| `--color-success-tint` | `rgba(111, 185, 77, 0.22)` | Previsualización de encaje válido (*drop preview*) |
| `--color-danger-tint` | `rgba(175, 19, 15, 0.14)` | Fondo de alerta de conflicto o zona de *drop* bloqueada |

### Reglas de contraste (WCAG AA/AAA)
- Sobre `#ADC2CB`, `#DEDAD7`, `#FFFFFF`, `#92C2AD` y `#6FB94D`: usar **siempre texto `#121316`**.
- Sobre `#AF130F` y `#121316`: usar **siempre texto `#FFFFFF`**.
- Nunca usar texto blanco sobre `#92C2AD` ni sobre `#6FB94D` (no cumplen contraste AA en tamaños pequeños).

### Codificación cromática de estados y prioridades

#### Estados de `Terapia`
| Estado | Fondo de badge / tarjeta | Texto | Borde / detalle |
| --- | --- | --- | --- |
| `SOLICITADA` | `#FFFFFF` | `#121316` | `1px solid #121316` + franja lateral según prioridad |
| `ASIGNADA` | `#92C2AD` | `#121316` | `1px solid #121316` |
| `EN_CAMINO` | `#ADC2CB` | `#121316` | `1px solid #121316` + indicador pulsante discreto |
| `EN_CURSO` | `#6FB94D` | `#121316` | `2px solid #121316` + punto activo |
| `FINALIZADA` | `#FFFFFF` | `#121316` | `1px solid #6FB94D` + badge verde (pendiente de confirmación médica) |
| `CONFIRMADA` | `#6FB94D` | `#121316` | `1px solid #121316` (estado cerrado inmutable) |
| `RECHAZADA` | `#DEDAD7` | `#AF130F` | `1px solid #AF130F` |
| `CANCELADA` | `#AF130F` | `#FFFFFF` | `1px solid #121316` |

#### Prioridades
- `URGENTE`: franja lateral de `4px` en `#AF130F`, badge `#AF130F` con texto `#FFFFFF`.
- `ALTA`: franja lateral de `4px` en `#D97706`, badge `#FEF3C7` con texto `#121316` y borde `#D97706`.
- `NORMAL`: franja lateral de `4px` en `#ADC2CB`, badge `#DEDAD7` con texto `#121316`.

#### Máquinas
- `DISPONIBLE`: indicador `#6FB94D` (`DISPONIBLE`).
- `EN_MANTENCION`: fondo `#CFCBC7` con **trama diagonal** (`.dam-hatch-blocked`), texto `#121316`, no seleccionable para despacho.

---

## 3. Tipografía

Se utilizan exactamente dos familias de **Google Fonts**: `IBM Plex Sans` e `IBM Plex Mono`.

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link
  href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap"
  rel="stylesheet"
/>
```

### Regla de asignación de familias
- **`IBM Plex Sans` (`--font-sans`):** Encabezados de página y paneles, nombres de clínicas, enfermeros y pacientes, formularios de órdenes médicas, notas clínicas y reportes de enfermería.
- **`IBM Plex Mono` (`--font-mono`):** Eje horario del tablero (`7:00 am`), bloques y duraciones (`11:00–1:00 pm · 2 h`), códigos de máquinas (`M-01`), badges de estado y prioridad, etiquetas técnicas de campo (`Ubicación`, `Tiempo`, `Máquina`), timestamps y códigos de auditoría. Siempre con `font-variant-numeric: tabular-nums`.

### Escala tipográfica (basada en `Desktop - 1`)
| Nivel / Uso | Familia | Tamaño | Peso | Line-height | Tracking |
| --- | --- | --- | --- | --- | --- |
| Título de vista (`Despacho`, `Mis Solicitudes`) | `IBM Plex Sans` | `20px` (`1.25rem`) | `700` | `1.25` | `-0.01em` |
| Encabezado de panel (`Por asignar`, modales) | `IBM Plex Sans` | `18px–20px` | `600` | `1.3` | `0` |
| Marca / navegación superior (`DAM`) | `IBM Plex Sans` | `20px` (`1.25rem`) | `400` / `600` | `1.2` | `0.04em` |
| Nombre de recurso / fila (`Ana López`) | `IBM Plex Sans` | `16px` (`1rem`) | `600` | `1.3` | `0` |
| Cuerpo clínico / notas / inputs | `IBM Plex Sans` | `14px–15px` | `400` / `500` | `1.45` | `0` |
| Eje horario del tablero (`7:00 am`) | `IBM Plex Mono` | `16px–20px` | `600` | `1.2` | `-0.01em` |
| Estado en tarjeta (`Asignada`, `Completado`) | `IBM Plex Mono` | `14px–15px` | `700` | `1.2` | `0.01em` |
| Valor técnico (`La Florida`, `M-01`) | `IBM Plex Mono` | `13px` (`0.8125rem`) | `600` | `1.3` | `0` |
| Rango horario / duración (`11:00–1:00 pm · 2 h`) | `IBM Plex Mono` | `12px` (`0.75rem`) | `600` | `1.3` | `0` |
| Etiqueta técnica de campo (`UBICACIÓN`, `MÁQUINA`) | `IBM Plex Mono` | `11px` (`0.6875rem`) | `600` | `1.2` | `0.06em` (`uppercase`) |

---

## 4. Espaciado, geometría y elevación

- **Escala de espaciado (múltiplos de 4px):**
  - `--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-5: 20px`, `--space-6: 24px`, `--space-8: 32px`, `--space-12: 48px`.
- **Radios de borde:**
  - `--radius-lg: 10px` — Contenedores principales, barra superior, paneles y tarjetas de terapia (fiel al mockup `Desktop - 1`).
  - `--radius-md: 6px` — Botones, inputs, selects y filas interactivas.
  - `--radius-sm: 4px` — Badges técnicos de estado, prioridad y códigos de máquina.
- **Bordes y sombras:**
  - Borde estándar: `1px solid var(--color-border-strong)`.
  - Sin sombras en reposo.
  - Sombra rígida técnica únicamente para elementos flotantes:
    - Tarjeta en arrastre (*drag overlay*): `0 8px 20px rgba(18, 19, 22, 0.22)` + `2px solid #121316`.
    - Modales y menús contextuales: `0 12px 28px rgba(18, 19, 22, 0.24)`.

---

## 5. Layout y arquitectura de vistas por rol

### Estructura global (App Shell)
- **Fondo general:** `--color-bg-app` (`#ADC2CB`) con padding exterior de `16px` en escritorio (`12px` en móvil).
- **Barra superior (`Topbar`):** altura `56px`, fondo `--color-bg-surface` (`#FFFFFF`), borde `1px solid var(--color-border-strong)`, radio `10px`. Contiene:
  1. Identificador `DAM` + nombre de la vista actual.
  2. Navegación contextual del rol (ej. en `ADMIN_DAM`: *Despacho* / *Recursos*).
  3. Indicador de usuario autenticado (nombre, badge de rol e institución si es `MEDICO`) + botón de cierre de sesión.

### Vista 1 — Tablero de Despacho (`ADMIN_DAM`)
Basado directamente en `Desktop - 1` (`1440×1024`):
1. **Panel izquierdo — *Por asignar* (`260px` fijo en desktop):**
   - Fondo `#FFFFFF` (`--color-bg-surface`), borde `1px solid var(--color-border-strong)`, radio `10px`; tarjetas o bloques internos sobre `#DEDAD7` (`--color-bg-panel`) cuando correspondan a contenedores anidados.
   - Lista vertical de tarjetas `SOLICITADA` ordenadas por prioridad (`URGENTE` → `ALTA` → `NORMAL`) y ventana horaria.
   - Cada tarjeta es arrastrable (`@dnd-kit/core`) y operable con teclado (`Tab` / flechas + `Enter`).
2. **Lienzo central — Grilla horaria por recurso (`flex: 1`, scroll horizontal si excede viewport):**
   - Eje horizontal de horas (ej. bloques de 1 hora, `~152px` por hora en desktop) con línea vertical indicadora de la hora actual en `#AF130F`.
   - Columna fija izquierda con nombres de enfermeros activos (`IBM Plex Sans 16px SemiBold`).
   - Filas con carriles de tiempo donde se posicionan las terapias proporcionalmente a `tstzrange(scheduled_start, scheduled_end)`.
   - Selector superior de fecha, filtro por clínica/estado y panel de disponibilidad de máquinas (`M-01`, `M-02`, ...).
3. **Drawer / Panel de detalle clínico (al hacer clic en una terapia):**
   - Muestra datos de la orden, notas clínicas, descarga/vista de exámenes adjuntos (`exams`), botones de acción permitidos (`Reasignar`, `Rechazar`, `Cancelar`) y línea de tiempo auditable (`therapy_events`).

### Vista 2 — Portal del Médico (`MEDICO`)
- **Layout maestro-detalle** (lista de solicitudes de su propia institución a la izquierda + detalle y trazabilidad a la derecha).
- **Acción primaria:** botón `+ Nueva Solicitud` que abre un formulario estructurado (referencia de paciente, modalidad, prioridad, ventana horaria `window_start`–`window_end`, notas clínicas y zona de carga de exámenes `PDF/PNG/JPG` con validación visible de tipo y tamaño).
- **Cierre de terapia:** las terapias en estado `FINALIZADA` destacan un llamado de acción en verde (`#6FB94D`) para revisar el reporte del enfermero y confirmar con comentario obligatorio (`Confirmar terapia`).

### Vista 3 — Panel de Enfermería en Terreno (`ENFERMERO`)
- **Diseño mobile/tablet-first** (tarjetas de ancho completo apiladas verticalmente en `< 768px`, 2 columnas en tablet/desktop).
- Muestra solo las terapias asignadas al enfermero autenticado, ordenadas cronológicamente.
- Cada tarjeta expone de inmediato: clínica/ubicación, bloque horario, código de máquina asignada, acceso rápido a exámenes adjuntos y un **único botón de avance secuencial** de gran tamaño (`min-height: 44px`):
  - `ASIGNADA` → **Iniciar traslado (`En camino`)**
  - `EN_CAMINO` → **Iniciar diálisis (`En curso`)**
  - `EN_CURSO` → **Finalizar terapia** (abre campo obligatorio de reporte clínico de cierre)
- Bitácora integrada para agregar comentarios clínicos/operativos durante el procedimiento.

### Breakpoints responsivos
- **Desktop (`>= 1200px`):** Tablero completo con sidebar *Por asignar* + timeline + drawer lateral.
- **Tablet (`768px – 1199px`):** Sidebar colapsable o superior en el tablero; vistas de Médico y Enfermero en 1–2 columnas.
- **Móvil (`< 768px`):** Flujo vertical de 1 columna, controles táctiles `>= 44×44px`, navegación compacta en topbar.

---

## 6. Componentes propios

Todos los componentes viven en `src/components/ui/` con su correspondiente `*.module.css`.

### `TherapyCard` (Tarjeta de terapia en tablero y bandeja)
Estructura fiel al mockup `Desktop - 1`:
- **Cabecera:** nombre de paciente/folio (`IBM Plex Sans 15px SemiBold`) + badge de prioridad (si es `SOLICITADA`) o badge de estado (`IBM Plex Mono 14px–15px Bold`).
- **Grilla de metadatos (3 pares etiqueta/valor en `IBM Plex Mono`):**
  - `UBICACIÓN` → nombre de clínica/comuna (`13px SemiBold`).
  - `TIEMPO` → rango horario y duración (`12px SemiBold`, ej. `11:00–1:00 pm · 2 h`).
  - `MÁQUINA` → código o nombre de equipo (`13px SemiBold`, ej. `M-01`).
- **Estados visuales:** fondo según estado (`#FFFFFF`, `#92C2AD`, `#6FB94D`, `#AF130F`), borde `1px solid #121316`, radio `10px`.

### `Button`
- Variantes: `primary` (`#92C2AD` / `#121316`), `confirm` (`#6FB94D` / `#121316`), `danger` (`#AF130F` / `#FFFFFF`), `secondary` (`#FFFFFF` / `#121316`), `ghost` (transparente con borde al hover).
- Todos los botones llevan borde `1px solid #121316`, radio `6px`, peso `600`, altura mínima `38px` (`44px` en móvil) y estado `:disabled` con opacidad `0.55` y cursor `not-allowed`.

### `Badge`
- Monoespaciado (`IBM Plex Mono 12px Bold`), borde `1px solid #121316`, radio `4px`, padding `2px 8px`, texto sin saltos de línea (`white-space: nowrap`).

### `Input`, `Select`, `Textarea`
- Fondo `#FFFFFF`, texto `#121316`, borde `1px solid #121316`, radio `6px`, padding `8px 12px`.
- Etiqueta siempre visible arriba en `IBM Plex Mono 11px SemiBold uppercase`.
- Estado de error: borde `2px solid #AF130F` + mensaje descriptivo debajo en `#AF130F`.

### `Modal` y `ContextAssignMenu`
- Fondo `#FFFFFF`, borde `1px solid #121316`, radio `10px`, backdrop `rgba(18, 19, 22, 0.45)`.
- Trampa de foco (*focus trap*), cierre con `Escape` y retorno de foco al elemento disparador.

### `Toast` y mapeo de errores `DAM_*`
Los errores devueltos por PostgreSQL RPC se traducen siempre a mensajes accionables en español:
- `DAM_OVERLAP_NURSE` → *"Conflicto de horario: el enfermero seleccionado ya tiene una terapia activa en ese bloque."*
- `DAM_OVERLAP_MACHINE` → *"Conflicto de recurso: la máquina seleccionada ya está asignada en ese bloque."*
- `DAM_MACHINE_UNAVAILABLE` → *"La máquina está en mantención y no puede ser asignada."*
- `DAM_STALE_VERSION` → *"Esta terapia fue modificada por otro usuario. Se actualizó el tablero; intenta nuevamente."*
- `DAM_INVALID_TRANSITION` → *"No es posible realizar esta acción en el estado actual de la terapia."*
- `DAM_FORBIDDEN` → *"No tienes permisos para ejecutar esta acción."*
- `DAM_REASON_REQUIRED` / `DAM_COMMENT_REQUIRED` → *"Debes ingresar un motivo o comentario clínico antes de continuar."*

### Estados de interfaz obligatorios
Cada vista debe implementar explícitamente:
- **Carga (`Loading`):** esqueletos geométricos con pulso sutil sobre `#DEDAD7` (sin spinners genéricos descontextualizados).
- **Vacío (`Empty`):** contenedor con borde discontinuo `1px dashed #121316` indicando por qué no hay elementos y la acción siguiente.
- **Error (`Error`):** alerta con borde izquierdo `4px solid #AF130F`, mensaje claro y botón *Reintentar*.
- **Éxito (`Success`):** confirmación breve en toast verde (`#6FB94D`) anunciada por `aria-live="polite"`.

---

## 7. Interacción principal (Drag & Drop) y movimiento

### Flujo de interacción del Tablero de Despacho (`@dnd-kit/core`)
1. **Arrastre (*pickup*):** Al levantar una tarjeta de *Por asignar* (o reprogramar una `ASIGNADA`), aparece un *drag overlay* elevado y la tarjeta origen queda atenuada (`opacity: 0.4`).
2. **Validación visual en vivo:**
   - El eje temporal resalta con `--color-primary-tint` la ventana solicitada por el médico (`window_start`–`window_end`).
   - Los bloques ocupados del enfermero/máquina y las máquinas `EN_MANTENCION` se muestran bloqueados con trama diagonal (`.dam-hatch-blocked`).
   - Al pasar sobre un bloque libre compatible, la celda destino muestra un contorno de encaje válido (`2px dashed #6FB94D` + `--color-success-tint`).
   - Al pasar sobre un bloque con conflicto, el contorno cambia a `2px solid #AF130F` + `--color-danger-tint` con tooltip explicativo.
3. **Confirmación y actualización optimista:**
   - Al soltar en un bloque válido, se confirma la dupla `(enfermero, máquina)` (en el selector rápido si falta máquina) y la tarjeta se ancla inmediatamente con estado optimista.
   - Si `assign_therapy` falla por concurrencia (`DAM_OVERLAP_*` o `DAM_STALE_VERSION`), la tarjeta revierte suavemente a su posición original, se refresca el tablero y se destaca el recurso en conflicto.

### Reglas de animación y movimiento
- **Inspiración orgánica controlada ("Gotas de Sangre"):** transiciones breves y fluidas usando `--ease-fluid: cubic-bezier(0.22, 1, 0.36, 1)` y duraciones estrictamente menores a `200ms` (`--duration-fast: 120ms`, `--duration-base: 180ms`).
- **Feedback de conflicto:** vibración horizontal breve (`160ms`, `±4px`) únicamente cuando una asignación es rechazada.
- **Reducción de movimiento:** obligatorio desactivar animaciones y transiciones no esenciales bajo `@media (prefers-reduced-motion: reduce)`.

---

## 8. Accesibilidad (a11y)

1. **Alternativa 100% por teclado para el Tablero de Despacho:**
   - Navegar con `Tab` y teclas de flecha entre tarjetas de *Por asignar* y bloques del tablero.
   - Al presionar `Enter` o `Espacio` sobre una solicitud `SOLICITADA`, abrir el **menú contextual de asignación** donde se selecciona enfermero/a, máquina disponible (las `EN_MANTENCION` aparecen deshabilitadas con etiqueta explícita) y bloque horario, confirmando con `Enter` o cancelando con `Escape`.
2. **Foco visible siempre:** Nunca usar `outline: none` sin reemplazo. Todo elemento interactivo aplica `:focus-visible` con `outline: 3px solid #121316; outline-offset: 2px;` (o `#FFFFFF` sobre fondos oscuros/rojos).
3. **Regiones `aria-live`:**
   - `aria-live="polite"` para confirmaciones de asignación, cambios de estado y actualizaciones Realtime.
   - `aria-live="assertive"` para errores de solapamiento (`DAM_OVERLAP_*`) y validaciones fallidas.
4. **Semántica y táctil:** encabezados jerárquicos (`h1` → `h2` → `h3`), `<label htmlFor>` en cada control de formulario, `role="dialog" aria-modal="true"` en modales y áreas tocables mínimas de `44×44px` en vistas móviles.

---

## 9. Utilidades CSS y Tokens base (`tokens.css` y `utilities.css`)

Este bloque define la base lista para importar en `src/styles/tokens.css` y `src/styles/utilities.css` al inicializar el frontend.

### `src/styles/tokens.css`
```css
:root {
  /* Paleta oficial DAM (Figma Moodboard) */
  --color-bg-app: #adc2cb;
  --color-bg-panel: #dedad7;
  --color-bg-surface: #ffffff;
  --color-ink: #121316;
  --color-ink-muted: #4a4e57;
  --color-primary: #92c2ad;
  --color-primary-hover: #7db39b;
  --color-success: #6fb94d;
  --color-success-hover: #5da53d;
  --color-danger: #af130f;
  --color-danger-hover: #8f0f0c;
  --color-warning: #d97706;
  --color-surface-disabled: #cfcbc7;

  /* Tintes semánticos para grilla y feedback */
  --color-primary-tint: rgba(146, 194, 173, 0.28);
  --color-success-tint: rgba(111, 185, 77, 0.22);
  --color-danger-tint: rgba(175, 19, 15, 0.14);

  /* Bordes */
  --color-border-strong: rgba(18, 19, 22, 0.12);
  --color-border-subtle: rgba(18, 19, 22, 0.08);
  --border-thin: 1px solid var(--color-border-strong);
  --border-grid: 1px solid var(--color-border-subtle);

  /* Tipografía */
  --font-sans: 'IBM Plex Sans', system-ui, -apple-system, sans-serif;
  --font-mono: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;

  --text-xs: 0.6875rem;   /* 11px — etiquetas técnicas */
  --text-sm: 0.75rem;     /* 12px — bloques horarios */
  --text-meta: 0.8125rem; /* 13px — valores técnicos */
  --text-base: 0.9375rem; /* 15px — texto clínico y estados */
  --text-md: 1rem;        /* 16px — nombres de enfermeros */
  --text-lg: 1.25rem;     /* 20px — títulos y eje horario */

  /* Espaciado */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-8: 32px;
  --space-12: 48px;

  /* Geometría */
  --radius-sm: 4px;
  --radius-md: 6px;
  --radius-lg: 10px;

  /* Elevación (solo overlays/drag) */
  --shadow-drag: 0 8px 20px rgba(18, 19, 22, 0.22);
  --shadow-modal: 0 12px 28px rgba(18, 19, 22, 0.24);

  /* Movimiento */
  --ease-fluid: cubic-bezier(0.22, 1, 0.36, 1);
  --duration-fast: 120ms;
  --duration-base: 180ms;

  /* Dimensiones de layout */
  --topbar-height: 56px;
  --sidebar-width: 260px;
  --hour-col-width: 152px;
}
```

### `src/styles/utilities.css`
```css
/* Tipografía tabular y técnica */
.dam-mono {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

.dam-field-label {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--color-ink-muted);
}

/* Superficies y contenedores
 * - .dam-surface / .dam-panel: fondo principal de cada componente (#FFFFFF)
 * - .dam-inner: fondo de componentes internos dentro de un contenedor #FFFFFF (#DEDAD7)
 */
.dam-panel,
.dam-surface {
  background: var(--color-bg-surface);
  border: var(--border-thin);
  border-radius: var(--radius-lg);
}

.dam-inner {
  background: var(--color-bg-panel);
  border: var(--border-thin);
  border-radius: var(--radius-lg);
}

/* Trama diagonal para máquinas EN_MANTENCION y tramos ocupados */
.dam-hatch-blocked {
  background-color: var(--color-surface-disabled);
  background-image: repeating-linear-gradient(
    -45deg,
    transparent,
    transparent 6px,
    rgba(18, 19, 22, 0.14) 6px,
    rgba(18, 19, 22, 0.14) 10px
  );
}

/* Estados de drop en el tablero */
.dam-drop-valid {
  background: var(--color-success-tint);
  outline: 2px dashed var(--color-success);
  outline-offset: -2px;
}

.dam-drop-conflict {
  background: var(--color-danger-tint);
  outline: 2px solid var(--color-danger);
  outline-offset: -2px;
}

/* Foco accesible global */
:where(button, a, input, select, textarea, [tabindex]):focus-visible {
  outline: 3px solid var(--color-ink);
  outline-offset: 2px;
}

/* Solo lectores de pantalla */
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* Respeto estricto a preferencia de movimiento reducido */
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```
