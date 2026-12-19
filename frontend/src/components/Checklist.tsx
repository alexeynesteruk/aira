import { useMemo, useState } from 'react'

import type {
  ChartFact,
  Criterion,
  EvaluationResult,
  Finding,
  Policy,
  PolicyNode,
  SourceSpan,
} from '../api'
import { evaluatedLabel, notNeededNodeIds, traceValues } from '../evaluation'
import { findingLabel, relationLabel } from '../labels'
import { Citations } from './Citations'

type OnCite = (source: SourceSpan) => void

export function FindingCard({
  criterion,
  finding,
  facts,
  onCite,
  notNeeded = false,
  onSatisfiedPath = false,
}: {
  criterion: Criterion
  finding: Finding
  facts: Map<string, ChartFact>
  onCite: OnCite
  notNeeded?: boolean
  onSatisfiedPath?: boolean
}) {
  return (
    <article
      className={`finding-card${notNeeded ? ' not-needed' : ''}`}
      aria-label={`Finding: ${criterion.criterion_id}`}
      data-not-needed={notNeeded || undefined}
    >
      <header className="finding-head">
        <span className="badge" data-status={finding.status}>
          {findingLabel(finding.status)}
        </span>
        <code>{criterion.criterion_id}</code>
      </header>
      <p className="criterion-wording">{criterion.wording}</p>
      <p className="note">Interpretation: {criterion.interpretation}</p>
      <Citations sources={criterion.sources} label="Policy" onOpen={onCite} />
      <p>{finding.rationale}</p>
      {notNeeded ? (
        <p className="note" role="note">
          Not needed — another alternative satisfies this group
        </p>
      ) : (
        finding.status === 'missing' && (
          <p className="note" role="note">
            Documentation needed
          </p>
        )
      )}
      {onSatisfiedPath && !notNeeded && (
        <p className="note path-note" role="note">
          Supports the satisfied path
        </p>
      )}
      {finding.unresolved_reasons.length > 0 && (
        <ul className="unresolved">
          {finding.unresolved_reasons.map((reason) => <li key={reason}>{reason}</li>)}
        </ul>
      )}
      {finding.evidence.map((reference) => {
        const fact = facts.get(reference.fact_id)
        if (!fact) return null
        return (
          <div className="fact" key={`${reference.fact_id}-${reference.relation}`}>
            <p>
              <strong>{relationLabel(reference.relation)}:</strong> {fact.proposition}
            </p>
            {(fact.event_date || fact.documentation_date) && (
              <p className="note">
                Event date {fact.event_date ?? 'unknown'} · Documented {fact.documentation_date ?? 'on an unknown date'}
              </p>
            )}
            <Citations sources={fact.sources} label="Chart" onOpen={onCite} />
          </div>
        )
      })}
    </article>
  )
}

export type ChecklistFilter = 'all' | 'missing' | 'met' | 'not_met' | 'needs_review'

function matchesCriterionFilter(
  criterion: Criterion,
  finding: Finding | undefined,
  filter: ChecklistFilter,
  query: string,
): boolean {
  if (!finding) return false
  if (filter === 'missing' && finding.status !== 'missing') return false
  if (filter === 'met' && finding.status !== 'met') return false
  if (filter === 'not_met' && finding.status !== 'not_met' && finding.status !== 'conflicting') {
    return false
  }
  if (filter === 'needs_review' && finding.status !== 'needs_review') return false
  if (query.trim()) {
    const q = query.trim().toLowerCase()
    const inId = criterion.criterion_id.toLowerCase().includes(q)
    const inWording = criterion.wording.toLowerCase().includes(q)
    const inInterp = criterion.interpretation.toLowerCase().includes(q)
    const inRationale = finding.rationale.toLowerCase().includes(q)
    if (!inId && !inWording && !inInterp && !inRationale) {
      return false
    }
  }
  return true
}

function indexChecklist(policy: Policy, evaluation?: EvaluationResult | null) {
  const unused = evaluation ? notNeededNodeIds(evaluation) : new Set<string>()
  const neededCriteria = new Set<string>()
  const parents = new Map<string, string[]>()
  for (const node of policy.nodes) {
    if (node.criterion_id && !unused.has(node.node_id)) neededCriteria.add(node.criterion_id)
    for (const child of node.children ?? []) {
      const links = parents.get(child) ?? []
      links.push(node.node_id)
      parents.set(child, links)
    }
  }
  return {
    unused, neededCriteria, parents,
    nodes: new Map(policy.nodes.map(node => [node.node_id, node])),
    criteria: new Map(policy.criteria.map(item => [item.criterion_id, item])),
    satisfied: new Set(evaluation?.satisfied_path ?? []),
    values: evaluation ? traceValues(evaluation) : new Map<string, never>(),
  }
}

type ChecklistIndex = ReturnType<typeof indexChecklist>

function computeVisibleNodeIds(
  index: ChecklistIndex,
  findings: Map<string, Finding>,
  filter: ChecklistFilter,
  query: string,
): Set<string> | null {
  if (filter === 'all' && !query.trim()) return null
  const pending: string[] = []
  for (const node of index.nodes.values()) {
    if (!node.criterion_id || (filter === 'missing' && index.unused.has(node.node_id))) continue
    const criterion = index.criteria.get(node.criterion_id)
    if (criterion && matchesCriterionFilter(criterion, findings.get(node.criterion_id), filter, query)) {
      pending.push(node.node_id)
    }
  }
  const visible = new Set<string>()
  while (pending.length) {
    const id = pending.pop()!
    if (visible.has(id)) continue
    visible.add(id)
    pending.push(...(index.parents.get(id) ?? []))
  }
  return visible
}

