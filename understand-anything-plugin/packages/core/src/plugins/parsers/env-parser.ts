import type { AnalyzerPlugin, StructuralAnalysis, DefinitionInfo } from "../../types.js";

/**
 * @ensures result.length <= lines.length
 * @ensures result.every((d) => d.kind === "variable")
 * @ensures result.every((d) => 1 <= d.lineRange[0] && d.lineRange[0] <= lines.length && d.lineRange[0] === d.lineRange[1])
 */
function extractVariables(lines: string[]): DefinitionInfo[] {
  const definitions: DefinitionInfo[] = [];
  /**
   * @invariant definitions.length <= i
   * @invariant definitions.every((d) => d.kind === "variable")
   * @invariant definitions.every((d) => 1 <= d.lineRange[0] && d.lineRange[0] <= i && d.lineRange[0] === d.lineRange[1])
   */
  for (const [i, text] of lines.entries()) {
    const line = text.trim();
    if (line.startsWith("#") || line === "") continue;
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=/);
    if (match) {
      definitions.push({
        name: line.slice(0, line.indexOf("=")),
        kind: "variable",
        lineRange: [i + 1, i + 1],
        fields: [],
      });
    }
  }
  return definitions;
}

/**
 * Parses .env files to extract environment variable definitions.
 * Handles KEY=value syntax, skipping comments and empty lines.
 * Does not handle `export VAR=value` syntax or multi-line values.
 */
export class EnvParser implements AnalyzerPlugin {
  name = "env-parser";
  languages = ["env"];

  analyzeFile(_filePath: string, content: string): StructuralAnalysis {
    const definitions = extractVariables(content.split("\n"));
    return {
      functions: [],
      classes: [],
      imports: [],
      exports: [],
      definitions,
    };
  }
}
