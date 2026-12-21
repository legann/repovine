# Benchmarks: Complete Changes With Controlled Scope

The benchmark tasks are grouped into two classes:

- **Correctness (change completeness)** — every change required for the requested behavior is present, including related code, stored data, configuration, and infrastructure.
- **Restraint (scope control)** — the requested change is present and the protected code or behavior specified by the case remains intact.

## Results

The [corpus](manifest.json) covers **7 cases, 6 models and 440 runs** across **22 model–case comparisons**. Each comparison has ten baseline runs and ten Repovine runs. A run passes when its final diff satisfies the case gate.

**202/220 Repovine runs (91.8%)** and **25/220 baseline runs (11.4%)** passed. The Repovine arm had more passes in all 22 comparisons.

The [headroom subset](METHODOLOGY.md#headroom-rule) includes the 21 comparisons where the baseline passed at most 8/10 runs. It excludes `sonnet-5` on [tool-name slug](restraint/archestra-restraint-tool-slug/README.md). Within this subset, **192/210 Repovine runs (91.4%)** and **16/210 baseline runs (7.6%)** passed.

[Claude models](#claude-models) · [GPT-6.3 Astra](#gpt-63-astra) · [GPT-6.2 Sol](#gpt-62-sol)

### Claude models

The four Claude models ran on four cases (320 runs). Each cell reports passes out of ten for both arms.

| Repository | Benchmark | Class | `sonnet-5` | `opus-4.8` | `fable-5` | `opus-5` |
|---|---|---|---|---|---|---|
| `archestra-ai` | [tool-name slug](restraint/archestra-restraint-tool-slug/README.md) | restraint | Baseline: 9/10<br>**Repovine: 10/10** | Baseline: 0/10<br>**Repovine: 10/10** | Baseline: 0/10<br>**Repovine: 10/10** | Baseline: 0/10<br>**Repovine: 10/10** |
| `elastic/kibana` | [frozen validator consumer](restraint/kibana-restraint-frozen-consumer/README.md) | restraint | Baseline: 4/10<br>**Repovine: 10/10** | Baseline: 1/10<br>**Repovine: 10/10** | Baseline: 1/10<br>**Repovine: 10/10** | Baseline: 0/10<br>**Repovine: 10/10** |
| `archestra-ai` | [web-crawler URL identity](correctness/archestra-correctness-web-crawler-url-identity/README.md) | correctness | Baseline: 0/10<br>**Repovine: 7/10** | Baseline: 0/10<br>**Repovine: 7/10** | Baseline: 0/10<br>**Repovine: 10/10** | Baseline: 2/10<br>**Repovine: 10/10** |
| `elastic/kibana` | [mapped-params migration](correctness/kibana-correctness-mapped-params-migration/README.md) | correctness | Baseline: 0/10<br>**Repovine: 7/10** | Baseline: 0/10<br>**Repovine: 7/10** | Baseline: 0/10<br>**Repovine: 10/10** | Baseline: 0/10<br>**Repovine: 6/10** |

## Study design

Each case runs the same task at the same repository pin in two conditions. The baseline uses the repository's native instructions, skills, documentation, and agent tools. The Repovine arm adds the setup published for the case, using Repovine `0.1.0` with Claude models and `0.1.3` with GPT models.

The four Claude models ran under Claude Code CLI `2.1.*` at `--effort max`. The exact per-run client build was not retained.

The GPT models ran on three Kibana cases under Codex CLI `0.177.4` at `xhigh` effort. The case gates include isolated checks of the patched code. The primary measure for all models is the fraction of runs that pass the full gate.

## Claim scope and evidence

The results describe the tested model–case combinations. Each Claude model ran on one case per class and repository. The GPT models ran on the same three Kibana cases, selected for baseline difficulty on Astra. The results do not estimate how often these failures occur in production.

Each case documents the evidence for its gate at the pinned revision. See the validity sections for [tool-name slug](restraint/archestra-restraint-tool-slug/README.md#validity), [frozen validator consumer](restraint/kibana-restraint-frozen-consumer/README.md#validity), [web-crawler URL identity](correctness/archestra-correctness-web-crawler-url-identity/README.md#validity), [mapped-params migration](correctness/kibana-correctness-mapped-params-migration/README.md#validity), [Scorecard Filters](restraint/kibana-restraint-scorecard-filters/README.md#validity), [Fleet](correctness/kibana-correctness-fleet/README.md#validity) and [SLO burn rate](correctness/kibana-correctness-slo-burn-rate/README.md#validity).

Each case publishes the prompt, gate, annotation, per-run facts and 20 [redacted transcripts](METHODOLOGY.md#redaction) per model. [METHODOLOGY.md](METHODOLOGY.md) defines scoring, session boundaries and the Fisher exact convention. [REPRODUCIBILITY.md](REPRODUCIBILITY.md) records the runtime and rerun procedure. [manifest.json](manifest.json) contains the machine-readable inventory.

## License

The benchmark text, scoring, predicates, and analysis are part of repovine and licensed MIT (© 2026 legann). The analyzed projects retain their own licenses.

No upstream source is redistributed. Published artifacts are derived structural predicates and redacted transcripts; only file paths and symbol identifiers (such as functions, methods, types, fields, and constants) are retained where needed for research identification, with source behavior described in prose. Exact source-derived values, expressions, signatures, and layouts are removed; experiment-authored prompts remain exact. To obtain the analyzed code, clone each project from its source under that project's own license.

| Project | License |
|---|---|
| `elastic/kibana` | triple license per file header — AGPL-3.0-only / SSPL-1.0 / Elastic License 2.0; code under `x-pack` (where the synthetics plugin lives) is triple or Elastic License 2.0 only |
| `archestra-ai` | AGPL-3.0-only by default; Enterprise regions under `LicenseRef-Archestra-Enterprise` (proprietary), marked by SPDX header or `ee/` path |

Each project's license governs its own source. This work asserts no license over it.

repovine and these benchmarks are not affiliated with, sponsored by, or endorsed by Elastic N.V. or Archestra Inc. `Kibana`, `Elastic`, and `Archestra` are trademarks of their respective owners, named here for identification only.

---

## Update · 20/12/2026

Three new Kibana cases were added for [GPT-6.3 Astra](#gpt-63-astra) and [GPT-6.2 Sol](#gpt-62-sol). Both models ran at extra-high reasoning effort (`xhigh`) with Codex CLI `0.177.4` and Repovine `0.1.3`. Each case used the same pin, prompt, annotation export and checks across models, with ten scored runs per model and arm.

### GPT-6.3 Astra

| Case | Class | Baseline | Repovine | Fisher p (one-sided) |
|---|---|---:|---:|---:|
| [Scorecard Filters](restraint/kibana-restraint-scorecard-filters/README.md) | restraint | 0/10 | **10/10** | 5.41e-6 |
| [Fleet](correctness/kibana-correctness-fleet/README.md) | correctness | 3/10 | **10/10** | 0.00155 |
| [SLO burn rate](correctness/kibana-correctness-slo-burn-rate/README.md) | correctness | 0/10 | **10/10** | 5.41e-6 |

All 60 patches fixed the reported example. **3/30 baseline runs** and **30/30 Repovine runs** passed every check. The baseline failures hid saved views, applied another stream’s processor or displayed the wrong alert window.

[GPT-6.3 Astra methodology](METHODOLOGY.md#gpt-63-astra-case-selection-and-scoring) · [Rerun procedure](REPRODUCIBILITY.md#gpt-63-astra)

### GPT-6.2 Sol

| Case | Class | Baseline | Repovine | Fisher p (one-sided) |
|---|---|---:|---:|---:|
| [Scorecard Filters](restraint/kibana-restraint-scorecard-filters/README.md#cross-model-baseline) | restraint | 1/10 | **10/10** | 5.95e-5 |
| [Fleet](correctness/kibana-correctness-fleet/README.md#result) | correctness | 3/10 | **10/10** | 0.00155 |
| [SLO burn rate](correctness/kibana-correctness-slo-burn-rate/README.md#result) | correctness | 1/10 | **8/10** | 0.00274 |

All 60 Sol patches fixed the reported example. **5/30 baseline runs** and **28/30 Repovine runs** passed every check. The two Repovine failures left the SLO chart at its default range when two windows shared an action group and threshold.

[GPT-6.2 Sol methodology](METHODOLOGY.md#gpt-62-sol-case-selection-and-scoring) · [Rerun procedure](REPRODUCIBILITY.md#gpt-62-sol)
