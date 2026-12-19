// Bespoke display lettering. Keep a selectable, accessible text equivalent.
const letters: Record<string,[number,string]> = {
  K:[7,"M0 0h2v4h1V3h1V2h1V0h2v3H6v1H5v2h1v1h1v3H5V8H4V7H3V6H2v4H0z"],
  A:[7,"M0 2h1V1h1V0h3v1h1v1h1v8H5V7H2v3H0z M2 2v3h3V2z"],
  L:[6,"M0 0h2v8h4v2H0z"], I:[4,"M0 0h4v2H3v6h1v2H0V8h1V2H0z"],
  a:[6,"M1 3h4v1h1v6H1V9H0V7h1V6h3V5H1zM2 7v2h2V7z"],
  c:[6,"M1 3h4v1h1v2H4V5H2v3h2V7h2v2H5v1H1V9H0V4h1z"],
  e:[6,"M1 3h4v1h1v3H2v1h4v1H5v1H1V9H0V4h1zM2 5v1h2V5z"],
  h:[6,"M0 0h2v4h1V3h2v1h1v6H4V5H2v5H0z"],
  i:[2,"M0 0h2v2H0zM0 3h2v7H0z"],
  l:[2,"M0 0h2v10H0z"],
  n:[6,"M0 3h2v1h1V3h2v1h1v6H4V5H2v5H0z"],
  o:[6,"M1 3h4v1h1v5H5v1H1V9H0V4h1zM2 5v3h2V5z"],
  r:[5,"M0 3h2v1h1V3h2v2H3v1H2v4H0z"],
  s:[6,"M1 3h5v2H2v1h3v1h1v2H5v1H0V8h4V7H1V6H0V4h1z"],
  t:[5,"M1 1h2v2h2v2H3v3h2v2H2V9H1V5H0V3h1z"],
  u:[6,"M0 3h2v5h2V3h2v7H4V9H3v1H1V9H0z"],
  z:[6,"M0 3h6v2H5v1H4v1H3v1h3v2H0V8h1V7h1V6h1V5H0z"],
  "0":[7,"M1 0h5v1h1v8H6v1H1V9H0V1h1zM2 2v6h3V2z"],
  "1":[5,"M2 0h2v8h1v2H0V8h2V3H0V1h2z"],
  "2":[7,"M0 0h6v1h1v4H6v1H4v1H2v1h5v2H0V6h1V5h2V4h2V2H0z"],
  "3":[7,"M0 0h6v1h1v3H6v2h1v3H6v1H0V8h5V6H2V4h3V2H0z"],
  "4":[7,"M0 0h2v5h3V0h2v10H5V7H0z"],
  "5":[7,"M0 0h7v2H2v2h4v1h1v4H6v1H0V8h5V6H0z"],
  "6":[7,"M1 0h6v2H2v2h4v1h1v4H6v1H1V9H0V1h1zM2 6v2h3V6z"],
  "7":[7,"M0 0h7v4H6v2H5v2H4v2H2V7h1V5h1V3h1V2H0z"],
  "8":[7,"M1 0h5v1h1v3H6v2h1v3H6v1H1V9H0V6h1V4H0V1h1zM2 2v2h3V2zM2 6v2h3V6z"],
  "9":[7,"M1 0h5v1h1v8H6v1H0V8h5V6H1V5H0V1h1zM2 2v2h3V2z"],
  ".":[2,"M0 8h2v2H0z"],
};
letters["é"]=[6,letters.e[1]+" M3 0h2v1H4v1H2V1h1z"];

export function PixelType({ text }: { text: string }) {
  const chars = Array.from(text);
  if (!chars.every(c => letters[c])) return <span className="px-native">{text}</span>;
  const width = chars.reduce((w,c)=> w + letters[c][0] + 1, -1);
  return <span className="px-type">
    <svg viewBox={"0 0 "+width+" 10"} aria-hidden="true" fill="currentColor" fillRule="evenodd" shapeRendering="crispEdges">
      {chars.map((c,i) => <path key={i} transform={"translate("+chars.slice(0,i).reduce((w,v)=>w+letters[v][0]+1,0)+" 0)"} d={letters[c][1]}/>)}
    </svg>
    <span className="px-type-text">{text}</span>
  </span>;
}
