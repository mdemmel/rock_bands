/** Formats validation issues for the terminal. */
import type { Issue } from './validate.ts';

function where(issue: Issue): string {
  let s = `data/${issue.file}`;
  if (issue.row !== undefined) s += `:row ${issue.row}`;
  if (issue.column) s += ` [${issue.column}]`;
  return s;
}

/**
 * Errors are listed one by one. Warnings are grouped by kind, with a few
 * examples each unless `verbose` is set.
 */
export function formatIssues(issues: Issue[], verbose = false): string {
  const lines: string[] = [];
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  if (errors.length) {
    lines.push(`\n✖ ${errors.length} error${errors.length === 1 ? '' : 's'} (must be fixed):`);
    for (const e of errors) lines.push(`  ${where(e)}  ${e.message}`);
  }

  if (warnings.length) {
    lines.push(`\n⚠ ${warnings.length} warning${warnings.length === 1 ? '' : 's'}:`);
    const groups = new Map<string, Issue[]>();
    for (const w of warnings) groups.set(w.code, [...(groups.get(w.code) ?? []), w]);
    for (const [code, group] of groups) {
      lines.push(`  ${code} (${group.length})`);
      const shown = verbose ? group : group.slice(0, 3);
      for (const w of shown) lines.push(`    ${where(w)}  ${w.message}`);
      if (shown.length < group.length) lines.push(`    … ${group.length - shown.length} more (use --verbose)`);
    }
  }
  return lines.join('\n');
}
