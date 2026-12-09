// Pre-edit boundary push for task workers.
//
// Clients receive the push channel through hooks `repovine setup` registers. A fresh
// sandbox carries no `.claude` settings, an attached repository carries them only when
// it ran `repovine setup claude`, and the local loop has no hook host. Each adapter
// carries the channel where the workspace does not:
//
//   claude  Agent SDK PreToolUse hook on Edit|Write|NotebookEdit
//   local   `boundary` field on write_file / apply_patch results
//
// Both ask the shipped dispatcher through lib/repovine.mjs (boundaryNotice). Advisory
// only: the edit always proceeds.
import fs from 'node:fs';
import path from 'node:path';
import { REPOVINE_DISPATCHER, boundaryNotice } from '../repovine.mjs';
import { logLine } from '../log.mjs';

/** Edit tools `repovine setup claude` matches for the pre-edit boundary hook. */
export const CLAUDE_EDIT_TOOLS = 'Edit|Write|NotebookEdit';

const DISPATCHER_FILE = path.basename(REPOVINE_DISPATCHER);

/**
 * True when the workspace's own Claude settings register the repovine boundary-notice
 * hook. query() leaves `settingSources` unset, so the Agent SDK loads project and local
 * settings and runs that hook itself. Matches the exec form `repovine setup` writes
 * (`node` + dispatcher path + action in args) and a single shell-string command.
 */
export function projectBoundaryHook(repoRoot) {
  for (const file of ['settings.json', 'settings.local.json']) {
    let settings;
    try {
      settings = JSON.parse(fs.readFileSync(path.join(repoRoot, '.claude', file), 'utf8'));
    } catch {
      continue;
    }
    const matchers = Array.isArray(settings?.hooks?.PreToolUse) ? settings.hooks.PreToolUse : [];
    for (const matcher of matchers) {
      for (const hook of Array.isArray(matcher?.hooks) ? matcher.hooks : []) {
        const words = [hook?.command, ...(Array.isArray(hook?.args) ? hook.args : [])].join(' ');
        if (words.includes(DISPATCHER_FILE) && words.includes('boundary-notice')) return true;
      }
    }
  }
  return false;
}

/**
 * True when the dispatcher ships beside the CLI. A missing dispatcher turns the push
 * channel off for the sub-agent, and that is logged once per sub-agent.
 */
export function boundaryPushAvailable() {
  if (fs.existsSync(REPOVINE_DISPATCHER)) return true;
  logLine(
    'boundary',
    `no hook dispatcher at ${REPOVINE_DISPATCHER} — pre-edit boundary advisories are off for this sub-agent`,
    { indent: '    ' },
  );
  return false;
}

/**
 * Agent SDK `hooks` option carrying the pre-edit boundary advisory. Undefined when the
 * workspace's own settings already run the hook, or when the dispatcher is missing.
 */
export function claudeBoundaryHooks(repoRoot) {
  if (projectBoundaryHook(repoRoot) || !boundaryPushAvailable()) return undefined;
  return {
    PreToolUse: [{
      matcher: CLAUDE_EDIT_TOOLS,
      hooks: [async (input) => {
        const additionalContext = boundaryNotice(repoRoot, input);
        return additionalContext
          ? { hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext } }
          : {};
      }],
    }],
  };
}

/** Boundary advisory for sandbox-relative files a local edit tool touched ('' when none apply). */
export function localBoundaryNotice(repoRoot, files) {
  return files.length > 0 ? boundaryNotice(repoRoot, { tool_input: { files } }) : '';
}
