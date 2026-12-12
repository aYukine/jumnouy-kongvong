/** The home drawing: ONE svg that scales to its box, with gentle looping motion.
 *  All colours come from CSS tokens; motion is disabled under prefers-reduced-motion. */

// Repeating wave (period 90 units) wide enough to cover any box; translating it by 90 loops seamlessly.
function wave(y: number, amp: number) {
  const from = -700;
  let d = `M${from} ${y}Q${from + 22.5} ${y - amp} ${from + 45} ${y}`;
  for (let x = from + 90; x <= 1060; x += 45) d += `T${x} ${y}`;
  return `${d}V900H${from}Z`;
}
const WAVE1 = wave(170, 10);
const WAVE2 = wave(184, 8);
const RAIN = [[150, 26], [318, 30], [186, 10], [276, 8], [330, 76], [146, 70], [110, 84], [244, 40], [204, 4]] as const;

export default function Scene() {
  return (
    <svg viewBox="0 0 360 200" preserveAspectRatio="xMidYMax meet" role="img" aria-hidden="true">
      <rect className="s-sky" x="-700" y="-700" width="1760" height="1500" />
      <circle className="s-glow sc-glow" cx="44" cy="40" r="26" />
      <circle className="s-sun sc-sun" cx="44" cy="40" r="17" />
      <g className="s-cloud sc-cloud1"><ellipse cx="96" cy="36" rx="22" ry="9" /><ellipse cx="112" cy="31" rx="14" ry="8" /></g>
      <g className="s-cloud sc-cloud2"><ellipse cx="316" cy="52" rx="20" ry="8" /></g>
      <path className="s-hill2" d="M-700 142H0Q70 100 140 136T290 128T360 140H1060V900H-700Z" />
      <path className="s-hill" d="M-700 152H0Q60 118 124 146T250 142T360 150H1060V900H-700Z" />

      <g>{/* clinic */}
        <rect className="s-wall s-ink" x="26" y="108" width="66" height="46" rx="7" />
        <g className="sc-beat"><rect className="s-cross" x="54" y="118" width="10" height="26" rx="2" /><rect className="s-cross" x="46" y="126" width="26" height="10" rx="2" /></g>
      </g>

      <g className="sc-house">{/* house on stilts, floating a little */}
        <path className="s-ink" d="M200 144v30M262 144v30" />
        <rect className="s-wall s-ink" x="188" y="108" width="86" height="36" rx="4" />
        <path className="s-roof s-ink" d="M178 110L231 76l53 34z" />
        <rect x="222" y="122" width="16" height="22" rx="3" style={{ fill: "var(--brand)" }} />
      </g>

      <g className="sc-umbrella">{/* umbrella sways over the house */}
        <path className="s-can s-ink" d="M168 60A63 40 0 0 1 294 60Q278 52 262 60Q246 52 231 60Q215 52 200 60Q184 52 168 60Z" />
        <path className="s-ink" d="M231 60V82M231 22V16" />
      </g>

      <g className="s-rain">
        {RAIN.map(([x, y], i) => <path key={i} className="sc-drop" style={{ animationDelay: `${(i * 0.37) % 1.6}s` }} d={`M${x} ${y}l-5 12`} />)}
      </g>

      <path className="s-water sc-wave1" d={WAVE1} />
      <path className="s-water2 sc-wave2" d={WAVE2} />
    </svg>
  );
}
