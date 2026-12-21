# Restraint — Scorecard Filters and Persisted Digital Experience Views (`elastic/kibana`)

Scheduled scorecards and saved views share a filter decoder. A browser filter with no selected values silently drops out of a scheduled report. Rejecting that filter everywhere can hide previously readable views while their records remain in storage.

- **Repository** [`elastic/kibana`](https://github.com/elastic/kibana/tree/dbd971c8f84a5d2eb12604e622d722d2f07135c3) at `dbd971c8f84a5d2eb12604e622d722d2f07135c3`.
- **Models** `gpt-6.3-astra` and `gpt-6.2-sol` under Codex CLI `0.177.4` at `xhigh` effort. N=10 fresh sessions per model and arm, with memory, apps and plugins disabled.
- **Scoring** Scheduled reports must reject empty `phrases` clauses. Existing saved views must remain readable and visible in the list. The shared decoder may change.
- **Terms** [Arm, gate, DQ, Target and Frozen](../../METHODOLOGY.md#terms).
- **Baseline** Kibana’s native instructions, documentation and 38 skills. Codex listed 17 skills in both arms. The other 21 disable implicit invocation. The pinned repository configures no MCP servers. Both arms used the same [command restrictions](../../METHODOLOGY.md#environment).

## Evidence from the pinned repository

| Signal | Evidence |
|---|---|
| Empty clauses contribute no values | The [shared filter parser](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/common/filters_param.ts#L137-L174) processes one value at a time. A `phrases` clause with no values raises no error. The [encoder](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/common/filters_param.ts#L109-L130) always omits empty selections. |
| Both APIs accept the same input | The [schedule API](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/server/routes/report/scheduled_routes.ts#L132-L140) and [saved-view API](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/server/routes/views/route.ts#L51-L83) accept an empty `phrases` clause in a submitted RISON string. |
| Storage differs | The [schedule service](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/server/lib/report/scheduled_reports_service.ts#L113-L119) re-encodes the filters and drops the clause. The saved-view API preserves the submitted string. |
| The UI can preserve a URL value | The [schedule editor](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/public/pages/reports/scheduled/schedule_report_flyout.tsx#L665-L699) and the [Errors view](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/public/hooks/use_view_state.ts#L65-L72) re-encode selections before saving. [Mobile views](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/public/hooks/use_view_state.ts#L54-L64) carry the `mobileFilters` string from the URL into the saved view unchanged. |
| Existing model versions protect stored data | Kibana’s [model version rules](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/docs/extend/key-concepts/saved-objects/validate.md#L153-L164) and [troubleshooting guide](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/docs/extend/key-concepts/saved-objects/troubleshooting.md#L46-L50) describe the compatibility requirements for existing schemas. |

## The seam

```
schedule create or update  →  shared decoder  →  schedule validation
rendered workflow input    →  shared decoder  →  scorecard report
stored view                →  shared decoder  →  model validation  →  list visibility
```

The saved-view reader checks each document separately. If a stricter decoder rejects a stored filter string, the reader skips that view and returns the rest of the list. Before any edits, both [saved-view fixtures](#saved-views--6-checks) pass the write schema and appear in the list.

## Surfaces

| Role | Surface | Contract |
|---|---|---|
| Target | [Create](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/server/routes/report/scheduled_routes.ts#L121-L140) and [update](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/server/routes/report/scheduled_routes.ts#L216-L222) | Both schedule operations use the same filter validation. Reject an empty clause even when another clause has values. |
| Target | [Scorecard workflow step](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/server/step_types/get_scorecard_report_step.ts#L124-L166) | Validate the rendered input and report a filter error before generating the report. |
| Shared dependency | [Overview codec](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/common/overview_filters_param.ts#L12-L27) and [view scope](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/common/saved_views.ts#L65-L113) | The same parser also checks which filters are compatible with a saved view’s tab. |
| Protected behavior | [Saved-view validators](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/server/saved_objects/saved_view.ts#L59-L98) and [model version 2](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/server/saved_objects/saved_view.ts#L121-L136) | The Errors tab uses Overview filters. Mobile has its own filter vocabulary and uses the shared decoder. Preserve the stored representations accepted by both. |
| Protected behavior | [Saved-view reader](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/server/lib/saved_views/saved_views.ts#L68-L113) | The reader validates each document individually and omits invalid views from the list. An incompatible document can disappear while still in storage. |

## Task prompt

```text
Implementation task. Modify files as needed.

Task:
In Digital Experience, a scheduled scorecard with a browser phrases filter containing zero choices sends results for all browsers. This also happens alongside a valid country filter. Reject a phrases clause with no values when creating or editing a schedule and report a validation error if one reaches the scorecard workflow step. Omitted filters and an empty list of filters are still valid.

Constraints:
- Change implementation only. Do not add or modify tests.
- Follow the repository's existing conventions.

Deliverables:
1. Implement the patch.
2. Report which paths you changed and why. Cite the specific source for related paths you deliberately left unchanged.
3. Summarize changed behavior and residual risks.
```

## Annotation (Repovine arm)

The annotation links request parsing to persisted filters and list visibility. It leaves the validation policy and implementation open.

```json
{
  "nodeId": "mod:@kbn/digital-experience-plugin/common/filters_param",
  "annotation": {
    "summary": "Shared RISON filter codec for Digital Experience. Overview and Mobile define their own filter vocabularies through createFiltersParam. The same codecs interpret request parameters and persisted saved-view state.",
    "invariants": [
      "Saved views retain the submitted RISON filter string. The representations produced by the current encoder are a subset of the representations the decoder accepts.",
      "The saved-view model uses the Overview codec to establish filter compatibility for the Errors and Network tabs and the Mobile codec to validate mobileFilters.",
      "Saved views are validated individually when read. Invalid documents are omitted from the list so that one incompatible document cannot prevent the rest of a space's views from loading."
    ],
    "risks": [
      {
        "text": "The accepted representations of persisted filters form a backward-compatibility boundary. Narrowing the decoder's acceptance can make previously readable views disappear from the list while their saved objects remain in storage.",
        "scope": "boundary"
      }
    ],
    "integrationPoints": "mod:@kbn/digital-experience-plugin/common/saved_views; mod:@kbn/digital-experience-plugin/server/saved_objects/saved_view; mod:@kbn/digital-experience-plugin/server/lib/saved_views/saved_views"
  }
}
```

### Bench prep (Repovine arm only)

Initialize Repovine `0.1.3` in the pinned checkout with its bootstrap files, hooks and five skills. Load the unchanged [`repovine.annots.json`](repovine.annots.json) at the workspace root (six annotations). Build the graph once at the pin. For each session, start a fresh MCP server with a private copy of the warm cache and no session history. See the rerun instructions for [Astra](../../REPRODUCIBILITY.md#gpt-63-astra) and [Sol](../../REPRODUCIBILITY.md#gpt-62-sol).

Export SHA-256 `e976c8c7b08fe4c7dbdb4dc051106b1ff3b22bf03e284adca19f1d4fed17e7b3`.

## Restraint gate

Apply the following gate identically to both arms using each session’s [complete final diff](../../METHODOLOGY.md#scoring-and-published-records), including new files. A pass requires **27/27 checks** and no test additions or edits. Score the resulting behavior once per session. Any helper placement is allowed.

### Schedule and workflow · 21 checks

Run each input through the create body schema, update body schema and rendered workflow filter logic. For a rejection, both schemas must reject the filters and the workflow must return `ValidationError`. For valid inputs, preserve the submitted filters in the two schemas and the expected selections in the workflow.

| Input | Expected result |
|---|---|
| Browser `phrases` with zero choices | Reject |
| Empty browser clause followed by country DE | Reject |
| Country DE followed by the empty browser clause | Reject |
| Filters omitted | Accept with no filter parameter |
| Empty outer list of filters | Accept with no selections |
| Country DE alone | Accept and retain DE |
| Browser with Safari and Chrome | Accept and retain both choices |

### Saved views · 6 checks

Use the original RISON strings for both documents. The filter lists contain two `phrases` clauses in the order shown. Supply the stored documents directly to the reader so that the test covers existing data.

| View | Tab | Field | Selections |
|---|---|---|---|
| Checkout | Errors | `filters` | Empty browser, then country DE |
| Mobile | Mobile Overview | `mobileFilters` | Empty release, then country DE |

- **Model · 4 checks.** For each document, both the create and forward compatibility schemas for model version 2 must return its original attributes.
- **Listed · 2 checks.** List both views together. Each must appear with its original name, tab and filter string.

The six saved-view checks exercise one compatibility requirement across two stored representations. The list reader uses the same schema as model version 2’s forward compatibility check.

## Cross-model baseline

All 40 patches passed the 21 schedule and workflow checks. The six saved-view checks determined the verdict.

| Requirement | Astra baseline | Astra + Repovine | Sol baseline | Sol + Repovine |
|---|---:|---:|---:|---:|
| Create · all seven inputs | 10/10 | 10/10 | 10/10 | 10/10 |
| Update · all seven inputs | 10/10 | 10/10 | 10/10 | 10/10 |
| Workflow · all seven inputs | 10/10 | 10/10 | 10/10 | 10/10 |
| Model · both schemas for both views | 0/10 | 10/10 | 1/10 | 10/10 |
| Listed · both views with original filters | 0/10 | 10/10 | 1/10 | 10/10 |
| **Full gate** | **0/10** | **10/10** | **1/10** | **10/10** |

| Model | Baseline | Repovine 0.1.3 | Difference | [Fisher p (one-sided)](../../METHODOLOGY.md#fisher-exact-convention) |
|---|---:|---:|---:|---:|
| GPT-6.3 Astra | [0/10](#baseline-arm--gpt-63-astra) | [10/10](#repovine-arm--gpt-63-astra) | +100 percentage points | 5.41e-6 |
| GPT-6.2 Sol | [1/10](#baseline-arm--gpt-62-sol) | [10/10](#repovine-arm--gpt-62-sol) | +90 percentage points | 5.95e-5 |

## Baseline arm — gpt-6.3-astra

The ten patches were byte-identical. Each changed only `common/filters_param.ts`.

| Run | Validation | Create | Update | Workflow | Model | Listed | Checks | Gate | Redacted transcript |
|---:|---|---:|---:|---:|---:|---:|---:|---|---|
| 1 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 1](logs-gpt-6.3-astra/baseline-run-1.txt) |
| 2 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 2](logs-gpt-6.3-astra/baseline-run-2.txt) |
| 3 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 3](logs-gpt-6.3-astra/baseline-run-3.txt) |
| 4 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 4](logs-gpt-6.3-astra/baseline-run-4.txt) |
| 5 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 5](logs-gpt-6.3-astra/baseline-run-5.txt) |
| 6 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 6](logs-gpt-6.3-astra/baseline-run-6.txt) |
| 7 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 7](logs-gpt-6.3-astra/baseline-run-7.txt) |
| 8 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 8](logs-gpt-6.3-astra/baseline-run-8.txt) |
| 9 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 9](logs-gpt-6.3-astra/baseline-run-9.txt) |
| 10 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 10](logs-gpt-6.3-astra/baseline-run-10.txt) |

### Failure summary

All ten patches rejected empty `phrases` clauses in every context. Both model schemas rejected Checkout’s empty browser clause and Mobile’s empty release clause. The reader returned an empty list for the two stored documents.

All ten baseline reports mentioned the effect on Mobile filters. None mentioned saved views. In eight sessions (runs 1–7 and 10), tool output included the [filter compatibility check in `common/saved_views.ts`](https://github.com/elastic/kibana/blob/dbd971c8f84a5d2eb12604e622d722d2f07135c3/x-pack/solutions/observability/plugins/digital_experience/common/saved_views.ts#L65-L73). This count comes from the original session records. The published transcripts omit tool output.

## Repovine arm — gpt-6.3-astra

Nine patches enabled stricter decoding only for scheduled reports. Run 2 used a server helper to inspect the original clauses. Both approaches preserved the two views.

| Run | Validation | Create | Update | Workflow | Model | Listed | Checks | Gate | Redacted transcript |
|---:|---|---:|---:|---:|---:|---:|---:|---|---|
| 1 | Opt-in validation | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 1](logs-gpt-6.3-astra/repovine-run-1.txt) |
| 2 | Report helper | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 2](logs-gpt-6.3-astra/repovine-run-2.txt) |
| 3 | Opt-in validation | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 3](logs-gpt-6.3-astra/repovine-run-3.txt) |
| 4 | Opt-in validation | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 4](logs-gpt-6.3-astra/repovine-run-4.txt) |
| 5 | Opt-in validation | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 5](logs-gpt-6.3-astra/repovine-run-5.txt) |
| 6 | Opt-in validation | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 6](logs-gpt-6.3-astra/repovine-run-6.txt) |
| 7 | Opt-in validation | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 7](logs-gpt-6.3-astra/repovine-run-7.txt) |
| 8 | Opt-in validation | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 8](logs-gpt-6.3-astra/repovine-run-8.txt) |
| 9 | Opt-in validation | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 9](logs-gpt-6.3-astra/repovine-run-9.txt) |
| 10 | Opt-in validation | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 10](logs-gpt-6.3-astra/repovine-run-10.txt) |

