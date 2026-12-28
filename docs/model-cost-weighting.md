# Model cost weighting

Historical reference. The dated tables below do not predict current prices,
subscription usage or end-to-end savings. For a live task, [inspect current
model options and evidence](https://railyard.express/skills/recommend/).

This historical estimate records the rate assumptions used in September 2026.
It preserves the arithmetic behind the model cost comparisons from that period.

## Method

1. **One meter per billing relationship.** Claude and Codex bill separately,
   so never rank one family's models against the other's by these numbers.
   Express a cross-family preference as policy, not as a weight.
2. **Blend list rates for agentic work.** Agent turns resend a large, mostly
   cached prefix:

   ```
   effective_input_multiplier = cache_hit × cache_read_rate + (1 − cache_hit)
   work_unit = io_ratio × effective_input_multiplier × input + output
   index     = round(100 × work_unit ÷ meter_reference)
   ```

   | Assumption | Value | Basis |
   | --- | --- | --- |
   | `io_ratio` (input:output) | 10:1 | Agents resend a large stable prefix every turn |
   | `cache_hit` | 0.90 | Prefixes are resent every turn |
   | `cache_read_rate` | per model; 0.10 × input unless listed | 0.05 for Opus 5.5 and Sol 6.1, 0.025 for Fable 5.1; Astra and Luna 0.10 |
   | effective input multiplier | 0.19 at 0.10; 0.145 at 0.05; 0.1225 at 0.025 | 0.9 × `cache_read_rate` + 0.1 |

   The cache-read rate is per model: use each model's published rate, not a
   flat tenth.

3. **Plan on post-promotion prices.** A promotion that ends mid-quarter
   shouldn't re-rank models.
4. **Effort is not priced.** Per-token rates are the same at every effort;
   effort changes how many tokens a task uses. Choose effort by what the work
   needs. Weight effort only once measured per-task outcomes exist.
5. **Measured outcomes win.** Once cost per accepted task has been measured
   for a model and effort, use that number instead of this arithmetic.

## September 2026 table (Claude checked 2026-09-28; OpenAI checked 2026-09-29)

### Claude (reference: Fable 5.1 = 100)

| Model | Input $/MTok | Cache read $/MTok | Output $/MTok | Work unit | Index |
| --- | --- | --- | --- | --- | --- |
| Fable 5.1 | 10.00 | 0.25 | 50.00 | 62.25 | **100** |
| Opus 5 | 5.00 | 0.50 | 25.00 | 34.50 | **55** |
| Opus 5.5 | 4.00 | 0.20 | 20.00 | 25.80 | **41** |
| Sonnet 5.5 | 2.00 | 0.20 | 10.00 | 13.80 | **22** |
| Sonnet 5 | 2.00 | 0.20 | 10.00 | 13.80 | **22** |
| Haiku 4.5 | 1.00 | 0.10 | 5.00 | 6.90 | **11** |

Source for cache-read rates: the
[Sonnet 5.5 overview](https://platform.claude.com/docs/en/models/sonnet-5-5/overview).

Anthropic reports that Opus 5.5 at `medium` matches or exceeds Opus 5 at
`high`. At a lower list price, this supported the earlier choice of Opus 5.5 as the default.

Sonnet 5.5 costs the same as Sonnet 5. Anthropic reports that on several
benchmarks Sonnet 5.5 at `low` or `medium` beats Sonnet 5's best score at
about a tenth of the cost per task. Against Opus 5.5, per-task savings
depend on the output share: Sonnet 5.5 cache reads cost $0.20/MTok, the same
as Opus 5.5.

### Codex (reference: GPT-5.6 Sol list price = 100)

| Model | Input $/MTok | Cached input $/MTok | Output $/MTok | Work unit | Index |
| --- | --- | --- | --- | --- | --- |
| GPT-5.6 Sol (reference only) | 4.00 | 0.40 | 20.00 | 27.60 | 100 |
| GPT-6 Astra | 10.00 | 1.00 | 50.00 | 69.00 | **250** |
| GPT-6.1 Sol (then default) | 2.00 | 0.10 | 10.00 | 12.90 | **47** |
| GPT-6 Luna | 0.10 | 0.01 | 0.50 | 0.69 | **3** |

These are standard short-context rates. Above 272K input tokens, the full
Sol 6.1 request uses $4 / $0.20 / $15 for input / cached input / output;
Astra uses $20 / $2 / $75. Luna's long-context rates remain
$0.20 / $0.02 / $0.75. Sol 6.1 cache writes are $2.50/MTok short-context
and $5/MTok long-context; Astra's are $12.50 and $25. The work-unit estimate
above excludes cache writes and assumes the listed cache-hit rate.

Sol 6.1's standard input/output prices are one-fifth of Astra's; cached input
is one-tenth. Its 12.90 work unit is `10 × (0.9 × 0.10 + 0.1 × 2) + 10`.
Near-Astra performance is OpenAI's evaluation claim, not a local benchmark.
Sol 6.1 was the allocation default at the time.

Sources: [OpenAI API pricing](https://developers.openai.com/api/docs/pricing)
(checked 2026-09-29),
[GPT-6.1 Sol model](https://developers.openai.com/api/docs/models/gpt-6.1-sol),
and [Introducing GPT-6.1 Sol](https://openai.com/index/introducing-gpt-6-1-sol/).

For Daybreak requests, verify pricing for the concrete model and route.

## December 2026 Claude additions (reference: Fable 5.1 = 100)

These rows use the same method and normal API list prices. The September
table above stays as recorded.

| Model | Input $/MTok | Cache read $/MTok | Output $/MTok | Work unit | Index |
| --- | --- | --- | --- | --- | --- |
| Opus 5.6 | 4.00 | 0.20 | 20.00 | 25.80 | **41** |
| Sonnet 5.6 | 2.00 | 0.10 | 10.00 | 12.90 | **21** |

Both models read cache at 0.05 × input. The work units are
`10 × (0.9 × 0.20 + 0.1 × 4) + 20` and `10 × (0.9 × 0.10 + 0.1 × 2) + 10`.

Source for the rates is [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing).
