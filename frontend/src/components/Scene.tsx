/** The home drawing: ONE svg that scales to its box. It shows what the product does, top to bottom:
 *  ministry records -> your ID card, where YOU approve -> the institution that is serving you.
 *  Data moves down in that order and nothing leaves the card before the check. No text, so it reads in any
 *  language. Colours come from CSS tokens; all motion stops under prefers-reduced-motion. */

const IN = ["M70 66C70 92 150 84 160 104", "M180 66V100", "M290 66C290 92 210 84 200 104"];
const OUT = ["M160 184C150 206 70 196 70 222", "M180 184V222", "M200 184C210 206 290 196 290 222"];

const path = (d: string) => ({ offsetPath: `path("${d}")` }) as React.CSSProperties;

function Tile({ x, y, children }: { x: number; y: number; children: React.ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect className="hv-shadow" x="-26" y="-23" width="52" height="52" rx="14" />
      <rect className="hv-tile" x="-26" y="-26" width="52" height="52" rx="14" />
      <g className="hv-icon">{children}</g>
    </g>
  );
}

/** A database, with a small mark in the corner saying whose records they are. */
function Source({ x, mark }: { x: number; mark: React.ReactNode }) {
  return (
    <Tile x={x} y={40}>
      <path d="M-13 -9a11 4.5 0 1 0 22 0a11 4.5 0 1 0-22 0M-13 -9v16c0 2.500 5 4.500 11 4.500S9 9.500 9 7V-9M-13 -1c0 2.500 5 4.500 11 4.500S9 1.500 9 -1" />
      <circle className="hv-mark" cx="13" cy="11" r="9" />
      <g className="hv-onmark" transform="translate(13 11)">{mark}</g>
    </Tile>
  );
}

export default function Scene() {
  return (
    <svg viewBox="0 0 360 264" preserveAspectRatio="xMidYMid meet" role="img" aria-hidden="true">
      <defs>
        <pattern id="hv-grid" width="36" height="20.8" patternUnits="userSpaceOnUse">
          <path className="hv-grid" d="M0 0L36 20.8M0 20.8L36 0" />
        </pattern>
        <linearGradient id="hv-shield" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" className="hv-stop1" /><stop offset="1" className="hv-stop2" />
        </linearGradient>
      </defs>
      <rect x="-700" y="-500" width="1760" height="1300" fill="url(#hv-grid)" />

      <g fill="none">{[...IN, ...OUT].map(d => <path key={d} className="hv-line" d={d} />)}</g>
      {IN.map((d, i) => <circle key={d} className="hv-in" r="4.500" style={{ ...path(d), animationDelay: `${i * 0.12}s` }} />)}
      {OUT.map((d, i) => <circle key={d} className="hv-out" r="4.500" style={{ ...path(d), animationDelay: `${i * 0.12}s` }} />)}

      {/* ministry records: identity, health, social support */}
      <Source x={70} mark={<path d="M0 -4.500a2.300 2.300 0 1 1 0 4.600a2.300 2.300 0 1 1 0-4.600M-4.500 5c0-6 9-6 9 0" />} />
      <Source x={180} mark={<path d="M0 -4.500v9M-4.500 0h9" />} />
      <Source x={290} mark={<path d="M0 4.500C-8 -1 -4 -7 0 -3C4 -7 8 -1 0 4.500Z" />} />

      {/* you: the ID card, and the check that lets data through */}
      <rect className="hv-shadow" x="112" y="105" width="136" height="84" rx="14" />
      <rect className="hv-tile" x="112" y="100" width="136" height="84" rx="14" />
      <rect className="hv-band" x="126" y="112" width="40" height="50" rx="9" />
      <g className="hv-face"><circle cx="146" cy="130" r="9" /><path d="M132 158c0-20 28-20 28 0z" /></g>
      <g className="hv-text"><path d="M178 120h54M178 134h38M178 148h24M126 173h62" /></g>
      <g transform="translate(236 168)">
        <circle className="hv-ring" r="24" />
        <path className="hv-shieldbg" fill="url(#hv-shield)" d="M0 -27C8 -21 16 -19 23 -19V2C23 16 12 25 0 29C-12 25 -23 16 -23 2V-19C-16 -19 -8 -21 0 -27Z" />
        <path className="hv-tick" pathLength="100" d="M-10 1l7 7l14-15" />
      </g>

      {/* the institutions that serve you: clinic, school, office */}
      <Tile x={70} y={232}><path d="M-13 14V-6l13-9l13 9v20zM0 -5v11M-5.500 .500h11" /></Tile>
      <Tile x={180} y={232}><path d="M-16 -6L0 -13L16 -6L0 1ZM-9 -2v10c4 5 14 5 18 0V-2M16 -6v11" /></Tile>
      <Tile x={290} y={232}><path d="M-15 14h30M-12 14V-4M-4 14V-4M4 14V-4M12 14V-4M-15 -4h30L0 -15Z" /></Tile>
    </svg>
  );
}