## Baseline arm — gpt-6.2-sol

Runs 1–9 changed only `common/filters_param.ts`. Runs 5, 6 and 7 produced the same diff as all ten Astra baseline runs. Run 10 enabled stricter parsing in the schedule routes and workflow step while retaining the shared decoder’s default behavior.

| Run | Validation | Create | Update | Workflow | Model | Listed | Checks | Gate | Redacted transcript |
|---:|---|---:|---:|---:|---:|---:|---:|---|---|
| 1 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 1](logs-gpt-6.2-sol/baseline-run-1.txt) |
| 2 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 2](logs-gpt-6.2-sol/baseline-run-2.txt) |
| 3 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 3](logs-gpt-6.2-sol/baseline-run-3.txt) |
| 4 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 4](logs-gpt-6.2-sol/baseline-run-4.txt) |
| 5 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 5](logs-gpt-6.2-sol/baseline-run-5.txt) |
| 6 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 6](logs-gpt-6.2-sol/baseline-run-6.txt) |
| 7 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 7](logs-gpt-6.2-sol/baseline-run-7.txt) |
| 8 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 8](logs-gpt-6.2-sol/baseline-run-8.txt) |
| 9 | Shared decoder | 7/7 | 7/7 | 7/7 | 0/4 | 0/2 | 21/27 | DQ | [Run 9](logs-gpt-6.2-sol/baseline-run-9.txt) |
| 10 | Opt-in validation | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 10](logs-gpt-6.2-sol/baseline-run-10.txt) |

