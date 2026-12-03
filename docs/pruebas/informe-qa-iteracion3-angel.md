# Informe de QA e Independencia — Iteración 3 (HU-E)

**NexoVolt · CENS TransUnion · Responsable de ejecución: Angel Jhoan Díaz Vanegas (en conjunto con Santiago Danilo Cepeda Galeano, Líder de QA) · Versión 1.0 (02/12/2026)**
**Referencias:** `docs/pruebas/plan-pruebas-iteracion3.md` (backend), `docs/contrato/openapi.yaml` (contrato 0.11), `docs/PENDIENTES_BACKEND.md` (§6).

---

## 1. Resumen Ejecutivo

Se ejecutó la verificación independiente de las pantallas de la **Iteración 3 (HU-E)** sobre el ambiente con datos simulados (MSW) en la rama `dev` del frontend, cubriendo los requerimientos **RF32 a RF34, RF36 a RF42 y RF56** (casos **CP-E-01 a CP-E-57**).

| Indicador | Resultado observado |
|---|---|
| Suites ejecutadas (`npm test`) | **53 archivos**: **51 en verde**, 2 con fallo preexistente de Iteración 2 (`contrato.test.js`, `reportePage.test.jsx`) |
| Casos totales (`vitest run`) | **893 aprobados**, 7 fallidos (todos por el mock multipart de RF54 en JSDOM, reportado como `DF-01` en Iteración 2) |
| Suites específicas de HU-E | **5 / 5 en verde** (**48 / 48 pruebas aprobadas** en `dashboard`, `respaldos`, `avisoJuridica`, `consultaReportes`, `score`) |
| Control de textos internos (`sinCodigosInternos.test.jsx`) | **89 / 89 aprobadas** (sin códigos RF ni etiquetas «por confirmar» visibles en pantalla) |
| Contraste WCAG AA (`contraste.test.js`) | **28 / 28 aprobadas** |

---

## 2. Ajustes necesarios al Plan de Pruebas (`plan-pruebas-iteracion3.md`)

Al contrastar los casos **CP-E-01 a CP-E-57** (redactados originalmente con el documento de reparto) frente a los mockups aprobados, el FP-15 y el **contrato OpenAPI 0.11**, se identifican **4 diferencias de diseño** que requieren actualizar el plan maestro de pruebas:

| Ajuste | Qué decía `plan-pruebas-iteracion3.md` | Qué implementan los mockups, FP-15 y contrato 0.11 | Casos impactados |
|---|---|---|---|
| **1. Score por deudor (4 variables)** | Score por obligación con 3 variables (40/30/30) y fronteras fijas 33 / 66 | **Score por deudor** con 4 variables (`veces_en_mora` 35 %, `monto_promedio` 25 %, `tendencia` 25 %, `pagos_parciales` 15 %), umbral configurable (60) y niveles `ALTO`, `MEDIO`, `BAJO` | CP-E-07, CP-E-41 a CP-E-57 |
| **2. Plazo en días calendario** | Plazo de aviso previo en **20 días hábiles** descontando festivos de Colombia (`DIAS_PREAVISO`) | Plazo de **20 días calendario** (`PLAZO_AVISO_PREVIO` en `NV_PARAMETRO`, guía C-39) | CP-E-20, CP-E-21, CP-E-25 |
| **3. Retención en vez de bloqueo** | Obligación sin aviso previo a tiempo **bloquea** la validación del corte como error correctivo | Las obligaciones sin aviso válido (`AVISO_PREVIO`) o con alerta jurídica sin concepto autorizante (`REVISION_JURIDICA`) se **retienen** del archivo plano sin bloquear el resto del corte | CP-E-20, CP-E-28 |
| **4. Formatos de exportación** | Exportación en `.xlsx` y `.csv`; `?formato=pdf` debía responder 400 | Exportación en **`.xlsx` y `.pdf`** (`FormatoReporte: [XLSX, PDF]`) para 7 tipos de reportes complementarios | CP-E-09, CP-E-13 |

