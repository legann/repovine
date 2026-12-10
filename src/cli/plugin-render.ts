/**
 * Render IDE marketplace plugin bundles from onboarding SSoT into repovine-client-plugins/.
 *
 * Output layout (under --out, default: ../repovine-client-plugins):
 *   .cursor-plugin/marketplace.json
 *   .claude-plugin/marketplace.json
 *   .agents/plugins/marketplace.json
 *   repovine-plugins/{cursor,claude,codex}/…
 *
 * Wipes all generated output under outRoot before writing (preserves assets/ only).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROJECTION_VERSION } from './agent-projection.js';
import {
  AGENTS,
  COMMANDS,
  CLAUDE_SHARED_SKILLS,
  CODEX_SHARED_SKILLS,
  CURSOR_RULES,
  CURSOR_SHARED_SKILLS,
  DEFAULT_PROJECT_SUBAGENT_NAME,
  PROJECT_SAMPLE_SUBAGENT_MD,
  PROJECT_SUBAGENT_SAMPLE_FILENAME,
  PROJECT_SUBAGENT_SAMPLE_FILENAME_CODEX,
  renderClaudeFrontmatter,
  renderCursorAgentFrontmatter,
  renderCursorBody,
  renderCodexAgentToml,
  renderProjectSampleSubagentToml,
  renderSkillMarkdown,
  type OnboardingAsset,
} from './onboarding-assets.js';
import {
  buildClaudeHooksSettings,
  CLAUDE_MCP_JSON,
  AGENTS_MD,
  CODEX_CONFIG_TOML,
  CURSOR_HOOKS_SETTINGS,
  CURSOR_MCP_JSON,
} from './templates.js';
import {
  CLIENT_CAPABILITIES,
  CODEX_WINDOWS_PLUGIN_ROOT_REF,
} from './client-capabilities.js';
import { CLIENT_DISPATCHER_FILENAME, readClientDispatcherSource } from './dispatcher/index.js';
import { REPOVINE_MCP_SERVER_NAME } from './merge-config.js';

export type PluginClient = 'cursor' | 'claude' | 'codex';

/** Publish repo for marketplace installs (plugin bundles). */
export const REPOVINE_PLUGIN_REPOSITORY = 'https://github.com/legann/repovine-client-plugins';

/** Engine source repo (npm package). */
export const REPOVINE_ENGINE_REPOSITORY = 'https://github.com/legann/repovine';

const CURSOR_PLUGIN_SCHEMA = 'https://cursor.com/schemas/cursor-plugin/plugin.json';
const CLAUDE_PLUGIN_SCHEMA = 'https://json.schemastore.org/claude-code-plugin-manifest.json';
const CLAUDE_MARKETPLACE_SCHEMA = 'https://json.schemastore.org/claude-code-marketplace.json';

/**
 * Entries under outRoot that wipe never deletes: hand-placed `assets/` (logos),
 * and the repo's own VCS metadata — `repovine-client-plugins` is now its own git
 * repo, so a render must not nuke its `.git`/`.gitignore`.
 */
const PRESERVE_OUTROOT_ENTRIES = new Set(['assets', '.git', '.gitignore']);

/** Clients a full render projects. */
const ALL_PLUGIN_CLIENTS: readonly PluginClient[] = ['cursor', 'claude', 'codex'];

/**
 * Entries under outRoot that a single client's projection owns: its bundle tree and
 * its marketplace manifest. A scoped render rewrites exactly these, so rendering one
 * client leaves the other bundles in the plugins repo intact.
 */
const CLIENT_OWNED_ENTRIES: Record<PluginClient, readonly string[]> = {
  cursor: [path.join('repovine-plugins', 'cursor'), '.cursor-plugin'],
  claude: [path.join('repovine-plugins', 'claude'), '.claude-plugin'],
  codex: [path.join('repovine-plugins', 'codex'), path.join('.agents', 'plugins')],
};

