import JSZip from 'jszip'

function valueForCell(value) {
  if (value == null) return ''
  if (value instanceof Date) return value.toLocaleString()
  return String(value)
}

function safeSpreadsheetValue(value) {
  const text = valueForCell(value)
  return /^[\t\r ]*[=+\-@]/.test(text) ? `'${text}` : text
}

function escapeCsv(value) {
  return `"${safeSpreadsheetValue(value).replaceAll('"', '""')}"`
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function xmlEscape(value) {
  return valueForCell(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function columnName(index) {
  let name = ''
  let remainder = index + 1
  while (remainder > 0) {
    const digit = (remainder - 1) % 26
    name = String.fromCharCode(65 + digit) + name
    remainder = Math.floor((remainder - 1) / 26)
  }
  return name
}

function safeFilename(filename) {
  const name = filename.trim().replace(/\.([^.]+)$/, '')
  const cleaned = name.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
  return cleaned || 'workspace-export'
}

export function createCsvBlob(columns, rows) {
  const lines = [
    columns.map(({ label }) => escapeCsv(label)).join(','),
    ...rows.map((row) => columns.map(({ key }) => escapeCsv(row[key])).join(',')),
  ]
  return new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
}

export async function createXlsxBlob(columns, rows, title) {
  const zip = new JSZip()
  const allRows = [
    columns.map(({ label }) => label),
    ...rows.map((row) => columns.map(({ key }) => row[key])),
  ]
  const rowXml = allRows.map((row, rowIndex) => {
    const cells = row.map((value, columnIndex) => {
      const address = `${columnName(columnIndex)}${rowIndex + 1}`
      if (typeof value === 'number' && Number.isFinite(value)) {
        return `<c r="${address}"><v>${value}</v></c>`
      }
      if (typeof value === 'boolean') {
        return `<c r="${address}" t="b"><v>${value ? 1 : 0}</v></c>`
      }
      return `<c r="${address}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`
    }).join('')
    return `<row r="${rowIndex + 1}">${cells}</row>`
  }).join('')
  const lastCell = `${columnName(Math.max(0, columns.length - 1))}${Math.max(1, allRows.length)}`

  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`)
  zip.folder('_rels').file('.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`)
  zip.folder('xl').file('workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="${xmlEscape(safeFilename(title).slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`)
  zip.folder('xl').folder('_rels').file('workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`)
  zip.folder('xl').folder('worksheets').file('sheet1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:${lastCell}"/>
  <sheetData>${rowXml}</sheetData>
</worksheet>`)

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

function escapeHtml(value) {
  return valueForCell(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function printPdfReport(title, columns, rows, targetWindow) {
  const printWindow = targetWindow ?? window.open('', '_blank')
  if (!printWindow) {
    throw new Error('The PDF report window was blocked. Allow pop-ups and try again.')
  }
  printWindow.opener = null
  const tableHead = columns.map(({ label }) => `<th>${escapeHtml(label)}</th>`).join('')
  const tableRows = rows.map((row) => (
    `<tr>${columns.map(({ key }) => `<td>${escapeHtml(row[key])}</td>`).join('')}</tr>`
  )).join('')
  printWindow.document.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: landscape; margin: 14mm; }
    body { color: #23352b; font: 12px/1.45 Arial, "Noto Sans CJK TC", sans-serif; }
    h1 { font-size: 20px; margin: 0 0 5px; }
    p { color: #66766d; margin: 0 0 16px; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #dfe6e1; padding: 7px; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
    th { background: #edf4ef; color: #34493d; }
    tr { break-inside: avoid; }
    thead { display: table-header-group; }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <p>${rows.length} record${rows.length === 1 ? '' : 's'} · Generated ${escapeHtml(new Date().toLocaleString())}</p>
  <table><thead><tr>${tableHead}</tr></thead><tbody>${tableRows || `<tr><td colspan="${columns.length}">No records in the current view.</td></tr>`}</tbody></table>
  <script>window.addEventListener('load', () => window.setTimeout(() => window.print(), 250));</script>
</body>
</html>`)
  printWindow.document.close()
}

export async function exportRecords(format, { title, filename, columns, rows, printWindow }) {
  const baseName = safeFilename(filename)
  if (format === 'csv') {
    downloadBlob(createCsvBlob(columns, rows), `${baseName}.csv`)
    return
  }
  if (format === 'xlsx') {
    const blob = await createXlsxBlob(columns, rows, title)
    downloadBlob(blob, `${baseName}.xlsx`)
    return
  }
  if (format === 'pdf') {
    printPdfReport(title, columns, rows, printWindow)
    return
  }
  throw new Error(`Unsupported export format: ${format}`)
}

export function parseCsv(text) {
  const input = text.replace(/^\uFEFF/, '')
  const records = []
  let record = []
  let field = ''
  let quoted = false

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index]
    if (quoted) {
      if (character === '"' && input[index + 1] === '"') {
        field += '"'
        index += 1
      } else if (character === '"') {
        quoted = false
      } else {
        field += character
      }
    } else if (character === '"' && field === '') {
      quoted = true
    } else if (character === ',') {
      record.push(field)
      field = ''
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && input[index + 1] === '\n') index += 1
      record.push(field)
      if (record.some((value) => value !== '')) records.push(record)
      record = []
      field = ''
    } else {
      field += character
    }
  }

  if (field !== '' || record.length) {
    record.push(field)
    if (record.some((value) => value !== '')) records.push(record)
  }

  const headers = records.shift() ?? []
  return {
    columns: headers.map((label, index) => ({ key: `column_${index}`, label })),
    rows: records.map((values) => Object.fromEntries(
      headers.map((_, index) => [`column_${index}`, values[index] ?? '']),
    )),
  }
}
