import ExcelJS from 'exceljs';

export type XlsxColumnType = 'text' | 'money' | 'int' | 'date' | 'datetime';
export interface XlsxColumn<T> {
  header: string;
  width?: number;
  type?: XlsxColumnType;
  value: (row: T) => string | number | Date | null;
}

const NUM_FMT: Partial<Record<XlsxColumnType, string>> = {
  money: '#,##0',
  int: '0',
  date: 'dd.mm.yyyy',
  datetime: 'dd.mm.yyyy hh:mm',
};

/**
 * Umumiy Excel yordamchi (TZ T-49, 4-band): qalin sarlavha, pul ustunlari son formatida (#,##0),
 * sana formati, ustun kengliklari, oxirida "Jami" qatori.
 */
export async function buildXlsx<T>(opts: {
  sheet: string;
  title?: string;
  columns: XlsxColumn<T>[];
  rows: T[];
  totals?: (string | number | null)[];
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.created = new Date();
  const ws = wb.addWorksheet(opts.sheet.slice(0, 31));
  let headerRow = 1;
  if (opts.title) {
    ws.addRow([opts.title]).font = { bold: true, size: 13 };
    ws.addRow([]);
    headerRow = 3;
  }
  const header = ws.addRow(opts.columns.map((c) => c.header));
  header.font = { bold: true };
  header.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF3F4F6' },
  };
  ws.views = [{ state: 'frozen', ySplit: headerRow }];
  opts.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = c.width ?? Math.max(12, c.header.length + 2);
    const fmt = c.type && NUM_FMT[c.type];
    if (fmt) col.numFmt = fmt;
  });
  for (const r of opts.rows) ws.addRow(opts.columns.map((c) => c.value(r)));
  if (opts.totals) {
    const t = ws.addRow(opts.totals);
    t.font = { bold: true };
    t.border = { top: { style: 'thin' } };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
