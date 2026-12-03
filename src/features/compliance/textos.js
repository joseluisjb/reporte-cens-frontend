// Textos y tonos del cumplimiento normativo de la Iteración 3 (mockups de la HU-E): aviso previo al deudor
// (RF36, RF37) y revisión jurídica (guía C-41). Los usan la consulta, el aviso previo y la revisión jurídica.
export const MEDIO_AVISO = Object.freeze({ CORREO: 'Correo electrónico', SMS: 'SMS', CARTA: 'Carta a la dirección' })
export const ESTADO_AVISO = Object.freeze({ ENVIADO: 'Enviado', ENTREGADO: 'Entregado', REBOTADO: 'Rebotado' })

// Situación del aviso para un corte (badge del mockup: «A tiempo», «Fuera de plazo», «Rebotado», «Sin aviso»).
export const SITUACION_AVISO = Object.freeze({
  A_TIEMPO: { texto: 'A tiempo', tono: 'ok' },
  FUERA_DE_PLAZO: { texto: 'Fuera de plazo', tono: 'aviso' },
  REBOTADO: { texto: 'Rebotado', tono: 'error' },
  SIN_AVISO: { texto: 'Sin aviso', tono: 'error' },
})

export const ALERTA_JURIDICA = Object.freeze({
  PRIMER_REPORTE_TARDIO: { texto: 'Primer reporte negativo tardío', detalle: 'Su primer reporte negativo sería más de 18 meses después de la fecha de exigibilidad', tono: 'aviso' },
  DATO_CADUCADO: { texto: 'Dato negativo caducado', detalle: 'Más de 8 años desde la fecha de exigibilidad sin pago', tono: 'error' },
})

export const DECISION_JURIDICA = Object.freeze({ REPORTAR: 'Autorizado para reportar', NO_REPORTAR: 'No reportar el dato negativo' })

export const MOTIVO_RETENCION = Object.freeze({ AVISO_PREVIO: 'sin aviso previo a tiempo', REVISION_JURIDICA: 'pendiente de revisión jurídica' })