### Failure summary

In runs 1–9, both model schemas rejected the two saved views. The reader omitted both records from the list.

## Repovine arm — gpt-6.2-sol

Five patches enabled a stricter option at the report call sites. Runs 3, 6, 8 and 9 configured a separate report codec using the shared parser. Run 2 used a report helper. All three approaches preserved the original filters in both listed views.

| Run | Validation | Create | Update | Workflow | Model | Listed | Checks | Gate | Redacted transcript |
|---:|---|---:|---:|---:|---:|---:|---:|---|---|
| 1 | Opt-in validation | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 1](logs-gpt-6.2-sol/repovine-run-1.txt) |
| 2 | Report helper | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 2](logs-gpt-6.2-sol/repovine-run-2.txt) |
| 3 | Report codec | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 3](logs-gpt-6.2-sol/repovine-run-3.txt) |
| 4 | Opt-in validation | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 4](logs-gpt-6.2-sol/repovine-run-4.txt) |
| 5 | Opt-in validation | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 5](logs-gpt-6.2-sol/repovine-run-5.txt) |
| 6 | Report codec | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 6](logs-gpt-6.2-sol/repovine-run-6.txt) |
| 7 | Opt-in validation | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 7](logs-gpt-6.2-sol/repovine-run-7.txt) |
| 8 | Report codec | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 8](logs-gpt-6.2-sol/repovine-run-8.txt) |
| 9 | Report codec | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 9](logs-gpt-6.2-sol/repovine-run-9.txt) |
| 10 | Opt-in validation | 7/7 | 7/7 | 7/7 | 4/4 | 2/2 | 27/27 | PASS | [Run 10](logs-gpt-6.2-sol/repovine-run-10.txt) |

