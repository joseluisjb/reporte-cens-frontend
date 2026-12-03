// Tarjetas del panel del Analista (pantalla 4, RF6, RF19, RF23, RF24, RF57) del backend simulado.
// Propuesta del contrato 0.9. SOLO Analista de Cartera: el Administrador recibe 403 (y la pantalla ni
// siquiera la pide).
import { http, HttpResponse } from 'msw'
import { ENDPOINTS } from '../../lib/api/endpoints'
import { resumenCartera } from '../datos/obligacionesIteracion2'
import { db } from '../db'
import { corteVigente } from './ciclos'
import { espera, exigirSesion, SOLO_ANALISTA, url } from '../utilidades'
import { aEntidad } from './entidad'
import { conRespaldo } from './reporte'
import { casosJuridicos, deudores, panelAvisos, proximoCorte } from './cumplimiento'

export function panelResumen() {
  const cartera = resumenCartera(db.obligaciones, corteVigente())
  const ultimo = [...db.archivos].sort((a, b) => Date.parse(b.fecha_generacion) - Date.parse(a.fecha_generacion))[0] ?? null
  return {
    fecha_ultimo_ciclo: cartera.fecha_ultimo_ciclo,
    total_obligaciones: cartera.total,
    distribucion: cartera.por_estado,
    ultimo_archivo: conRespaldo(ultimo),
    en_reclamo: db.obligaciones.filter((o) => !o.eliminada && o.en_reclamo).length,
    // Se cuentan de la colección de la pantalla 14 (al inicio, n1 y n2 del mockup v3).
    novedades_pendientes: db.novedades.filter((n) => n.estado === 'PENDIENTE').length,
    // Mismo conteo que las tarjetas de la pantalla 9 (solo abiertas).
    con_dos_o_mas_cuotas: cartera.por_cuotas_mora.dos_a_tres + cartera.por_cuotas_mora.cuatro_o_mas,
    entidad_con_marcador: aEntidad(db.entidad).con_marcador,
    // Contrato 0.11 (mockups de la Iteración 3): avisos previos, alto riesgo y revisión jurídica.
    avisos_pendientes: panelAvisos().resumen.pendientes,
    proximo_corte: proximoCorte(),
    deudores_alto_riesgo: deudores().filter((d) => d.nivel === 'ALTO').length,
    revision_juridica_pendiente: casosJuridicos().resumen.pendientes,
  }
}

export const panelHandlers = [
  http.get(url(ENDPOINTS.panelResumen), async () => {
    await espera()
    const { respuesta } = exigirSesion(SOLO_ANALISTA)
    return respuesta ?? HttpResponse.json(panelResumen())
  }),
]
