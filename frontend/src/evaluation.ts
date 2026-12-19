import type { EvaluationResult, LogicalValue } from './api'

/** A shared requirement is needed if any active path reaches it. Only
 * follow supporting edges at a satisfied OR. Never re-evaluate the policy. */
export function notNeededNodeIds(evaluation: EvaluationResult): Set<string> {
  const traces = new Map(evaluation.traces.map((trace) => [trace.node_id, trace]))
  const unused = new Set(traces.keys())
  const pending = [evaluation.root_id]
  while (pending.length) {
    const id = pending.pop()!
    if (!unused.delete(id)) continue
    const trace = traces.get(id)!
    const satisfiedOr = trace.kind === 'any' && trace.logical_value === 'true'
    pending.push(...(satisfiedOr ? trace.supporting_children : trace.children))
  }
  return unused
}

export function traceValues(
  evaluation: EvaluationResult,
): Map<string, LogicalValue> {
  return new Map(
    evaluation.traces.map((trace) => [trace.node_id, trace.logical_value]),
  )
}

export function evaluatedLabel(value: LogicalValue | undefined): string | null {
  switch (value) {
    case 'true':
      return 'Satisfied'
    case 'false':
      return 'Not satisfied'
    case 'unknown':
      return 'Unresolved'
    default:
      return null
  }
}
