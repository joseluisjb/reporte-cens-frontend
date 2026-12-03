// Texto del aviso previo que recibe el deudor (RF36), como el del mockup de la Iteración 3, con el plazo de la guía.
import { formatearCOP, formatearFechaISO, plural } from '../../lib/format'

export function textoAviso(o, medio, fechaCorte, plazo) {
  if (medio === 'SMS') {
    return `CENS: su financiación ${o.numeroObligacion} tiene ${formatearCOP(o.valorMora)} en mora. Si no se pone al día, será reportada a TransUnion en el corte del ${formatearFechaISO(fechaCorte)}, no antes de ${plazo} días desde este aviso.`
  }
  return [
    'Asunto: Aviso previo de reporte a centrales de riesgo',
    '',
    `Señor(a) ${o.nombreTitular}:`,
    '',
    `Su financiación de energía N.° ${o.numeroObligacion} presenta un valor en mora de ${formatearCOP(o.valorMora)} (${plural(o.cuotasMora, 'cuota', 'cuotas')}).`,
    `Si no realiza el pago, CENS reportará esta información a TransUnion en el corte del ${formatearFechaISO(fechaCorte)}, no antes de ${plazo} días desde la entrega de este aviso.`,
    '',
    'Puede pagar o presentar un reclamo en nuestras oficinas o canales de atención.',
  ].join('\n')
}
