export const escaparCSV = (val: string | number | boolean, separator = ';'): string => {
  let str = String(val).normalize('NFC')
  if (/^[\s]*[=+\-@\t\r]/.test(str)) str = `'${str}`
  if (str.includes(separator) || str.includes('"') || /[\r\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`
  return str
}
