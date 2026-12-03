// Dashboard de Cartera (pantalla 20, RF38, RF39). Contrato 0.11, PROPUESTO: el backend todavía no tiene esta
// ruta; con VITE_USE_MOCKS=true responde el mock. Solo Analista de Cartera.
import { api, ENDPOINTS } from '../../lib/api'
import { hayValor } from '../../lib/api/pagina'
import { soloFecha } from '../../lib/format'
import { descripcionEstado } from '../transunion/catalogosTU'

export const RANGOS_MORA = Object.freeze([
  ['todas', 'Todas las obligaciones'],
  ['al_dia', 'Al día (sin mora)'],
  ['1-29', '1 a 29 días'],
  ['30-89', '30 a 89 días'],
  ['90-179', '90 a 179 días'],
  ['180-359', '180 a 359 días'],
  ['360+', '360 días o más'],
])

// Filtros: desde y hasta (fechas de corte, para la evolución), rangoMora (para lo demás) y orden del ranking
// ('monto' o 'dias'). Los vacíos no se envían y el servidor usa sus valores por defecto.
export async function getDashboard({ desde, hasta, rangoMora, orden } = {}) {
  const params = {}
  if (hayValor(desde)) params.desde = desde
  if (hayValor(hasta)) params.hasta = hasta
  if (hayValor(rangoMora)) params.rango_mora = rangoMora
  if (hayValor(orden)) params.orden = orden
  const { data } = await api.get(ENDPOINTS.dashboard, { params })
  const i = data.indicadores
  return {
    fechaCorte: soloFecha(data.fecha_corte),
    cortes: data.cortes.map(soloFecha),
    desde: soloFecha(data.desde),
    hasta: soloFecha(data.hasta),
    rangoMora: data.rango_mora,
    orden: data.orden,
    indicadores: { obligaciones: i.obligaciones, saldo: i.saldo, valorMora: i.valor_mora, porcentajeMora: i.porcentaje_mora },
    porEstado: data.por_estado.map((e) => ({ codigo: e.estado_tu, descripcion: descripcionEstado(e.estado_tu), cantidad: e.cantidad })),
    porEdadMora: data.por_edad_mora.map((t) => ({ tramo: t.tramo, etiqueta: t.etiqueta, cantidad: t.cantidad })),
    evolucion: data.evolucion.map((p) => ({ fechaCorte: soloFecha(p.fecha_corte), valorMora: p.valor_mora, saldo: p.saldo, obligaciones: p.obligaciones })),
    ranking: data.ranking.map((r) => ({ nombreTitular: r.nombre_titular, obligaciones: r.obligaciones, valorMora: r.valor_mora, diasMora: r.dias_mora })),
  }
}

// 27140000 → '$27,1 M' (como el mockup).
export const enMillones = (pesos) => `$${(pesos / 1e6).toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} M`
