/** Full-bleed illustrated backgrounds for the gateway / institution tiles (one SVG each, anchored right, label sits left).
 *  Both tell the same story as the home scene: help is held, lifted and handed on.
 *  Colours come from the tile's --c token; every loop stops under prefers-reduced-motion. */

const BOWL = "M7 27C9 46 24 55 32 55C40 55 55 46 57 27C51 40 40 47.5 32 47.5C24 47.5 13 40 7 27Z";
const MINI_HEART = "M0 3C-6 -2 -4 -7 0 -4C4 -7 6 -2 0 3Z";

const Blobs = () => (
  <>
    <circle className="ta ta-blob ta-b1" cx="172" cy="26" r="46" />
    <circle className="ta ta-blob ta-b2" cx="112" cy="112" r="36" />
  </>
);

/** Citizen: a family held in cupped hands that lift gently; hearts of support rise from the hands. */
function Citizen() {
  const person = (cx: number, hy: number, r: number, by: number, bh: number, o: number, d: string) => (
    <g className="ta-bob" style={{ animationDelay: d }}>
      <circle className="ta" style={{ opacity: o }} cx={cx} cy={hy} r={r} />
      <rect className="ta" style={{ opacity: o }} x={cx - r - 3} y={by} width={(r + 3) * 2} height={bh} rx={r + 3} />
    </g>
  );
  return (
    <>
      <Blobs />
      {[132, 150, 168].map((x, i) => (
        <path key={x} className="ta ta-rise" style={{ animationDelay: `${-i * 1}s` }} transform={`translate(${x} 58)`} d={MINI_HEART} />
      ))}
      <g className="ta-lift">
        {person(130, 68, 6, 76, 24, 0.7, "0s")}
        {person(150, 63, 7.500, 73, 28, 1, "-.5s")}
        {person(170, 70, 5.500, 77, 22, 0.55, "-1s")}
        <g transform="translate(150 92) scale(1.45) translate(-32 -41)"><path className="ta-bowl" d={BOWL} /></g>
      </g>
    </>
  );
}

/** Institution: a scanner reads a code, then a heart of help is handed on into waiting hands. */
function Institution() {
  return (
    <>
      <Blobs />
      <g className="ta-corners"><path className="ta-stroke" d="M104 40V32a5 5 0 0 1 5-5h9M138 27h9a5 5 0 0 1 5 5v8M152 66v7a5 5 0 0 1-5 5h-9M118 78h-9a5 5 0 0 1-5-5v-7" /></g>
      {[[112, 35], [135, 35], [112, 62]].map(([x, y]) => <rect key={`${x}-${y}`} className="ta-find" x={x} y={y} width="11" height="11" rx="3" />)}
      {[[128, 52], [134, 58], [124, 60], [140, 50]].map(([x, y], i) => <rect key={i} className="ta ta-qdot" style={{ animationDelay: `${-i * 0.5}s` }} x={x} y={y} width="4" height="4" rx="1" />)}
      <rect className="ta ta-scanline" x="106" y="30" width="44" height="3" rx="1.500" />
      <path className="ta ta-pkt" d={MINI_HEART} />
      <g className="ta-catch"><g transform="translate(154 98) scale(1.2) translate(-32 -41)"><path className="ta-bowl" d={BOWL} /></g></g>
    </>
  );
}

const ART = { citizen: Citizen, institution: Institution } as const;
export type TileKind = keyof typeof ART;

export default function TileArt({ kind, fit = false }: { kind: TileKind; fit?: boolean }) {
  const Art = ART[kind];
  return <svg className="tile-art" viewBox="88 8 112 112" preserveAspectRatio={fit ? "xMidYMid meet" : "xMaxYMid meet"} aria-hidden="true"><Art /></svg>;
}
