import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import TaskCard from '../components/TaskCard';

const STEPS = [
  { title: 'Post a task', text: 'Describe it, set a budget and say how soon you need it.' },
  { title: 'A student accepts', text: 'Only one person can take a task, so nobody doubles up.' },
  { title: 'Get it done', text: 'Mark the task as done once it arrives. The helper’s earnings update.' },
  { title: 'Leave a review', text: 'Rate your helper so the next person knows who to trust.' },
];

export default function Landing() {
  const { user } = useAuth();
  const [state, setState] = useState('pending');
  const [postedAt] = useState(() => new Date(Date.now() - 12 * 60000).toISOString());

  const demo = {
    title: 'Pick up my lunch from the main canteen',
    description: 'Veg thali from the counter near Gate 2. Bring it to the hostel lobby.',
    location: 'Main canteen to Hostel 7',
    budget: 50,
    urgency: 'high',
    status: state,
    createdAt: postedAt,
    postedBy: { name: 'Ananya Rao' },
    acceptedBy: state === 'pending' ? null : { name: 'Rahul Verma' },
  };

  const act = () => setState((s) => (s === 'pending' ? 'accepted' : s === 'accepted' ? 'completed' : 'pending'));
  const label = { pending: 'Accept task', accepted: 'Mark as done', completed: 'Try again' }[state];

  const post = user ? '/post-task' : '/login';
  const browse = user ? '/dashboard' : '/login';

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div className="hero-copy">
            <h1>Need a hand on campus? A student nearby has the time.</h1>
            <p>
              Post an errand like a canteen run or a photocopy. A student on campus picks it up, and
              you pay the budget you set.
            </p>
            <div className="hero-actions">
              <Link to={post} className="btn btn-primary">Post a task</Link>
              <Link to={browse} className="btn btn-secondary">Browse tasks</Link>
            </div>
          </div>

          <div>
            <div className="hero-stack">
              <div className="chit-wrap back one" aria-hidden="true">
                <div className="chit" style={{ minHeight: 150, background: '#fff' }} />
              </div>
              <div className="chit-wrap back two" aria-hidden="true">
                <div className="chit" style={{ minHeight: 150, background: '#fff' }} />
              </div>
              <div className="front" style={{ position: 'relative' }}>
                <TaskCard task={demo}>
                  <button className="btn btn-primary btn-sm" onClick={act}>{label}</button>
                </TaskCard>
              </div>
            </div>
            <p className="demo-hint">This is a live demo. Tap the button to follow a task from start to finish.</p>
          </div>
        </div>
      </section>

      <section className="how">
        <div className="wrap">
          <h2>From “can someone grab this?” to done, in four steps</h2>
          <ol className="how-list">
            {STEPS.map((s) => (
              <li key={s.title}>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="cta">
        <div className="wrap">
          <div className="cta-box">
            <div>
              <h2>Free hour between classes?</h2>
              <p>Pick up a task from another student and add to your earnings.</p>
            </div>
            <Link to={browse} className="btn btn-yellow">Browse tasks</Link>
          </div>
        </div>
      </section>
    </>
  );
}
