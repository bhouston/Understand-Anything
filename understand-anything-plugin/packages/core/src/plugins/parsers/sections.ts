import type { int } from "@verifyscript/core";
import type { SectionInfo } from "../../types.js";

/** A section heading before the end of its section is known. */
export interface SectionHeading {
  name: string;
  level: number;
  /** 1-based line of the heading. */
  line: int;
}

/** Gives each heading the lines up to the next heading, or to the end of the file. */
export function toSections(headings: SectionHeading[], lineCount: int): SectionInfo[] {
  return headings.map((h, i) => ({
    name: h.name,
    level: h.level,
    lineRange: [h.line, i + 1 < headings.length ? headings[i + 1].line - 1 : lineCount],
  }));
}
