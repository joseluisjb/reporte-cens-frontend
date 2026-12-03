// Modal «Enviar aviso previo» (pantalla 19, RF36, RF37): elige el medio (correo, SMS o carta a la dirección),
// muestra el mensaje que recibe el deudor y, si es carta, pide la fecha de entrega. Avisa si un medio rebotó.
import { Alert, Button, FieldError, Input, Modal } from '../../components/ui'
import { cx } from '../../components/ui/cx'
import { formatearCOP, formatearFechaISO, hoyISO } from '../../lib/format'
import { useFormulario } from '../../lib/useFormulario'
import { MEDIO_AVISO } from '../compliance/textos'
import { mapNoticeFieldErrors, sendNotice } from './noticesService'
import { textoAviso } from './textoAviso'

const MEDIOS = ['CORREO', 'SMS', 'CARTA']

const validar = (v) => {
  const errores = {}
  if (v.medio === 'CARTA') {
    if (!v.fechaEntrega) errores.fechaEntrega = 'Selecciona la fecha de entrega.'
    else if (v.fechaEntrega > hoyISO()) errores.fechaEntrega = `La fecha de entrega no puede ser posterior a hoy (${formatearFechaISO(hoyISO())}).`
  }
  return errores
}

export default function SendNoticeModal({ obligacion, fechaCorte, plazoDias, onClose, onEnviado }) {
  if (!obligacion) return null
  return <Formulario key={obligacion.numeroObligacion} o={obligacion} fechaCorte={fechaCorte} plazoDias={plazoDias} onClose={onClose} onEnviado={onEnviado} />
}

function Formulario({ o, fechaCorte, plazoDias, onClose, onEnviado }) {
  const rebotado = o.ultimoAviso?.estado === 'REBOTADO' ? o.ultimoAviso.medio : null
  const form = useFormulario({
    valoresIniciales: { medio: MEDIOS.find((m) => m !== rebotado), fechaEntrega: hoyISO() },
    orden: ['medio', 'fechaEntrega'],
    validar,
    traducirErrores: mapNoticeFieldErrors,
    onSubmit: async (v) => {
      const aviso = await sendNotice({ numeroObligacion: o.numeroObligacion, medio: v.medio, fechaEntrega: v.fechaEntrega })
      onEnviado(aviso, o)
    },
  })
  const { medio } = form.valores
  const carta = medio === 'CARTA'

  return (
    <Modal
      open
      onClose={onClose}
      title="Enviar aviso previo"
      subtitle={`${o.numeroObligacion} · ${o.nombreTitular} · ${formatearCOP(o.valorMora)} en mora`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={form.enviando}>
            Cancelar
          </Button>
          <Button type="submit" form="form-aviso-previo" loading={form.enviando}>
            {carta ? 'Registrar entrega' : 'Enviar aviso'}
          </Button>
        </>
      }
    >
      <form id="form-aviso-previo" {...form.formProps} className="flex flex-col gap-4">
        {form.errorGeneral && <Alert>{form.errorGeneral}</Alert>}
        <fieldset>
          <legend className="mb-2 text-[13px] font-semibold">Medio de contacto</legend>
          <div className="flex flex-col gap-2">
            {MEDIOS.map((m) => (
              <label
                key={m}
                className={cx('flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm', medio === m ? 'border-bosque bg-green-50' : 'border-line bg-white hover:bg-slate-50')}
              >
                <input type="radio" name="medio" value={m} checked={medio === m} onChange={() => form.setValor('medio', m)} className="accent-bosque-d" />
                <b>{MEDIO_AVISO[m]}</b>
                {rebotado === m && <span className="text-xs font-semibold text-error-d">rebotó antes</span>}
              </label>
            ))}
          </div>
          <FieldError>{form.errores.medio}</FieldError>
        </fieldset>
        {carta && <Input label="Fecha de entrega de la carta" type="date" max={hoyISO()} {...form.campo('fechaEntrega')} />}
        <div>
          <div className="mb-1.5 text-[13px] font-semibold">Mensaje</div>
          <p className="rounded-lg border border-line bg-slate-50 p-3 text-[13px] whitespace-pre-line" aria-label="Mensaje del aviso">
            {textoAviso(o, medio, fechaCorte, plazoDias)}
          </p>
        </div>
      </form>
    </Modal>
  )
}
