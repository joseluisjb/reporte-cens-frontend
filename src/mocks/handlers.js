// Simula el backend Django según el contrato `docs/contrato/openapi.yaml` (0.11); rutas en lib/api/endpoints.js.
// Responde como lo haría DRF: errores en { detail } o { campo: ['mensaje'] }.
// Un archivo por módulo en `rutas/`; el orden importa (MSW usa el primer handler que coincide).
import { auditoriaHandlers } from './rutas/auditoria'
import { authHandlers } from './rutas/auth'
import { catalogosHandlers } from './rutas/catalogos'
import { ciclosHandlers } from './rutas/ciclos'
import { conceptosHandlers } from './rutas/conceptos'
import { entidadHandlers } from './rutas/entidad'
import { extraccionesHandlers } from './rutas/extracciones'
import { gruposHandlers } from './rutas/grupos'
import { homologacionHandlers } from './rutas/homologacion'
import { novedadesHandlers } from './rutas/novedades'
import { reclamosHandlers } from './rutas/reclamos'
import { obligacionesHandlers } from './rutas/obligaciones'
import { panelHandlers } from './rutas/panel'
import { refinanciacionesHandlers } from './rutas/refinanciaciones'
import { reporteHandlers } from './rutas/reporte'
import { respaldosHandlers } from './rutas/respaldos'
import { consultaHandlers } from './rutas/consulta'
import { avisosHandlers } from './rutas/avisos'
import { dashboardHandlers } from './rutas/dashboard'
import { scoreHandlers } from './rutas/score'
import { reportesComplementariosHandlers } from './rutas/reportesComplementarios'
import { saludHandlers } from './rutas/salud'
import { usuariosHandlers } from './rutas/usuarios'

export const handlers = [
  ...saludHandlers,
  ...authHandlers,
  ...usuariosHandlers,
  ...conceptosHandlers,
  ...gruposHandlers,
  ...extraccionesHandlers,
  ...auditoriaHandlers,
  // Iteración 2 (contrato 0.9, propuestas)
  ...obligacionesHandlers,
  ...catalogosHandlers,
  ...entidadHandlers,
  ...panelHandlers,
  ...ciclosHandlers,
  ...refinanciacionesHandlers,
  ...reporteHandlers,
  ...homologacionHandlers,
  ...novedadesHandlers,
  ...reclamosHandlers,
  // Iteración 3 (contrato 0.11, propuestas)
  ...respaldosHandlers,
  ...consultaHandlers,
  ...reportesComplementariosHandlers,
  ...avisosHandlers,
  ...dashboardHandlers,
  ...scoreHandlers,
]
