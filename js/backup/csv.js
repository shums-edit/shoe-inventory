// Builds CSV text that opens correctly in Excel.

const cell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s)
    ? `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"`
    : s;
};

export const toCsv = (head, rows) =>
  '\ufeff' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
