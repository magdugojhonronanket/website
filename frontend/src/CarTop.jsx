// Vehicles seen from above, drawn in SVG (no image files, no licence problems, sharp at any size).
// The vehicle faces UP. White is the most common colour, like the reference photo.
const PALETTE = ['#f4f5f7', '#f4f5f7', '#f4f5f7', '#c9ced6', '#2c3038', '#2f5fa8', '#b8352a', '#2f7a58'];
const EDGE = '#7b838f';
const GLASS = '#2a313c';
const TYRE = '#1b1e24';

function Car({ body }) {
  return (
    <>
      <rect x="11" y="9" width="46" height="114" rx="21" fill="#000" opacity=".14" />
      {/* wheels */}
      <rect x="3" y="28" width="10" height="21" rx="3.5" fill={TYRE} />
      <rect x="51" y="28" width="10" height="21" rx="3.5" fill={TYRE} />
      <rect x="3" y="82" width="10" height="21" rx="3.5" fill={TYRE} />
      <rect x="51" y="82" width="10" height="21" rx="3.5" fill={TYRE} />
      {/* body */}
      <rect x="9" y="5" width="46" height="116" rx="21" fill={body} stroke={EDGE} strokeWidth="1.5" />
      <path d="M20 15 Q32 10 44 15" fill="none" stroke={EDGE} strokeWidth="1" opacity=".6" />
      {/* windshield, roof, rear window */}
      <path d="M17 45 Q32 36 47 45 L44 61 Q32 57 20 61 Z" fill={GLASS} />
      <rect x="18" y="63" width="28" height="21" rx="7" fill={body} stroke={EDGE} strokeWidth="1" />
      <path d="M20 87 Q32 91 44 87 L46 100 Q32 105 18 100 Z" fill={GLASS} />
      {/* mirrors */}
      <rect x="3" y="52" width="7" height="5" rx="2" fill={body} stroke={EDGE} strokeWidth="1" />
      <rect x="54" y="52" width="7" height="5" rx="2" fill={body} stroke={EDGE} strokeWidth="1" />
      {/* head and tail lights */}
      <rect x="14" y="8" width="10" height="4" rx="2" fill="#fff3b8" stroke="#b9a24a" strokeWidth=".8" />
      <rect x="40" y="8" width="10" height="4" rx="2" fill="#fff3b8" stroke="#b9a24a" strokeWidth=".8" />
      <rect x="14" y="113" width="10" height="4" rx="2" fill="#d4372c" />
      <rect x="40" y="113" width="10" height="4" rx="2" fill="#d4372c" />
    </>
  );
}

function Van({ body }) {
  return (
    <>
      <rect x="11" y="8" width="46" height="118" rx="12" fill="#000" opacity=".14" />
      <rect x="3" y="22" width="10" height="21" rx="3.5" fill={TYRE} />
      <rect x="51" y="22" width="10" height="21" rx="3.5" fill={TYRE} />
      <rect x="3" y="88" width="10" height="21" rx="3.5" fill={TYRE} />
      <rect x="51" y="88" width="10" height="21" rx="3.5" fill={TYRE} />
      <rect x="9" y="4" width="46" height="120" rx="12" fill={body} stroke={EDGE} strokeWidth="1.5" />
      {/* windshield and cab */}
      <path d="M15 22 Q32 15 49 22 L46 42 Q32 38 18 42 Z" fill={GLASS} />
      {/* cargo roof with ribs */}
      <rect x="14" y="48" width="36" height="66" rx="5" fill={body} stroke={EDGE} strokeWidth="1" />
      <path d="M14 66 H50 M14 84 H50 M14 102 H50" stroke={EDGE} strokeWidth=".8" opacity=".7" />
      <rect x="3" y="30" width="7" height="5" rx="2" fill={body} stroke={EDGE} strokeWidth="1" />
      <rect x="54" y="30" width="7" height="5" rx="2" fill={body} stroke={EDGE} strokeWidth="1" />
      <rect x="14" y="7" width="10" height="4" rx="2" fill="#fff3b8" stroke="#b9a24a" strokeWidth=".8" />
      <rect x="40" y="7" width="10" height="4" rx="2" fill="#fff3b8" stroke="#b9a24a" strokeWidth=".8" />
      <rect x="14" y="116" width="10" height="4" rx="2" fill="#d4372c" />
      <rect x="40" y="116" width="10" height="4" rx="2" fill="#d4372c" />
    </>
  );
}

function Motorcycle({ body }) {
  return (
    <>
      <ellipse cx="34" cy="68" rx="13" ry="46" fill="#000" opacity=".12" />
      {/* front and rear wheel */}
      <rect x="28" y="8" width="8" height="30" rx="4" fill={TYRE} />
      <rect x="27" y="88" width="10" height="32" rx="5" fill={TYRE} />
      {/* handlebar and mirrors */}
      <path d="M13 36 H51" stroke={TYRE} strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="13" cy="36" r="3" fill={TYRE} />
      <circle cx="51" cy="36" r="3" fill={TYRE} />
      <path d="M17 33 L14 24 M47 33 L50 24" stroke={EDGE} strokeWidth="1.5" strokeLinecap="round" />
      {/* tank, seat, tail */}
      <ellipse cx="32" cy="52" rx="10" ry="18" fill={body} stroke={EDGE} strokeWidth="1.5" />
      <rect x="25" y="68" width="14" height="24" rx="6" fill={GLASS} />
      <rect x="27" y="92" width="10" height="14" rx="4" fill={body} stroke={EDGE} strokeWidth="1.2" />
      <circle cx="32" cy="22" r="4" fill="#fff3b8" stroke="#b9a24a" strokeWidth=".8" />
      <rect x="29" y="112" width="6" height="3" rx="1.5" fill="#d4372c" />
    </>
  );
}

export default function CarTop({ type = 'car', seed = 0, label }) {
  const body = PALETTE[Math.abs(Number(seed) || 0) % PALETTE.length];
  const Shape = type === 'motorcycle' ? Motorcycle : type === 'van' ? Van : Car;
  return (
    <svg className="car-svg" viewBox="0 0 64 128" role="img" aria-label={label || `${type} seen from above`}>
      <Shape body={body} />
    </svg>
  );
}
