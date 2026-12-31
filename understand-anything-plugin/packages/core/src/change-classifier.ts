import { dirname } from "node:path";
import type { int } from "@verifyscript/core";
import type { ChangeAnalysis } from "./fingerprint.js";

export interface UpdateDecision {
  action: "SKIP" | "PARTIAL_UPDATE" | "ARCHITECTURE_UPDATE" | "FULL_UPDATE";
  filesToReanalyze: string[];
  rerunArchitecture: boolean;
  rerunTour: boolean;
  reason: string;
}

/**
 * Classify graph updates from content, structure, and inventory changes.
 *
 * Decision matrix:
 * - SKIP: no analyzed content or inventory changed
 * - PARTIAL_UPDATE: localized content/structure changes, same directories
 * - ARCHITECTURE_UPDATE: new/deleted directories or >10 changed files
 * - FULL_UPDATE: >30 changed files or >50% of total files changed
 */
export function classifyUpdate(
  analysis: ChangeAnalysis,
  totalFilesInGraph: number,
  previousFiles: string[] = [],
  currentFiles?: string[],
): UpdateDecision {
  const { newFiles, deletedFiles, structurallyChangedFiles, contentChangedFiles } = analysis;
  const filesToReanalyze = [...new Set([...structurallyChangedFiles, ...newFiles, ...contentChangedFiles])];
  const changedCount = filesToReanalyze.length + deletedFiles.length;

  if (changedCount === 0) {
    return {
      action: "SKIP",
      filesToReanalyze: [],
      rerunArchitecture: false,
      rerunTour: false,
      reason: "No changes detected",
    };
  }

  const thresholdReason = fullUpdateReason(changedCount, totalFilesInGraph);
  if (thresholdReason !== null) {
    return {
      action: "FULL_UPDATE",
      filesToReanalyze,
      rerunArchitecture: true,
      rerunTour: true,
      reason: `${changedCount} files changed (${thresholdReason}) — full rebuild recommended`,
    };
  }

  // Check if directory structure changed (new/deleted top-level directories)
  const hasDirectoryChanges = detectDirectoryChanges(
    newFiles,
    deletedFiles,
    previousFiles,
    currentFiles,
  );

  if (hasDirectoryChanges || changedCount > 10) {
    return {
      action: "ARCHITECTURE_UPDATE",
      filesToReanalyze,
      rerunArchitecture: true,
      rerunTour: true,
      reason: hasDirectoryChanges
        ? `Directory structure changed (${newFiles.length} new, ${deletedFiles.length} deleted files)`
        : `${changedCount} files changed — architecture re-analysis needed`,
    };
  }

  return {
    action: "PARTIAL_UPDATE",
    filesToReanalyze,
    rerunArchitecture: false,
    rerunTour: false,
    reason: `${changedCount} file(s) require analysis: ${summarizeChanges(analysis)}`,
  };
}

/**
 * The threshold that makes a full rebuild necessary, or null if the update can be smaller.
 * @ensures changedCount <= 30 || (result !== null && result.startsWith(">30 files"))
 * @ensures !(changedCount <= 30 && totalFiles <= 0) || result === null
 * @ensures !(totalFiles > 0 && changedCount / totalFiles > 0.5) || (result !== null && result.endsWith(">50% of project"))
 * @ensures (result === null) === (changedCount <= 30 && !(totalFiles > 0 && changedCount / totalFiles > 0.5))
 */
function fullUpdateReason(changedCount: int, totalFiles: number): string | null {
  const triggeredByCount = changedCount > 30;
  const triggeredByPercentage = totalFiles > 0 && changedCount / totalFiles > 0.5;
  if (triggeredByCount && triggeredByPercentage) return ">30 files and >50% of project";
  if (triggeredByCount) return ">30 files";
  return triggeredByPercentage ? ">50% of project" : null;
}

/**
 * Detect if the changes affect the directory structure (new or removed directories).
 * Uses all known files in the project as the baseline for existing directories,
 * then checks if any new/deleted files introduce or remove a top-level source directory.
 */
function detectDirectoryChanges(
  newFiles: string[],
  deletedFiles: string[],
  previousFiles: string[],
  currentFiles?: string[],
): boolean {
  // Older callers only provided one inventory. Reconstruct both sides from
  // the change analysis so that the optional fourth argument remains fully
  // backwards compatible while still fixing deletion-only directory changes.
  const before = new Set(previousFiles);
  for (const file of deletedFiles) before.add(file);

  const after = currentFiles === undefined
    ? new Set(previousFiles.filter(file => !deletedFiles.includes(file)))
    : new Set(currentFiles);
  if (currentFiles === undefined) {
    for (const file of newFiles) after.add(file);
  }

  const beforeDirs = topDirectories(before);
  const afterDirs = topDirectories(after);
  if (beforeDirs.size !== afterDirs.size) return true;
  for (const dir of beforeDirs) {
    if (!afterDirs.has(dir)) return true;
  }
  return false;
}

function topDirectories(files: Iterable<string>): Set<string> {
  const dirs = new Set<string>();
  for (const file of files) {
    const platformPath = process.platform === "win32" ? file.replaceAll("\\", "/") : file;
    const dir = topDirectory(platformPath);
    if (dir) dirs.add(dir);
  }
  return dirs;
}

/**
 * Get the top-level directory of a file path (first path segment).
 */
function topDirectory(filePath: string): string | null {
  const dir = dirname(filePath);
  return firstDirectory(dir);
}

/**
 * The first segment of a directory path, or null for the project folder or an absolute path.
 * @ensures result === null || (result !== "" && !result.includes("/") && dir.startsWith(result))
 * @ensures (result === null) === (dir === "." || dir === "" || dir.startsWith("/"))
 */
function firstDirectory(dir: string): string | null {
  if (dir === "." || dir === "") return null;
  const segments = dir.split("/");
  return segments[0] || null;
}

/**
 * Produce a concise human-readable summary of structural changes.
 * @ensures analysis.newFiles.length === 0 || result.includes(`${analysis.newFiles.length} new`)
 * @ensures analysis.deletedFiles.length === 0 || result.includes(`${analysis.deletedFiles.length} deleted`)
 * @ensures analysis.structurallyChangedFiles.length === 0 || result.includes(`${analysis.structurallyChangedFiles.length} modified`)
 * @ensures analysis.contentChangedFiles.length === 0 || result.includes(`${analysis.contentChangedFiles.length} content changes`)
 * @ensures (result === "") === (analysis.newFiles.length + analysis.deletedFiles.length + analysis.structurallyChangedFiles.length + analysis.contentChangedFiles.length === 0)
 */
function summarizeChanges(analysis: ChangeAnalysis): string {
  const parts: string[] = [];

  if (analysis.newFiles.length > 0) {
    parts.push(`${analysis.newFiles.length} new`);
  }
  if (analysis.deletedFiles.length > 0) {
    parts.push(`${analysis.deletedFiles.length} deleted`);
  }
  if (analysis.structurallyChangedFiles.length > 0) {
    parts.push(`${analysis.structurallyChangedFiles.length} modified`);
  }
  if (analysis.contentChangedFiles.length > 0) {
    parts.push(`${analysis.contentChangedFiles.length} content changes`);
  }

  return parts.join(", ");
}
