// Reglas del backend simulado de la Iteración 3 que deben coincidir con el backend:
// DF-06 (alerta jurídica con meses de calendario) y OBS-E-16 (deudores agrupados por identificación).
import { alertaJuridica, sumarMeses } from '../mocks/datos/iteracion3'
import { db } from '../mocks/db'
import { deudores } from '../mocks/rutas/cumplimiento'

const CORTE = '2026-10-31'
const alerta = (fechaExigibilidad, reportadaEnNegativo = false) => alertaJuridica({ fechaExigibilidad, reportadaEnNegativo, enMora: true }, CORTE)

describe('DF-06: meses de calendario (CP-E-84)', () => {
  test('sumarMeses respeta el fin de mes', () => {
    expect(sumarMeses('2025-04-30', 18)).toBe('2026-10-30')
    expect(sumarMeses('2026-01-31', 1)).toBe('2026-02-28')
    expect(sumarMeses('2024-02-29', 12)).toBe('2025-02-28')
    expect(sumarMeses('2018-10-31', 96)).toBe('2026-10-31')
  })

  test('los mismos casos límite del backend', () => {
    expect(alerta('2025-04-30')).toBe('PRIMER_REPORTE_TARDIO') // 18 meses y un día
    expect(alerta('2025-05-01')).toBeNull() // 17 meses y 30 días
    expect(alerta('2025-04-30', true)).toBeNull() // ya se reportó en negativo
    expect(alerta('2018-10-31', true)).toBe('DATO_CADUCADO') // 8 años exactos
    expect(alerta('2018-11-01', true)).toBeNull() // un día antes de los 8 años
  })
})

describe('OBS-E-16: deudores por identificación (CP-E-107)', () => {
  test('dos homónimos con distinta identificación son dos deudores', () => {
    const [primera, segunda] = db.obligaciones
    segunda.titular = primera.titular
    const homonimos = deudores().filter((d) => d.nombre_titular === primera.titular)
    expect(homonimos).toHaveLength(2)
    expect(new Set(homonimos.map((d) => d.identificacion)).size).toBe(2)
  })
})
