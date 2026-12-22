/** One cell. A text that starts like a formula gets a quote in front, so a spreadsheet doesn't run what an agent wrote. */
const cell = (value: string): string => {
  const safe = /^[=+\-@\t\r]/.test(value) && !/^-?\d+(\.\d+)?$/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** The mark at the start tells Excel it's UTF-8. */
export const toCsv = (rows: string[][]): string => `\uFEFF${rows.map(row => row.map(cell).join(',')).join('\r\n')}\r\n`
