import { Link } from 'react-router-dom';
import { categoryOf, minutesLeft } from '../utils/bazaar';

export function TimeLeft({ item, now }) {
  const m = minutesLeft(item, now);
  if (item.left === 0) return <span className="timer over">sold out</span>;
  if (m <= 0) return <span className="timer over">time over</span>;
  return <span className={`timer ${m <= 10 ? 'hot' : ''}`}>⏳ {m} min left</span>;
}

export const PhotoButton = ({ item, onClick }) =>
  item.photoCount > 0 ? (
    <button type="button" className="view-image" onClick={() => onClick(item)}>👁 view image</button>
  ) : (
    <span className="no-photo">no photo</span>
  );

export default function ItemTicket({ item, now, onPhotos }) {
  const cat = categoryOf(item.category);
  const wanted = item.kind === 'wanted';
  return (
    <article className="ticket" aria-label={item.title}>
      <div className="ticket-main">
        <span className="ticket-icon" style={{ background: cat.color }} aria-hidden="true">{cat.icon}</span>
        <div className="ticket-text">
          <h3><Link to={`/item/${item._id}`}>{item.title}</Link></h3>
          <p>{[item.hostel, item.owner?.name && (item.mine ? 'you' : item.owner.name)].filter(Boolean).join(' · ')}</p>
          <div className="ticket-tags">
            <TimeLeft item={item} now={now} />
            {!wanted && <PhotoButton item={item} onClick={onPhotos} />}
          </div>
        </div>
      </div>
      <div className="ticket-stub" style={{ background: cat.color }}>
        <strong>₹{item.price}</strong>
        <Link to={`/item/${item._id}`} className="stub-go">{item.mine ? 'open' : wanted ? 'I have it' : 'buy →'}</Link>
      </div>
    </article>
  );
}
