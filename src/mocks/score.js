// Score de riesgo del backend simulado (RF40, RF42). Es la MISMA fórmula de `ciclo/score.py` del backend
// (Santiago, PR #112) para que los mocks den los resultados del plan de pruebas (CP-E-41 a CP-E-54):
//   edad      = código de edad de mora (Tabla 9, 00 a 14) / 14 × 100
//   historial = mín(veces en mora / 5, 1) × 100
//   saldo     = saldo / valor inicial × 100, con tope 100 (sin valor inicial, 0)
//   score     = (peso_edad × edad + peso_historial × historial + peso_saldo × saldo) / 100, con dos decimales
// Semáforo sobre el score redondeado a entero: verde 0–33, amarillo 34–66, rojo 67–100.
// Los pesos 40/30/30 y los límites vienen del documento de la Iteración 3 (por confirmar con CENS).

export const PESOS_POR_DEFECTO = Object.freeze({ peso_edad_mora: 40, peso_historial: 30, peso_saldo_relativo: 30 })

const EDAD_MAXIMA = 14
const VECES_TOPE = 5

// Redondeo a dos decimales «mitad hacia arriba», como ROUND_HALF_UP de Python (sin el error de 1.005).
const dosDecimales = (n) => Math.round((n + Number.EPSILON) * 100) / 100

export function componentesScore({ edadMora, vecesEnMora, saldo, valorInicial }) {
  const edad = Number(edadMora)
  const relativo = valorInicial > 0 ? Math.min(saldo / valorInicial, 1) : 0
  return {
    edad_mora: (edad / EDAD_MAXIMA) * 100,
    historial: Math.min(vecesEnMora / VECES_TOPE, 1) * 100,
    saldo_relativo: Math.max(relativo, 0) * 100,
  }
}

export function calcularScore(datos, pesos = PESOS_POR_DEFECTO) {
  const partes = componentesScore(datos)
  const total = (pesos.peso_edad_mora * partes.edad_mora + pesos.peso_historial * partes.historial + pesos.peso_saldo_relativo * partes.saldo_relativo) / 100
  return dosDecimales(total)
}

export function semaforoDe(score) {
  if (score === null || score === undefined) return null
  const entero = Math.round(score)
  if (entero <= 33) return 'VERDE'
  if (entero <= 66) return 'AMARILLO'
  return 'ROJO'
}