export interface RenderPluginRepoOptions {
  /** repovine package root (contains package.json). */
  engineRoot: string;
  /** repovine-client-plugins root (marketplace + repovine-plugins/). */
  outRoot: string;
  version?: string;
  clients?: PluginClient[];
}

export interface RenderPluginRepoResult {
  version: string;
  projectionVersion: string;
  engineRoot: string;
  outRoot: string;
  clients: PluginClient[];
  filesWritten: number;
  paths: string[];
  wiped: string[];
}

interface RenderedAssetTarget {
  relativeDir: string;
  extension?: string;
  fileName?: string;
  render: (asset: OnboardingAsset) => string;
}

const CLIENT_ASSET_TARGETS = {
  claudePluginAgents: {
    relativeDir: 'agents',
    extension: 'md',
    render: renderClaudeFrontmatter,
  },
  claudePluginSkills: {
    relativeDir: 'skills',
    fileName: 'SKILL.md',
    render: renderSkillMarkdown,
  },
  claudeAgents: {
    relativeDir: path.join('.claude', 'agents'),
    extension: 'md',
    render: renderClaudeFrontmatter,
  },
  claudeSkills: {
    relativeDir: path.join('.claude', 'skills'),
    fileName: 'SKILL.md',
    render: renderSkillMarkdown,
  },
  cursorAgents: {
    relativeDir: path.join('.cursor', 'agents'),
    extension: 'md',
    render: renderCursorAgentFrontmatter,
  },
  cursorRules: {
    relativeDir: path.join('.cursor', 'rules'),
    extension: 'mdc',
    render: renderCursorBody,
  },
  codexAgents: {
    relativeDir: path.join('.codex', 'agents'),
    extension: 'toml',
    render: renderCodexAgentToml,
  },
  sharedAgentSkills: {
    relativeDir: path.join('.agents', 'skills'),
    fileName: 'SKILL.md',
    render: renderSkillMarkdown,
  },
} as const satisfies Record<string, RenderedAssetTarget>;

function defaultEngineRoot(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
}

function defaultOutRoot(engineRoot: string): string {
  return path.resolve(engineRoot, '..', 'repovine-client-plugins');
}

function readEngineVersion(engineRoot: string): string {
  const pkgPath = path.join(engineRoot, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { version?: string };
  if (!pkg.version) throw new Error(`Missing version in ${pkgPath}`);
  return pkg.version;
}

function removeIfExists(target: string): void {
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
  }
}

/**
 * Remove prior generator output under outRoot. Keeps assets/ (logos, screenshots).
 *
 * A full render (every client) wipes outRoot, so files dropped from the projection
 * disappear with it. A scoped render (clients subset) removes only the selected
 * clients' owned entries and leaves the other bundles and marketplaces in place.
 */
export function wipePluginOutRoot(outRoot: string, clients?: PluginClient[]): string[] {
  const removed: string[] = [];
  if (!fs.existsSync(outRoot)) {
    fs.mkdirSync(outRoot, { recursive: true });
    return removed;
  }

  const selected = clients ? new Set(clients) : undefined;
  if (selected && !ALL_PLUGIN_CLIENTS.every(client => selected.has(client))) {
    for (const client of selected) {
      for (const entry of CLIENT_OWNED_ENTRIES[client]) {
        const target = path.join(outRoot, entry);
        if (!fs.existsSync(target)) continue;
        removeIfExists(target);
        removed.push(entry);
      }
    }
    return removed.sort();
  }

  for (const entry of fs.readdirSync(outRoot, { withFileTypes: true })) {
    if (PRESERVE_OUTROOT_ENTRIES.has(entry.name)) continue;
    const target = path.join(outRoot, entry.name);
    removeIfExists(target);
    removed.push(entry.name);
  }

  return removed.sort();
}

