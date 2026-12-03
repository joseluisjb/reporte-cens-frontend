// Libro de Excel (.xlsx) mínimo para la exportación del backend simulado (RF33). Solo lo usan los mocks: el
// backend real lo arma con openpyxl. Una hoja, textos en línea (inlineStr) y números; el ZIP va sin
// compresión (método 0), que Excel y LibreOffice abren sin problema.
const codificar = (texto) => new TextEncoder().encode(texto)

const TABLA_CRC = (() => {
  const tabla = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    tabla[n] = c >>> 0
  }
  return tabla
})()

function crc32(bytes) {
  let crc = 0xffffffff
  for (const byte of bytes) crc = TABLA_CRC[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

// ZIP sin compresión: [{ nombre, bytes }] → Uint8Array.
function zip(archivos) {
  const partes = []
  const central = []
  let desplazamiento = 0
  for (const { nombre, bytes } of archivos) {
    const nombreBytes = codificar(nombre)
    const crc = crc32(bytes)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, bytes.length, true)
    local.setUint32(22, bytes.length, true)
    local.setUint16(26, nombreBytes.length, true)
    partes.push(new Uint8Array(local.buffer), nombreBytes, bytes)

    const entrada = new DataView(new ArrayBuffer(46))
    entrada.setUint32(0, 0x02014b50, true)
    entrada.setUint16(4, 20, true)
    entrada.setUint16(6, 20, true)
    entrada.setUint32(16, crc, true)
    entrada.setUint32(20, bytes.length, true)
    entrada.setUint32(24, bytes.length, true)
    entrada.setUint16(28, nombreBytes.length, true)
    entrada.setUint32(42, desplazamiento, true)
    central.push(new Uint8Array(entrada.buffer), nombreBytes)
    desplazamiento += 30 + nombreBytes.length + bytes.length
  }
  const largoCentral = central.reduce((suma, p) => suma + p.length, 0)
  const fin = new DataView(new ArrayBuffer(22))
  fin.setUint32(0, 0x06054b50, true)
  fin.setUint16(8, archivos.length, true)
  fin.setUint16(10, archivos.length, true)
  fin.setUint32(12, largoCentral, true)
  fin.setUint32(16, desplazamiento, true)
  const todo = [...partes, ...central, new Uint8Array(fin.buffer)]
  const salida = new Uint8Array(todo.reduce((suma, p) => suma + p.length, 0))
  let i = 0
  for (const p of todo) {
    salida.set(p, i)
    i += p.length
  }
  return salida
}

const escaparXml = (texto) => String(texto).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

// A, B, … Z, AA…
const columna = (i) => (i < 26 ? String.fromCharCode(65 + i) : columna(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)))

function celda(valor, fila, col) {
  const ref = `${columna(col)}${fila}`
  if (valor === null || valor === undefined || valor === '') return `<c r="${ref}"/>`
  if (typeof valor === 'number') return `<c r="${ref}"><v>${valor}</v></c>`
  return `<c r="${ref}" t="inlineStr"><is><t>${escaparXml(valor)}</t></is></c>`
}

// filas: arreglo de arreglos (la primera, los encabezados). Devuelve los bytes del .xlsx.
export function libroXlsx(filas, nombreHoja = 'Obligaciones') {
  const hoja = filas.map((fila, i) => `<row r="${i + 1}">${fila.map((v, j) => celda(v, i + 1, j)).join('')}</row>`).join('')
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  return zip([
    {
      nombre: '[Content_Types].xml',
      bytes: codificar(
        `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
      ),
    },
    {
      nombre: '_rels/.rels',
      bytes: codificar(
        `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      ),
    },
    {
      nombre: 'xl/workbook.xml',
      bytes: codificar(
        `${xml}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escaparXml(nombreHoja)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      ),
    },
    {
      nombre: 'xl/_rels/workbook.xml.rels',
      bytes: codificar(
        `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
      ),
    },
    {
      nombre: 'xl/worksheets/sheet1.xml',
      bytes: codificar(`${xml}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${hoja}</sheetData></worksheet>`),
    },
  ])
}
