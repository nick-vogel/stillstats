// Test only: the rules a chart's scene paints, for the plot tests. No production file imports it.

export type Rule = {
  kind: 'rule'
  y1: number
  y2: number
  style?: { stroke?: string; strokeOpacity?: number; strokeDasharray?: string }
}

/** Every rule the scene paints. */
export function rulesOf(nodes: readonly unknown[]): Rule[] {
  return nodes.flatMap((node) => {
    const { kind, children } = node as { kind: string; children?: unknown[] }
    if (kind === 'rule') return [node as Rule]
    return children ? rulesOf(children) : []
  })
}
