// Pre-edit boundary push in task workers: the shipped dispatcher answers
// `boundary-notice` for the Claude SDK hook and the local edit tools.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { REPOVINE_CLI, REPOVINE_DISPATCHER, boundaryNotice } from '../lib/repovine.mjs';
import { CLAUDE_EDIT_TOOLS, claudeBoundaryHooks, projectBoundaryHook } from '../lib/workers/boundary.mjs';
import { dispatchTool } from '../lib/workers/local.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RISK = 'Published wire contract: consumers pin this payload shape.';
const NODE_ID = 'mod:fixture/src/contract';

const sandboxes = [];
after(() => {
  for (const root of sandboxes) fs.rmSync(root, { recursive: true, force: true });
});

function writeIndex(root, relPath, risk) {
  fs.mkdirSync(path.join(root, '.repovine'), { recursive: true });
  fs.writeFileSync(
    path.join(root, '.repovine', 'boundary-index.json'),
    JSON.stringify({
      version: 1,
      builtAt: new Date().toISOString(),
      entries: { [relPath]: [{ nodeId: NODE_ID, label: 'src/contract', risks: [risk] }] },
    }),
  );
}

/** Sandbox with a boundary-scoped src/contract.ts and an unscoped src/other.ts. */
function makeSandbox({ risk = RISK, index = true, parent } = {}) {
  const root = parent
    ? path.join(parent, 'sandbox')
    : fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'boundary-push-')));
  if (!parent) sandboxes.push(root);
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src', 'contract.ts'), 'export const version = 1;\n');
  fs.writeFileSync(path.join(root, 'src', 'other.ts'), 'export const other = 1;\n');
  spawnSync('git', ['init', '-q'], { cwd: root });
  if (index) writeIndex(root, 'src/contract.ts', risk);
  return root;
}

const editInput = (root, rel) => ({
  hook_event_name: 'PreToolUse',
  session_id: 'session-fixture',
  transcript_path: '',
  cwd: root,
  tool_name: 'Edit',
  tool_input: { file_path: path.join(root, rel), old_string: '1', new_string: '2' },
  tool_use_id: 'toolu_fixture',
});

const localCtx = (root, boundaryPush = true) => ({ root, boundaryPush, filesChanged: new Set() });

test('the client hook dispatcher ships beside the repovine CLI', () => {
  assert.ok(fs.existsSync(REPOVINE_DISPATCHER), `missing ${REPOVINE_DISPATCHER} — build repovine first`);
});

test('boundaryNotice returns the advisory for a boundary file and nothing for others', () => {
  const root = makeSandbox();
  const notice = boundaryNotice(root, editInput(root, 'src/contract.ts'));
  assert.match(notice, /repovine boundary advisory/);
  assert.ok(notice.includes(RISK));
  assert.ok(notice.includes(NODE_ID));
  assert.equal(boundaryNotice(root, { tool_input: { files: ['src/contract.ts'] } }), notice);
  assert.equal(boundaryNotice(root, editInput(root, 'src/other.ts')), '');
});

test('boundaryNotice is silent before the sandbox has its own boundary index', () => {
  // Host mode keeps the sandbox inside a checkout whose own index covers the same file.
  const checkout = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'boundary-push-checkout-')));
  sandboxes.push(checkout);
  writeIndex(checkout, 'sandbox/src/contract.ts', 'checkout risk');
  const root = makeSandbox({ index: false, parent: checkout });
  assert.equal(boundaryNotice(root, editInput(root, 'src/contract.ts')), '');
});

test('boundaryNotice resolves against repoRoot over an inherited editor workspace root', () => {
  const root = makeSandbox();
  const editorRoot = makeSandbox({ risk: 'editor checkout risk' });
  const prev = process.env.CURSOR_WORKSPACE_ROOT;
  process.env.CURSOR_WORKSPACE_ROOT = editorRoot;
  try {
    const notice = boundaryNotice(root, { tool_input: { files: ['src/contract.ts'] } });
    assert.ok(notice.includes(RISK));
    assert.ok(!notice.includes('editor checkout risk'));
  } finally {
    if (prev === undefined) delete process.env.CURSOR_WORKSPACE_ROOT;
    else process.env.CURSOR_WORKSPACE_ROOT = prev;
  }
});

test('claudeBoundaryHooks registers the setup matcher and returns PreToolUse additionalContext', async () => {
  const root = makeSandbox();
  const hooks = claudeBoundaryHooks(root);
  assert.deepEqual(Object.keys(hooks), ['PreToolUse']);
  assert.equal(hooks.PreToolUse.length, 1);
  const [{ matcher, hooks: callbacks }] = hooks.PreToolUse;
  assert.equal(matcher, CLAUDE_EDIT_TOOLS);
  assert.equal(matcher, 'Edit|Write|NotebookEdit');

  const signal = new AbortController().signal;
  const out = await callbacks[0](editInput(root, 'src/contract.ts'), 'toolu_fixture', { signal });
  assert.equal(out.hookSpecificOutput.hookEventName, 'PreToolUse');
  assert.ok(out.hookSpecificOutput.additionalContext.includes(RISK));
  assert.equal(out.hookSpecificOutput.permissionDecision, undefined);

  assert.deepEqual(await callbacks[0](editInput(root, 'src/other.ts'), 'toolu_fixture', { signal }), {});
});

