import type { int } from "@verifyscript/core";
import type { KnowledgeGraph } from "@understand-anything/core";

/**
 * @requires 0 <= completed && completed <= expected && expected <= 1000000000
 * @ensures result.startsWith(`**Analysis completeness:** ${status}; `) && result.endsWith(`/${expected} files completed.`)
 */
function completenessLine(status: string, completed: int, expected: int): string {
  return `**Analysis completeness:** ${status}; ${completed}/${expected} files completed.`;
}

export function analysisSummary(graph: KnowledgeGraph): string {
  const report = graph.analysis;
  if (!report) return '**Analysis completeness:** unknown (this graph has no completion report).';
  const lines = [completenessLine(report.status, report.completedFiles.length, report.expectedFiles.length)];
  for (const failure of report.failures) {
    lines.push(`- ${failure.stage}${failure.filePath ? ` (${failure.filePath})` : ''}: ${failure.message}`);
  }
  if (report.status === 'partial') lines.push('Run /understand again to retry pending files and phases. Missing graph entries are not evidence that the corresponding code does not exist.');
  return lines.join('\n');
}

export function analysisWarning(graph: KnowledgeGraph): string {
  return graph.analysis?.status === 'complete' ? '' : `${analysisSummary(graph)}\n\n`;
}