function renderedAssetPath(bundleRoot: string, asset: OnboardingAsset, target: RenderedAssetTarget): string {
  if (target.fileName) {
    return path.join(bundleRoot, target.relativeDir, asset.name, target.fileName);
  }
  if (!target.extension) {
    throw new Error('Rendered asset target requires either extension or fileName');
  }
  return path.join(bundleRoot, target.relativeDir, `${asset.name}.${target.extension}`);
}

function writeRenderedAssets(
  bundleRoot: string,
  assets: OnboardingAsset[],
  target: RenderedAssetTarget,
  written: string[],
): void {
  for (const asset of assets) {
    const filePath = renderedAssetPath(bundleRoot, asset, target);
    writeUtf8(filePath, target.render(asset), written);
  }
}

function writeUtf8(filePath: string, content: string, written: string[]): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf-8');
  written.push(filePath);
}

function writeJson(filePath: string, value: unknown, written: string[]): void {
  writeUtf8(filePath, `${JSON.stringify(value, null, 2)}\n`, written);
}

function pinMcpJson(baseJson: string, version: string): string {
  const parsed = JSON.parse(baseJson) as {
    mcpServers: Record<string, { command: string; args: string[]; env?: Record<string, string> }>;
  };
  const server = parsed.mcpServers[REPOVINE_MCP_SERVER_NAME];
  if (server) {
    server.args = ['-y', `repovine@${version}`];
  }
  return `${JSON.stringify(parsed, null, 2)}\n`;
}

function pinCodexConfigToml(toml: string, version: string): string {
  return toml.replace(
    /args = \["-y", "repovine"\]/g,
    `args = ["-y", "repovine@${version}"]`,
  );
}

/**
 * Codex bundle projection of the managed config: pin the MCP launcher version,
 * then re-address hook commands from the project root to the plugin root
 * ($PLUGIN_ROOT; command_windows uses the cmd-style reference). Line-anchored
 * replacement over the managed hooks block, same trust model as
 * pinCodexConfigToml: only full quoted hook-command lines are rewritten, so
 * MCP args lines are never touched.
 */
function codexPluginConfigToml(toml: string, version: string): string {
  const codexHooks = CLIENT_CAPABILITIES.codex.hooks;
  const projectCommandPrefix = `command = 'node "${codexHooks.projectRootExpr}/${codexHooks.projectScriptsDir}/`;
  const windowsCommandPrefix = `command_windows = 'node "${codexHooks.projectScriptsDir}/`;
  return pinCodexConfigToml(toml, version)
    .split('\n')
    .map(line => {
      if (line.startsWith(projectCommandPrefix)) {
        return line.replace(
          `"${codexHooks.projectRootExpr}/${codexHooks.projectScriptsDir}/`,
          `"${codexHooks.pluginRootExpr}/${codexHooks.pluginScriptsDir}/`,
        );
      }
      if (line.startsWith(windowsCommandPrefix)) {
        return line.replace(
          `"${codexHooks.projectScriptsDir}/`,
          `"${CODEX_WINDOWS_PLUGIN_ROOT_REF}/${codexHooks.pluginScriptsDir}/`,
        );
      }
      return line;
    })
    .join('\n');
}

function resolveLogoRelative(outRoot: string): string | undefined {
  const candidates = ['assets/logo.svg', 'assets/logo.png', 'assets/icon.png'];
  for (const rel of candidates) {
    if (fs.existsSync(path.join(outRoot, rel))) return rel;
  }
  return undefined;
}

function basePluginFields(version: string, description: string): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    name: 'repovine',
    description,
    version,
    author: { name: 'legann' },
    license: 'MIT',
    homepage: REPOVINE_ENGINE_REPOSITORY,
    repository: REPOVINE_PLUGIN_REPOSITORY,
    keywords: [
      'mcp',
      'repovine',
      'codebase-navigation',
      'semantic-graph',
      'dependency-analysis',
      'code-intelligence',
      'annotations',
    ],
  };
  return fields;
}

