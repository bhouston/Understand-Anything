import type { int } from "@verifyscript/core";
import type { AnalyzerPlugin, StructuralAnalysis, ServiceInfo, StepInfo } from "../../types.js";

/** The indices of the FROM lines. */
function findFromLines(lines: string[]): int[] {
  const fromLines: int[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^FROM\s+/i.test(lines[i])) {
      fromLines.push(i);
    }
  }
  return fromLines;
}

/** The name of an image without its registry, its repository path and its tag. */
function imageName(image: string): string {
  return image.split(":")[0].split("/").pop() ?? image;
}

interface Stage {
  name: string;
  image: string;
  start: int;
  end: int;
}

/** The stages with their first and last line index. A stage ends before the next FROM line. */
function findStages(lines: string[]): Stage[] {
  const stages: Stage[] = [];
  const fromLines = findFromLines(lines);
  for (const [s, start] of fromLines.entries()) {
    const end = s + 1 < fromLines.length ? fromLines[s + 1] - 1 : lines.length - 1;
    const fromMatch = lines[start].match(/^FROM\s+(\S+)(?:\s+[Aa][Ss]\s+(\S+))?/i);
    if (!fromMatch) continue;
    const image = fromMatch[1] ?? "";
    stages.push({ name: fromMatch[2] ?? imageName(image), image, start, end });
  }
  return stages;
}

/** The ports of an EXPOSE line. */
function linePorts(line: string): number[] {
  const exposeMatch = line.match(/^EXPOSE\s+(.+)/i);
  if (!exposeMatch) return [];
  const portValues = (exposeMatch[1] ?? "").split(/\s+/);
  const ports: number[] = [];
  for (const [_i, p] of portValues.entries()) {
    const num = parseInt(p, 10);
    if (!isNaN(num)) ports.push(num);
  }
  return ports;
}

function extractStages(lines: string[]): ServiceInfo[] {
  return findStages(lines).map(({ name, image, start, end }) => ({
    name,
    image,
    ports: lines.slice(start, end + 1).flatMap(linePorts),
    lineRange: [start + 1, end + 1],
  }));
}

/** The instruction in upper case with the start of its arguments. */
function stepName(line: string): string {
  const instruction = line.slice(0, line.search(/\s/));
  return `${instruction.toUpperCase()} ${line.slice(instruction.length + 1).trim().slice(0, 60)}`;
}

function extractSteps(lines: string[]): StepInfo[] {
  const steps: StepInfo[] = [];
  for (const [i, line] of lines.entries()) {
    const match = line.match(/^(FROM|RUN|COPY|ADD|WORKDIR|CMD|ENTRYPOINT|ENV|ARG|EXPOSE|VOLUME|USER|HEALTHCHECK)\s/i);
    if (match) {
      steps.push({
        name: stepName(line),
        lineRange: [i + 1, i + 1],
      });
    }
  }
  return steps;
}

/**
 * Parses Dockerfiles to extract multi-stage build stages, EXPOSE ports, and instruction steps.
 * Associates EXPOSE ports with the correct stage based on FROM directive ordering.
 * Does not parse ARG/ENV variable substitution or heredoc syntax.
 */
export class DockerfileParser implements AnalyzerPlugin {
  name = "dockerfile-parser";
  languages = ["dockerfile"];

  analyzeFile(_filePath: string, content: string): StructuralAnalysis {
    const lines = content.split("\n");
    const services = extractStages(lines);
    const steps = extractSteps(lines);
    return {
      functions: [],
      classes: [],
      imports: [],
      exports: [],
      services,
      steps,
    };
  }
}
