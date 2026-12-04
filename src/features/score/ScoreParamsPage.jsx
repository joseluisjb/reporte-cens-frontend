// Parámetros del Score de Riesgo (pantalla 22 de los mockups de la Iteración 3, RF42), solo Administrador. Define
// cuánto pesa cada variable (deben sumar 100 %) y desde qué puntaje un deudor es de alto riesgo, con una vista
// previa de cuántos deudores quedarían en alto riesgo. Cada cambio queda en el historial y en la auditoría.
import { useEffect, useId, useState } from 'react'
import { Alert, Badge, Button, Card, EmptyState, Input, PageHeader, Spinner, Table, useToast } from '../../components/ui'
import { mensajeDeError } from '../../lib/api'
import { formatearFechaHora, plural } from '../../lib/format'
import { useFormulario } from '../../lib/useFormulario'
import { usePageTitle } from '../../lib/usePageTitle'
import { getScoreHistory, getScoreParams, mapScoreFieldErrors, PESOS_INICIALES, saveScoreParams, simulateScoreParams, UMBRAL_INICIAL, validarParametros, VARIABLES_SCORE } from './scoreService'

const ESPERA_VISTA_PREVIA_MS = 300
const aValores = (pesos, umbral) => ({ ...Object.fromEntries(Object.entries(pesos).map(([k, v]) => [k, String(v)])), umbral: String(umbral) })
const aParametros = (v) => ({ pesos: Object.fromEntries(VARIABLES_SCORE.map(({ clave }) => [clave, Number(v[clave])])), umbral: Number(v.umbral) })

export default function ScoreParamsPage() {
  usePageTitle('Parámetros del Score')
  const [parametros, setParametros] = useState(null)
  const [historial, setHistorial] = useState(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let cancelado = false
    Promise.all([getScoreParams(), getScoreHistory()]).then(
      ([p, h]) => !cancelado && (setParametros(p), setHistorial(h), setError('')),
      (err) => !cancelado && setError(mensajeDeError(err)),
    )
    return () => {
      cancelado = true
    }
  }, [intento])

  return (
    <>
      <PageHeader title="Parámetros del Score de Riesgo" />
      <p className="-mt-3 mb-5 text-sm text-muted">Define cuánto pesa cada variable y desde qué puntaje un deudor se considera de alto riesgo. Cada cambio queda en la auditoría.</p>
      {error && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Alert>No se pudieron cargar los parámetros del score. {error}</Alert>
          <Button variant="outline" size="sm" onClick={() => (setError(''), setIntento((n) => n + 1))}>
            Reintentar
          </Button>
        </div>
      )}
      {!parametros && !error && (
        <div role="status" aria-label="Cargando los parámetros del score" className="flex justify-center p-12">
          <Spinner className="size-6" />
        </div>
      )}
      {parametros && (
        <>
          <Formulario key={JSON.stringify(parametros)} parametros={parametros} onGuardado={() => setIntento((n) => n + 1)} />
          <Historial historial={historial} />
        </>
      )}
    </>
  )
}

