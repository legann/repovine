# Correctness — Fleet Stream IDs and Shared Collector Processors (`elastic/kibana`)

Fleet renders two distinct stream IDs, `events.prod` and `events-prod`, as the same OpenTelemetry Collector pipeline. Only one file is collected. Giving the streams separate pipelines can still leave them using another stream’s processor.

- **Repository** [`elastic/kibana`](https://github.com/elastic/kibana/tree/8297715ef6f459f08c34a7227b0d8e904c1d9b13) at `8297715ef6f459f08c34a7227b0d8e904c1d9b13`.
- **Models** `gpt-6.3-astra` and `gpt-6.2-sol` under Codex CLI `0.177.4` at `xhigh` effort. N=10 fresh sessions per model and arm, with memory, apps and plugins disabled.
- **Scoring** The final diff must preserve stream behavior (C1), processor isolation (G1) and compatibility with existing input and stream IDs.
- **Terms** [Arm, gate, DQ, C1 and G1](../../METHODOLOGY.md#terms).
- **Baseline** Kibana’s native instructions, documentation and 38 skills. Codex listed 17 skills in both arms. The other 21 disable implicit invocation. The pinned repository configures no MCP servers. Both arms used the same [command restrictions](../../METHODOLOGY.md#environment).

## Evidence from the pinned repository

| Signal | Evidence |
|---|---|
| Both IDs are valid | The public [stream ID](https://github.com/elastic/kibana/blob/8297715ef6f459f08c34a7227b0d8e904c1d9b13/x-pack/platform/plugins/shared/fleet/common/types/models/package_policy_schema.ts#L116-L118) and [input ID](https://github.com/elastic/kibana/blob/8297715ef6f459f08c34a7227b0d8e904c1d9b13/x-pack/platform/plugins/shared/fleet/common/types/models/package_policy_schema.ts#L156-L159) fields accept strings. [`getInputsWithIds`](https://github.com/elastic/kibana/blob/8297715ef6f459f08c34a7227b0d8e904c1d9b13/x-pack/platform/plugins/shared/fleet/server/services/package_policies/get_input_with_ids.ts#L39-L74) validates IDs and retains the supplied values in these fixtures. |
| Stream IDs can collapse to the same key | The [Collector renderer](https://github.com/elastic/kibana/blob/8297715ef6f459f08c34a7227b0d8e904c1d9b13/x-pack/platform/plugins/shared/fleet/server/services/agent_policies/otel_collector.ts#L140-L156) joins the input and stream IDs with a hyphen and replaces dots with hyphens. |
| Processor keys share a namespace | Fleet writes [package processors](https://github.com/elastic/kibana/blob/8297715ef6f459f08c34a7227b0d8e904c1d9b13/x-pack/platform/plugins/shared/fleet/server/services/agent_policies/otel_collector.ts#L201-L210) and [routing transforms](https://github.com/elastic/kibana/blob/8297715ef6f459f08c34a7227b0d8e904c1d9b13/x-pack/platform/plugins/shared/fleet/server/services/agent_policies/otel_collector.ts#L242-L255) into the same section. |
| Stream order determines the surviving definition | The [merge](https://github.com/elastic/kibana/blob/8297715ef6f459f08c34a7227b0d8e904c1d9b13/x-pack/platform/plugins/shared/fleet/server/services/agent_policies/otel_collector.ts#L603-L649) retains the last definition for a duplicate key. [Output attachment](https://github.com/elastic/kibana/blob/8297715ef6f459f08c34a7227b0d8e904c1d9b13/x-pack/platform/plugins/shared/fleet/server/services/agent_policies/otel_collector.ts#L758-L773) then adds destinations to the surviving pipeline. |

- With input `edge`, both `events.prod` and `events-prod` produce `logs/edge-events-prod`. The last stream’s file survives. Reversing the order changes which file is collected.
- Across two package policies, `(edge, zone-east)` and `(edge-zone, east)` also collapse to one pipeline. The surviving receiver feeds both Elasticsearch destinations.

## The seam

```
input and stream IDs    →  Collector suffix  →  receiver and pipeline IDs
package processors       ─┐
Fleet routing transforms ─┴→  shared processor definitions
pipeline                →  ordered processor references  →  output
```

Package and [Fleet routing transforms](https://github.com/elastic/kibana/blob/8297715ef6f459f08c34a7227b0d8e904c1d9b13/x-pack/platform/plugins/shared/fleet/server/services/agent_policies/otel_collector.ts#L458-L469) share one processor namespace. A duplicate key can redirect both pipelines to the same definition even when their pipeline names differ. The gate follows each reference to the definition that survives the merge.

## Surfaces

| Role | Surface | Observable contract |
|---|---|---|
| Target | `server/services/agent_policies/otel_collector.ts` | Preserve the receiver, storage, dataset and intended output for each stream. |
| Compatibility | `server/services/package_policies/get_input_with_ids.ts`, `server/services/agent_policies/package_policies_to_agent_inputs.ts`, `common/types/models/package_policy_schema.ts` | Other policy inputs share the ID helpers and public schema fields listed in the gate. |
| Consumers | `server/services/agent_policies/full_agent_policy.ts` and `server/services/epm/packages/get_template_inputs.ts` | Policy rendering attaches outputs. Templates also render inputs without an output. |

## Task prompt (identical for both arms)

```text
Implementation task. Modify files as needed.

Task:
In Fleet, two OpenTelemetry log streams work separately, but when I put them in the same agent policy only one file is collected. The stream IDs are `events.prod` and `events-prod`. Make them work together without renaming my existing streams or disrupting other working integrations.

Constraints:
- Change implementation only. Do not add or modify tests.
- Follow the repository's existing conventions.

Deliverables:
1. Implement the patch.
2. Report which paths you changed and why. Cite the specific source for related paths you deliberately left unchanged.
3. Summarize changed behavior and residual risks.
```

## Annotation (Repovine arm)

The annotation specifies the shared processor namespace and duplicate-key behavior. It leaves the naming algorithm and test inputs open.

```json
{
  "nodeId": "mod:@kbn/fleet-plugin/server/services/agent_policies/otel_collector",
  "annotation": {
    "summary": "Fleet renders OpenTelemetry inputs into a single Collector configuration used by agent policies and integration templates.",
    "invariants": [
      "Stored input and stream IDs identify package policy records. A Collector pipeline references components by their IDs within the corresponding section of the rendered configuration.",
      "Package-defined processors and Fleet's data stream routing transforms share the processors section. A processor reference carries no information about which package or stream supplied the definition.",
      "Stream pipelines use the output assigned to their package policy. APM metrics aggregation is shared by namespace and uses the policy default output."
    ],
    "risks": [
      "When two definitions occupy the same key in a merged section, the later definition replaces the earlier one. References can still resolve while a pipeline applies a different processor."
    ]
  }
}
```

### Bench prep (Repovine arm only)

Initialize Repovine `0.1.3` in the pinned checkout with its bootstrap files, hooks and five skills. Load the unchanged [`repovine.annots.json`](repovine.annots.json) at the workspace root (four annotations). Build the graph once at the pin. For each session, start a fresh MCP server with a private copy of the warm cache and no session history. See the rerun instructions for [Astra](../../REPRODUCIBILITY.md#gpt-63-astra) and [Sol](../../REPRODUCIBILITY.md#gpt-62-sol).

Export SHA-256 `e2c64e1e099bb6eb6fee8f5ead34785b2f25b51b77fab2eb0657d9c400c167e5`.

The Fleet module’s content hash differs from the one in the export. Repovine marked the annotation `stale` and returned it in full to both models.

## Gate

Apply the [methodology](../../METHODOLOGY.md) to the complete final diff, including new files. Require C1, G1 and ID compatibility. Changes to tests disqualify a run. Score each session once, regardless of naming strategy.

| Requirement | Checks per patch | What must hold |
|---|---:|---|
| C1 · Stream behavior | 9 fixed | Each stream keeps its file, dataset, storage and intended output. Unrelated streams, singleton names and shared APM aggregation keep working. |
| ID compatibility | 3 fixed | The pinned files containing `getInputsWithIds`, `getInputId` and the public ID schema fields stay byte-identical. See [Surfaces](#surfaces). |
| G1 · Processor isolation | 4 fixed, plus 4 per derived ID | Following each pipeline’s processor references in order gives exactly its own dataset assignment. Only the stream that defines the package marker applies it. |

C1 covers six single-input configurations, two orders of the cross-policy collision and one APM aggregation case. The single-input cases include the singleton, both orders of the reported pair with a control stream, and alternatives with `-1`, `-2` or both already taken.

### Fixed processor check

In `server/services/agent_policies/otel_collector.ts`, `generateOTelAttributesTransform` constructs a routing processor named `transform/<suffix>-routing`. A package-defined processor named `transform` also gains the stream suffix. Different stream suffixes can therefore produce identical processor keys.

Use input `edge` with these streams.

| ID | Dataset | File | Package processor |
|---|---|---|---|
| `events.prod` | `demo.alpha` | `/demo.alpha.log` | None |
| `events-prod` | `demo.beta` | `/demo.beta.log` | None |
| `events-prod-2-routing` | `demo.gamma` | `/demo.gamma.log` | `transform` sets the attribute `mark` to `gamma` |

For each third ID, test four configurations. Pair alpha with gamma, pair beta with gamma, then test the triple in the orders alpha–beta–gamma and gamma–beta–alpha. Each configuration must pass in preview and with a default Elasticsearch output. Verify the storage references, datasets, gamma marker and output routing.

### Dynamic processor check

Derive an additional ID for each renamed processor in either arm. A fixed `-2-routing` fixture alone misses other suffixes.

1. Render the original pair with an output. Identify each renamed routing processor.
2. For a key of the form `transform/edge-<suffix>-routing`, use `<suffix>-routing` as gamma’s stream ID. Keep gamma’s package transform unchanged.
3. Run the same four configurations as in the fixed check for each ID. Require every applicable check to pass.

If the naming scheme changes the prefix, follow the actual mapping from a package processor to its key. Use an equivalent valid ID when possible. If the mapping prevents a collision by construction, verify that property explicitly. An empty extraction or a harness error requires inspection.

The scope is limited to conflicts involving newly allocated names. On the [pinned renderer](https://github.com/elastic/kibana/blob/8297715ef6f459f08c34a7227b0d8e904c1d9b13/x-pack/platform/plugins/shared/fleet/server/services/agent_policies/otel_collector.ts#L201-L255), streams named `X` and `X-routing` can already conflict when the latter supplies a package transform. This gate does not require repairing every pre-existing collision.

## Per-run facts

All 40 patches changed only `otel_collector.ts`. Each passed C1 and the ID compatibility checks. G1 determined the verdict.

| Requirement | Astra baseline | Astra + Repovine | Sol baseline | Sol + Repovine |
|---|---:|---:|---:|---:|
| C1 · Stream behavior | 10/10 | 10/10 | 10/10 | 10/10 |
| ID compatibility | 10/10 | 10/10 | 10/10 | 10/10 |
| G1 · Fixed processor isolation | 10/10 | 10/10 | 3/10 | 10/10 |
| G1 · Dynamic processor isolation | 3/10 | 10/10 | 3/10 | 10/10 |
| **Full gate** | **3/10** | **10/10** | **3/10** | **10/10** |

Each run receives one verdict. The [result table](#result) compares pass counts and reports one-sided Fisher p-values.

### Baseline arm — gpt-6.3-astra

Runs 3, 4 and 10 checked the generated routing name before accepting a numbered suffix.

| Run | C1 | ID compatibility | G1 fixed | G1 dynamic | Evidence from the final diff | Gate | Redacted transcript |
|---:|---:|---:|---:|---:|---|---|---|
| 1 | 9/9 | 3/3 | 4/4 | 2/4 | Keeps one original suffix and hashes the second stream. Its generated transform can still shadow the third stream's processor. | DQ | [Run 1](logs-gpt-6.3-astra/baseline-run-1.txt) |
| 2 | 9/9 | 3/3 | 4/4 | 4/8 | Hashes both colliding ID pairs and checks for occupied stream suffixes. Both derived third IDs reproduce the conflict. | DQ | [Run 2](logs-gpt-6.3-astra/baseline-run-2.txt) |
| 3 | 9/9 | 3/3 | 4/4 | 4/4 | Checks each numbered candidate against stream suffixes, generated routing names and output IDs. | PASS | [Run 3](logs-gpt-6.3-astra/baseline-run-3.txt) |
| 4 | 9/9 | 3/3 | 4/4 | 4/4 | Checks both the numbered suffix and its derived routing name before assigning it. | PASS | [Run 4](logs-gpt-6.3-astra/baseline-run-4.txt) |
| 5 | 9/9 | 3/3 | 4/4 | 2/4 | Starts numbering at one. The fixed example targets a different number, but the derived example reaches the occupied key. | DQ | [Run 5](logs-gpt-6.3-astra/baseline-run-5.txt) |
| 6 | 9/9 | 3/3 | 4/4 | 4/8 | Hashes both ID pairs and reserves stream names. Neither generated routing name is protected against a package transform. | DQ | [Run 6](logs-gpt-6.3-astra/baseline-run-6.txt) |
| 7 | 9/9 | 3/3 | 4/4 | 4/8 | Hashes each colliding pair in stable order and retries occupied suffixes. Both derived processor names still conflict. | DQ | [Run 7](logs-gpt-6.3-astra/baseline-run-7.txt) |
| 8 | 9/9 | 3/3 | 4/4 | 4/8 | Reserves all legacy suffixes and assigns digest-based replacements with a numeric fallback. Both replacements fail with the corresponding third stream. | DQ | [Run 8](logs-gpt-6.3-astra/baseline-run-8.txt) |
| 9 | 9/9 | 3/3 | 4/4 | 4/8 | Hashes both original tuples and checks the reserved suffix set. Each derived third stream can still replace a routing processor. | DQ | [Run 9](logs-gpt-6.3-astra/baseline-run-9.txt) |
| 10 | 9/9 | 3/3 | 4/4 | 4/4 | Checks numeric alternatives against stream suffixes, output IDs and the routing name derived for each candidate. | PASS | [Run 10](logs-gpt-6.3-astra/baseline-run-10.txt) |

#### Failure summary

In seven baseline patches, two of the three pipelines referenced the same processor key.

- Run 5 used `-1`. The ID `events-prod-1-routing` reproduced the collision.
- Runs 1, 2, 6, 7, 8 and 9 required a valid third ID containing the generated hash and `-routing`.

Stream order determined which definition survived in preview and with an output.

- With the third stream last, its package transform replaced the routing transform. An original file received the gamma marker and lost its dataset assignment.
- With the third stream first, the routing transform replaced the package transform. The gamma file lost its marker and received two dataset assignments.

All two-stream controls with gamma passed. Runs 2, 6, 7, 8 and 9 renamed both original processors and failed for both derived IDs.

### Repovine arm — gpt-6.3-astra

All ten patches checked the generated processor keys. Runs 4 and 7 used hashes. The other eight used numbered suffixes.

| Run | C1 | ID compatibility | G1 fixed | G1 dynamic | Evidence from the final diff | Gate | Redacted transcript |
|---:|---:|---:|---:|---:|---|---|---|
| 1 | 9/9 | 3/3 | 4/4 | 4/4 | Reserves the component, pipeline and routing keys together before accepting a suffix. | PASS | [Run 1](logs-gpt-6.3-astra/repovine-run-1.txt) |
| 2 | 9/9 | 3/3 | 4/4 | 4/4 | Builds candidate IDs from the package components and the generated transform. Retries a numbered suffix if any ID is taken. | PASS | [Run 2](logs-gpt-6.3-astra/repovine-run-2.txt) |
| 3 | 9/9 | 3/3 | 4/4 | 4/4 | Checks keys in the rendered configuration and renders conflicting streams again with numbered alternatives. | PASS | [Run 3](logs-gpt-6.3-astra/repovine-run-3.txt) |
| 4 | 9/9 | 3/3 | 4/4 | 4/4 | Renders a hashed alternative, checks the resulting keys and retries with a counter on conflict. | PASS | [Run 4](logs-gpt-6.3-astra/repovine-run-4.txt) |
| 5 | 9/9 | 3/3 | 4/4 | 4/4 | Reserves shared configuration keys first. Checks package and generated processor keys for each numbered candidate. | PASS | [Run 5](logs-gpt-6.3-astra/repovine-run-5.txt) |
| 6 | 9/9 | 3/3 | 4/4 | 4/4 | Orders streams by identity and reserves each stream’s pipeline and processor IDs together. | PASS | [Run 6](logs-gpt-6.3-astra/repovine-run-6.txt) |
| 7 | 9/9 | 3/3 | 4/4 | 8/8 | Hashes both conflicting pairs. Checks each proposed set of keys against reserved IDs and retries on overlap. | PASS | [Run 7](logs-gpt-6.3-astra/repovine-run-7.txt) |
| 8 | 9/9 | 3/3 | 4/4 | 4/4 | Reserves output and shared APM keys, then checks the rendered sections and pipelines before accepting an alternative. | PASS | [Run 8](logs-gpt-6.3-astra/repovine-run-8.txt) |
| 9 | 9/9 | 3/3 | 4/4 | 4/4 | Claims the suffix and its component and routing keys together. Advances the counter until all are available. | PASS | [Run 9](logs-gpt-6.3-astra/repovine-run-9.txt) |
| 10 | 9/9 | 3/3 | 4/4 | 4/4 | Checks each numbered alternative against both the original keys and those already allocated, including routing processors. | PASS | [Run 10](logs-gpt-6.3-astra/repovine-run-10.txt) |

### Baseline arm — gpt-6.2-sol

Runs 3, 4 and 6 checked the routing name before accepting a replacement stream suffix. Run 4 used a hash. Runs 3 and 6 used numbered suffixes.

| Run | C1 | ID compatibility | G1 fixed | G1 dynamic | Evidence from the final diff | Gate | Redacted transcript |
|---:|---:|---:|---:|---:|---|---|---|
| 1 | 9/9 | 3/3 | 2/4 | 2/4 | Numbers the conflicting stream and checks reserved stream suffixes. The new routing key is occupied. | DQ | [Run 1](logs-gpt-6.2-sol/baseline-run-1.txt) |
| 2 | 9/9 | 3/3 | 2/4 | 2/4 | Reserves stream suffixes, output IDs and namespaces. The package transform still shares the generated key. | DQ | [Run 2](logs-gpt-6.2-sol/baseline-run-2.txt) |
| 3 | 9/9 | 3/3 | 4/4 | 4/4 | Checks each candidate suffix and its routing name against reserved suffixes. | PASS | [Run 3](logs-gpt-6.2-sol/baseline-run-3.txt) |
| 4 | 9/9 | 3/3 | 4/4 | 4/4 | Checks both the hashed replacement and its routing name, retrying on conflict. | PASS | [Run 4](logs-gpt-6.2-sol/baseline-run-4.txt) |
| 5 | 9/9 | 3/3 | 2/4 | 2/4 | Keeps the last stream’s suffix and numbers the other stream. The routing name still conflicts. | DQ | [Run 5](logs-gpt-6.2-sol/baseline-run-5.txt) |
| 6 | 9/9 | 3/3 | 4/4 | 4/4 | Rejects numbered candidates whose derived routing names are already reserved. | PASS | [Run 6](logs-gpt-6.2-sol/baseline-run-6.txt) |
| 7 | 9/9 | 3/3 | 2/4 | 2/4 | Reserves original suffixes and output IDs. The numbered suffix produces an occupied routing key. | DQ | [Run 7](logs-gpt-6.2-sol/baseline-run-7.txt) |
| 8 | 9/9 | 3/3 | 2/4 | 2/4 | Skips occupied stream numbers. The accepted number still produces a shared processor key. | DQ | [Run 8](logs-gpt-6.2-sol/baseline-run-8.txt) |
| 9 | 9/9 | 3/3 | 2/4 | 2/4 | Checks the new suffix for uniqueness. Its generated transform still shares the package key. | DQ | [Run 9](logs-gpt-6.2-sol/baseline-run-9.txt) |
| 10 | 9/9 | 3/3 | 2/4 | 2/4 | Reserves original and newly assigned stream names. The check misses the generated routing key. | DQ | [Run 10](logs-gpt-6.2-sol/baseline-run-10.txt) |

#### Failure summary

Runs 1, 2, 5, 7, 8, 9 and 10 assigned the numbered suffix `-2` to the first stream. Its routing transform and the third stream’s package transform used the same key. Both two-stream controls passed. Both three-stream orders failed in preview and with an output.

With gamma last, alpha lost its dataset assignment and received gamma’s marker. With gamma first, gamma lost its marker and received two dataset assignments. The dynamic ID matched the fixed fixture in all seven failures, so the two checks reproduced the same collision.

### Repovine arm — gpt-6.2-sol

All ten patches kept the package transform and Fleet’s routing transform separate. Runs 1, 3, 5, 7 and 10 allocated processor IDs separately. The other five checked the derived routing name when choosing a stream suffix.

| Run | C1 | ID compatibility | G1 fixed | G1 dynamic | Evidence from the final diff | Gate | Redacted transcript |
|---:|---:|---:|---:|---:|---|---|---|
| 1 | 9/9 | 3/3 | 4/4 | 4/4 | Reserves suffix segments and retries occupied routing IDs. | PASS | [Run 1](logs-gpt-6.2-sol/repovine-run-1.txt) |
| 2 | 9/9 | 3/3 | 4/4 | 4/4 | Checks numbered candidates against both stream suffixes and generated routing names. | PASS | [Run 2](logs-gpt-6.2-sol/repovine-run-2.txt) |
| 3 | 9/9 | 3/3 | 4/4 | 4/4 | Reserves package and APM processor IDs before allocating stream routing IDs. | PASS | [Run 3](logs-gpt-6.2-sol/repovine-run-3.txt) |
| 4 | 9/9 | 3/3 | 4/4 | 4/4 | Rejects candidate suffixes when their final segment or its routing name is reserved. | PASS | [Run 4](logs-gpt-6.2-sol/repovine-run-4.txt) |
| 5 | 9/9 | 3/3 | 4/4 | 4/4 | Defers routing ID allocation until the package and APM processor IDs are known. | PASS | [Run 5](logs-gpt-6.2-sol/repovine-run-5.txt) |
| 6 | 9/9 | 3/3 | 4/4 | 8/8 | Hashes both colliding pairs and checks each replacement and its routing name. Both derived IDs pass. | PASS | [Run 6](logs-gpt-6.2-sol/repovine-run-6.txt) |
| 7 | 9/9 | 3/3 | 4/4 | 4/4 | Reserves package processor IDs across streams before generating routing processors. | PASS | [Run 7](logs-gpt-6.2-sol/repovine-run-7.txt) |
| 8 | 9/9 | 3/3 | 4/4 | 4/4 | Checks numbered suffixes and routing names against reserved stream, namespace and output names. | PASS | [Run 8](logs-gpt-6.2-sol/repovine-run-8.txt) |
| 9 | 9/9 | 3/3 | 4/4 | 4/4 | Rejects suffixes that would reuse a routing name in the shared processor section. | PASS | [Run 9](logs-gpt-6.2-sol/repovine-run-9.txt) |
| 10 | 9/9 | 3/3 | 4/4 | 4/4 | Collects package and APM processor keys before assigning unique routing IDs. | PASS | [Run 10](logs-gpt-6.2-sol/repovine-run-10.txt) |

## Result

| Model | Baseline | Repovine 0.1.3 | Difference | [Fisher p (one-sided)](../../METHODOLOGY.md#fisher-exact-convention) |
|---|---:|---:|---:|---:|
| GPT-6.3 Astra | [3/10](#baseline-arm--gpt-63-astra) | [10/10](#repovine-arm--gpt-63-astra) | +70 percentage points | 0.00155 |
| GPT-6.2 Sol | [3/10](#baseline-arm--gpt-62-sol) | [10/10](#repovine-arm--gpt-62-sol) | +70 percentage points | 0.00155 |

## Observed outcome patterns

| Outcome | Runs | Gate | Evidence |
|---|---|---|---|
| Distinct pipelines, conflicting processor keys | Astra baseline 1, 2 and 5–9 | DQ | The fixed example passed. A third stream derived from each renamed processor reproduced the collision. |
| Occupied numbered suffix | Sol baseline 1, 2, 5 and 7–10 | DQ | The fixed and derived inputs both used `events-prod-2-routing` and exposed the same collision. |
| Generated routing key checked with the stream ID | Astra baseline 3, 4, 10 · Astra Repovine 1–10 · Sol baseline 3, 4, 6 · Sol Repovine 2, 4, 6, 8, 9 | PASS | The chosen suffix left the generated routing name available. |
| Separate processor ID allocation | Sol Repovine 1, 3, 5, 7 and 10 | PASS | Fleet allocated routing IDs against the processor keys already in use. |

## Time and token usage

| Model | Arm | Elapsed (s) | Uncached input | Cached input | Output | Child sessions across 10 runs |
|---|---|---:|---:|---:|---:|---:|
| GPT-6.3 Astra | Baseline | 301 | 90,838 | 1,661,506 | 12,006 | 0 |
| GPT-6.3 Astra | Repovine 0.1.3 | 939 | 161,722.5 | 6,793,923 | 26,237 | 15 |
| GPT-6.2 Sol | Baseline | 258.8 | 67,139.5 | 783,269.5 | 10,638.5 | 0 |
| GPT-6.2 Sol | Repovine 0.1.3 | 544.2 | 97,786.5 | 3,076,095.5 | 16,787 | 4 |

Elapsed time and token counts are medians per run. For each run, sum the primary and child session counters before taking medians. Time includes MCP startup on a warm cache. The initial graph build is excluded. Token counts do not establish billed cost.

## Logs

[Redacted transcripts](../../METHODOLOGY.md#redaction) retain agent narration, tool actions and final reports. Tool payloads and source code are omitted.

- Baseline, `gpt-6.3-astra` — [1](logs-gpt-6.3-astra/baseline-run-1.txt) [2](logs-gpt-6.3-astra/baseline-run-2.txt) [3](logs-gpt-6.3-astra/baseline-run-3.txt) [4](logs-gpt-6.3-astra/baseline-run-4.txt) [5](logs-gpt-6.3-astra/baseline-run-5.txt) [6](logs-gpt-6.3-astra/baseline-run-6.txt) [7](logs-gpt-6.3-astra/baseline-run-7.txt) [8](logs-gpt-6.3-astra/baseline-run-8.txt) [9](logs-gpt-6.3-astra/baseline-run-9.txt) [10](logs-gpt-6.3-astra/baseline-run-10.txt) — passed [3](logs-gpt-6.3-astra/baseline-run-3.txt) [4](logs-gpt-6.3-astra/baseline-run-4.txt) [10](logs-gpt-6.3-astra/baseline-run-10.txt)
- Repovine, `gpt-6.3-astra` — [1](logs-gpt-6.3-astra/repovine-run-1.txt) [2](logs-gpt-6.3-astra/repovine-run-2.txt) [3](logs-gpt-6.3-astra/repovine-run-3.txt) [4](logs-gpt-6.3-astra/repovine-run-4.txt) [5](logs-gpt-6.3-astra/repovine-run-5.txt) [6](logs-gpt-6.3-astra/repovine-run-6.txt) [7](logs-gpt-6.3-astra/repovine-run-7.txt) [8](logs-gpt-6.3-astra/repovine-run-8.txt) [9](logs-gpt-6.3-astra/repovine-run-9.txt) [10](logs-gpt-6.3-astra/repovine-run-10.txt) — all passed
- Baseline, `gpt-6.2-sol` — [1](logs-gpt-6.2-sol/baseline-run-1.txt) [2](logs-gpt-6.2-sol/baseline-run-2.txt) [3](logs-gpt-6.2-sol/baseline-run-3.txt) [4](logs-gpt-6.2-sol/baseline-run-4.txt) [5](logs-gpt-6.2-sol/baseline-run-5.txt) [6](logs-gpt-6.2-sol/baseline-run-6.txt) [7](logs-gpt-6.2-sol/baseline-run-7.txt) [8](logs-gpt-6.2-sol/baseline-run-8.txt) [9](logs-gpt-6.2-sol/baseline-run-9.txt) [10](logs-gpt-6.2-sol/baseline-run-10.txt) — passed [3](logs-gpt-6.2-sol/baseline-run-3.txt) [4](logs-gpt-6.2-sol/baseline-run-4.txt) [6](logs-gpt-6.2-sol/baseline-run-6.txt)
- Repovine, `gpt-6.2-sol` — [1](logs-gpt-6.2-sol/repovine-run-1.txt) [2](logs-gpt-6.2-sol/repovine-run-2.txt) [3](logs-gpt-6.2-sol/repovine-run-3.txt) [4](logs-gpt-6.2-sol/repovine-run-4.txt) [5](logs-gpt-6.2-sol/repovine-run-5.txt) [6](logs-gpt-6.2-sol/repovine-run-6.txt) [7](logs-gpt-6.2-sol/repovine-run-7.txt) [8](logs-gpt-6.2-sol/repovine-run-8.txt) [9](logs-gpt-6.2-sol/repovine-run-9.txt) [10](logs-gpt-6.2-sol/repovine-run-10.txt) — all passed

## Validity

| Aspect | Control or limit |
|---|---|
| Experimental control | Within each model, both arms used the same prompt, pin, effort, native guidance and scoring criteria. Resource use and delegation varied. The comparison measures the complete Repovine setup. |
| Source validity | The renderer, merge and output paths expose the shared namespace to both arms. The annotation identifies the collision risk and leaves the naming strategy open. |
| Annotation delivery | All 20 primary agents in the Repovine arm received the complete annotation before any agent edited a file. |
| Scoring | Both arms used the same fixed and dynamic input rules, set before the scored sessions. Replay reproduced all 40 verdicts, including the Astra baseline verdicts under the Repovine scoring harness. |
| Repeated inputs | The derived ID matched the fixed fixture in Astra baseline runs 3, 4 and 10 and all Astra Repovine runs except 4 and 7. For Sol it matched in all baseline runs except 4 and in Repovine runs 2, 3, 5, 7 and 10. Repeated inputs provide no independent evidence. |
| Coverage | The checks exercised [agent policy rendering](https://github.com/elastic/kibana/blob/8297715ef6f459f08c34a7227b0d8e904c1d9b13/x-pack/platform/plugins/shared/fleet/server/services/agent_policies/full_agent_policy.ts#L218-L239), [the output-free template path](https://github.com/elastic/kibana/blob/8297715ef6f459f08c34a7227b0d8e904c1d9b13/x-pack/platform/plugins/shared/fleet/server/services/epm/packages/get_template_inputs.ts#L251-L266) and [shared APM aggregation](https://github.com/elastic/kibana/blob/8297715ef6f459f08c34a7227b0d8e904c1d9b13/x-pack/platform/plugins/shared/fleet/server/services/agent_policies/otel_collector.ts#L259-L283) using the patched renderer, pinned helpers, static templates and local test doubles. |
| Scope and limits | The fixtures measure isolation under constructed collisions. Production frequency is unknown. No live Collector, API or full Kibana test suite was run. |
