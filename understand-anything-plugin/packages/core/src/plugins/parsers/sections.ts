import type { int } from "@verifyscript/core";
import type { SectionInfo } from "../../types.js";

/** A section heading before the end of its section is known. */
export interface SectionHeading {
  name: string;
  level: number;
  /** 1-based line of the heading. */
  line: int;
}

/**
 * Gives each heading the lines up to the next heading, or to the end of the file.
 * @requires headings.every((h) => h.level >= 1 && h.line >= 1 && h.line <= lineCount)
 * @requires headings.every((h, i) => i + 1 >= headings.length || h.line < headings[i + 1].line)
 * @ensures result.length === headings.length
 * @ensures result.every((s, i) => s.name === headings[i].name && s.level === headings[i].level && s.lineRange[0] === headings[i].line)
 * @ensures result.every((s, i) => s.lineRange[1] === (i + 1 < headings.length ? headings[i + 1].line - 1 : lineCount))
 * @ensures result.every((s) => s.lineRange[0] <= s.lineRange[1])
 */
export function toSections(headings: SectionHeading[], lineCount: int): SectionInfo[] {
  return headings.map((h, i) => ({
    name: h.name,
    level: h.level,
    lineRange: [h.line, i + 1 < headings.length ? headings[i + 1].line - 1 : lineCount],
  }));
}
