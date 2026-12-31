import type { AnalyzerPlugin, StructuralAnalysis, SectionInfo } from "../../types.js";
import { toSections, type SectionHeading } from "./sections.js";

/** The [section] and [[array-of-tables]] headers in the order of their lines. */
function findHeaders(lines: string[]): SectionHeading[] {
  const headers: SectionHeading[] = [];
  for (const [i, line] of lines.entries()) {
    // Match [section] and [[array-of-tables]] headers
    const match = line.match(/^\s*\[(\[?)([^\]]+)\]?\]/);
    if (match) {
      const isArray = match[1] === "[";
      const name = (match[2] ?? "").trim();
      headers.push({
        name: isArray ? `[[${name}]]` : name,
        level: name.split(".").length,
        line: i + 1,
      });
    }
  }
  return headers;
}

function extractSections(content: string): SectionInfo[] {
  const lines = content.split("\n");
  const headers = findHeaders(lines);
  return toSections(headers, lines.length);
}

/**
 * Parses TOML files to extract section headers ([section] and [[array-of-tables]]).
 * Computes section nesting level from dotted key paths (e.g., [tool.poetry] = level 2).
 * Does not parse individual key-value pairs within sections.
 */
export class TOMLParser implements AnalyzerPlugin {
  name = "toml-parser";
  languages = ["toml"];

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
}
