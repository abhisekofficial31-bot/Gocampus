import Icon from './Icon';
import { Mascot, moodFor } from './Crew';
import { useNow } from '../utils/bazaar';
import { timeAgo, initials, URGENCY, STATUS_LABEL } from '../utils';

const STEP_NAMES = ['Posted', 'Accepted', 'Done'];
const STEP_INDEX = { pending: 0, accepted: 1, completed: 2 };

// A task rendered as a campus "chit": details on the left, rupee stub on the right.
const leftText = (ms) => {
  const m = Math.max(1, Math.ceil(ms / 60000));
  return m >= 120 ? `${Math.floor(m / 60)} h left` : m === 60 ? '1 h left' : m > 60 ? `1 h ${m - 60} min left` : `${m} min left`;
};

export default function TaskCard({ task, steps = false, children }) {
  const now = useNow();
  const urgency = URGENCY[task.urgency] || URGENCY.medium;
  const idx = STEP_INDEX[task.status];

  return (
    <article className={`chit-wrap status-${task.status}`}>
      <div className="chit">
        <div className="chit-main">
          <div className="chit-top">
            <span className={`urgency ${task.urgency}`}>
              <i /> {urgency.label}
            </span>
            {task.createdAt && <time dateTime={task.createdAt}>{timeAgo(task.createdAt)}</time>}
            {task.status === 'pending' && task.endsAt && (
              <span className={`stays${task.expired || new Date(task.endsAt) - now < 600000 ? ' soon' : ''}`}>
                {task.expired || new Date(task.endsAt) <= now ? 'Expired' : leftText(new Date(task.endsAt) - now)}
              </span>
            )}
          </div>

          <div className="chit-head">
            <Mascot size={46} {...moodFor(task)} />
            <h3 className="chit-title">{task.title}</h3>
          </div>
          {task.description && <p className="chit-desc">{task.description}</p>}
          <p className="chit-loc">
            <Icon name="pin" size={16} /> {task.location}
          </p>

          <div className="chit-people">
            {task.postedBy?.name && (
              <span className="person">
                <span className="avatar">{initials(task.postedBy.name)}</span>
                {task.postedBy.name}
              </span>
            )}
            {task.acceptedBy?.name && (
              <span className="person">
                <span className="avatar">{initials(task.acceptedBy.name)}</span>
                {task.acceptedBy.name} is helping
              </span>
            )}
          </div>

          {steps && idx !== undefined && (
            <ol className="steps" aria-label="Progress">
              {STEP_NAMES.map((name, i) => {
                const state = task.status === 'completed' || i < idx ? 'done' : i === idx ? 'now' : '';
                return <li key={name} className={state}>{name}</li>;
              })}
            </ol>
          )}

          {children && <div className="chit-actions">{children}</div>}
        </div>

        <div className="chit-stub">
          <span className={`stub-amt ${String(task.budget).length >= 4 ? 'long' : ''}`}>
            <small>₹</small>
            {task.budget || 0}
          </span>
          <span className="stub-status">{task.expired ? 'Expired' : STATUS_LABEL[task.status]}</span>
        </div>
      </div>
    </article>
  );
}
