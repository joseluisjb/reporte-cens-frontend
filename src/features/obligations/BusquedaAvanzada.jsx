// «Búsqueda avanzada» de la pantalla 9 (Iteración 3, RF32 y RF42): meses de corte, número de obligación,
// NIT o cédula del titular, semáforo y rango del score. Se combina con los filtros rápidos (estado, cuotas
// en mora, búsqueda) y se aplica al pulsar «Aplicar». Los valores salen de la URL; la identificación, del
// estado de la página (no va en la URL por ser un dato personal).
import { useId, useState } from 'react'
import { Alert, Button, Card, Icon, Input, Select } from '../../components/ui'
import { useFormulario } from '../../lib/useFormulario'
import { SEMAFORO } from '../score/semaforo'
import { aParamsBusqueda, BUSQUEDA_VACIA, CAMPOS_BUSQUEDA, hayBusquedaAvanzada, LARGO_MAXIMO_IDENTIFICACION, LARGO_MAXIMO_NUMERO, validarBusqueda } from './obligationsValidation'

const aValores = (filtros, identificacion) => ({
  mesDesde: filtros.mesDesde,
  mesHasta: filtros.mesHasta,
  numero: filtros.numero,
  identificacion,
  semaforo: filtros.semaforo,
  scoreMin: filtros.scoreMin == null ? '' : String(filtros.scoreMin),
  scoreMax: filtros.scoreMax == null ? '' : String(filtros.scoreMax),
})

// Cuántos campos de la búsqueda avanzada están en uso (para el resumen con el panel cerrado).
const contarActivos = (valores) => CAMPOS_BUSQUEDA.filter((c) => String(valores[c]).trim() !== '').length

export default function BusquedaAvanzada({ filtros, identificacion, onAplicar }) {
  const idPanel = useId()
  const activa = hayBusquedaAvanzada(filtros, identificacion)
  const [abierta, setAbierta] = useState(activa)
  const valores = aValores(filtros, identificacion)
  const activos = contarActivos(valores)
  // El formulario se vuelve a montar si los filtros cambian por fuera (atrás del navegador o el dashboard).
  const clave = JSON.stringify(valores)

  return (
    <Card as="section" aria-label="Búsqueda avanzada" className="mb-3.5">
      <button
        type="button"
        aria-expanded={abierta}
        aria-controls={idPanel}
        onClick={() => setAbierta((v) => !v)}
        className="flex w-full cursor-pointer items-center gap-2.5 px-5 py-3.5 text-left"
      >
        <Icon name="search" size={18} />
        <span className="font-semibold">Búsqueda avanzada</span>
        {activos > 0 && <span className="text-[13px] text-muted">· {activos === 1 ? '1 filtro en uso' : `${activos} filtros en uso`}</span>}
        <Icon name="chevron" size={16} className={abierta ? 'ml-auto rotate-180' : 'ml-auto'} />
      </button>
      {abierta && (
        <div id={idPanel} className="border-t border-slate-100 px-5 pt-4 pb-5">
          <Formulario key={clave} valoresIniciales={valores} onAplicar={onAplicar} />
        </div>
      )}
    </Card>
  )
}

function Formulario({ valoresIniciales, onAplicar }) {
  const form = useFormulario({
    valoresIniciales,
    validar: validarBusqueda,
    onSubmit: async (v) => onAplicar(aParamsBusqueda(v)),
  })
  const limpiar = () => onAplicar(aParamsBusqueda(BUSQUEDA_VACIA))

  return (
    <form {...form.formProps} aria-label="Filtros de la búsqueda avanzada">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Input label="Mes de corte desde" type="month" placeholder="AAAA-MM" {...form.campo('mesDesde')} />
        <Input label="Mes de corte hasta" type="month" placeholder="AAAA-MM" {...form.campo('mesHasta')} />
        <Input label="Número de obligación" maxLength={LARGO_MAXIMO_NUMERO} placeholder="Ej.: 2257-4156" autoComplete="off" {...form.campo('numero')} />
        <Input
          label="NIT o cédula del titular"
          maxLength={LARGO_MAXIMO_IDENTIFICACION}
          inputMode="numeric"
          autoComplete="off"
          placeholder="Completo o una parte"
          {...form.campo('identificacion')}
        />
        <Select label="Semáforo del score" {...form.campo('semaforo')}>
          <option value="">Todos</option>
          {Object.entries(SEMAFORO).map(([valor, { texto, rango }]) => (
            <option key={valor} value={valor}>
              {texto} ({rango})
            </option>
          ))}
        </Select>
        <Input label="Score mínimo" inputMode="decimal" placeholder="0" {...form.campo('scoreMin')} />
        <Input label="Score máximo" inputMode="decimal" placeholder="100" {...form.campo('scoreMax')} />
      </div>
      <p className="mt-3 text-xs text-muted">El NIT o la cédula se buscan completos en el sistema, pero siempre se muestran ocultos salvo los últimos 4 dígitos.</p>
      {form.errorGeneral && (
        <div className="mt-3">
          <Alert>{form.errorGeneral}</Alert>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={form.enviando}>
          Aplicar
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={limpiar}>
          Limpiar
        </Button>
      </div>
    </form>
  )
}
