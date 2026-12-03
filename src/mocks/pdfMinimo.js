// PDF mínimo (una o varias páginas de texto con Helvetica) para los reportes complementarios del backend
// simulado (RF33). Solo lo usan los mocks: el backend real lo arma con su librería de PDF.
const LINEAS_POR_PAGINA = 48

// Texto en WinAnsi (Latin-1) con los caracteres especiales del PDF escapados.
const BARRA = String.fromCharCode(92)
const escapar = (texto) =>
  String(texto)
    .replace(/[^ -ÿ]/g, '?')
    .replaceAll(BARRA, BARRA + BARRA)
    .replaceAll('(', BARRA + '(')
    .replaceAll(')', BARRA + ')')

// titulo: texto; lineas: arreglo de textos. Devuelve los bytes del PDF.
export function documentoPdf(titulo, lineas) {
  const paginas = []
  const todas = [titulo, '', ...lineas]
  for (let i = 0; i < todas.length; i += LINEAS_POR_PAGINA) paginas.push(todas.slice(i, i + LINEAS_POR_PAGINA))
  if (!paginas.length) paginas.push([titulo])

  const objetos = [] // contenido de cada objeto, en orden (el número es la posición + 1)
  const n = (i) => i + 1
  // 1: catálogo, 2: páginas, 3: fuente; después, por página: la página y su contenido.
  const kids = paginas.map((_, i) => `${n(3 + i * 2)} 0 R`).join(' ')
  objetos.push('<< /Type /Catalog /Pages 2 0 R >>')
  objetos.push(`<< /Type /Pages /Kids [${kids}] /Count ${paginas.length} >>`)
  objetos.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
  paginas.forEach((pagina, i) => {
    const texto = pagina.map((l, j) => `${j === 0 ? '' : '0 -15 Td '}(${escapar(l)}) Tj`).join('\n')
    const flujo = `BT /F1 ${i === 0 ? 11 : 10} Tf 40 800 Td\n${texto}\nET`
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${n(4 + i * 2)} 0 R >>`)
    objetos.push(`<< /Length ${flujo.length} >>\nstream\n${flujo}\nendstream`)
  })

  let salida = '%PDF-1.4\n'
  const posiciones = []
  objetos.forEach((contenido, i) => {
    posiciones.push(salida.length)
    salida += `${i + 1} 0 obj\n${contenido}\nendobj\n`
  })
  const inicioXref = salida.length
  salida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posiciones.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`
  salida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`
  return Uint8Array.from(salida, (c) => c.charCodeAt(0) & 0xff)
}
