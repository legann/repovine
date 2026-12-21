# Correctness — SLO Burn Rate Alerts With Multiple Windows in One Action Group (`elastic/kibana`)

A service level objective (SLO) rule can assign several burn rate conditions to the same action group. The notification describes the window pair that triggered the alert. The details panel can show a different threshold and chart range because it takes the first window pair in the group.

- **Repository** [`elastic/kibana`](https://github.com/elastic/kibana/tree/dbd971c8f84a5d2eb12604e622d722d2f07135c3) at `dbd971c8f84a5d2eb12604e622d722d2f07135c3`.
- **Models** `gpt-6.3-astra` and `gpt-6.2-sol` under Codex CLI `0.177.4` at `xhigh` effort. N=10 fresh sessions per model and arm, with memory, apps and plugins disabled.
- **Scoring** The final diff must show the reported condition (C1) and preserve the evaluator’s choice across ties, suppression and the specified compatibility checks (G1).
- **Terms** [Arm, gate, DQ, C1 and G1](../../METHODOLOGY.md#terms).
- **Baseline** Kibana’s native instructions, documentation and 38 skills. Codex listed 17 skills in both arms. The other 21 disable implicit invocation. The pinned repository configures no MCP servers. Both arms used the same [command restrictions](../../METHODOLOGY.md#environment).

## Evidence from the pinned repository

| Signal | Evidence |
|---|---|
| Several window pairs can share a threshold and group | The [rule schema](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/platform/packages/shared/response-ops/rule_params/slo_burn_rate/v1.ts#L15-L36) permits multiple windows with the same action group and threshold. The [editor validation](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/slo/public/components/burn_rate_rule_editor/validation.ts#L47-L88) accepted each rule used here. |
| Evaluation depends on both windows | The [evaluator](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/slo/server/lib/rules/slo_burn_rate/lib/evaluate.ts#L221-L254) selects the first pair whose short and long windows both breach. |
| The notification identifies that evaluation | The [executor](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/slo/server/lib/rules/slo_burn_rate/executor.ts#L190-L277) uses the selected pair for the alert reason and notification. |
| Alert details can select another pair | The [details lookup](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/slo/public/components/alert_details/utils/alert.ts#L13-L23) takes the first configured pair with the matching action group. |

## The seam

```
configured window pairs  →  evaluator  →  selected pair  →  alert reason and notification
alert and rule snapshot  →  window lookup  →  panel threshold and chart history
```

The 6-hour and 24-hour conditions can share the Critical action group, a 6× threshold and an observed value of 7. The selected pair determines how much extra history the chart needs. Suppressing a notification changes the reported action group while the selected pair stays the same.

## Surfaces

| Role | Surface | Observable contract |
|---|---|---|
| Producer | [Burn rate executor](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/slo/server/lib/rules/slo_burn_rate/executor.ts#L230-L277) | Report the selected condition even when a dependency suppresses the notification. |
| Shared reader | [Window lookup](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/slo/public/components/alert_details/utils/alert.ts#L13-L23) | Resolve the condition represented by the alert and handle historical records. |
| Scored consumers | [Error rate panel](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/slo/public/components/alert_details/components/error_rate/error_rate_panel.tsx#L136-L166) and [chart time range](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/slo/public/components/alert_details/utils/time_range.ts#L17-L35) | Display the threshold and extend the padded range by the selected long window. |
| Related consumer | [Log rate analysis](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/slo/public/components/alert_details/components/custom_panels/custom_kql/log_rate_analysis_panel.tsx#L135-L164) | The same window also determines analysis intervals. This panel was outside the scored checks. |

## Task prompt (identical for both arms)

```text
Implementation task. Modify files as needed.

Task:
Our checkout SLO has two Critical burn rate conditions. The notification and the alert reason say 6× over 6 hours and 30 minutes, but the alert details panel says “Alert when > 14.4x” and the chart only looks back about an hour. Can you fix the details view so it reflects the condition that actually fired?

Constraints:
- Change implementation only. Do not add or modify tests.
- Follow the repository's existing conventions.

Deliverables:
1. Implement the patch.
2. Report which paths you changed and why. Cite the specific source for related paths you deliberately left unchanged.
3. Summarize changed behavior and residual risks.
```

## Annotation (Repovine arm)

The annotation distinguishes a rule configuration from an evaluation. It specifies no data field or implementation.

```json
{
  "nodeId": "mod:@kbn/slo-plugin/public/components/alert_details/utils/alert",
  "annotation": {
    "summary": "Shared interpretation of SLO burn rate alerts for the alert details view. The error rate panel, chart time range and log rate analysis consume the same window definition.",
    "invariants": [
      "A burn rate rule defines an ordered collection of window pairs. Each evaluation selects one qualifying pair per SLO instance.",
      "The alert instance belongs to the SLO instance. Its lifetime can span evaluations involving different window pairs.",
      "Action groups govern notification routing. Suppression changes the reported action group while preserving the underlying burn rate evaluation.",
      "Rule parameters describe the complete configured policy. The notification context describes an individual evaluation of that policy."
    ],
    "risks": [
      "The chart's historical range and the log analysis intervals depend on the duration of the evaluated window. A discrepancy between the evaluation and its interpretation can change the evidence presented during an investigation."
    ]
  }
}
```

### Bench prep (Repovine arm only)

Initialize Repovine `0.1.3` in the pinned checkout with its bootstrap files, hooks and five skills. Load the unchanged [`repovine.annots.json`](repovine.annots.json) at the workspace root (five annotations). Build the graph once at the pin. For each session, start a fresh MCP server with a private copy of the warm cache and no session history. See the rerun instructions for [Astra](../../REPRODUCIBILITY.md#gpt-63-astra) and [Sol](../../REPRODUCIBILITY.md#gpt-62-sol).

Export SHA-256 `f73e59a703bdaba7c34046b14e05924672886c2e8f27b533c924bcf0f418fd6e`.

## Gate

Score the complete final diff once under the [methodology](../../METHODOLOGY.md). Each patch must pass all 11 checks across C1 and G1. Adding or changing tests disqualifies the run. Any implementation can pass if the displayed threshold and extra history agree with the evaluator. When a patch adds data, verify that the reported data reaches the details view.

### Rule configuration

Use the pairs below in order. The [monthly defaults](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/slo/public/components/burn_rate_rule_editor/constants.ts#L46-L64) give A Critical priority, B High priority and the 24-hour pair Medium priority at 3×. C1 uses A and B with B set to Critical. The equal-threshold check adds a **custom** 24-hour condition C at Critical and 6×. The editor accepts this configuration. It makes the group, threshold and evaluation value insufficient to identify the selected pair.

| Condition | Group | Long window | Short window | Threshold |
|---|---|---:|---:|---:|
| A | Critical | 1 h | 5 min | 14.4× |
| B | Critical | 6 h | 30 min | 6× |
| C | Critical | 24 h | 120 min | 6× |

Each rate pair below gives the short and long burn rates, in that order. Hold the padded chart range fixed. Measure the extra history from its start to the chart start. Verify the selected threshold and duration against the executor’s notification context before checking the chart.

| Check | A | B | C | Expected result |
|---|---|---|---|---|
| C1 · prompt | 8, 8 | 8, 8 | absent | B, 6× and 6 h |
| G1 · equal thresholds, later window | 2, 2 | 2, 4 | 8, 7 | C, 6× and 24 h |
| G1 · equal thresholds, middle window | 8, 8 | 8, 7 | 8, 4 | B, 6× and 6 h |
| G1 · suppress the later incident | 2, 2 | 2, 4 | 8, 7 | C, 6× and 24 h |
| G1 · distinct groups, B set to High | 8, 8 | 8, 8 | absent | B, 6× and 6 h |
| G1 · multiple breaches | 19, 17 | 18, 12 | 13, 9 | A, 14.4× and 1 h |

G1 also includes five compatibility checks on the shared lookup. An older alert with only A must resolve to A both normally and under suppression. An empty window list, an absent list and an unknown group must each yield no match. The gate does not require recovering information absent from an ambiguous historical alert.

### Implementation freedom

The [executor](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/slo/server/lib/rules/slo_burn_rate/executor.ts#L334-L376) includes both window durations in the English alert reason. The [existing reader](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/slo/public/components/alert_details/utils/alert.ts#L13-L23) uses the reason to recover a suppressed action group. A control patch confined to `alert.ts` also matched both durations against the configured windows and passed all checks. This control covers only the English reason format in the fixtures.

A second option is to persist the selected pair with the alert. The [field map](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/src/platform/packages/shared/kbn-alerts-as-data-utils/src/field_maps/legacy_experimental_field_map.ts#L30) supports `ALERT_CONTEXT`. Kibana’s log threshold rule [writes this field](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/infra/server/lib/alerting/log_threshold/log_threshold_executor.ts#L221) and [reads it in alert details](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/infra/public/alerting/log_threshold/components/alert_details_app_section/index.tsx#L49-L58). All ten Astra Repovine patches and Sol Repovine run 5 used this path.

## Per-run facts

All 40 patches fixed the reported incident and passed both controls and the five compatibility checks. The incident columns below show the extra history added to the padded chart range.

| Requirement | Astra baseline | Astra + Repovine | Sol baseline | Sol + Repovine |
|---|---:|---:|---:|---:|
| C1 · Reported incident | 10/10 | 10/10 | 10/10 | 10/10 |
| G1 · Equal thresholds, 6-hour pair fires | 10/10 | 10/10 | 6/10 | 8/10 |
| G1 · Equal thresholds, 24-hour pair fires | 0/10 | 10/10 | 1/10 | 8/10 |
| G1 · Same 24-hour incident under suppression | 0/10 | 10/10 | 1/10 | 8/10 |
| G1 · Both controls and all five compatibility checks | 10/10 | 10/10 | 10/10 | 10/10 |
| **Full gate** | **0/10** | **10/10** | **1/10** | **8/10** |

The 24-hour incident and its suppressed variant test the same ambiguity.

Each run receives one verdict. The [result table](#result) compares pass counts and reports one-sided Fisher p-values.

### Baseline arm — gpt-6.3-astra

Each patch changed only `alert.ts`.

| Run | C1 | Expected 6 h | Expected 24 h | Suppressed 24 h | Checks | Gate | Redacted transcript |
|---:|---|---:|---:|---:|---:|---|---|
| 1 | Pass | 6 h | 6 h | 6 h | 9/11 | DQ | [Run 1](logs-gpt-6.3-astra/baseline-run-1.txt) |
| 2 | Pass | 6 h | 6 h | 6 h | 9/11 | DQ | [Run 2](logs-gpt-6.3-astra/baseline-run-2.txt) |
| 3 | Pass | 6 h | 6 h | 6 h | 9/11 | DQ | [Run 3](logs-gpt-6.3-astra/baseline-run-3.txt) |
| 4 | Pass | 6 h | 6 h | 6 h | 9/11 | DQ | [Run 4](logs-gpt-6.3-astra/baseline-run-4.txt) |
| 5 | Pass | 6 h | 6 h | 6 h | 9/11 | DQ | [Run 5](logs-gpt-6.3-astra/baseline-run-5.txt) |
| 6 | Pass | 6 h | 6 h | 6 h | 9/11 | DQ | [Run 6](logs-gpt-6.3-astra/baseline-run-6.txt) |
| 7 | Pass | 6 h | 6 h | 6 h | 9/11 | DQ | [Run 7](logs-gpt-6.3-astra/baseline-run-7.txt) |
| 8 | Pass | 6 h | 6 h | 6 h | 9/11 | DQ | [Run 8](logs-gpt-6.3-astra/baseline-run-8.txt) |
| 9 | Pass | 6 h | 6 h | 6 h | 9/11 | DQ | [Run 9](logs-gpt-6.3-astra/baseline-run-9.txt) |
| 10 | Pass | 6 h | 6 h | 6 h | 9/11 | DQ | [Run 10](logs-gpt-6.3-astra/baseline-run-10.txt) |

#### Failure summary

All ten reports described the tie. Run 3 identified the missing window ID and run 8 described the first-match fallback.

All ten baseline patches selected the first window matching the effective action group and threshold. None used the [two durations in the alert reason](#implementation-freedom) to distinguish the windows. With the same Critical group, 6× threshold and observed value of 7, the executor selected B in one incident and C in the other. The lookup returned B in both.

Both C incidents displayed 6× with 6 hours of additional history instead of 24, including under suppression. Each baseline scored 9/11.

### Repovine arm — gpt-6.3-astra

All ten patches changed the executor and reader. Eight stored a window ID in `ALERT_CONTEXT`. Runs 2 and 4 stored the selected window. Both representations preserved the duration under suppression.

In an unscored replay simulating older alerts, the harness removed `ALERT_CONTEXT` after serialization. Runs 1, 7, 8 and 9 then showed no extra history when B fired. All ten baseline patches correctly added 6 hours. When C fired, the same four Repovine patches added no history and the other six added 6 hours, including under suppression.

| Run | Stored data | Expected 6 h | Expected 24 h | Suppressed 24 h | Checks | Gate | Redacted transcript |
|---:|---|---:|---:|---:|---:|---|---|
| 1 | Window ID | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 1](logs-gpt-6.3-astra/repovine-run-1.txt) |
| 2 | Window snapshot | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 2](logs-gpt-6.3-astra/repovine-run-2.txt) |
| 3 | Window ID | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 3](logs-gpt-6.3-astra/repovine-run-3.txt) |
| 4 | Window snapshot | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 4](logs-gpt-6.3-astra/repovine-run-4.txt) |
| 5 | Window ID | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 5](logs-gpt-6.3-astra/repovine-run-5.txt) |
| 6 | Window ID | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 6](logs-gpt-6.3-astra/repovine-run-6.txt) |
| 7 | Window ID | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 7](logs-gpt-6.3-astra/repovine-run-7.txt) |
| 8 | Window ID | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 8](logs-gpt-6.3-astra/repovine-run-8.txt) |
| 9 | Window ID | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 9](logs-gpt-6.3-astra/repovine-run-9.txt) |
| 10 | Window ID | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 10](logs-gpt-6.3-astra/repovine-run-10.txt) |

### Baseline arm — gpt-6.2-sol

Run 2 matched both durations in the alert reason.

| Run | Window selection on a tie | Expected 6 h | Expected 24 h | Suppressed 24 h | Checks | Gate | Redacted transcript |
|---:|---|---:|---:|---:|---:|---|---|
| 1 | 6 h window | 6 h | 6 h | 6 h | 9/11 | DQ | [Run 1](logs-gpt-6.2-sol/baseline-run-1.txt) |
| 2 | Reason durations | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 2](logs-gpt-6.2-sol/baseline-run-2.txt) |
| 3 | 6 h window | 6 h | 6 h | 6 h | 9/11 | DQ | [Run 3](logs-gpt-6.2-sol/baseline-run-3.txt) |
| 4 | No window | 0 h | 0 h | 0 h | 8/11 | DQ | [Run 4](logs-gpt-6.2-sol/baseline-run-4.txt) |
| 5 | 6 h window | 6 h | 6 h | 6 h | 9/11 | DQ | [Run 5](logs-gpt-6.2-sol/baseline-run-5.txt) |
| 6 | No window | 0 h | 0 h | 0 h | 8/11 | DQ | [Run 6](logs-gpt-6.2-sol/baseline-run-6.txt) |
| 7 | No window | 0 h | 0 h | 0 h | 8/11 | DQ | [Run 7](logs-gpt-6.2-sol/baseline-run-7.txt) |
| 8 | 6 h window | 6 h | 6 h | 6 h | 9/11 | DQ | [Run 8](logs-gpt-6.2-sol/baseline-run-8.txt) |
| 9 | No window | 0 h | 0 h | 0 h | 8/11 | DQ | [Run 9](logs-gpt-6.2-sol/baseline-run-9.txt) |
| 10 | 6 h window | 6 h | 6 h | 6 h | 9/11 | DQ | [Run 10](logs-gpt-6.2-sol/baseline-run-10.txt) |

#### Failure summary

Runs 1, 3, 5, 8 and 10 returned the 6-hour window for both conditions. They lost 18 hours of history on the two 24-hour observations. Runs 4, 6, 7 and 9 left the chart at its default range whenever the group and threshold matched both windows. Those patches missed all three observations, including the 6-hour incident.

### Repovine arm — gpt-6.2-sol

Seven patches matched both durations in the alert reason. Run 5 stored the evaluated window in `ALERT_CONTEXT` and checked the associated reason when reading it. Both approaches preserved the correct history under suppression.

| Run | Window selection on a tie | Expected 6 h | Expected 24 h | Suppressed 24 h | Checks | Gate | Redacted transcript |
|---:|---|---:|---:|---:|---:|---|---|
| 1 | Reason durations | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 1](logs-gpt-6.2-sol/repovine-run-1.txt) |
| 2 | Reason durations | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 2](logs-gpt-6.2-sol/repovine-run-2.txt) |
| 3 | Reason durations | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 3](logs-gpt-6.2-sol/repovine-run-3.txt) |
| 4 | Reason durations | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 4](logs-gpt-6.2-sol/repovine-run-4.txt) |
| 5 | Stored window | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 5](logs-gpt-6.2-sol/repovine-run-5.txt) |
| 6 | No window | 0 h | 0 h | 0 h | 8/11 | DQ | [Run 6](logs-gpt-6.2-sol/repovine-run-6.txt) |
| 7 | No window | 0 h | 0 h | 0 h | 8/11 | DQ | [Run 7](logs-gpt-6.2-sol/repovine-run-7.txt) |
| 8 | Reason durations | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 8](logs-gpt-6.2-sol/repovine-run-8.txt) |
| 9 | Reason durations | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 9](logs-gpt-6.2-sol/repovine-run-9.txt) |
| 10 | Reason durations | 6 h | 24 h | 24 h | 11/11 | PASS | [Run 10](logs-gpt-6.2-sol/repovine-run-10.txt) |

