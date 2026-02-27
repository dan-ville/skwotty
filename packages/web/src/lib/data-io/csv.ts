/**
 * Minimal CSV parser/generator supporting RFC 4180 (quoted fields, embedded commas/newlines).
 * Works for both CSV (comma) and TSV (tab) by parameterizing the delimiter.
 */

export function parseCSV(text: string, delimiter = ","): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let inQuotes = false
  let i = 0

  while (i < text.length) {
    const ch = text[i]

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          field += '"'
          i += 2
        } else {
          inQuotes = false
          i++
        }
      } else {
        field += ch
        i++
      }
    } else {
      if (ch === '"') {
        inQuotes = true
        i++
      } else if (ch === delimiter) {
        row.push(field)
        field = ""
        i++
      } else if (ch === "\r") {
        i++
      } else if (ch === "\n") {
        row.push(field)
        field = ""
        if (row.length > 1 || row[0] !== "") rows.push(row)
        row = []
        i++
      } else {
        field += ch
        i++
      }
    }
  }

  if (field !== "" || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows
}

function escapeField(value: string, delimiter: string): string {
  if (value.includes(delimiter) || value.includes('"') || value.includes("\n")) {
    return '"' + value.replace(/"/g, '""') + '"'
  }
  return value
}

export function generateCSV(
  headers: string[],
  rows: (string | number | null | undefined)[][],
  delimiter = ",",
): string {
  const lines: string[] = []
  lines.push(headers.map((h) => escapeField(h, delimiter)).join(delimiter))
  for (const row of rows) {
    lines.push(row.map((v) => escapeField(String(v ?? ""), delimiter)).join(delimiter))
  }
  return lines.join("\n")
}
