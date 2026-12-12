/** Full-bleed illustrated backgrounds for the home tiles (one SVG each, anchored right, label sits left).
 *  Colours come from the tile's --c token; every loop stops under prefers-reduced-motion. */

const Blobs = () => (
  <>
    <circle className="ta ta-blob ta-b1" cx="170" cy="28" r="48" />
    <circle className="ta ta-blob ta-b2" cx="112" cy="112" r="38" />
  </>
);

function Family() {
  const fig = (cx: number, headY: number, r: number, bx: number, by: number, bw: number, bh: number, d: string, o: number) => (
    <g className="ta-bob" style={{ animationDelay: d }}>
      <circle className="ta" style={{ opacity: o }} cx={cx} cy={headY} r={r} />
      <rect className="ta" style={{ opacity: o }} x={bx} y={by} width={bw} height={bh} rx={bw / 2} />
    </g>
  );
  return (
    <>
      <Blobs />
      {fig(118, 68, 8, 107, 78, 22, 32, "0s", 0.75)}
      {fig(146, 64, 9, 134, 75, 24, 35, "-.6s", 1)}
      {fig(172, 74, 7, 163, 82, 18, 28, "-1.2s", 0.6)}
      <g className="ta-sway">{/* the umbrella shelters the family */}
        <path className="ta-stroke" d="M98 48A48 30 0 0 1 194 48Q186 41 178 48Q170 41 162 48Q154 41 146 48Q138 41 130 48Q122 41 114 48Q106 41 98 48Z" />
      </g>
      <g className="ta-twinkle"><path className="ta-stroke" d="M104 20v8M100 24h8" /><path className="ta-stroke" style={{ animationDelay: "-1s" }} d="M190 14v6M187 17h6" /></g>
    </>
  );
}

function Clinic() {
  return (
    <>
      <Blobs />
      <circle className="ta-ring" cx="150" cy="54" r="20" />
      <circle className="ta-ring" style={{ animationDelay: "-1.2s" }} cx="150" cy="54" r="20" />
      <g className="ta-beat">
        <rect className="ta" x="140" y="22" width="20" height="64" rx="6" />
        <rect className="ta" x="118" y="44" width="64" height="20" rx="6" />
      </g>
      <path className="ta-ecg" pathLength={100} d="M98 100H122L130 88L140 112L150 80L160 106L168 98H200" />
    </>
  );
}

function Cases() {
  const card = (y: number, i: number) => (
    <g key={y}>
      <rect className="ta-card" x="112" y={y} width="82" height="28" rx="9" />
      <circle className="ta-dot" cx="126" cy={y + 14} r="7" />
      <path className="ta-tick" pathLength={100} style={{ animationDelay: `${i * 0.7}s` }} d={`M122 ${y + 14}l3 3 l6 -7`} />
      <rect className="ta-line" x="138" y={y + 9} width="46" height="4" rx="2" />
      <rect className="ta-line" x="138" y={y + 17} width="28" height="4" rx="2" />
    </g>
  );
  return <><Blobs />{[10, 46, 82].map(card)}</>;
}

function Log() {
  return (
    <>
      <Blobs />
      <g className="ta-blink">
        <path className="ta-eye" d="M106 58C122 35 176 35 192 58C176 81 122 81 106 58Z" />
        <g className="ta-look"><circle className="ta-iris" cx="149" cy="58" r="16" /><circle className="ta-pupil" cx="149" cy="58" r="6" /><circle className="ta-glint" cx="144" cy="52" r="3" /></g>
      </g>
      <g className="ta-twinkle"><circle className="ta" cx="108" cy="22" r="2.5" /><circle className="ta" style={{ animationDelay: "-.8s" }} cx="190" cy="100" r="2.5" /><circle className="ta" style={{ animationDelay: "-1.6s" }} cx="120" cy="104" r="2.5" /></g>
    </>
  );
}

const ART = { family: Family, clinic: Clinic, cases: Cases, log: Log } as const;
export type TileKind = keyof typeof ART;

export default function TileArt({ kind }: { kind: TileKind }) {
  const Art = ART[kind];
  return <svg className="tile-art" viewBox="0 0 200 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><Art /></svg>;
}
