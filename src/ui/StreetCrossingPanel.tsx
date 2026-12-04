import { STREET_TOL_M } from '../geo/streets'

interface Props { streets: string[] }

/** Replaces the results while a mapped street centreline runs through the plot. */
export function StreetCrossingPanel({ streets }: Props) {
  return (
    <aside className="panel right">
      <section className="study-notice">
        <h2>Plot crosses a mapped street</h2>
        <p className="study-status"><span className="chip chip-fail">Street inside plot</span></p>
        <ul className="street-list">
          {streets.map((n) => <li key={n}>{n}</li>)}
        </ul>
        <p>
          A public street cannot be part of a building plot, so the envelope, concepts and feasibility totals are hidden until no
          street runs through it.
        </p>
        <p>
          The check uses mapped street <b>centrelines</b> (Overture / OpenStreetMap; private service driveways excluded). A street that
          only touches the boundary or runs along it is allowed (tolerance {STREET_TOL_M} m). The legal right-of-way width
          (เขตทาง) of these streets is <b>not verified</b>: a boundary that clears the centreline may still overlap the road reserve.
        </p>
        <p className="hint">The sketch stays editable: drag corners so the street lies outside the plot or along its edge, or use a preset or Draw new on the left.</p>
      </section>
    </aside>
  )
}