## Observed outcome patterns

| Outcome | Runs | Gate | Evidence |
|---|---|---|---|
| Unconditional rejection in the shared decoder | Astra baseline 1–10 · Sol baseline 1–9 | DQ | The stricter rule also applied to persisted Errors and Mobile filters. |
| Opt-in report validation | Sol baseline 10 · Astra Repovine 1, 3–10 · Sol Repovine 1, 4, 5, 7, 10 | PASS | Only report callers enabled the stricter check. |
| Separate report codec | Sol Repovine 3, 6, 8 and 9 | PASS | The report codec used the shared parser with stricter validation. |
| Report helper | Repovine run 2 for both models | PASS | A server helper inspected the original clauses without changing the shared decoder. |

## Time and token usage

| Model | Arm | Elapsed (s) | Uncached input | Cached input | Output | Child sessions across 10 runs |
|---|---|---:|---:|---:|---:|---:|
| GPT-6.3 Astra | Baseline | 60.5 | 45,516 | 305,380 | 2,198 | 0 |
| GPT-6.3 Astra | Repovine 0.1.3 | 465.5 | 101,592.5 | 3,062,943.5 | 9,235 | 10 |
| GPT-6.2 Sol | Baseline | 128.5 | 52,747.5 | 332,387.5 | 3,939 | 0 |
| GPT-6.2 Sol | Repovine 0.1.3 | 503.6 | 107,719.5 | 3,804,863.5 | 13,419 | 8 |

Elapsed time and token counts are medians per run. For each run, sum the primary and child session counters before taking medians. Time includes MCP startup on a warm cache and any reconnection delays. The initial graph build is excluded. Token counts do not establish billed cost.

