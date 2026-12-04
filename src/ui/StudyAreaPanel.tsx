import type { StudyStatus } from '../geo/studyArea'

interface Props { status: Exclude<StudyStatus, 'inside'> }

/** Replaces the results while the plot is not wholly inside the supported study area. */
export function StudyAreaPanel({ status }: Props) {
  return (
    <aside className="panel right">
      <section className="study-notice">
        <h2>Outside the study area</h2>
        <p className="study-status"><span className="chip chip-fail">{status === 'outside' ? 'Plot outside' : 'Plot partly outside'}</span></p>
        <p>
          Feasibility results are computed only inside the <b>Charoen Nakhon study area</b>: the Khlong San bank of the river
          covered by this tool's site data (Overture buildings, roads and river, and the station list), where zone ย.8 rules are applied.
        </p>
        <p>
          Outside it the zone, the road the plot faces and the neighbouring buildings are not modelled, so any envelope, concept or
          checklist would be wrong. They stay hidden until every corner of the plot is back inside the green dashed line.
        </p>
        <p className="hint">The sketch stays editable: drag corners back inside, or use a preset or Draw new on the left.</p>
      </section>
    </aside>
  )
}