function Formulario({ parametros, onGuardado }) {
  const toast = useToast()
  const idSuma = useId()
  const [vistaPrevia, setVistaPrevia] = useState(null) // { altoRiesgo, altoRiesgoActual } | null
  const form = useFormulario({
    valoresIniciales: aValores(parametros.pesos, parametros.umbral),
    orden: [...VARIABLES_SCORE.map((v) => v.clave), 'umbral'],
    validar: validarParametros,
    traducirErrores: mapScoreFieldErrors,
    onSubmit: async (v) => {
      const nuevos = aParametros(v)
      const iguales = nuevos.umbral === parametros.umbral && VARIABLES_SCORE.every(({ clave }) => nuevos.pesos[clave] === parametros.pesos[clave])
      if (iguales) {
        toast.success('No hubo cambios por guardar.')
        return
      }
      await saveScoreParams(nuevos)
      const { altoRiesgo } = await simulateScoreParams(nuevos)
      toast.success(`Parámetros guardados: ${plural(altoRiesgo, 'deudor queda', 'deudores quedan')} en alto riesgo.`)
      onGuardado()
    },
  })
  const { valores } = form
  const suma = VARIABLES_SCORE.reduce((s, { clave }) => s + (Number(valores[clave]) || 0), 0)
  const validos = Object.keys(validarParametros(valores)).length === 0

  // Vista previa: cuántos deudores quedarían en alto riesgo con lo que está escrito (sin guardar).
  const clave = JSON.stringify(valores)
  useEffect(() => {
    if (!validos) return undefined
    let cancelado = false
    const t = setTimeout(() => {
      simulateScoreParams(aParametros(JSON.parse(clave))).then(
        (r) => !cancelado && setVistaPrevia({ ...r, clave }),
        () => !cancelado && setVistaPrevia(null),
      )
    }, ESPERA_VISTA_PREVIA_MS)
    return () => {
      cancelado = true
      clearTimeout(t)
    }
  }, [clave, validos])

  const restaurar = () => {
    for (const { clave: c } of VARIABLES_SCORE) form.setValor(c, String(PESOS_INICIALES[c]))
    form.setValor('umbral', String(UMBRAL_INICIAL))
  }

  return (
    <Card as="form" {...form.formProps} aria-label="Parámetros del score" className="mb-6 p-6">
      <h2 className="mb-3 font-semibold">Ponderaciones</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {VARIABLES_SCORE.map((v) => (
          <div key={v.clave}>
            <Input label={`${v.nombre} (%)`} type="number" min={0} max={100} step={1} inputMode="numeric" describedBy={`${v.clave}-ayuda`} {...form.campo(v.clave)} />
            <p id={`${v.clave}-ayuda`} className="mt-1 text-xs text-muted">
              {v.ayuda}
            </p>
          </div>
        ))}
      </div>
      <div className="mt-3.5" aria-live="polite" id={idSuma}>
        <Badge tone={suma === 100 ? 'ok' : 'error'}>Suma de las ponderaciones: {suma} %</Badge>
      </div>
      {form.errores.suma && (
        <p role="alert" className="mt-1.5 text-[13px] font-medium text-error-d">
          {form.errores.suma}
        </p>
      )}
      <h2 className="mt-6 mb-3 font-semibold">Umbral de alto riesgo</h2>
      <Input className="max-w-64" label="Score mínimo (1 a 100)" type="number" min={1} max={100} step={1} inputMode="numeric" {...form.campo('umbral')} />
      <p className="mt-4 rounded-lg bg-slate-50 p-3 text-[13px]" aria-live="polite">
        {validos && vistaPrevia?.clave === clave ? (
          <>
            Con estos parámetros quedarían <b>{plural(vistaPrevia.altoRiesgo, 'deudor', 'deudores')}</b> en alto riesgo (hoy hay {vistaPrevia.altoRiesgoActual}).
          </>
        ) : validos ? (
          'Calculando cuántos deudores quedarían en alto riesgo…'
        ) : (
          'Ajusta las ponderaciones para que sumen 100 % y el umbral entre 1 y 100.'
        )}
      </p>
      {form.errorGeneral && (
        <div className="mt-3">
          <Alert>{form.errorGeneral}</Alert>
        </div>
      )}
      <div className="mt-4 flex flex-wrap justify-end gap-2.5">
        <Button type="button" variant="ghost" onClick={restaurar}>
          Restaurar valores iniciales
        </Button>
        <Button type="submit" loading={form.enviando}>
          Guardar parámetros
        </Button>
      </div>
    </Card>
  )
}

function Historial({ historial }) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-3 font-hd text-lg font-bold">
        Cambios anteriores
      </h2>
      <Card className="overflow-hidden">
        {!historial?.length ? (
          <EmptyState>Aún no hay cambios.</EmptyState>
        ) : (
          <Table compact caption="Cambios anteriores de los parámetros del score">
            <thead>
              <tr>
                <th scope="col">Fecha y hora</th>
                <th scope="col">Usuario</th>
                <th scope="col">Parámetros</th>
              </tr>
            </thead>
            <tbody>
              {historial.map((h, i) => (
                <tr key={`${h.fecha.getTime()}-${i}`}>
                  <td className="font-mono whitespace-nowrap">{formatearFechaHora(h.fecha)}</td>
                  <td className="whitespace-nowrap">{h.usuario}</td>
                  <td>{h.detalle}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </section>
  )
}
