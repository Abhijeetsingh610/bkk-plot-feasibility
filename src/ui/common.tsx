import type { Status } from '../engine/types'
import type { Source } from '../engine/sources'

const LABEL: Record<Status, string> = { pass: 'Pass', fail: 'Fail', verify: 'Needs verification', review: 'Flag for review', info: 'Rule' }

export function StatusChip({ status }: { status: Status }) {
  return <span className={`chip chip-${status}`}>{LABEL[status]}</span>
}

const SRC_STATUS: Record<Source['status'], string> = { V: 'verified in Thai text', 'V*': 'primary text, single check', S: 'secondary source', U: 'unverified' }

export function SourceLink({ source }: { source: Source }) {
  return (
    <a className="src" href={source.url} target="_blank" rel="noreferrer" title={`${source.title} — ${SRC_STATUS[source.status]}`}>
      {source.cite}
      {source.status !== 'V' && <span className="src-flag"> · {SRC_STATUS[source.status]}</span>}
    </a>
  )
}

