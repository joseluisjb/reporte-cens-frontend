// Reglas de la Iteración 3 (HU-E) sobre la base simulada, que comparten varias rutas: aviso previo (RF36,
// RF37), revisión jurídica (guía C-41), retención del archivo y score por deudor (RF40–RF42). Los datos y las
// fórmulas están en mocks/datos/iteracion3.js.
import { esEstadoDeCierre } from '../../features/transunion/catalogosTU'
import { FECHA_CICLO_CON_FOTO, NUEVAS } from '../datos/ciclos'
import {
  alertaJuridica, CASOS_SISTEMA_COMERCIAL, contactoDe, factorPrincipal, finDelMesSiguiente, mesesEntre, nivelDe,
  PLAZO_AVISO_DIAS, scoreDeudor, situacionAviso, sumarDias, VARIABLES_SCORE,
} from '../datos/iteracion3'
import { aDetalle, aResumen, identificacion } from '../datos/obligacionesIteracion2'
import { db } from '../db'
import { corteVigente } from './ciclos'

export const corteActual = () => corteVigente()
export const proximoCorte = () => finDelMesSiguiente(corteActual())
export const plazoAviso = () => PLAZO_AVISO_DIAS

const abierta = (o) => !o.eliminada && !esEstadoDeCierre(o.estado)

// ── Aviso previo ──
export const avisosDe = (numero) => db.avisosPrevios.filter((a) => a.numero === numero)

// AvisoPrevio del contrato.
export function aAviso(a) {
  const o = db.obligaciones.find((x) => x.numero === a.numero)
  const titular = o?.titular ?? NUEVAS.find((n) => n.numero === a.numero)?.titular ?? ''
  return {
    id: a.id,
    obligacion_id: o?.id ?? null,
    numero_obligacion: a.numero,
    fecha: a.fecha,
    medio: a.medio,
    contacto: contactoDe(a.numero, titular, a.medio),
    estado: a.estado,
    enviado_por: a.enviado_por,
  }
}

// Obligaciones en mora que necesitan aviso para un corte. Para el próximo corte se usa la mora de hoy y se
// suman las financiaciones que entran en ese corte (la foto del ciclo del 31/10, si todavía no entraron).
export function candidatosAviso(fechaCorte) {
  const base = corteActual()
  const enDb = db.obligaciones
    .filter((o) => abierta(o) && o.ingreso <= fechaCorte)
    .map((o) => ({ o, fila: aResumen(o, fechaCorte > base ? base : fechaCorte), nueva: false }))
  const nuevas =
    fechaCorte === FECHA_CICLO_CON_FOTO && fechaCorte > base
      ? NUEVAS.filter((n) => !db.obligaciones.some((o) => o.numero === n.numero)).map((n) => ({ o: n, fila: aResumen(n, fechaCorte), nueva: true }))
      : []
  return [...enDb, ...nuevas].filter(({ fila }) => fila.valor_mora > 0)
}

export function obligacionAviso({ o, fila, nueva }, fechaCorte) {
  const { situacion, aviso, puedeReportarDesde } = situacionAviso(avisosDe(o.numero), fechaCorte, plazoAviso())
  return {
    obligacion_id: nueva ? null : o.id,
    numero_obligacion: o.numero,
    nombre_titular: o.titular,
    estado_tu: fila.estado_tu,
    valor_mora: fila.valor_mora,
    dias_mora: fila.dias_mora,
    cuotas_mora: fila.cuotas_mora,
    ingresa_en_corte: nueva,
    situacion,
    puede_reportar_desde: puedeReportarDesde,
    ultimo_aviso: aviso ? aAviso(aviso) : null,
  }
}

export function panelAvisos(fechaCorte = proximoCorte()) {
  const obligaciones = candidatosAviso(fechaCorte).map((c) => obligacionAviso(c, fechaCorte))
  const contar = (s) => obligaciones.filter((o) => o.situacion === s).length
  return {
    fecha_corte: fechaCorte,
    proximo_corte: proximoCorte(),
    ultimo_corte: corteActual(),
    fecha_limite: sumarDias(fechaCorte, -plazoAviso()),
    plazo_dias: plazoAviso(),
    resumen: {
      en_mora: obligaciones.length,
      a_tiempo: contar('A_TIEMPO'),
      fuera_de_plazo: contar('FUERA_DE_PLAZO'),
      pendientes: contar('SIN_AVISO') + contar('REBOTADO'),
      sin_aviso: contar('SIN_AVISO'),
    },
    obligaciones,
  }
}