function cursorPluginManifest(outRoot: string, version: string): Record<string, unknown> {
  const manifest: Record<string, unknown> = {
    $schema: CURSOR_PLUGIN_SCHEMA,
    ...basePluginFields(
      version,
      'repovine — graph-backed codebase context for Cursor (MCP, skills, agents, hooks).',
    ),
    rules: '.cursor/rules',
    agents: '.cursor/agents',
    skills: '.agents/skills',
    hooks: '.cursor/hooks.json',
    mcpServers: '.cursor/mcp.json',
  };
  const logo = resolveLogoRelative(outRoot);
  if (logo) manifest.logo = logo;
  return manifest;
}

function claudePluginManifest(outRoot: string, version: string): Record<string, unknown> {
  const manifest: Record<string, unknown> = {
    $schema: CLAUDE_PLUGIN_SCHEMA,
    ...basePluginFields(
      version,
      'repovine — graph-backed codebase context for Claude Code (MCP, skills, agents, hooks).',
    ),
  };
  const logo = resolveLogoRelative(outRoot);
  if (logo) manifest.logo = logo;
  return manifest;
}

function codexPluginManifest(outRoot: string, version: string): Record<string, unknown> {
  const manifest: Record<string, unknown> = {
    ...basePluginFields(
      version,
      'repovine — graph-backed codebase context for Codex (MCP, skills, agents, hooks).',
    ),
    mcpServers: '.mcp.json',
  };
  const logo = resolveLogoRelative(outRoot);
  if (logo) manifest.logo = logo;
  return manifest;
}

function renderCursorBundle(
  bundleRoot: string,
  outRoot: string,
  version: string,
  written: string[],
): void {
  fs.mkdirSync(bundleRoot, { recursive: true });

  writeJson(
    path.join(bundleRoot, '.cursor-plugin', 'plugin.json'),
    cursorPluginManifest(outRoot, version),
    written,
  );
  writeUtf8(path.join(bundleRoot, '.cursor', 'mcp.json'), pinMcpJson(CURSOR_MCP_JSON, version), written);
  // Cursor resolves hook commands against the workspace root and defines no
  // plugin-install-root variable, so the bundle ships the same workspace-relative
  // hooks.json as project setup.
  writeJson(path.join(bundleRoot, '.cursor', 'hooks.json'), CURSOR_HOOKS_SETTINGS, written);
  writeUtf8(path.join(bundleRoot, '.cursor', 'hooks', CLIENT_DISPATCHER_FILENAME), readClientDispatcherSource(), written);

  writeRenderedAssets(bundleRoot, AGENTS, CLIENT_ASSET_TARGETS.cursorAgents, written);
  // Cursor gets the build/lifecycle workflows as skills (no .cursor/commands surface).
  writeRenderedAssets(bundleRoot, [...COMMANDS, ...CURSOR_SHARED_SKILLS], CLIENT_ASSET_TARGETS.sharedAgentSkills, written);
  writeRenderedAssets(bundleRoot, CURSOR_RULES, CLIENT_ASSET_TARGETS.cursorRules, written);

  writeUtf8(
    path.join(bundleRoot, '.cursor', 'agents', PROJECT_SUBAGENT_SAMPLE_FILENAME),
    PROJECT_SAMPLE_SUBAGENT_MD,
    written,
  );
  writeUtf8(path.join(bundleRoot, 'INSTALL.md'), cursorInstallMd(version), written);
  writeUtf8(
    path.join(bundleRoot, 'README.md'),
    bundleReadmeMd({
      clientLabel: 'Cursor',
      version,
      skills: [...COMMANDS, ...CURSOR_SHARED_SKILLS],
      extraRows: [['Rules', assetNames(CURSOR_RULES)]],
    }),
    written,
  );
}

