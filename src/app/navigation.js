// Única fuente de verdad de las pantallas internas: menú, rutas y roles salen de aquí.
// Para agregar una pantalla: crea su página en features/<modulo>/ y añade una fila.
//
// `roles`: quién puede abrirla. `null` = los dos roles; `SOLO_ADMIN` o `SOLO_ANALISTA` = solo ese rol.
// El menú muestra solo las opciones que el rol puede abrir; si abre por URL una de otro rol, vuelve
// al inicio (RequireRole).
// `section`: título del grupo del menú (`null` = sin grupo, arriba). El orden sigue a la maqueta v3.
import { lazy } from 'react'
import { ROLES } from '../features/auth/roles'

export const SOLO_ADMIN = [ROLES.ADMIN]
export const SOLO_ANALISTA = [ROLES.ANALISTA]

// Secciones del menú, como los mockups de la Iteración 3: el Analista ve Cartera, Ciclo de vida, Reporte a
// TransUnion y Análisis; el Administrador, Configuración y Administración (una sección sin opciones no se muestra).
export const SECCIONES = ['Cartera', 'Ciclo de vida', 'Reporte a TransUnion', 'Análisis', 'Configuración', 'Administración']

// Cada pantalla se carga bajo demanda (`lazy`): la ruta solo baja su código al abrirla.

export const NAV_ITEMS = [
  { path: '/panel', label: 'Inicio', icon: 'home', roles: null, section: null, Page: lazy(() => import('../features/home/HomePage')) },
  { path: '/extraccion', label: 'Extracción de Cartera', icon: 'bolt', roles: null, section: 'Cartera', Page: lazy(() => import('../features/extraction/ExtractionPage')) },
  { path: '/consulta', label: 'Consulta de Obligación', icon: 'search', roles: SOLO_ANALISTA, section: 'Cartera', Page: lazy(() => import('../features/inquiry/InquiryPage')) },
  { path: '/obligaciones', label: 'Obligaciones y Estados', icon: 'list', roles: SOLO_ANALISTA, section: 'Ciclo de vida', Page: lazy(() => import('../features/obligations/ObligationsPage')) },
  { path: '/ciclo', label: 'Actualización Mensual', icon: 'refresh', roles: SOLO_ANALISTA, section: 'Ciclo de vida', Page: lazy(() => import('../features/cycle/CyclePage')) },
  { path: '/refinanciaciones', label: 'Refinanciaciones', icon: 'link', roles: SOLO_ANALISTA, section: 'Ciclo de vida', Page: lazy(() => import('../features/refinancing/RefinancingPage')) },
  { path: '/reporte', label: 'Generar Reporte', icon: 'file', roles: SOLO_ANALISTA, section: 'Reporte a TransUnion', Page: lazy(() => import('../features/report/ReportPage')) },
  { path: '/avisos-previos', label: 'Aviso Previo al Deudor', icon: 'mail', roles: SOLO_ANALISTA, section: 'Reporte a TransUnion', Page: lazy(() => import('../features/notices/NoticesPage')) },
  { path: '/revision-juridica', label: 'Revisión Jurídica', icon: 'scale', roles: SOLO_ANALISTA, section: 'Reporte a TransUnion', Page: lazy(() => import('../features/legal-review/LegalReviewPage')) },
  { path: '/reclamos', label: 'Reclamos Habeas Data', icon: 'flag', roles: SOLO_ANALISTA, section: 'Reporte a TransUnion', Page: lazy(() => import('../features/claims/ClaimsPage')) },
  { path: '/novedades', label: 'Novedades Urgentes', icon: 'clock', roles: SOLO_ANALISTA, section: 'Reporte a TransUnion', Page: lazy(() => import('../features/updates/UpdatesPage')) },
  { path: '/respaldos', label: 'Respaldos', icon: 'archive', roles: SOLO_ANALISTA, section: 'Reporte a TransUnion', Page: lazy(() => import('../features/backups/BackupsPage')) },
  { path: '/dashboard', label: 'Dashboard de Cartera', icon: 'chart', roles: SOLO_ANALISTA, section: 'Análisis', Page: lazy(() => import('../features/dashboard/DashboardPage')) },
  { path: '/score', label: 'Score de Riesgo', icon: 'gauge', roles: SOLO_ANALISTA, section: 'Análisis', Page: lazy(() => import('../features/score/ScorePage')) },
  { path: '/reportes-complementarios', label: 'Reportes Complementarios', icon: 'download', roles: SOLO_ANALISTA, section: 'Análisis', Page: lazy(() => import('../features/supplementary-reports/SupplementaryReportsPage')) },
  { path: '/parametrizacion', label: 'Parametrización de Conceptos', icon: 'gear', roles: SOLO_ADMIN, section: 'Configuración', Page: lazy(() => import('../features/parameters/ParametersPage')) },
  { path: '/entidad', label: 'Datos de la Entidad', icon: 'wallet', roles: SOLO_ADMIN, section: 'Configuración', Page: lazy(() => import('../features/entity/EntityPage')) },
  { path: '/homologacion-estados', label: 'Homologación de Estados', icon: 'layers', roles: SOLO_ADMIN, section: 'Configuración', Page: lazy(() => import('../features/state-mapping/StateMappingPage')) },
  { path: '/parametros-score', label: 'Parámetros del Score', icon: 'sliders', roles: SOLO_ADMIN, section: 'Configuración', Page: lazy(() => import('../features/score/ScoreParamsPage')) },
  { path: '/usuarios', label: 'Gestión de Usuarios', icon: 'user', roles: SOLO_ADMIN, section: 'Administración', Page: lazy(() => import('../features/users/UsersPage')) },
  { path: '/auditoria', label: 'Auditoría', icon: 'shield', roles: SOLO_ADMIN, section: 'Administración', Page: lazy(() => import('../features/audit/AuditPage')) },
]

export const RUTA_INICIAL = '/panel'
export const RUTA_LOGIN = '/login'

// ¿El rol puede abrir la opción?
export const puedeAbrir = (item, rol) => !item.roles || item.roles.includes(rol)
