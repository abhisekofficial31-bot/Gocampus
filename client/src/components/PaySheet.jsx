import '@fontsource-variable/plus-jakarta-sans';
import Sheet from './Sheet';
import { Mascot, CREW } from './Crew';

// Each button opens that payment app with the helper's UPI ID and the amount already filled in.
// The ID is inside the link only; it is never written on the screen.
const q = (p, amount, note) => `pa=${encodeURIComponent(p.upi)}&pn=${encodeURIComponent(p.name)}&am=${amount}.00&cu=INR&tn=${encodeURIComponent(note.slice(0, 40))}`;
export const APPS = (p, amount, note) => [
  ['Any UPI app', `upi://pay?${q(p, amount, note)}`],
  ['PhonePe', `phonepe://pay?${q(p, amount, note)}`],
  ['Google Pay', `tez://upi/pay?${q(p, amount, note)}`],
  ['Paytm', `paytmmp://pay?${q(p, amount, note)}`],
  ['BHIM', `upi://pay?${q(p, amount, note)}`],
];

export default function PaySheet({ gig, onClose }) {
  const name = gig.acceptedBy?.name || 'Your helper';
  const initials = name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const href = APPS(gig.payTo, gig.budget, `GoCampus ${gig.title}`)[0][1];
  return (
    <Sheet label="Pay your helper" onClose={onClose}>
      <div className="pay-wrap">
        <div className="pay-card">
          <div className="pay-to">
            <span className="pay-av">{initials}</span>
            <div><small>Paying</small><b>{name}</b></div>
            <span className="pay-chip">Helper ✓</span>
          </div>
          <div className="pay-amt"><sup>₹</sup>{gig.budget}</div>
          <div className="pay-row"><span>For</span><b>{gig.title}</b></div>
          <div className="pay-row"><span>Method</span><b>UPI</b></div>
        </div>
        <a className="pay-go" href={href}>Pay ₹{gig.budget}</a>
        <p className="pay-note">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></svg>
          Opens your UPI app with details filled in
        </p>
        <button type="button" className="pay-later" onClick={onClose}>Not now</button>
      </div>
    </Sheet>
  );
}
