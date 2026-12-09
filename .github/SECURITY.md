# Security Policy

## Supported versions

repovine is currently in preview. Security fixes are provided for the latest
`0.1.x` release only.

| Version | Supported |
| --- | --- |
| Latest `0.1.x` | Yes |
| Earlier releases | No |

## Reporting a vulnerability

Report vulnerabilities through
[GitHub private vulnerability reporting](https://github.com/legann/repovine/security/advisories/new)
(**Security** → **Report a vulnerability**). The report opens a draft advisory visible only to the
reporter and the maintainers. Without a GitHub account, email
[oleg.kordn@gmail.com](mailto:oleg.kordn@gmail.com) with `[SECURITY] repovine` in the subject.

Vulnerability details and sensitive data stay out of public issues, discussions, and pull requests.
A report includes the affected version, impact, reproduction steps, and any suggested mitigation.

| Stage | Timeline |
| --- | --- |
| Acknowledgement | Within three business days |
| Initial assessment | Within seven calendar days |
| Status updates | At least every seven calendar days until the report is resolved or closed |
| Disclosure | Advisory published after the fixed release ships |

## Scope

| In scope | Out of scope |
| --- | --- |
| repovine source in this repository | Compromise of the host running repovine (OS, shell, filesystem, credentials on the machine) |
| The published `repovine` and `@repovine/plugin-sdk` npm packages | Coding agents and MCP clients that consume repovine |
| Direct dependencies repovine pins and ships in its tarball | Transitive advisories repovine cannot reach or fix (see Known audit findings) |
| The MCP tool surface served over stdio | Third-party plugins not maintained in this repository |

### Plugin trust boundary

Configured plugins are executable dependencies: repovine loads their entrypoints in its own
process. Manifest, conformance, and emitted-fact validation constrain the contract and output shape;
they do not sandbox plugin code. Install and enable only trusted plugin packages.

## Secrets and repository data

The engine records environment-variable names, not their values, and
`write_annotation` rejects obvious secret values. Even with those safeguards,
do not put tokens, `.env` values, credentials, or customer data in annotations,
fixtures, logs, issues, or vulnerability reproductions. Redact sensitive values
before sharing supporting material.

## Known audit findings

`npm audit` reports five moderate advisories in the development install, all reached through jest.
`scripts/audit-gate.mjs` allowlists them: `npm run audit:check` accepts these five and fails on any
new one. The Delivery Protocol harness demo has its own lockfile, runs the same gate in CI, and audits
clean.

| Advisory | Package (path) | Status |
| --- | --- | --- |
| [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) | `glob` 10 via jest → `test-exclude` | Fixed in `glob` >= 13.0.7. `test-exclude` requires `glob` ^10. |
| [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c) | `glob` 13 via jest | Fixed in `glob` >= 14.0.6. jest requires `glob` ^13. |
| [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g) | `glob` 10 and 13 via jest | Fixed in `glob` >= 14.0.6. jest requires `glob` ^13, `test-exclude` requires ^10. |
| [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) | `minimatch` 9 and 10 via jest → `glob`, `test-exclude` | Fixed in `minimatch` >= 11.0.1. `glob` and `test-exclude` require ^9 or ^10. |
| [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) | `minimatch` 9 and 10 via jest → `glob`, `test-exclude` | Fixed in `minimatch` >= 11.0.8. `glob` and `test-exclude` require ^9 or ^10. |

jest is a development dependency and ships in no published package. The production tree audits clean:
`npm audit --omit=dev` reports no findings.
