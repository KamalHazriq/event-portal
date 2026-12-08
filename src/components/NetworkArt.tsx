/**
 * The power-grid network from the Home hero, spread edge to edge: faint blue
 * lines, gold nodes, energy curves along the bottom and pulses running along
 * the lines. Used behind every page header and the big screen, so the whole
 * portal shares one look. Decoration only; the pulses stop for people who
 * ask for less motion.
 */
export function NetworkArt({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 400"
      preserveAspectRatio="xMidYMid slice"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    >
      <g fill="none" stroke="#F2C14E" strokeWidth="1.3">
        <path d="M0 330 C 260 270, 520 390, 820 310 S 1260 210, 1440 250" strokeOpacity=".28" />
        <path d="M0 370 C 300 320, 560 420, 860 350 S 1280 260, 1440 300" strokeOpacity=".14" />
      </g>
      <g stroke="#9CC3FF" strokeOpacity=".2" strokeWidth="1">
        <line x1="40" y1="60" x2="190" y2="130" />
        <line x1="190" y1="130" x2="330" y2="40" />
        <line x1="190" y1="130" x2="290" y2="250" />
        <line x1="330" y1="40" x2="500" y2="110" />
        <line x1="290" y1="250" x2="500" y2="110" />
        <line x1="500" y1="110" x2="660" y2="50" />
        <line x1="500" y1="110" x2="600" y2="230" />
        <line x1="660" y1="50" x2="800" y2="140" />
        <line x1="600" y1="230" x2="800" y2="140" />
        <line x1="800" y1="140" x2="960" y2="60" />
        <line x1="800" y1="140" x2="900" y2="270" />
        <line x1="960" y1="60" x2="1130" y2="140" />
        <line x1="900" y1="270" x2="1130" y2="140" />
        <line x1="1130" y1="140" x2="1290" y2="60" />
        <line x1="1130" y1="140" x2="1240" y2="280" />
        <line x1="1290" y1="60" x2="1420" y2="170" />
        <line x1="1240" y1="280" x2="1420" y2="170" />
      </g>
      <path d="M40 60 L190 130 L290 250 L500 110 L660 50" className="hero-pulse" fill="none" />
      <path
        d="M800 140 L900 270 L1130 140 L1290 60"
        className="hero-pulse hero-pulse-late"
        fill="none"
      />
      <path
        d="M600 230 L800 140 L960 60"
        className="hero-pulse"
        fill="none"
        style={{ animationDelay: '0.8s' }}
      />
      <g fill="#F7D57A">
        <circle cx="40" cy="60" r="2.5" fillOpacity=".7" />
        <circle cx="190" cy="130" r="3.5" />
        <circle cx="330" cy="40" r="2.5" />
        <circle cx="290" cy="250" r="3" />
        <circle cx="500" cy="110" r="4" />
        <circle cx="660" cy="50" r="2.5" />
        <circle cx="600" cy="230" r="3" />
        <circle cx="800" cy="140" r="3.5" />
        <circle cx="960" cy="60" r="3" />
        <circle cx="900" cy="270" r="3.5" />
        <circle cx="1130" cy="140" r="5" />
        <circle cx="1290" cy="60" r="3" />
        <circle cx="1240" cy="280" r="4" />
        <circle cx="1420" cy="170" r="3" />
      </g>
      <circle
        cx="500"
        cy="110"
        r="12"
        fill="none"
        stroke="#F2C14E"
        strokeOpacity=".4"
        className="hero-ring"
      />
      <circle
        cx="1130"
        cy="140"
        r="14"
        fill="none"
        stroke="#F2C14E"
        strokeOpacity=".45"
        className="hero-ring"
      />
    </svg>
  );
}
