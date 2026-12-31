import type { int } from "@verifyscript/core";
import type { GraphNode, Layer } from "../../../core/src/types";

export type Complexity = "simple" | "moderate" | "complex";

export interface LayerStats {
  /** Number of layer.nodeIds that resolve to a node in the graph. */
  resolvedCount: number;
  /** Aggregate label for the cluster card; matches the prior 30% threshold. */
  aggregateComplexity: Complexity;
}

/**
 * The highest complexity that more than 30% of the nodes have.
 * @requires 0 <= moderate && moderate <= resolved && 0 <= complex && complex <= resolved
 * @ensures (result === "complex") === (complex > resolved * 0.3)
 * @ensures result === "complex" || (result === "moderate") === (moderate > resolved * 0.3)
 * @ensures resolved > 0 || result === "simple"
 */
function aggregateOf(resolved: int, moderate: int, complex: int): Complexity {
  return complex > resolved * 0.3 ? "complex" : moderate > resolved * 0.3 ? "moderate" : "simple";
}

/**
 * O(layer.nodeIds.length) summary of a layer's complexity composition.
 *
 * Replaces the prior `graph.nodes.filter((n) => layer.nodeIds.includes(n.id))`
 * pass in `useOverviewGraph`, which was O(N × K) per layer and went
 * super-linear once a project had a few thousand nodes spread across many
 * layers (#102: 4.8 MB graph froze on overview render).
 * @ensures 0 <= result.resolvedCount && result.resolvedCount <= layer.nodeIds.length
 * @ensures result.resolvedCount > 0 || result.aggregateComplexity === "simple"
 */
export function computeLayerStats(
  layer: Layer,
  nodesById: Map<string, GraphNode>,
): LayerStats {
  let moderate = 0;
  let complex = 0;
  let resolved = 0;
  /** @invariant 0 <= moderate && moderate <= resolved && 0 <= complex && complex <= resolved && resolved <= _i */
  for (const [_i, nid] of layer.nodeIds.entries()) {
    const node = nodesById.get(nid);
    if (!node) continue;
    resolved++;
    if (node.complexity === "moderate") moderate++;
    if (node.complexity === "complex") complex++;
  }
  return { resolvedCount: resolved, aggregateComplexity: aggregateOf(resolved, moderate, complex) };
}
