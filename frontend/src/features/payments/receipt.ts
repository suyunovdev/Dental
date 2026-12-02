import dayjs from '@/lib/dayjs';
import type { Receipt } from '@/api/payments';
import { formatPhone } from '@/lib/format';
import { PAYMENT_METHOD_MAP } from '@/lib/labels';

const money = (n: number) => `${n.toLocaleString('ru-RU').replace(/[\s,]/g, ' ')} so'm`;
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

/**
 * 80 mm chek (T-50, 4-band): yashirin iframe ichida chop etiladi.
 * Hamma matn esc() orqali — bemor ismi yoki xizmat nomidagi HTML ishlamaydi.
 */
export function receiptHtml(r: Receipt): string {
  const lines = r.lines
    .map(
      (
        l,
      ) => `<tr><td colspan="2">${esc(l.name)}${l.toothNumber ? ` (tish ${l.toothNumber})` : ''}</td></tr>
        <tr><td class="muted">${l.quantity} × ${money(l.unitPrice)}</td><td class="r">${money(l.amount)}</td></tr>`,
    )
    .join('');
  const refund = r.type === 'REFUND';
  return `<!doctype html><html><head><meta charset="utf-8"><title>Chek ${esc(r.receiptNo)}</title>
<style>
  @page { size: 80mm auto; margin: 0 }
  * { box-sizing: border-box }
  body { width: 72mm; margin: 0 auto; padding: 4mm 0; font: 12px/1.35 'Courier New', monospace; color: #000 }
  h1 { font-size: 14px; text-align: center; margin: 0 0 2px }
  .c { text-align: center } .r { text-align: right; white-space: nowrap } .muted { color: #000 }
  table { width: 100%; border-collapse: collapse } td { padding: 1px 0; vertical-align: top }
  hr { border: 0; border-top: 1px dashed #000; margin: 6px 0 }
  .big td { font-weight: bold; font-size: 13px }
</style></head><body>
  <h1>${esc(r.clinicName)}</h1>
  <div class="c">${esc(formatPhone(r.clinicPhone) || r.clinicPhone)}</div>
  <hr>
  <table>
    <tr><td>${refund ? 'Qaytarish' : 'Chek'} №</td><td class="r">${esc(r.receiptNo)}</td></tr>
    <tr><td>Sana</td><td class="r">${dayjs(r.createdAt).format('DD.MM.YYYY HH:mm')}</td></tr>
    <tr><td>Bemor</td><td class="r">${esc(r.patient)}</td></tr>
    <tr><td>Shifokor</td><td class="r">${esc(r.doctor)}</td></tr>
    <tr><td>Kassir</td><td class="r">${esc(r.cashier)}</td></tr>
  </table>
  <hr>
  <table>${lines}</table>
  <hr>
  <table>
    <tr><td>Jami</td><td class="r">${money(r.subtotal)}</td></tr>
    ${r.discountAmount ? `<tr><td>Chegirma</td><td class="r">−${money(r.discountAmount)}</td></tr>` : ''}
    <tr><td>To'lanadi</td><td class="r">${money(r.total)}</td></tr>
    <tr class="big"><td>${refund ? 'Qaytarildi' : "To'landi"}</td><td class="r">${money(Math.abs(r.paidNow))}</td></tr>
    <tr><td>Usul</td><td class="r">${esc(PAYMENT_METHOD_MAP[r.method].label)}</td></tr>
    <tr><td>Jami to'langan</td><td class="r">${money(r.paidTotal)}</td></tr>
    <tr class="big"><td>Qarz</td><td class="r">${money(r.debtLeft)}</td></tr>
  </table>
  <hr>
  <div class="c">Ichki kvitansiya — fiskal chek emas</div>
  <div class="c">Salomat bo'ling!</div>
</body></html>`;
}

/** Yashirin iframe orqali chop etish (brauzer "PDF'ga saqlash"ni ham taklif qiladi) */
export function printReceipt(r: Receipt): void {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  Object.assign(iframe.style, {
    position: 'fixed',
    right: '0',
    bottom: '0',
    width: '0',
    height: '0',
    border: '0',
  });
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument!;
  doc.open();
  doc.write(receiptHtml(r));
  doc.close();
  const done = () => setTimeout(() => iframe.remove(), 1000);
  iframe.contentWindow!.addEventListener('afterprint', done);
  setTimeout(() => {
    iframe.contentWindow!.focus();
    iframe.contentWindow!.print();
    setTimeout(done, 60_000);
  }, 100);
}
