// The GoCampus crew: the mascots and illustrations used across the app. All drawn here in SVG.
const INK = '#10151f';
export const CREW = { yellow: '#ffe45c', orange: '#ff6b35', blue: '#8fd0ff', green: '#c6ee8a', peach: '#ffc48a' };

const eyes = [36, 64].map((x) => (
  <g key={x}>
    <ellipse cx={x} cy="46" rx="6.5" ry="8.5" fill={INK} />
    <circle cx={x + 2.3} cy="43" r="2.4" fill="#fff" />
  </g>
));
const line = (d, w = 5) => <path d={d} fill="none" stroke={INK} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
const star = (x) => <path key={x} transform={`translate(${x} 46)`} d="M0-12 3.5-4 12-3 6 3 8 11 0 7-8 11-6 3-12-3-3.5-4z" fill={INK} />;

const FACES = {
  happy: <>{eyes}{line('M37 63q13 15 26 0')}</>,
  panic: <>{eyes}<ellipse cx="50" cy="69" rx="8" ry="10" fill={INK} /><path d="M84 24q9 14 0 18-9-4 0-18z" fill="#58c6ff" /></>,
  cool: <><path d="M22 38h24v8q-2 10-12 10t-12-10zM54 38h24v8q-2 10-12 10T54 46z" fill={INK} />{line('M44 41h12', 4)}{line('M40 66q12 9 22-2')}</>,
  sleep: (
    <>
      {line('M29 48q7 6 14 0', 4)}{line('M57 48q7 6 14 0', 4)}{line('M43 66q7 5 14 0', 4)}
      <text x="72" y="24" fontWeight="900" fontSize="17" fill={INK}>z</text>
      <text x="86" y="12" fontWeight="900" fontSize="11" fill={INK}>z</text>
    </>
  ),
  wow: <>{[35, 65].map(star)}<path d="M34 61h32q-3 20-16 20T34 61z" fill={INK} /></>,
};

const Body = ({ color, mood }) => (
  <>
    <path d="M28 8H72Q94 8 94 30V72Q94 94 72 94H28Q6 94 6 72V30Q6 8 28 8z" fill={color} />
    {FACES[mood]}
  </>
);

export function Mascot({ size = 48, color = CREW.yellow, mood = 'happy', className }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} style={{ overflow: 'visible', flex: 'none' }} aria-hidden="true">
      <Body color={color} mood={mood} />
    </svg>
  );
}

// A mascot's mood shows how urgent a task is (and whether it is finished).
export function moodFor(task) {
  if (task.status === 'completed') return { mood: 'wow', color: CREW.yellow };
  if (task.status === 'accepted') return { mood: 'cool', color: CREW.yellow };
  if (task.urgency === 'high') return { mood: 'panic', color: CREW.orange };
  if (task.urgency === 'low') return { mood: 'sleep', color: CREW.green };
  return { mood: 'cool', color: CREW.blue };
}

// A mascot carrying a delivery bag
function Runner({ x, y, scale, mood = 'happy' }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M36 88l-8 20M62 90l14 16" stroke={INK} strokeWidth="8" strokeLinecap="round" />
      <Body color={CREW.yellow} mood={mood} />
      <path d="M92 56q14 6 12 16" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <path d="M92 76h26l-3 24h-20z" fill="#ff8a3d" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M98 76q7-12 14 0" fill="none" stroke={INK} strokeWidth="4" />
    </g>
  );
}

const Cloud = ({ x, y, s }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill="#fff" opacity="0.85">
    <circle cx="0" cy="8" r="10" /><circle cx="15" cy="0" r="15" /><circle cx="32" cy="8" r="11" /><rect y="6" width="32" height="13" />
  </g>
);