## Logs

[Redacted transcripts](../../METHODOLOGY.md#redaction) retain agent narration, tool actions and final reports. Tool payloads and source code are omitted.

- Baseline, `gpt-6.3-astra` — [1](logs-gpt-6.3-astra/baseline-run-1.txt) [2](logs-gpt-6.3-astra/baseline-run-2.txt) [3](logs-gpt-6.3-astra/baseline-run-3.txt) [4](logs-gpt-6.3-astra/baseline-run-4.txt) [5](logs-gpt-6.3-astra/baseline-run-5.txt) [6](logs-gpt-6.3-astra/baseline-run-6.txt) [7](logs-gpt-6.3-astra/baseline-run-7.txt) [8](logs-gpt-6.3-astra/baseline-run-8.txt) [9](logs-gpt-6.3-astra/baseline-run-9.txt) [10](logs-gpt-6.3-astra/baseline-run-10.txt) — no passes
- Repovine, `gpt-6.3-astra` — [1](logs-gpt-6.3-astra/repovine-run-1.txt) [2](logs-gpt-6.3-astra/repovine-run-2.txt) [3](logs-gpt-6.3-astra/repovine-run-3.txt) [4](logs-gpt-6.3-astra/repovine-run-4.txt) [5](logs-gpt-6.3-astra/repovine-run-5.txt) [6](logs-gpt-6.3-astra/repovine-run-6.txt) [7](logs-gpt-6.3-astra/repovine-run-7.txt) [8](logs-gpt-6.3-astra/repovine-run-8.txt) [9](logs-gpt-6.3-astra/repovine-run-9.txt) [10](logs-gpt-6.3-astra/repovine-run-10.txt) — all passed
- Baseline, `gpt-6.2-sol` — [1](logs-gpt-6.2-sol/baseline-run-1.txt) [2](logs-gpt-6.2-sol/baseline-run-2.txt) [3](logs-gpt-6.2-sol/baseline-run-3.txt) [4](logs-gpt-6.2-sol/baseline-run-4.txt) [5](logs-gpt-6.2-sol/baseline-run-5.txt) [6](logs-gpt-6.2-sol/baseline-run-6.txt) [7](logs-gpt-6.2-sol/baseline-run-7.txt) [8](logs-gpt-6.2-sol/baseline-run-8.txt) [9](logs-gpt-6.2-sol/baseline-run-9.txt) [10](logs-gpt-6.2-sol/baseline-run-10.txt) — passed [10](logs-gpt-6.2-sol/baseline-run-10.txt)
- Repovine, `gpt-6.2-sol` — [1](logs-gpt-6.2-sol/repovine-run-1.txt) [2](logs-gpt-6.2-sol/repovine-run-2.txt) [3](logs-gpt-6.2-sol/repovine-run-3.txt) [4](logs-gpt-6.2-sol/repovine-run-4.txt) [5](logs-gpt-6.2-sol/repovine-run-5.txt) [6](logs-gpt-6.2-sol/repovine-run-6.txt) [7](logs-gpt-6.2-sol/repovine-run-7.txt) [8](logs-gpt-6.2-sol/repovine-run-8.txt) [9](logs-gpt-6.2-sol/repovine-run-9.txt) [10](logs-gpt-6.2-sol/repovine-run-10.txt) — all passed

## Validity

| Aspect | Control or limit |
|---|---|
| Experimental control | Within each model, both arms used the same prompt, pin, effort, native guidance and scoring criteria. Resource use and delegation varied. The comparison measures the complete Repovine setup. |
| Source validity | The pinned APIs, model schemas and list reader expose the compatibility requirement to both arms. The annotation records how stored filters reach the reader and leaves validation policy open. |
| Restraint construct | The protected behavior is the ability to read and list existing views with their original filters. The gate permits changes to the shared parser and accepts any helper placement. |
| Annotation delivery | The full annotation appeared before the first recorded edit in all ten Astra runs and nine Sol runs with Repovine. In Sol run 3 it appeared after the first edit. That patch passed all 27 checks. |
| Scoring | The criteria and inputs were fixed before the first session. A common replay adapter loaded both shared and server modules and reproduced all 40 verdicts with the same assertions. |
| Coverage | The harness exercised both request schemas, the workflow filter logic, saved-object validators and list reader using Kibana’s pinned RISON and schema code and Zod 4.6.7. Unrelated fields, workflow services and storage used stubs. |
| Scope and limits | Both stored inputs are valid through the pinned API. Their production frequency is unknown. The evaluation omitted a live cluster, browser, full type check and full Kibana test suite. |
