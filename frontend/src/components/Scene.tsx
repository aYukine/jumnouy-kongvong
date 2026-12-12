/** The home drawing: ONE svg that scales to its box. The story it tells: help arrives.
 *  Four institutions (health, social, planning, NSSF) send hearts along flowing lines to a house,
 *  which cradled hands lift above the water. Colours come from CSS tokens; all motion stops
 *  under prefers-reduced-motion. */

// Repeating wave (period 90 units) wide enough to cover any box; translating it by 90 loops seamlessly.
function wave(y: number, amp: number) {
  const from = -700;
  let d = `M${from} ${y}Q${from + 22.5} ${y - amp} ${from + 45} ${y}`;
  for (let x = from + 90; x <= 1060; x += 45) d += `T${x} ${y}`;
  return `${d}V900H${from}Z`;
}
const WAVE1 = wave(172, 9);
const WAVE2 = wave(186, 7);

const HEART = "M32 43C13 30 16 12 27 14.5C30.2 15.3 32 19 32 19C32 19 33.8 15.3 37 14.5C48 12 51 30 32 43Z";
const BOWL = "M7 27C9 46 24 55 32 55C40 55 55 46 57 27C51 40 40 47.5 32 47.5C24 47.5 13 40 7 27Z";

// institution -> house routes (user units). Hearts ride these paths.
const ROUTES = [
  "M62 58C108 36 150 66 184 104",
  "M62 112C100 116 140 118 174 122",
  "M318 58C272 36 230 66 196 104",
  "M318 112C280 116 240 118 206 122",
];

function Badge({ x, y, children }: { x: number; y: number; children: React.ReactNode }) {
  return (
    <g>
      <rect className="s-wall s-ink" x={x - 16} y={y - 16} width="32" height="32" rx="9" />
      {children}
    </g>
  );
}

export default function Scene() {
  return (
    <svg viewBox="0 0 360 200" preserveAspectRatio="xMidYMid meet" role="img" aria-hidden="true">
      <rect className="s-sky" x="-700" y="-700" width="1760" height="1500" />
      <circle className="s-glow sc-glow" cx="190" cy="26" r="22" />
      <circle className="s-sun sc-sun" cx="190" cy="26" r="14" />
      <g className="s-cloud sc-cloud1"><ellipse cx="108" cy="26" rx="22" ry="8" /><ellipse cx="124" cy="21" rx="14" ry="7" /></g>
      <g className="s-cloud sc-cloud2"><ellipse cx="312" cy="24" rx="20" ry="7" /></g>
      <path className="s-hill2" d="M-700 148H0Q70 112 140 142T290 134T360 146H1060V900H-700Z" />
      <path className="s-hill" d="M-700 158H0Q60 128 124 152T250 148T360 156H1060V900H-700Z" />

      {/* flowing lines: dotted tracks drift toward the house, hearts travel along them */}
      <g fill="none">{ROUTES.map((d, i) => <path key={i} className="s-track" d={d} />)}</g>
      {ROUTES.map((d, i) => (
        <path key={i} className="s-pkt" style={{ offsetPath: `path("${d}")`, animationDelay: `${-i * 0.8}s` } as React.CSSProperties} d="M0 3C-6 -2 -4 -7 0 -4C4 -7 6 -2 0 3Z" />
      ))}

      {/* the four institutions */}
      <Badge x={46} y={58}><rect className="s-cross" x="42.500" y="48" width="7" height="20" rx="2" /><rect className="s-cross" x="36" y="54.500" width="20" height="7" rx="2" /></Badge>
      <Badge x={46} y={112}><circle className="s-brand" cx="41.500" cy="107" r="3.600" /><circle className="s-brand" cx="51" cy="108.500" r="3" /><path className="s-brand" d="M35 121c0-5 3-7.500 6.500-7.500S48 116 48 121zM47 121c0-3.500 1.800-5.500 4-5.500S56 117.500 56 121z" /></Badge>
      <Badge x={314} y={58}><path className="s-roof" d="M314 47c-6 0-10 4.500-10 9.500 0 7 10 14.500 10 14.500s10-7.500 10-14.500c0-5-4-9.500-10-9.500z" /><circle className="s-wall" cx="314" cy="56.500" r="3.400" /></Badge>
      <Badge x={314} y={112}><circle className="s-roof" cx="314" cy="112" r="9.500" /><circle className="s-coin" cx="314" cy="112" r="5.500" /></Badge>

      {/* house nested in cupped hands; the hands lift it a little with the water */}
      <g className="sc-lift">
        <g transform="translate(190 148) scale(1.28) translate(-32 -42)"><path className="s-can s-ink" d={BOWL} /></g>
        <rect className="s-wall s-ink" x="168" y="122" width="44" height="22" rx="4" />
        <path className="s-roof s-ink sc-recv" d="M162 124L190 102l28 22z" />
        <rect x="185" y="130" width="10" height="14" rx="2.500" style={{ fill: "var(--brand)" }} />
        <g transform="translate(190 92) scale(.4) translate(-32 -28)"><path className="s-heart s-ink sc-heart" d={HEART} /></g>
      </g>

      <path className="s-water sc-wave1" d={WAVE1} />
      <path className="s-water2 sc-wave2" d={WAVE2} />
    </svg>
  );
}