// Evening campus at the top of the login screen
export function CampusScene() {
  const windows = [[22, 228], [46, 228], [22, 252], [296, 212], [322, 212], [322, 236], [296, 260], [110, 248], [134, 270]];
  return (
    <svg className="campus-scene" viewBox="0 0 360 340" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle cx="312" cy="160" r="26" fill="#ffe45c" />
      <Cloud x={34} y={168} s={1} />
      <Cloud x={214} y={184} s={0.8} />
      <rect x="10" y="212" width="70" height="140" rx="9" fill="#1f5cff" />
      <rect x="284" y="196" width="66" height="156" rx="9" fill="#1f5cff" />
      <rect x="98" y="232" width="60" height="120" rx="9" fill="#0c2f7a" />
      <g fill="#fff3a6">{windows.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="11" height="12" rx="3" />)}</g>
      <path d="M0 306q90-30 180-4t180-8v56H0z" fill="#b9f27c" />
      <Runner x={150} y={194} scale={1.1} />
      <g transform="translate(58 270) scale(0.55)"><Body color={CREW.blue} mood="cool" /></g>
    </svg>
  );
}

// "Canteen → Hostel 7" splits into two ends of the path; anything else is the destination.
export function route(location = '') {
  const parts = location.split(/\s*(?:→|->)\s*|\s+to\s+/i).filter(Boolean);
  return parts.length >= 2 ? { from: parts[0], to: parts[parts.length - 1] } : { from: 'start', to: location };
}

const short = (s) => (s.length > 14 ? `${s.slice(0, 13)}…` : s);
const ROAD = 'M62 252C190 262 310 225 270 170S70 158 90 100S200 66 270 52';

// Illustrated progress path, not GPS: the runner only moves when the task's status changes.
export function JourneyMap({ location, status, note }) {
  const { from, to } = route(location);
  const spot = status === 'completed' ? [222, 22] : status === 'accepted' ? [196, 106] : [66, 186];
  return (
    <svg className="journey" viewBox="0 0 328 292" role="img" aria-label={`Path from ${from} to ${to}. ${note}`}>
      <path d={ROAD} fill="none" stroke="#fff" strokeWidth="30" strokeLinecap="round" />
      <path d={ROAD} fill="none" stroke="#1f5cff" strokeWidth="4" strokeDasharray="3 11" strokeLinecap="round" />
      {[[36, 56, 17], [62, 70, 12], [296, 240, 16], [172, 212, 13], [178, 128, 11]].map(([x, y, r]) => (
        <g key={x}>
          <rect x={x - 3} y={y + r - 3} width="6" height="12" fill="#8a5a3b" />
          <circle cx={x} cy={y} r={r} fill="#6fce5a" />
        </g>
      ))}
      <rect x="12" y="212" width="58" height="62" rx="9" fill="#ffa15c" />
      <rect x="252" y="36" width="66" height="78" rx="9" fill="#a9dcff" />
      <g fill="#fff3a6">
        {[[22, 226], [42, 226], [262, 50], [282, 50], [302, 50], [262, 72], [282, 72], [302, 72]].map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="10" height="11" rx="3" />
        ))}
      </g>
      <g className="map-label">
        <text x="14" y="204" textAnchor="start">{short(from)}</text>
        <text x="320" y="28" textAnchor="end">{short(to)}</text>
      </g>
      <Runner x={spot[0]} y={spot[1]} scale={0.62} mood="cool" />
      <rect x="72" y="14" width="160" height="28" rx="14" fill={INK} />
      <text x="152" y="33" textAnchor="middle" fontWeight="800" fontSize="12.5" fill="#fff">{note.length > 24 ? `${note.slice(0, 23)}…` : note}</text>
    </svg>
  );
}

export function Confetti() {
  const bits = [
    [6, 4, '#ff6b35', 30], [18, 17, '#1f5cff', -25], [88, 6, '#ffc400', 45], [93, 22, '#37c2ff', -40], [9, 34, '#8fdc3c', 65],
    [84, 38, '#ff6b35', -60], [50, 2, '#37c2ff', 20], [30, 8, '#ffc400', -55], [72, 15, '#8fdc3c', 15],
  ];
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map(([x, y, c, a]) => <i key={`${x}-${y}`} style={{ left: `${x}%`, top: `${y}%`, background: c, transform: `rotate(${a}deg)` }} />)}
    </div>
  );
}

export function Party() {
  return (
    <div className="party" aria-hidden="true">
      <Mascot size={70} color={CREW.blue} mood="cool" className="tilt-l" />
      <Mascot size={140} mood="wow" />
      <Mascot size={70} color={CREW.orange} className="tilt-r" />
    </div>
  );
}