function renderClaudeBundle(bundleRoot: string, outRoot: string, version: string, written: string[]): void {
  fs.mkdirSync(bundleRoot, { recursive: true });

  writeJson(
    path.join(bundleRoot, '.claude-plugin', 'plugin.json'),
    claudePluginManifest(outRoot, version),
    written,
  );
  writeUtf8(path.join(bundleRoot, '.mcp.json'), pinMcpJson(CLAUDE_MCP_JSON, version), written);
  // Claude Code reads plugin hooks from the `hooks` key of hooks/hooks.json, the key project
  // settings use for the same event map.
  writeJson(path.join(bundleRoot, 'hooks', 'hooks.json'), { hooks: buildClaudeHooksSettings('plugin') }, written);
  writeUtf8(path.join(bundleRoot, 'hooks', CLIENT_DISPATCHER_FILENAME), readClientDispatcherSource(), written);
  // No CLAUDE.md or AGENTS.md: Claude Code does not load either from a plugin root. The bundle's
  // always-on surface is the SessionStart hint; the workflows ship as skills.

  writeRenderedAssets(bundleRoot, AGENTS, CLIENT_ASSET_TARGETS.claudePluginAgents, written);
  writeRenderedAssets(
    bundleRoot,
    [...COMMANDS, ...CLAUDE_SHARED_SKILLS],
    CLIENT_ASSET_TARGETS.claudePluginSkills,
    written,
  );

  writeUtf8(
    path.join(bundleRoot, 'agents', PROJECT_SUBAGENT_SAMPLE_FILENAME),
    PROJECT_SAMPLE_SUBAGENT_MD,
    written,
  );
  writeUtf8(path.join(bundleRoot, 'INSTALL.md'), claudeInstallMd(version), written);
  writeUtf8(
    path.join(bundleRoot, 'README.md'),
    bundleReadmeMd({ clientLabel: 'Claude Code', version, skills: [...COMMANDS, ...CLAUDE_SHARED_SKILLS] }),
    written,
  );
}

function renderCodexBundle(bundleRoot: string, outRoot: string, version: string, written: string[]): void {
  fs.mkdirSync(bundleRoot, { recursive: true });

  writeJson(
    path.join(bundleRoot, '.codex-plugin', 'plugin.json'),
    codexPluginManifest(outRoot, version),
    written,
  );
  writeUtf8(path.join(bundleRoot, '.mcp.json'), pinMcpJson(CLAUDE_MCP_JSON, version), written);
  writeUtf8(
    path.join(bundleRoot, '.codex', 'config.toml'),
    codexPluginConfigToml(CODEX_CONFIG_TOML, version),
    written,
  );
  writeUtf8(path.join(bundleRoot, '.codex', 'hooks', CLIENT_DISPATCHER_FILENAME), readClientDispatcherSource(), written);
  // Codex reads `AGENTS.md` and nothing else as its instruction surface, so the bundle carries the
  // same file project setup writes.
  writeUtf8(path.join(bundleRoot, 'AGENTS.md'), AGENTS_MD, written);

  writeRenderedAssets(bundleRoot, AGENTS, CLIENT_ASSET_TARGETS.codexAgents, written);
  writeRenderedAssets(
    bundleRoot,
    [...COMMANDS, ...CODEX_SHARED_SKILLS],
    CLIENT_ASSET_TARGETS.sharedAgentSkills,
    written,
  );

  writeUtf8(
    path.join(bundleRoot, '.codex', 'agents', PROJECT_SUBAGENT_SAMPLE_FILENAME_CODEX),
    renderProjectSampleSubagentToml(),
    written,
  );
  writeUtf8(path.join(bundleRoot, 'INSTALL.md'), codexInstallMd(version), written);
  writeUtf8(
    path.join(bundleRoot, 'README.md'),
    bundleReadmeMd({
      clientLabel: 'Codex',
      version,
      skills: [...COMMANDS, ...CODEX_SHARED_SKILLS],
      extraRows: [['Instructions', '`AGENTS.md`']],
    }),
    written,
  );
}

