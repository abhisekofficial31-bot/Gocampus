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
      <div className="pay-card">
        <div className="pay-to">
          <span className="pay-av">{initials}</span>
          <div><small>Paying</small><b>{name}</b></div>
        </div>
        <div className="pay-amt"><span>₹</span>{gig.budget}</div>
        <div className="pay-row"><span>For</span><b>{gig.title}</b></div>
        <div className="pay-row"><span>Method</span><b>UPI</b></div>
      </div>
      <a className="btn btn-primary btn-block pay-go" href={href}>Pay ₹{gig.budget}</a>
      <p className="pay-note">🔒 Opens your phone's UPI app with the amount and receiver already filled in.</p>
      <button className="btn btn-ghost btn-block" onClick={onClose}>Not now</button>
    </Sheet>
  );
}
