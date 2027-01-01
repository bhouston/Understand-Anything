import type { int } from "@verifyscript/core";
import type { AnalyzerPlugin, StructuralAnalysis, ReferenceResolution, SectionInfo } from "../../types.js";
import { toSections, type SectionHeading } from "./sections.js";

/**
 * The ATX headings outside of fenced code blocks, in the order of their lines.
 * @ensures result.length <= lines.length
 * @ensures result.every((h) => 1 <= h.line && h.line <= lines.length && 1 <= h.level && h.level <= 6)
 * @ensures result.every((h, k) => k + 1 >= result.length || h.line < result[k + 1].line)
 */
function findHeadings(lines: string[]): SectionHeading[] {
  const headings: SectionHeading[] = [];
  let inFence = false;
  let fenceMarker = "";
  /**
   * @invariant headings.length <= i
   * @invariant headings.every((h) => 1 <= h.line && h.line <= i)
   * @invariant headings.every((h) => 1 <= h.level && h.level <= 6)
   * @invariant headings.every((h, k) => k + 1 >= headings.length || h.line < headings[k + 1].line)
   */
  for (const [i, line] of lines.entries()) {
    // Toggle fenced-code-block state. Headings inside ``` or ~~~ blocks are
    // shell-style comments, not document headings, and must be ignored.
    if (/^(```+|~~~+)/.test(line)) {
      if (!inFence) {
        inFence = true;
        fenceMarker = line.charAt(0);
      } else if (line.startsWith(fenceMarker)) {
        inFence = false;
      }
      continue;
    }
    if (inFence) continue;

    const match = line.match(/^(#{1,6})\s+(.+)/);
    if (match) {
      const level = headingLevel(line);
      /** @assert 1 <= level && level <= 6 */
      headings.push({
        name: (match[2] ?? "").trim(),
        level,
        line: i + 1,
      });
    }
  }
  return headings;
}

/**
 * The number of `#` before the text of a heading.
 * @requires /^#{1,6}\s/.test(line)
 * @ensures 1 <= result && result <= 6
 */
function headingLevel(line: string): int {
  return line.search(/\s/);
}

/** @ensures result.every((s) => s.level >= 1) */
function extractSections(content: string): SectionInfo[] {
  const lines = content.split("\n");
  const headings = findHeadings(lines);
  return toSections(headings, lines.length);
}

/**
 * Parses Markdown files to extract heading sections and local file/image references.
 * Supports ATX-style headings (# through ######) with line range computation.
 * Does not extract code blocks, front matter fields, or external URL references.
 */
export class MarkdownParser implements AnalyzerPlugin {
  name = "markdown-parser";
  languages = ["markdown"];

  analyzeFile(_filePath: string, content: string): StructuralAnalysis {
    const sections = extractSections(content);
    return {
      functions: [],
      classes: [],
      imports: [],
      exports: [],
      sections,
    };
  }

  extractReferences(filePath: string, content: string): ReferenceResolution[] {
    const refs: ReferenceResolution[] = [];
    const linkRegex = /!?\[([^\]]*)\]\(([^)]+)\)/g;
    let match;
    while ((match = linkRegex.exec(content)) !== null) {
      const target = match[2];
      if (target.startsWith("http")) continue; // Skip external URLs
      const line = referenceLine(content, match.index);
      refs.push({
        source: filePath,
        target,
        referenceType: match[0].startsWith("!") ? "image" : "file",
        line,
      });
    }
    return refs;
  }
}

/**
 * The one-based line of a link or image, counted at its opening delimiter.
 * @requires 0 <= offset && offset <= content.length
 * @ensures 1 <= result && result <= offset + 1
 * @ensures (result === 1) === !content.slice(0, offset).includes("\n")
 */
function referenceLine(content: string, offset: int): int {
  return content.slice(0, offset).split("\n").length;
}