function renderMarketplaces(
  outRoot: string,
  version: string,
  clients: PluginClient[],
  written: string[],
): void {
  const generatedNote = `Generated from repovine@${version} (projection ${PROJECTION_VERSION}). Do not edit by hand.`;

  if (clients.includes('cursor')) {
    writeJson(path.join(outRoot, '.cursor-plugin', 'marketplace.json'), {
      name: 'repovine',
      owner: { name: 'legann' },
      metadata: { description: generatedNote },
      plugins: [
        {
          name: 'repovine',
          displayName: 'repovine',
          version,
          description: 'Graph-backed codebase context for AI agents (MCP + skills + agents).',
          source: './repovine-plugins/cursor',
          repository: REPOVINE_PLUGIN_REPOSITORY,
          license: 'MIT',
        },
      ],
    }, written);
  }

  if (clients.includes('claude')) {
    writeJson(path.join(outRoot, '.claude-plugin', 'marketplace.json'), {
      $schema: CLAUDE_MARKETPLACE_SCHEMA,
      name: 'repovine',
      owner: { name: 'legann' },
      metadata: { description: generatedNote },
      plugins: [
        {
          name: 'repovine',
          description: 'Graph-backed codebase context for AI agents (MCP + skills + agents).',
          version,
          source: './repovine-plugins/claude',
          repository: REPOVINE_PLUGIN_REPOSITORY,
          license: 'MIT',
        },
      ],
    }, written);
  }

  if (clients.includes('codex')) {
    writeJson(path.join(outRoot, '.agents', 'plugins', 'marketplace.json'), {
      name: 'repovine',
      interface: { displayName: 'repovine' },
      metadata: { description: generatedNote },
      plugins: [
        {
          name: 'repovine',
          version,
          description: 'Graph-backed codebase context for AI agents (MCP + skills + agents).',
          source: {
            source: 'local',
            path: './repovine-plugins/codex',
          },
          policy: {
            installation: 'AVAILABLE',
            authentication: 'ON_INSTALL',
          },
          category: 'Development',
        },
      ],
    }, written);
  }
}

function renderLicense(outRoot: string, written: string[]): void {
  writeUtf8(
    path.join(outRoot, 'LICENSE'),
    `MIT License

Copyright (c) legann

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`,
    written,
  );
}

function renderRootReadme(outRoot: string, version: string, written: string[]): void {
  writeUtf8(
    path.join(outRoot, 'README.md'),
    `# repovine-client-plugins

⚠️ **Auto-generated** from [legann/repovine](${REPOVINE_ENGINE_REPOSITORY}) @ \`v${version}\` (projection \`${PROJECTION_VERSION}\`).

Do not edit \`repovine-plugins/\` or marketplace manifests by hand. Change \`src/cli/onboarding-assets.ts\` (and related templates) in the engine repo, then re-render from there:

\`\`\`bash
# in the repovine engine repo (sibling checkout)
npm run render-client-plugins
\`\`\`

Validate the generated bundles:

\`\`\`bash
npm run render-client-plugins:validate
\`\`\`

## Layout

| Path | Role |
|------|------|
| \`.cursor-plugin/marketplace.json\` | Cursor marketplace catalog |
| \`.claude-plugin/marketplace.json\` | Claude Code marketplace catalog |
| \`.agents/plugins/marketplace.json\` | Codex marketplace catalog |
| \`repovine-plugins/cursor/\` | Cursor plugin bundle |
| \`repovine-plugins/claude/\` | Claude Code plugin bundle |
| \`repovine-plugins/codex/\` | Codex plugin bundle |
| \`assets/\` | Optional logos (preserved across renders) |

## Install (git marketplace)

- **Cursor:** add \`${REPOVINE_PLUGIN_REPOSITORY}\` as marketplace source, install \`repovine\`.
- **Claude:** \`/plugin marketplace add legann/repovine-client-plugins\` then \`/plugin install repovine@repovine\`
- **Codex:** \`codex plugin marketplace add legann/repovine-client-plugins\`

MCP in each bundle is pinned to \`npx -y repovine@${version}\`.

## Project workspace files

Plugin bundles ship agents, skills, hooks, and MCP. For workspace-local \`repovine.config.json\`, \`repovine.domains.json\`, \`.repovine/\`, and \`.gitignore\` cache entries, run in the **target repository**:

\`\`\`bash
npx repovine@${version} setup
\`\`\`

Use \`npx repovine@${version} setup <cursor|claude|codex|all>\` to also scaffold a client directly when you are not installing the marketplace plugin.

## Engine

${REPOVINE_ENGINE_REPOSITORY}

MIT — see [LICENSE](LICENSE).
`,
    written,
  );
}