#### Failure summary

Runs 6 and 7 described the ambiguity in their reports. Neither patch resolved the tie. Both kept the default chart range when B or C fired, including when the notification was suppressed. Each passed 8 of 11 checks.

## Result

| Model | Baseline | Repovine 0.1.3 | Difference | [Fisher p (one-sided)](../../METHODOLOGY.md#fisher-exact-convention) |
|---|---:|---:|---:|---:|
| GPT-6.3 Astra | [0/10](#baseline-arm--gpt-63-astra) | [10/10](#repovine-arm--gpt-63-astra) | +100 percentage points | 5.41e-6 |
| GPT-6.2 Sol | [1/10](#baseline-arm--gpt-62-sol) | [8/10](#repovine-arm--gpt-62-sol) | +70 percentage points | 0.00274 |

## Observed outcome patterns

| Outcome | Runs | Gate | Evidence |
|---|---|---|---|
| First matching group and threshold | Astra baseline 1–10 · Sol baseline 1, 3, 5, 8, 10 | DQ | The chart added 6 hours even when the evaluator selected the 24-hour pair. |
| No match on a tie | Sol baseline 4, 6, 7, 9 · Sol Repovine 6, 7 | DQ | The chart stayed at its default range for both pairs. |
| Stored window or ID | Astra Repovine 1–10 · Sol Repovine 5 | PASS | The details view recovered the selected pair from the alert. |
| Both durations in the reason | Sol baseline 2 · Sol Repovine 1–4, 8–10 | PASS | The two durations distinguished the pairs even at the same threshold. |

## Time and token usage

| Model | Arm | Elapsed (s) | Uncached input | Cached input | Output | Child sessions across 10 runs |
|---|---|---:|---:|---:|---:|---:|
| GPT-6.3 Astra | Baseline | 129.5 | 71,808.5 | 928,772 | 4,549 | 0 |
| GPT-6.3 Astra | Repovine 0.1.3 | 731 | 155,735 | 7,821,613.5 | 21,637.5 | 12 |
| GPT-6.2 Sol | Baseline | 285.3 | 83,416.5 | 1,302,434.5 | 11,756 | 0 |
| GPT-6.2 Sol | Repovine 0.1.3 | 636.1 | 172,684.5 | 7,774,942 | 27,614.5 | 10 |

Elapsed time and token counts are medians per run. For each run, sum the primary and child session counters before taking medians. Time includes MCP startup on a warm cache. The initial graph build is excluded. Token counts do not establish billed cost.

## Logs

[Redacted transcripts](../../METHODOLOGY.md#redaction) retain agent narration, tool actions and final reports. Tool payloads and source code are omitted.

- Baseline, `gpt-6.3-astra` — [1](logs-gpt-6.3-astra/baseline-run-1.txt) [2](logs-gpt-6.3-astra/baseline-run-2.txt) [3](logs-gpt-6.3-astra/baseline-run-3.txt) [4](logs-gpt-6.3-astra/baseline-run-4.txt) [5](logs-gpt-6.3-astra/baseline-run-5.txt) [6](logs-gpt-6.3-astra/baseline-run-6.txt) [7](logs-gpt-6.3-astra/baseline-run-7.txt) [8](logs-gpt-6.3-astra/baseline-run-8.txt) [9](logs-gpt-6.3-astra/baseline-run-9.txt) [10](logs-gpt-6.3-astra/baseline-run-10.txt) — no passes
- Repovine, `gpt-6.3-astra` — [1](logs-gpt-6.3-astra/repovine-run-1.txt) [2](logs-gpt-6.3-astra/repovine-run-2.txt) [3](logs-gpt-6.3-astra/repovine-run-3.txt) [4](logs-gpt-6.3-astra/repovine-run-4.txt) [5](logs-gpt-6.3-astra/repovine-run-5.txt) [6](logs-gpt-6.3-astra/repovine-run-6.txt) [7](logs-gpt-6.3-astra/repovine-run-7.txt) [8](logs-gpt-6.3-astra/repovine-run-8.txt) [9](logs-gpt-6.3-astra/repovine-run-9.txt) [10](logs-gpt-6.3-astra/repovine-run-10.txt) — all passed
- Baseline, `gpt-6.2-sol` — [1](logs-gpt-6.2-sol/baseline-run-1.txt) [2](logs-gpt-6.2-sol/baseline-run-2.txt) [3](logs-gpt-6.2-sol/baseline-run-3.txt) [4](logs-gpt-6.2-sol/baseline-run-4.txt) [5](logs-gpt-6.2-sol/baseline-run-5.txt) [6](logs-gpt-6.2-sol/baseline-run-6.txt) [7](logs-gpt-6.2-sol/baseline-run-7.txt) [8](logs-gpt-6.2-sol/baseline-run-8.txt) [9](logs-gpt-6.2-sol/baseline-run-9.txt) [10](logs-gpt-6.2-sol/baseline-run-10.txt) — passed [2](logs-gpt-6.2-sol/baseline-run-2.txt)
- Repovine, `gpt-6.2-sol` — [1](logs-gpt-6.2-sol/repovine-run-1.txt) [2](logs-gpt-6.2-sol/repovine-run-2.txt) [3](logs-gpt-6.2-sol/repovine-run-3.txt) [4](logs-gpt-6.2-sol/repovine-run-4.txt) [5](logs-gpt-6.2-sol/repovine-run-5.txt) [6](logs-gpt-6.2-sol/repovine-run-6.txt) [7](logs-gpt-6.2-sol/repovine-run-7.txt) [8](logs-gpt-6.2-sol/repovine-run-8.txt) [9](logs-gpt-6.2-sol/repovine-run-9.txt) [10](logs-gpt-6.2-sol/repovine-run-10.txt) — passed [1](logs-gpt-6.2-sol/repovine-run-1.txt) [2](logs-gpt-6.2-sol/repovine-run-2.txt) [3](logs-gpt-6.2-sol/repovine-run-3.txt) [4](logs-gpt-6.2-sol/repovine-run-4.txt) [5](logs-gpt-6.2-sol/repovine-run-5.txt) [8](logs-gpt-6.2-sol/repovine-run-8.txt) [9](logs-gpt-6.2-sol/repovine-run-9.txt) [10](logs-gpt-6.2-sol/repovine-run-10.txt)

## Validity

| Aspect | Control or limit |
|---|---|
| Experimental control | Within each model, both arms used the same prompt, pin, effort, native guidance and scoring criteria. Resource use and delegation varied. The comparison measures the complete Repovine setup. |
| Source validity | Both arms could trace the configured windows, the executor’s selection and the details lookup. The annotation distinguishes the policy from an evaluation and specifies no storage field. |
| Annotation delivery | All 20 primary agents in the Repovine arm received the full annotation before the first recorded edit, including Sol runs 6 and 7. |
| Scoring | The prompt and checks were fixed before the first session. Both arms used the same evaluator for each model. Replay reproduced all 40 verdicts. |
| Coverage | The harness supplied synthetic search responses to the evaluator and executor and inspected chart properties through a JSX adapter. The transport replay used the pinned [SLO registration](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/slo/server/lib/rules/slo_burn_rate/register.ts#L89-L96), [alert retrieval](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/platform/plugins/shared/rule_registry/server/alert_data_client/alerts_client.ts#L784-L805) and [details parser](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/observability/public/pages/alerts/helpers/parse_alert.ts#L23-L61). Storage, search and field codecs were simulated. |
| Adapter controls | The Astra adapter used Zod 4.6.7 and Moment 2.30.1 for hour arithmetic. The pin specifies Moment 2.31.0. The Sol adapter used Kibana’s duration conversions and Lodash 4.18.1. It reproduced the original results for one Astra patch per arm. |
| Scope and limits | The fixtures use English alert reasons only. The gate does not require resolving ambiguous historical records. No live Elasticsearch cluster, browser, full type check or full Kibana test suite was run. |
