export const SHOE_GUIDE = [
  { uk: "UK 3", eu: "EU 36", cm: "22.5" }, { uk: "UK 4", eu: "EU 37", cm: "23.3" }, { uk: "UK 5", eu: "EU 38", cm: "24.0" },
  { uk: "UK 6", eu: "EU 39", cm: "24.6" }, { uk: "UK 7", eu: "EU 40", cm: "25.3" }, { uk: "UK 8", eu: "EU 41", cm: "26.0" },
];
export const BELT_GUIDE = [{ s: "S", waist: "26–30 in (66–76 cm)" }, { s: "M", waist: "30–34 in (76–86 cm)" }, { s: "L", waist: "34–38 in (86–97 cm)" }];

export default function SizeGuide({ belts }: { belts?: boolean }) {
  return (
    <div>
      {!belts ? (
        <div className="table-wrap"><table className="size-table"><thead><tr><th>UK</th><th>EU</th><th>Foot length (cm)</th></tr></thead>
          <tbody>{SHOE_GUIDE.map((r) => <tr key={r.uk}><td>{r.uk}</td><td>{r.eu}</td><td>{r.cm}</td></tr>)}</tbody></table></div>
      ) : (
        <div className="table-wrap"><table className="size-table"><thead><tr><th>Size</th><th>Waist</th></tr></thead>
          <tbody>{BELT_GUIDE.map((r) => <tr key={r.s}><td>{r.s}</td><td>{r.waist}</td></tr>)}</tbody></table></div>
      )}
      <p className="xs muted mt-2">{belts ? "Measure around the waist where you wear the belt." : "Stand on a sheet of paper, mark your longest toe and heel and measure the distance. Between sizes? Choose the larger. Half sizes are available where stocked."}</p>
    </div>
  );
}