/**
 * The plugin MCP starts through `npx`, so repovine runs from the npx cache and the ML package
 * is looked up in the workspace. Every INSTALL.md carries the one command that turns it on.
 */
const SEMANTIC_SEARCH_INSTALL_NOTE = `## Semantic search (optional)

\`search_context\` runs on the token index out of the box. In-process embeddings need one more
package in the repository:

\`\`\`bash
npm install @huggingface/transformers
\`\`\`

Installing repovine does not pull it: its ONNX runtime weighs ~700 MB. Without it the build logs
one warning and search stays on the token index.
`;

interface BundleReadmeInput {
  clientLabel: string;
  version: string;
  skills: readonly OnboardingAsset[];
  /** Client-specific component rows: [component, contents]. */
  extraRows?: ReadonlyArray<readonly [string, string]>;
}

function assetNames(assets: readonly OnboardingAsset[]): string {
  return assets.map((asset) => `\`${asset.name}\``).join(', ');
}

/**
 * Bundle README: the bundle's components and everything the plugin runs, fetches, and writes.
 * Plugin directories display this file and review the plugin against its disclosure, so the
 * table lists every network fetch and every file write the MCP server, hooks, and CLI perform.
 */
function bundleReadmeMd({ clientLabel, version, skills, extraRows = [] }: BundleReadmeInput): string {
  const agents = `${assetNames(AGENTS)}, \`${DEFAULT_PROJECT_SUBAGENT_NAME}\``;
  const extra = extraRows.map(([component, contents]) => `| ${component} | ${contents} |\n`).join('');
  return `# repovine ${clientLabel} plugin

repovine is a local MCP server. It derives a graph of the open repository: packages, modules, exported symbols, entrypoints, configuration, and runtime resources. Agents query the graph and keep shared annotations in the repository. This plugin connects repovine to ${clientLabel}.

## Components

| Component | Contents |
|---|---|
| MCP server | \`${REPOVINE_MCP_SERVER_NAME}\`: \`npx -y repovine@${version}\` over stdio |
| Skills | ${assetNames(skills)} |
| Agents | ${agents} |
| Hooks | Boundary advisory before edits, stale-graph notice after edits, MCP hint at session start |
${extra}
## Runs, fetches, and writes

| Action | Trigger | Location |
|---|---|---|
| Downloads \`repovine@${version}\` and its dependencies from the npm registry | First MCP server start | npm cache |
| Reads repository files and builds the graph in-process | Server start, \`refresh_context\` | Local |
| Writes the graph cache and advisory state | Graph build, \`decline_advisory\` | \`<repo>/.repovine/\` |
| Writes annotations | \`write_annotation\`, \`merge_annotations\`, \`refresh_context\` with \`cleanupOrphans\` | \`<repo>/repovine.annots.json\` |
| Runs read-only \`git\` commands: \`rev-parse\`, \`ls-files\`, \`cat-file\`, \`diff\`, \`show\` | Annotation merge checks; \`repovine delivery\` and \`repovine agents\` commands | Local |
| Hooks read \`.repovine/\` and \`repovine.annots.json\`, then print advisory text | Before and after edits, session start | Local |
| Downloads the MiniLM embedding model (~91 MB) from Hugging Face | First semantic search, only with \`@huggingface/transformers\` installed in the repository | \`~/.cache/repovine/models\`; \`%LOCALAPPDATA%\\repovine\\models\` on Windows; \`REPOVINE_MODEL_CACHE\` overrides |
| Writes \`repovine.config.json\`, \`repovine.domains.json\`, and \`.gitignore\` entries | \`npx repovine@${version} setup\`, run by hand (see [INSTALL.md](INSTALL.md)) | \`<repo>/\` |

repovine sends no telemetry. The MCP server and hooks make no other network requests.

## Source and license

Engine source: ${REPOVINE_ENGINE_REPOSITORY}. License: MIT.
`;
}

