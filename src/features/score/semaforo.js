// Semáforo del score de riesgo (RF42; contrato 0.10). El color lo decide el backend (`semaforo`); aquí solo
// se traduce a texto y tono. Límites del documento de la Iteración 3: verde 0–33, amarillo 34–66, rojo 67–100.
export const SEMAFORO = Object.freeze({
  VERDE: { texto: 'Riesgo bajo', rango: '0 a 33', tono: 'ok' },
  AMARILLO: { texto: 'Riesgo medio', rango: '34 a 66', tono: 'aviso' },
  ROJO: { texto: 'Riesgo alto', rango: '67 a 100', tono: 'error' },
})

export const textoSemaforo = (semaforo) => SEMAFORO[semaforo]?.texto ?? 'Sin score'

// 72.46 → '72,46'; 30 → '30' (hasta dos decimales, como lo guarda el backend).
export const formatearScore = (score) => Number(score).toLocaleString('es-CO', { maximumFractionDigits: 2 })
