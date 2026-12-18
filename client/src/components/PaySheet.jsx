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
  return (
    <Sheet label="Pay your helper" onClose={onClose}>
      <div className="sheet-center">
        <Mascot size={92} color={CREW.yellow} mood="happy" />
        <h2>Pay {gig.acceptedBy?.name || 'your helper'}</h2>
        <p className="premium-price"><b>₹{gig.budget}</b> for {gig.title}</p>
        <p>Pick your payment app. The amount and the UPI ID are filled in for you.</p>
        <div className="pay-apps">
          {APPS(gig.payTo, gig.budget, `GoCampus ${gig.title}`).map(([name, href]) => (
            <a key={name} className="btn btn-primary btn-block" href={href}>{name}</a>
          ))}
        </div>
        <button className="btn btn-ghost btn-block" onClick={onClose}>Close</button>
      </div>
    </Sheet>
  );
}
