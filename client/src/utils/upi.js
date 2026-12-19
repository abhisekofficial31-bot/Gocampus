// Same checks as the server, so the helper sees a clear answer straight after scanning. The server checks again.
const UPI_ID = /^[a-zA-Z0-9][a-zA-Z0-9.\-_]{1,255}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;
export function parseUpi(raw) {
  const m = /^upi:\/\/pay\?(.+)$/i.exec(String(raw || '').trim());
  if (!m) return { error: 'That is not a UPI payment QR code.' };
  const p = {};
  for (const [k, v] of new URLSearchParams(m[1])) if (!(k.toLowerCase() in p)) p[k.toLowerCase()] = v.trim();
  if (!UPI_ID.test(p.pa || '')) return { error: 'The UPI ID in this QR code is not valid.' };
  if ((p.cu || 'INR').toUpperCase() !== 'INR') return { error: 'Only rupee (INR) payments are supported.' };
  let amount = null;
  if (p.am) {
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(p.am) || Number(p.am) <= 0) return { error: 'The amount in this QR code is not valid.' };
    amount = Number(p.am);
  }
  return { upi: p.pa, name: (p.pn || p.pa.split('@')[0]).slice(0, 60), amount, raw: String(raw).trim() };
}
export const rupees = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
