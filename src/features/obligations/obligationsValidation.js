// Filtros de la pantalla 9 que viven en la URL (enlazables desde el panel, el dashboard y la pantalla 12):
//   ?estado=03            un estado de la Tabla 4b (o `eliminadas`, RF50)
//   ?cuotas_mora_min=2    al menos esas cuotas en mora (RF19; lo manda el panel)
//   ?q=texto              número de obligación o nombre del titular
//   ?desde=20             desplazamiento de la paginación (se quita al cambiar un filtro)
//   ?obligacion=7         id de la obligación cuyo detalle está abierto
// Búsqueda avanzada (Iteración 3, RF32, RF42):
//   ?mes_desde=2026-01 y ?mes_hasta=2026-09   meses de corte (AAAA-MM)
//   ?numero=2257          número de obligación (contiene)
//   ?semaforo=ROJO        semáforo del score (lo manda el dashboard, RF39)
//   ?score_min=50 y ?score_max=80              rango del score (0 a 100)
// La IDENTIFICACIÓN del titular no va en la URL (dato personal: quedaría en el historial del navegador);
// vive en el estado de la pantalla.
// Un valor que no se entiende se ignora (no se manda al backend ni rompe la pantalla).
import { ESTADOS_OBLIGACION } from '../transunion/catalogosTU'

export const FILTRO_ELIMINADAS = 'eliminadas'
export const LARGO_MAXIMO_BUSQUEDA = 60
export const LARGO_MAXIMO_NUMERO = 20
export const LARGO_MAXIMO_IDENTIFICACION = 20
export const SEMAFOROS = ['VERDE', 'AMARILLO', 'ROJO']

const MES = /^\d{4}-(0[1-9]|1[0-2])$/
const enteroNoNegativo = (texto, maximo = 9999) => (/^\d{1,7}$/.test(texto ?? '') && Number(texto) <= maximo ? Number(texto) : null)
const enteroPositivo = (texto) => (/^[1-9]\d{0,9}$/.test(texto ?? '') ? Number(texto) : null)
const score = (texto) => (/^\d{1,3}(\.\d{1,2})?$/.test(texto ?? '') && Number(texto) <= 100 ? Number(texto) : null)
const mes = (texto) => (MES.test(texto ?? '') ? texto : '')

// URLSearchParams → { estado, cuotasMoraMin, q, desplazamiento, obligacionId, mesDesde, mesHasta, numero, semaforo,
// scoreMin, scoreMax }. `estado` es '' (todas), un código de la Tabla 4b o FILTRO_ELIMINADAS.
export function leerFiltros(params) {
  const estado = params.get('estado') ?? ''
  const semaforo = params.get('semaforo') ?? ''
  return {
    estado: estado === FILTRO_ELIMINADAS || Object.hasOwn(ESTADOS_OBLIGACION, estado) ? estado : '',
    cuotasMoraMin: enteroNoNegativo(params.get('cuotas_mora_min')),
    q: (params.get('q') ?? '').trim().slice(0, LARGO_MAXIMO_BUSQUEDA),
    desplazamiento: enteroNoNegativo(params.get('desde'), 9999999) ?? 0,
    obligacionId: enteroPositivo(params.get('obligacion')),
    mesDesde: mes(params.get('mes_desde')),
    mesHasta: mes(params.get('mes_hasta')),
    numero: (params.get('numero') ?? '').trim().slice(0, LARGO_MAXIMO_NUMERO),
    semaforo: SEMAFOROS.includes(semaforo) ? semaforo : '',
    scoreMin: score(params.get('score_min')),
    scoreMax: score(params.get('score_max')),
  }
}

// Filtros de la pantalla (+ la identificación, que no va en la URL) → parámetros de `listObligations` y `exportObligations`.
export const aConsulta = ({ estado, cuotasMoraMin, q, mesDesde = '', mesHasta = '', numero = '', semaforo = '', scoreMin = null, scoreMax = null }, identificacion = '') => ({
  estado: estado === FILTRO_ELIMINADAS ? '' : estado,
  eliminadas: estado === FILTRO_ELIMINADAS,
  cuotasMoraMin: cuotasMoraMin ?? '',
  q,
  mesDesde,
  mesHasta,
  numero,
  identificacion,
  semaforo,
  scoreMin: scoreMin ?? '',
  scoreMax: scoreMax ?? '',
})

// ── Formulario «Búsqueda avanzada» ──
export const BUSQUEDA_VACIA = Object.freeze({ mesDesde: '', mesHasta: '', numero: '', identificacion: '', semaforo: '', scoreMin: '', scoreMax: '' })
export const CAMPOS_BUSQUEDA = Object.keys(BUSQUEDA_VACIA)

const MSG = {
  mes: 'Escribe el mes como AAAA-MM, por ejemplo 2026-01.',
  rangoMeses: 'El mes final no puede ser anterior al inicial.',
  numero: `Escribe hasta ${LARGO_MAXIMO_NUMERO} caracteres.`,
  identificacion: `Escribe solo números, letras o guiones, hasta ${LARGO_MAXIMO_IDENTIFICACION} caracteres.`,
  score: 'Indica un número entre 0 y 100.',
  rangoScore: 'El máximo no puede ser menor que el mínimo.',
}

// Valores del formulario → { campo: 'mensaje' } (vacío si está bien). Todos los campos son opcionales.
export function validarBusqueda(v) {
  const errores = {}
  if (v.mesDesde && !MES.test(v.mesDesde)) errores.mesDesde = MSG.mes
  if (v.mesHasta && !MES.test(v.mesHasta)) errores.mesHasta = MSG.mes
  if (!errores.mesDesde && !errores.mesHasta && v.mesDesde && v.mesHasta && v.mesHasta < v.mesDesde) errores.mesHasta = MSG.rangoMeses
  if (v.numero.trim().length > LARGO_MAXIMO_NUMERO) errores.numero = MSG.numero
  const id = v.identificacion.trim()
  if (id && !new RegExp(`^[0-9A-Za-z-]{1,${LARGO_MAXIMO_IDENTIFICACION}}$`).test(id)) errores.identificacion = MSG.identificacion
  for (const campo of ['scoreMin', 'scoreMax']) {
    const texto = String(v[campo]).trim().replace(',', '.')
    if (texto && score(texto) === null) errores[campo] = MSG.score
  }
  if (!errores.scoreMin && !errores.scoreMax && String(v.scoreMin).trim() && String(v.scoreMax).trim() && score(String(v.scoreMax).replace(',', '.')) < score(String(v.scoreMin).replace(',', '.'))) {
    errores.scoreMax = MSG.rangoScore
  }
  return errores
}

// Formulario válido → cambios de la URL (`null` quita el parámetro) y la identificación por aparte.
export function aParamsBusqueda(v) {
  const numeroScore = (texto) => (String(texto).trim() ? String(texto).trim().replace(',', '.') : null)
  return {
    params: {
      mes_desde: v.mesDesde || null,
      mes_hasta: v.mesHasta || null,
      numero: v.numero.trim() || null,
      semaforo: v.semaforo || null,
      score_min: numeroScore(v.scoreMin),
      score_max: numeroScore(v.scoreMax),
    },
    identificacion: v.identificacion.trim(),
  }
}

// ¿Hay algún filtro de la búsqueda avanzada activo?
export const hayBusquedaAvanzada = (filtros, identificacion = '') =>
  Boolean(filtros.mesDesde || filtros.mesHasta || filtros.numero || filtros.semaforo || filtros.scoreMin != null || filtros.scoreMax != null || identificacion)