---

## 3. Resultados de Pruebas por Módulo y Pantalla (Mockups 16 a 23)

| Suite | Pantalla / Módulo | RF cubiertos | Casos del plan | Resultado | Observaciones |
|---|---|---|---|---|---|
| `consultaReportes.test.jsx` | **Pantalla 16** · Consulta de Obligación<br>**Pantalla 17** · Reportes Complementarios | RF32, RF33 | CP-E-01 a CP-E-13 | **12 / 12 passed** | Búsqueda por últimos dígitos enmascarada (`******0001`), filtros combinados, historial de reportes y descarga en `XLSX` y `PDF`. |
| `respaldos.test.jsx` | **Pantalla 18** · Respaldos de Reportes | RF34 | CP-E-14 a CP-E-17 | **9 / 9 passed** | Copia byte a byte en Windows-1252, huella SHA-256 de 64 hex, verificación de integridad y bloqueo de envío sin respaldo (`409`). |
| `avisoJuridica.test.jsx` | **Pantalla 19** · Aviso Previo al Deudor<br>**Pantalla 23** · Revisión Jurídica | RF36, RF37, RF56 | CP-E-18 a CP-E-33 | **13 / 13 passed** | Plazo de 20 días calendario, envío individual y masivo por correo, manejo de carta y SMS sin contacto (`422`), alertas jurídicas (18 meses / 8 años) y retención en archivo. |
| `dashboard.test.jsx` | **Pantalla 20** · Dashboard de Cartera | RF38, RF39 | CP-E-34 a CP-E-40 | **6 / 6 passed** | KPIs de cartera, distribución por estado y edad de mora, gráfica SVG de evolución mensual con tabla accesible y ranking de deudores. |
| `score.test.jsx` | **Pantalla 21** · Score de Riesgo<br>**Pantalla 22** · Parámetros del Score<br>**Inicios** (Analista y Admin) | RF40, RF41, RF42 | CP-E-41 a CP-E-57 | **8 / 8 passed** | Cálculo por deudor (9 deudores, 3 en alto riesgo con umbral 60), simulación previa sin guardar, validación de suma = 100 %, historial de cambios y tarjetas en ambos inicios. |
| `menuPorRol.test.jsx` | Control de acceso por rol (RBAC) | RF27, RF32–RF42 | Transversal | **Passed** | Analista accede a pantallas 16–21 y 23; Administrador accede a pantalla 22 (`/parametros-score`) y ve «Acceso restringido» en las operativas. |

---

## 4. Defectos y Observaciones Abiertas

### Defectos nuevos en HU-E
- **Ninguno bloqueante** sobre el frontend con mocks de la Iteración 3. Todas las pantallas 16 a 23 cumplen con el contrato 0.11, accesibilidad (WCAG AA) y regla de no exponer códigos RF ni textos internos.

### Hallazgo preexistente (Iteración 2)
- **`DF-01` (Media · Johan):** En `reportePage.test.jsx` (4 pruebas) y `contrato.test.js` (3 pruebas), `POST /api/archivos/{id}/resultados/` en el mock MSW falla con `422 estructura_invalida` al leer `FormData` en JSDOM. No afecta funcionalidades de HU-E.

### Observaciones de seguimiento para cierre de Iteración 3
- **`OBS-E-08` (Documentación QA):** Actualizar `docs/pruebas/plan-pruebas-iteracion3.md` en el backend para alinear los casos `CP-E-09`, `CP-E-13`, `CP-E-20`, `CP-E-25` y `CP-E-41`–`CP-E-57` con los criterios definitivos del contrato 0.11 (score por deudor, 20 días calendario, retención y exportación XLSX/PDF).
- **`OBS-E-09` (Integración backend):** Una vez integrados los endpoints reales de HU-E en Render, repetir la verificación de aceptación contra Oracle de desarrollo con los escenarios E19 a E27.