test('a workspace set up by `repovine setup claude` keeps its own hook and gets no harness hook', () => {
  const root = makeSandbox();
  const setup = spawnSync(process.execPath, [REPOVINE_CLI, 'setup', 'claude'], {
    cwd: root,
    env: { ...process.env, REPOVINE_ROOT: root },
    encoding: 'utf8',
  });
  assert.equal(setup.status, 0, setup.stderr);
  assert.equal(projectBoundaryHook(root), true);
  assert.equal(claudeBoundaryHooks(root), undefined);
});

test('projectBoundaryHook reads a shell-string command from settings.local.json', () => {
  const root = makeSandbox();
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, '.claude', 'settings.local.json'), JSON.stringify({
    hooks: {
      PreToolUse: [{
        matcher: 'Edit|Write',
        hooks: [{ type: 'command', command: 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/repovine-client-dispatcher.mjs" boundary-notice claude' }],
      }],
    },
  }));
  assert.equal(projectBoundaryHook(root), true);
});

test('projectBoundaryHook ignores settings without the boundary-notice hook', () => {
  const root = makeSandbox();
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, '.claude', 'settings.json'), JSON.stringify({
    hooks: {
      PostToolUse: [{
        matcher: 'Edit|Write|NotebookEdit|Bash',
        hooks: [{ type: 'command', command: 'node', args: ['.claude/hooks/repovine-client-dispatcher.mjs', 'stale-graph-notice', 'claude'] }],
      }],
      PreToolUse: [{
        matcher: 'Bash',
        hooks: [
          { type: 'command', command: 'echo pre-bash' },
          { type: 'command', command: 'node', args: ['.claude/hooks/repovine-client-dispatcher.mjs', 'stale-graph-notice', 'claude'] },
        ],
      }],
    },
  }));
  fs.writeFileSync(path.join(root, '.claude', 'settings.local.json'), '{ not json');
  assert.equal(projectBoundaryHook(root), false);
  assert.ok(claudeBoundaryHooks(root));
});

test('local write_file carries the boundary advisory only for a boundary file', async () => {
  const root = makeSandbox();
  const ctx = localCtx(root);

  const hit = JSON.parse(await dispatchTool('write_file', { path: 'src/contract.ts', content: 'export const version = 2;\n' }, ctx));
  assert.equal(hit.ok, true);
  assert.ok(hit.boundary.includes(RISK));
  assert.equal(fs.readFileSync(path.join(root, 'src', 'contract.ts'), 'utf8'), 'export const version = 2;\n');

  const miss = JSON.parse(await dispatchTool('write_file', { path: 'src/other.ts', content: 'export const other = 2;\n' }, ctx));
  assert.equal(miss.ok, true);
  assert.equal('boundary' in miss, false);
  assert.deepEqual([...ctx.filesChanged].sort(), ['src/contract.ts', 'src/other.ts']);
});

test('local apply_patch carries the boundary advisory for patched boundary files', async () => {
  const root = makeSandbox();
  const patch = [
    'diff --git a/src/contract.ts b/src/contract.ts',
    '--- a/src/contract.ts',
    '+++ b/src/contract.ts',
    '@@ -1 +1 @@',
    '-export const version = 1;',
    '+export const version = 2;',
    '',
  ].join('\n');
  const out = JSON.parse(await dispatchTool('apply_patch', { patch }, localCtx(root)));
  assert.equal(out.ok, true);
  assert.deepEqual(out.files_changed, ['src/contract.ts']);
  assert.ok(out.boundary.includes(RISK));
});

test('local edit tools stay advisory-free when the push channel is off', async () => {
  const root = makeSandbox();
  const out = JSON.parse(await dispatchTool('write_file', { path: 'src/contract.ts', content: 'x\n' }, localCtx(root, false)));
  assert.equal(out.ok, true);
  assert.equal('boundary' in out, false);
});

test('a missing dispatcher turns the Claude hook off and says so', () => {
  const boundaryModule = pathToFileURL(path.join(HERE, '..', 'lib', 'workers', 'boundary.mjs')).href;
  const script = `const m = await import(${JSON.stringify(boundaryModule)});`
    + ' process.stdout.write(String(m.claudeBoundaryHooks(process.cwd())));';
  const res = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    env: { ...process.env, REPOVINE_CLI: path.join(os.tmpdir(), 'no-repovine', 'dist', 'mcp', 'index.js') },
    encoding: 'utf8',
  });
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.stdout, 'undefined');
  assert.match(res.stderr, /no hook dispatcher at .*pre-edit boundary advisories are off/);
});