// ── Revisión jurídica ──
function casoDeObligacion(o, fechaCorte) {
  const d = aDetalle(o, fechaCorte)
  const alerta = alertaJuridica({ fechaExigibilidad: d.fecha_exigibilidad, reportadaEnNegativo: !o.primer_reporte, enMora: d.valor_mora > 0 && abierta(o) }, fechaCorte)
  return alerta && aCaso({ obligacion_id: o.id, numero: o.numero, titular: o.titular, estado_tu: o.estado, alerta, fecha_exigibilidad: d.fecha_exigibilidad, valor_mora: d.valor_mora, reportada: !o.primer_reporte }, fechaCorte)
}
function aCaso(c, fechaCorte) {
  return {
    obligacion_id: c.obligacion_id,
    numero_obligacion: c.numero,
    nombre_titular: c.titular,
    estado_tu: c.estado_tu,
    alerta: c.alerta,
    fecha_exigibilidad: c.fecha_exigibilidad,
    meses_desde_exigibilidad: mesesEntre(c.fecha_exigibilidad, fechaCorte),
    valor_mora: c.valor_mora,
    reportada_en_negativo: c.reportada,
    concepto: db.conceptosJuridicos[c.numero] ?? null,
  }
}
export function casosJuridicos() {
  const actual = corteActual()
  const proximo = proximoCorte()
  const obligaciones = db.obligaciones.map((o) => casoDeObligacion(o, actual)).filter(Boolean)
  const proximas = CASOS_SISTEMA_COMERCIAL.filter((c) => !db.obligaciones.some((o) => o.numero === c.numero))
    .map((c) => ({ ...c, alerta: alertaJuridica({ fechaExigibilidad: c.fecha_exigibilidad, reportadaEnNegativo: false, enMora: true }, proximo) }))
    .filter((c) => c.alerta)
    .map((c) => aCaso({ obligacion_id: null, numero: c.numero, titular: c.titular, estado_tu: null, alerta: c.alerta, fecha_exigibilidad: c.fecha_exigibilidad, valor_mora: c.valor_mora, reportada: false }, proximo))
  const todos = [...obligaciones, ...proximas]
  return {
    fecha_corte: actual,
    proximo_corte: proximo,
    resumen: {
      pendientes: todos.filter((c) => !c.concepto).length,
      autorizadas: todos.filter((c) => c.concepto?.decision === 'REPORTAR').length,
      no_reportar: todos.filter((c) => c.concepto?.decision === 'NO_REPORTAR').length,
    },
    obligaciones,
    proximas,
  }
}

// Por qué se retiene una obligación del archivo de un corte (o null). Solo las abiertas en mora.
export function retencionDe(o, fechaCorte) {
  if (!abierta(o)) return null
  const d = aDetalle(o, fechaCorte)
  if (!(d.valor_mora > 0)) return null
  const alerta = alertaJuridica({ fechaExigibilidad: d.fecha_exigibilidad, reportadaEnNegativo: !o.primer_reporte, enMora: true }, fechaCorte)
  if (alerta && db.conceptosJuridicos[o.numero]?.decision !== 'REPORTAR') return 'REVISION_JURIDICA'
  if (situacionAviso(avisosDe(o.numero), fechaCorte, plazoAviso()).situacion !== 'A_TIEMPO') return 'AVISO_PREVIO'
  return null
}

// ── Score por deudor ──
export const parametrosScore = () => db.parametrosScore
export function deudores({ pesos = db.parametrosScore.pesos, umbral = db.parametrosScore.umbral } = {}) {
  const corte = corteActual()
  const porTitular = new Map()
  for (const o of db.obligaciones.filter(abierta)) {
    const fila = aResumen(o, corte)
    // OBS-E-16: por identificación, como el backend; dos homónimos son dos deudores.
    const clave = identificacion(o)
    const d = porTitular.get(clave) ?? { nombre_titular: o.titular, identificacion: clave, obligaciones: [], valor_mora: 0, dias_mora: 0, saldo: 0 }
    d.obligaciones.push({ obligacion_id: o.id, numero_obligacion: o.numero })
    d.valor_mora += fila.valor_mora
    d.dias_mora = Math.max(d.dias_mora, fila.dias_mora)
    d.saldo += fila.valor_saldo
    porTitular.set(clave, d)
  }
  return [...porTitular.values()]
    .map(({ saldo, ...d }) => {
      const variables = VARIABLES_SCORE[d.nombre_titular] ?? { veces_en_mora: d.valor_mora > 0 ? 1 : 0, monto_promedio: saldo, tendencia: 0, pagos_parciales: 0 }
      const score = scoreDeudor(variables, pesos)
      return { ...d, score, nivel: nivelDe(score, umbral), variables, factor_principal: factorPrincipal(variables, pesos) }
    })
    .sort((a, b) => b.score - a.score || a.nombre_titular.localeCompare(b.nombre_titular))
}

