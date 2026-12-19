// Reads a UPI payment link (the text inside a shop's UPI QR code) and checks every field. The phone's scan is never trusted; the server reads the text again.
const UPI_ID = /^[a-zA-Z0-9][a-zA-Z0-9.\-_]{1,255}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;
const KEEP = new Set(['pa', 'pn', 'cu', 'tn', 'tr', 'mc', 'mode', 'orgid', 'purpose', 'sign', 'url', 'mid', 'msid', 'mtid', 'tid']);
exports.validUpiId = (s) => typeof s === 'string' && UPI_ID.test(s);

exports.parse = (raw) => {
  if (typeof raw !== 'string') return { error: 'That is not a UPI QR code.' };
  const text = raw.trim();
  if (text.length > 700) return { error: 'That QR code is too long to be a UPI code.' };
  const m = /^upi:\/\/pay\?(.+)$/i.exec(text);
  if (!m) return { error: 'That is not a UPI payment QR code.' };
  const p = {};
  for (const [k, v] of new URLSearchParams(m[1])) if (!(k.toLowerCase() in p)) p[k.toLowerCase()] = v.trim();
  if (!exports.validUpiId(p.pa)) return { error: 'The UPI ID in this QR code is not valid.' };
  const cu = (p.cu || 'INR').toUpperCase();
  if (cu !== 'INR') return { error: 'Only rupee (INR) payments are supported.' };
  let amountPaise = null;
  if (p.am !== undefined && p.am !== '') {
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(p.am) || Number(p.am) <= 0) return { error: 'The amount in this QR code is not valid.' };
    amountPaise = Math.round(Number(p.am) * 100);
  }
  const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').slice(0, n);
  // keep the shop's own parameters (its signature, mode, org id...) so UPI apps can recognise a real shop QR
  const keep = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (KEEP.has(k) && v && v.length <= 300 && k !== 'am') keep.set(k, v);
  return {
    qrQuery: keep.toString(),
    upi: p.pa, name: clean(p.pn, 60) || p.pa.split('@')[0], amountPaise, currency: 'INR',
    ref: /^[A-Za-z0-9\-_.]{1,35}$/.test(p.tr || '') ? p.tr : '', mc: /^\d{4}$/.test(p.mc || '') ? p.mc : '',
  };
};
exports.MIN_PAISE = 100; // Rs 1
exports.MAX_PAISE = 1000000; // Rs 10,000

// The links the customer's UPI apps open; amount and receiver are filled in.
// Android shows its own app chooser for upi://. iPhone has none, and WhatsApp grabs upi://, so each app also has its own link.
const BASES = { upi: 'upi://pay', phonepe: 'phonepe://pay', gpay: 'gpay://upi/pay', paytm: 'paytmmp://pay' };
exports.links = (r) => {
  // start from the shop's own QR parameters; only the amount is added (a signed shop QR is never edited otherwise)
  const q = new URLSearchParams(r.qrQuery || '');
  if (!q.get('pa')) q.set('pa', r.merchantUpi);
  if (!q.get('pn')) q.set('pn', r.merchantName);
  q.set('am', (r.amountPaise / 100).toFixed(2));
  q.set('cu', 'INR');
  if (!q.get('sign') && !q.get('tn')) q.set('tn', `GoCampus ${r.requestId}`);
  const tail = q.toString().replace(/\+/g, '%20');
  return Object.fromEntries(Object.entries(BASES).map(([k, b]) => [k, `${b}?${tail}`]));
};
exports.link = (r) => exports.links(r).upi;
