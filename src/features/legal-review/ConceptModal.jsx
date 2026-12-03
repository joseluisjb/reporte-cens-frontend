// Modal «Registrar concepto jurídico» (pantalla 23, guía C-41): la decisión de jurídica (reportar o no el dato
// negativo), la referencia del concepto, su fecha y una observación opcional.
import { Alert, Button, FieldError, Input, Modal } from '../../components/ui'
import { CONTROL, FieldLabel } from '../../components/ui/Field'
import { cx } from '../../components/ui/cx'
import { hoyISO } from '../../lib/format'
import { useFormulario } from '../../lib/useFormulario'
import { ALERTA_JURIDICA } from '../compliance/textos'
import { saveLegalConcept, validarConcepto } from './legalReviewService'

const DECISIONES = [
  ['REPORTAR', 'Autorizado para reportar', 'La obligación vuelve a incluirse en el archivo'],
  ['NO_REPORTAR', 'No reportar el dato negativo', 'Se sigue reteniendo del archivo'],
]

export default function ConceptModal({ caso, onClose, onGuardado }) {
  if (!caso) return null
  return <Formulario key={caso.numeroObligacion} caso={caso} onClose={onClose} onGuardado={onGuardado} />
}

function Formulario({ caso, onClose, onGuardado }) {
  const actual = caso.concepto
  const form = useFormulario({
    valoresIniciales: { decision: actual?.decision ?? '', referencia: actual?.referencia ?? '', fecha: actual?.fecha ?? hoyISO(), observacion: actual?.observacion ?? '' },
    orden: ['decision', 'referencia', 'fecha', 'observacion'],
    validar: validarConcepto,
    onSubmit: async (v) => onGuardado(await saveLegalConcept(caso.numeroObligacion, v)),
  })
  const { decision } = form.valores
  const { error: errorObservacion, ...observacion } = form.campo('observacion')

  return (
    <Modal
      open
      onClose={onClose}
      title="Registrar concepto jurídico"
      subtitle={`${caso.numeroObligacion} · ${caso.nombreTitular} · ${ALERTA_JURIDICA[caso.alerta].texto}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={form.enviando}>
            Cancelar
          </Button>
          <Button type="submit" form="form-concepto-juridico" loading={form.enviando}>
            Guardar concepto
          </Button>
        </>
      }
    >
      <form id="form-concepto-juridico" {...form.formProps} className="flex flex-col gap-4">
        {form.errorGeneral && <Alert>{form.errorGeneral}</Alert>}
        <fieldset aria-describedby={form.errores.decision ? 'cj-decision-err' : undefined}>
          <legend className="mb-2 text-[13px] font-semibold">Decisión de jurídica</legend>
          <div className="flex flex-col gap-2">
            {DECISIONES.map(([valor, titulo, ayuda], i) => (
              <label key={valor} className={cx('flex cursor-pointer gap-3 rounded-xl border px-4 py-3 text-sm', decision === valor ? 'border-bosque bg-green-50' : 'border-line bg-white hover:bg-slate-50')}>
                <input
                  type="radio"
                  name="decision"
                  value={valor}
                  checked={decision === valor}
                  onChange={() => form.setValor('decision', valor)}
                  ref={i === 0 ? form.campo('decision').ref : undefined}
                  className="mt-0.5 accent-bosque-d"
                />
                <span className="flex flex-col">
                  <b>{titulo}</b>
                  <small className="text-xs text-muted">{ayuda}</small>
                </span>
              </label>
            ))}
          </div>
          <FieldError id="cj-decision-err">{form.errores.decision}</FieldError>
        </fieldset>
        <Input label="Referencia del concepto" placeholder="Ej.: Memorando JUR-2026-114" maxLength={80} autoComplete="off" {...form.campo('referencia')} />
        <Input label="Fecha del concepto" type="date" max={hoyISO()} {...form.campo('fecha')} />
        <div>
          <FieldLabel htmlFor="cj-obs">Observación (opcional)</FieldLabel>
          <textarea id="cj-obs" className={cx(CONTROL, 'min-h-20')} maxLength={200} aria-invalid={errorObservacion ? 'true' : undefined} {...observacion} />
          <FieldError>{errorObservacion}</FieldError>
        </div>
        {caso.reportadaEnNegativo && (
          <Alert tone="info">Esta obligación ya se reportó antes. Si jurídica indica no reportarla, registra además una novedad de «Eliminación» en Novedades Urgentes.</Alert>
        )}
      </form>
    </Modal>
  )
}
