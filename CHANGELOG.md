# Changelog

All notable changes to this project are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Plugin bundles ship a `README.md`: components, plus every download, process, and file write with its trigger and location. `validate-client-plugins` requires one of at least 40 words in each bundle, the claude.ai plugin directory floor.
- README: client plugin install commands for Claude Code, Codex, and Cursor.

## [0.1.3] - 2026-12-10

### Fixed

- Claude plugin bundle: `hooks/hooks.json` nests the event map under a `hooks` key. Claude Code rejected the 0.1.2 file and loaded none of the plugin's hooks.
- Project subagent scaffold is `_TEMPLATE.project-subagent.md.tmpl` (`.toml.tmpl` for Codex). Clients skip the `.tmpl` file. The `.md`/`.toml` scaffold registered an agent named `{{agent-name}}`.
- Plugin bundles ship agents and skills only. The copy scaffold and the Claude bundle's `CLAUDE.md`/`AGENTS.md` are gone; Claude Code reads neither file from a plugin root.
- MCP `initialize` reports the package version in `serverInfo.version`. It was hardcoded to `0.1.0`.
- Claude session-start hint names the MCP server and tool prefix per install: `mcp__repovine__` for project setup, `mcp__plugin_repovine_repovine__` for the plugin. Plugin hooks pass `plugin` as the dispatcher's scope argument.

## [0.1.2] - 2026-12-10

### Added

- Harness demo: pre-edit boundary advisory for task workers. Claude workers get an Agent SDK `PreToolUse` hook; local workers get a `boundary` field on edit-tool results.

### Fixed

- `repovine setup` MCP config plan: the plan-line pattern matches in linear time. The previous pattern backtracked exponentially on a long hyphenated reason (CodeQL `js/redos`).

### Security

- Pinned runtime dependencies moved past published advisories: `@modelcontextprotocol/sdk` 1.30.0 → 1.32.2, `zod` 4.4.3 → 4.6.7, `js-yaml` 4.3.0 → 4.3.3.

## [0.1.1] - 2026-08-03

### Fixed

- Bin `dist/mcp/index.js` ships executable (`0755`). 0.1.0 shipped it `0644`, breaking `npx repovine` with `EACCES` where npm's install-time chmod did not apply.

## [0.1.0] - 2026-07-25

Initial public preview release.

### Added

**Repository graph and context tools** — a language-agnostic graph of packages, modules, exported symbols, domains, templates, entrypoints, configuration, runtime resources, and their relationships. MCP tools support navigation, dependency impact, runtime-flow tracing, configuration discovery, architecture review, and graph maintenance.

**Language and infrastructure coverage** — first-class TypeScript/JavaScript extraction, partial Python extraction, supported framework semantics, and selected SAM/CloudFormation, Terraform, Kubernetes, Helm, Dockerfile, docker-compose, and Vercel resources. Repositories containing supported IaC can be indexed without a source project. See [supported stacks](README.md#supported-stacks).

**Semantic context** — Git-versioned annotations with freshness, validation, merge, and review guidance. Deterministic token search works locally by default; optional local embeddings improve fuzzy retrieval without requiring a database.

**Client integration and CLI** — setup for Cursor, Claude Code, and Codex, including MCP configuration, skills, hooks, agents, and instructions. The CLI provides setup, graph build, status, diagnostics, and cleanup commands.

**Delivery Protocol v1** — a harness/CI contract for structured assignments, agent results, and compliance reports grounded in observable repository state. The release includes protocol and validation CLI surfaces plus a runnable [LangGraph harness demo](examples/delivery-protocol-harness-demo). See the [integration guide](docs/delivery-protocol.md).

**Plugin SDK preview** — `@repovine/plugin-sdk@0.1.0` and runtime `apiVersion: 1` expose public fact-producing contracts for built-in and third-party source and IaC plugins while core retains graph identities and ontology. See the [plugin authoring guide](docs/plugin-authoring.md).

**Tier-1 platforms and distribution** — the package, CLI, stdio MCP server, client integration, and optional semantic search support Linux x64, Windows x64, and macOS arm64. npm and MCP Registry distribution metadata are included. See [platform support](docs/platform-support.md).

### Notes

- Requires Node.js 22 or later.
- MCP uses stdio transport only in v1.
- The Plugin SDK is preview; pin its exact version and consult release notes before upgrading.
- Python and IaC coverage are partial and expand through plugins.
- Optional semantic embeddings download a model into the local cache on first use.
