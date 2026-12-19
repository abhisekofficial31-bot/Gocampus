import { Link } from 'react-router-dom';

const EMAIL = import.meta.env.VITE_SUPPORT_EMAIL || 'support@example.com';
const UPDATED = '15 December 2026';

function Page({ title, children }) {
  return (
    <div className="wrap page legal">
      <h1>{title}</h1>
      <p className="muted">Last updated {UPDATED}</p>
      {children}
      <p>Contact: <a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
    </div>
  );
}

export function Privacy() {
  return (
    <Page title="Privacy Policy">
      <h2>What we collect</h2>
      <p>Name, email, password (stored only as a hash), college and phone number if you give them, the gigs you post or accept, ratings, review comments, reports and blocks. For the Bazaar: what you put up, the photos you add, your hostel and room number, your orders, your balance, your UPI ID (needed to accept gigs, sell and buy; it is kept private and used only to send you money or to open the payment app for the person paying you), and your groups. We also keep your IP address for a short time to stop abuse.</p>
      <h2>Location</h2>
      <p>If you ask to see helpers near you, your phone shares your position once so we can count them. We do not save it. If you are a delivery partner and switch to Online, your position is sent about every 25 seconds so students can see roughly how far you are (never your exact spot). It is deleted the moment you go offline. We keep only the times your status changed, for 90 days. Admins can see an exact position only when they write a reason, and every such look is recorded. You can turn location off in your phone settings at any time.</p>
      <h2>Why</h2>
      <p>To run your account, match gigs between students, show ratings and keep the service safe. We do not show ads, track you across apps or sell your data.</p>
      <h2>Who can see it</h2>
      <p>Other signed-in users see your name, college, rating and the gigs you post. Your phone number is shown only to the other person while a gig or an order between you is open. Your room number is shown only to the other person on an open order. Bazaar posts and photos are visible to all signed-in users, or only to group members if you post into a group. Our hosting and database providers (Vercel and MongoDB Atlas) store the data for us.</p>
      <h2>Keeping and deleting</h2>
      <p>We keep your data while your account exists. You can delete your account from Profile in the app, or see <Link to="/delete-account">how to delete your account</Link>. Demo mode data is removed after 3 days.</p>
      <h2>Age</h2>
      <p>GoCampus is for students aged 18 and over.</p>
    </Page>
  );
}

export function Terms() {
  return (
    <Page title="Terms of Use">
      <h2>The service</h2>
      <p>GoCampus connects students who need small errands done with students who can help, and lets students buy and sell small items among themselves. GoCampus is not a party to those arrangements and does not handle money. Payment is made directly between users.</p>
      <h2>Your responsibilities</h2>
      <p>You must be 18 or older, give true information and follow your college rules and the law.</p>
      <h2>Not allowed</h2>
      <p>There is zero tolerance for abusive, hateful, sexual, violent or illegal content or behaviour. You may not ask anyone to buy or deliver drugs, alcohol, tobacco, weapons or other restricted items, to complete academic work for someone else, or to do anything unsafe. In the Bazaar you may not sell or ask for any of these either, nor medicines, stolen or counterfeit goods, or unsafe or expired food. Only post photos you have the right to share. Money in your GoCampus balance comes from Bazaar sales paid by balance. You can ask to withdraw any amount of it to your UPI ID, and we send it by hand, usually within a day or two. A UPI payment goes directly between students; GoCampus does not hold it or check that it was made.</p>
      <h2>Reports and enforcement</h2>
      <p>Use Report on any gig or Bazaar post to flag it, and Block to stop seeing a person. We review reports within 24 hours and remove content or suspend accounts that break these terms.</p>
      <h2>No warranty</h2>
      <p>The service is provided as is. To the extent the law allows, we are not liable for loss or harm arising from arrangements between users.</p>
    </Page>
  );
}

export function Support() {
  return (
    <Page title="Support">
      <p>Write to us about a problem with your account, a gig or another user. We reply within 2 working days.</p>
      <p>In an emergency, call your local emergency number or campus security first.</p>
    </Page>
  );
}

export function DeleteInfo() {
  return (
    <Page title="Delete your account">
      <ol>
        <li><Link to="/login">Log in</Link> to GoCampus (app or website).</li>
        <li>Open Profile and tap “Delete my account”.</li>
        <li>Enter your password and confirm.</li>
      </ol>
      <p>Your account, personal details, open gigs, ratings, Bazaar posts, photos and group memberships are deleted immediately, and open orders are cancelled. Completed gigs stay in the other person’s history with your name removed. If you cannot log in, email us from your registered address.</p>
    </Page>
  );
}
