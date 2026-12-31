import type { int } from "@verifyscript/core";
import type { AnalyzerPlugin, StructuralAnalysis, StepInfo } from "../../types.js";

/**
 * The end of a target: the next non-indented non-empty line or EOF.
 * @requires 0 <= start && start <= lines.length
 * @ensures start <= result && result <= lines.length
 * @ensures forall(start, result, (k) => lines[k] === "" || lines[k].startsWith("\t") || lines[k].startsWith("  "))
 * @ensures result === lines.length || (lines[result] !== "" && !lines[result].startsWith("\t") && !lines[result].startsWith("  "))
 */
function recipeEnd(lines: string[], start: int): int {
  let endLine = start;
  /**
   * @invariant start <= endLine && endLine <= lines.length
   * @invariant forall(start, endLine, (k) => lines[k] === "" || lines[k].startsWith("\t") || lines[k].startsWith("  "))
   * @decreases lines.length - endLine
   */
  while (endLine < lines.length) {
    const nextLine = lines[endLine];
    if (nextLine === "" || nextLine.startsWith("\t") || nextLine.startsWith("  ")) {
      endLine++;
    } else {
      break;
    }
  }
  return endLine;
}

/**
 * @ensures result.length <= lines.length
 * @ensures result.every((t) => !t.name.startsWith("."))
 * @ensures result.every((t) => 1 <= t.lineRange[0] && t.lineRange[0] <= t.lineRange[1] && t.lineRange[1] <= lines.length)
 */
function extractTargets(lines: string[]): StepInfo[] {
  const targets: StepInfo[] = [];
  /**
   * @invariant targets.length <= i
   * @invariant targets.every((t) => !t.name.startsWith("."))
   * @invariant targets.every((t) => 1 <= t.lineRange[0] && t.lineRange[0] <= t.lineRange[1] && t.lineRange[1] <= lines.length)
   */
  for (const [i, line] of lines.entries()) {
    // Match target: dependencies (not variable assignments or comments)
    const match = line.match(/^([a-zA-Z_.][a-zA-Z0-9_.-]*)(?:\s+.*)?:/);
    // An `=` before the first `:` makes the line an assignment whose value holds a colon
    // (`OBJ = $(SRC:.c=.o)`, `URL = https://...`), not a rule.
    const equals = line.indexOf("=");
    const isAssignment = equals !== -1 && equals < line.indexOf(":");
    if (match && !isAssignment && !line.includes(":=") && !line.includes("?=")) {
      const name = match[1] ?? "";
      // Skip special Make targets (.PHONY, .DEFAULT, .SUFFIXES, etc.)
      if (name.startsWith(".")) continue;
      targets.push({
        name,
        lineRange: [i + 1, recipeEnd(lines, i + 1)],
      });
    }
  }
  return targets;
}

/**
 * Parses Makefiles to extract build targets and their line ranges.
 * Filters out special Make targets (e.g., .PHONY, .DEFAULT, .SUFFIXES) and variable assignments.
 * Does not parse target dependencies or recipe commands.
 */
export class MakefileParser implements AnalyzerPlugin {
  name = "makefile-parser";
  languages = ["makefile"];

  analyzeFile(_filePath: string, content: string): StructuralAnalysis {
    const steps = extractTargets(content.split("\n"));
    return {
      functions: [],
      classes: [],
      imports: [],
      exports: [],
      steps,
    };
  }
}