function cursorInstallMd(version: string): string {
  return `# repovine Cursor plugin

Bundled from repovine@${version}. MCP server: \`${REPOVINE_MCP_SERVER_NAME}\` (\`npx -y repovine@${version}\`).

After installing from the marketplace, open a workspace and run:

\`\`\`bash
npx repovine@${version} setup
\`\`\`

to create \`repovine.config.json\`, \`repovine.domains.json\`, \`.repovine/\`, and cache \`.gitignore\` entries. \`setup\` builds the graph by default so the first MCP start is warm.

${SEMANTIC_SEARCH_INSTALL_NOTE}`;
}

function claudeInstallMd(version: string): string {
  return `# repovine Claude Code plugin

Bundled from repovine@${version}. MCP server: \`${REPOVINE_MCP_SERVER_NAME}\` (\`npx -y repovine@${version}\`).

In the target repository:

\`\`\`bash
npx repovine@${version} setup
\`\`\`

\`setup\` builds the graph by default so the first MCP start is warm. The marketplace plugin supplies Claude agents, skills, hooks, and MCP.

${SEMANTIC_SEARCH_INSTALL_NOTE}`;
}

function codexInstallMd(version: string): string {
  return `# repovine Codex plugin

Bundled from repovine@${version}. MCP server: \`${REPOVINE_MCP_SERVER_NAME}\` (\`npx -y repovine@${version}\`).

In the target repository:

\`\`\`bash
npx repovine@${version} setup
\`\`\`

\`setup\` builds the graph by default so the first MCP start is warm. The marketplace plugin supplies Codex agents, skills, hooks, and MCP.

${SEMANTIC_SEARCH_INSTALL_NOTE}`;
}

export function renderPluginRepo(options: Partial<RenderPluginRepoOptions> = {}): RenderPluginRepoResult {
  const engineRoot = path.resolve(options.engineRoot ?? defaultEngineRoot());
  const outRoot = path.resolve(options.outRoot ?? defaultOutRoot(engineRoot));
  const version = options.version ?? readEngineVersion(engineRoot);
  const clients: PluginClient[] = options.clients ?? [...ALL_PLUGIN_CLIENTS];

  const wiped = wipePluginOutRoot(outRoot, clients);
  const written: string[] = [];
  const pluginsDir = path.join(outRoot, 'repovine-plugins');
  fs.mkdirSync(pluginsDir, { recursive: true });

  if (clients.includes('cursor')) {
    renderCursorBundle(path.join(pluginsDir, 'cursor'), outRoot, version, written);
  }
  if (clients.includes('claude')) {
    renderClaudeBundle(path.join(pluginsDir, 'claude'), outRoot, version, written);
  }
  if (clients.includes('codex')) {
    renderCodexBundle(path.join(pluginsDir, 'codex'), outRoot, version, written);
  }

  fs.mkdirSync(path.join(outRoot, '.agents', 'plugins'), { recursive: true });
  renderMarketplaces(outRoot, version, clients, written);
  renderLicense(outRoot, written);
  renderRootReadme(outRoot, version, written);

  return {
    version,
    projectionVersion: PROJECTION_VERSION,
    engineRoot,
    outRoot,
    clients,
    filesWritten: written.length,
    paths: written.map(p => path.relative(outRoot, p)).sort(),
    wiped,
  };
}

export { defaultEngineRoot, defaultOutRoot, readEngineVersion };