function PolicyTreeNode({
  index, node, findings, facts, onCite, visibleNodeIds,
}: {
  index: ChecklistIndex
  node: PolicyNode
  findings: Map<string, Finding>
  facts: Map<string, ChartFact>
  onCite: OnCite
  visibleNodeIds: Set<string> | null
}) {
  if (visibleNodeIds !== null && !visibleNodeIds.has(node.node_id)) return null
  if (node.kind === 'criterion') {
    const criterion = index.criteria.get(node.criterion_id ?? '')
    const finding = findings.get(node.criterion_id ?? '')
    if (!criterion || !finding) return null
    return (
      <FindingCard
        criterion={criterion}
        finding={finding}
        facts={facts}
        onCite={onCite}
        notNeeded={index.unused.has(node.node_id)}
        onSatisfiedPath={index.satisfied.has(node.node_id)}
      />
    )
  }
  const evaluated = evaluatedLabel(index.values.get(node.node_id))
  return (
    <section className="policy-node" data-kind={node.kind}>
      <h4>
        {node.kind === 'all' ? 'All of the following' : 'Any one of the following'}
        {evaluated && <span className="badge node-state">{evaluated}</span>}
      </h4>
      <ol>
        {(node.children ?? [])
          .filter((childId) => visibleNodeIds === null || visibleNodeIds.has(childId))
          .map((childId) => {
            const child = index.nodes.get(childId)
            if (!child) return null
            return (
              <li key={childId}>
                <PolicyTreeNode
                  index={index}
                  node={child}
                  findings={findings}
                  facts={facts}
                  onCite={onCite}
                  visibleNodeIds={visibleNodeIds}
                />
              </li>
            )
          })}
      </ol>
    </section>
  )
}

/** Renders the persisted policy tree from root_id; never re-evaluates rules. */
export function Checklist({
  policy,
  findings,
  facts,
  onCite,
  evaluation,
}: {
  policy: Policy
  findings: Finding[]
  facts: ChartFact[]
  onCite: OnCite
  evaluation?: EvaluationResult | null
}) {
  const [filter, setFilter] = useState<ChecklistFilter>('all')
  const [query, setQuery] = useState('')

  const findingsMap = useMemo(
    () => new Map(findings.map((finding) => [finding.criterion_id, finding])),
    [findings],
  )
  const factsMap = useMemo(() => new Map(facts.map((fact) => [fact.fact_id, fact])), [facts])

  const index = useMemo(() => indexChecklist(policy, evaluation), [policy, evaluation])
  const visibleNodeIds = useMemo(
    () => computeVisibleNodeIds(index, findingsMap, filter, query),
    [index, findingsMap, filter, query],
  )

  const root = index.nodes.get(policy.root_id)
  if (!root) return null

  const gapCount = findings.filter((f) => f.status === 'missing' && index.neededCriteria.has(f.criterion_id)).length
  const metCount = findings.filter((f) => f.status === 'met').length
  const notMetCount = findings.filter(
    (f) => f.status === 'not_met' || f.status === 'conflicting',
  ).length
  const reviewCount = findings.filter((f) => f.status === 'needs_review').length

  return (
    <div>
      <div className="checklist-controls" role="search" aria-label="Filter requirements checklist">
        <div className="filter-tabs" role="group" aria-label="Filter by status">
          <button
            type="button"
            className={`filter-tab ${filter === 'all' ? 'active' : ''}`}
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
          >
            All ({findings.length})
          </button>
          <button
            type="button"
            className={`filter-tab ${filter === 'missing' ? 'active' : ''}`}
            aria-pressed={filter === 'missing'}
            onClick={() => setFilter('missing')}
          >
            Gaps only ({gapCount})
          </button>
          <button
            type="button"
            className={`filter-tab ${filter === 'met' ? 'active' : ''}`}
            aria-pressed={filter === 'met'}
            onClick={() => setFilter('met')}
          >
            Met ({metCount})
          </button>
          <button
            type="button"
            className={`filter-tab ${filter === 'not_met' ? 'active' : ''}`}
            aria-pressed={filter === 'not_met'}
            onClick={() => setFilter('not_met')}
          >
            Not met / Conflicting ({notMetCount})
          </button>
          <button
            type="button"
            className={`filter-tab ${filter === 'needs_review' ? 'active' : ''}`}
            aria-pressed={filter === 'needs_review'}
            onClick={() => setFilter('needs_review')}
          >
            Needs review ({reviewCount})
          </button>
        </div>
        <input
          type="search"
          className="search-input"
          placeholder="Search criteria wording…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search criteria wording"
        />
      </div>

      {visibleNodeIds !== null && visibleNodeIds.size === 0 ? (
        <p className="empty-filter-note" role="status">
          {query.trim()
            ? 'No criteria match this search.'
            : 'No criteria match the selected filter.'}
        </p>
      ) : (
        <PolicyTreeNode
          index={index}
          node={root}
          findings={findingsMap}
          facts={factsMap}
          onCite={onCite}
          visibleNodeIds={visibleNodeIds}
        />
      )}
    </div>
  )
}
