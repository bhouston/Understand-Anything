import type { AnalyzerPlugin, StructuralAnalysis, DefinitionInfo } from "../../types.js";

function extractVariables(lines: string[]): DefinitionInfo[] {
  const definitions: DefinitionInfo[] = [];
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
