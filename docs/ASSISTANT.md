# Dibia workflow assistant | 19 December 2026

## Decision and scope

Ship with both switches off. For a free trial of the workflow itself on already approved equipment, use guide mode. It needs no model, credentials or provider account. Local open-weight inference is an evaluation option until licences, hardware and quality are verified. A paid service is never the fallback.

The repository audit found an unmounted Anthropic draft, browser dictation restricted to local processing and a scribe design. No Gemma or Qwen weights, running model server, local inference executable or previous inference integration was found. The new assistant is separate from dictation. It has no write tools and cannot prescribe, diagnose, sign, modify records or authorize payment. An AI clinical note would still require review and signature by the responsible doctor. See [scribe assessment](AI_SCRIBE.md).

## Operating modes

Build the staff frontend with VITE_DIBIA_ASSISTANT=true to add **Profile → Dibia assistant**. The guest demo never displays this option. Set DIBIA_ASSISTANT on the API and restart.

| API setting | Behaviour |
|---|---|
| unset or off | No assistant route. This is the immediate rollback. Remove the frontend flag and rebuild to hide the menu. |
| guide | Approved workflow cards only. No model connection. |
| local | Optional local classification over Unix sockets. Render always uses guide behaviour. |

The authenticated POST /assistant/help endpoint accepts only topic (sync, indicator, queue or transfer) and language (en or pcm), or a follow-up boolean. Never send a transcript, image, diagnosis, identifier or custom prompt. The amber test swatch is generated inside the service. Existing permissions gate each topic before inference and again on follow-up. The API returns approved text only. It accepts no model-provided links or commands. Training translations require staff review.

One process keeps at most 500 sessions for five minutes, scoped by hospital, branch and staff ID. The scope and last help labels reside in memory only. Cache lifetime is 30 seconds, ten questions per minute per session. The local adapter allows one inference chain at a time. Other requests get deterministic help. Model calls use a 32-token output limit, 8 KiB response ceiling and default 1.8-second deadline each. DIBIA_AI_TIMEOUT_MS clamps to 100–5000 ms. A second compatible local model is tried only after a failure. Usage counters from assistant().stats() contain no content or identities. Counters are per process, reset on restart and are not exported to a provider. Multi-instance operation needs a facility-scoped rate limiter and aggregate metrics.

## Candidate selection and privacy

| Candidate | Intended job | Evidence and deployment decision |
|---|---|---|
| Qwen3-4B-Instruct-2507 | First for multi-step administrative questions and Nigerian Pidgin card selection | [Qwen's release and licence](https://github.com/QwenLM/Qwen3) describes the 4B instruction model, multilingual coverage and Apache 2.0 open weights. A smaller instruction model is preferable to a long reasoning trace for this bounded decision. Pidgin accuracy remains unverified. |
| Gemma 4 E4B IT | First for the synthetic indicator, fallback for text | [Google's Gemma repository](https://github.com/google-deepmind/gemma), [LiteRT-LM](https://github.com/google-ai-edge/LiteRT-LM) and [Transformers Gemma 4 documentation](https://github.com/huggingface/transformers/blob/main/docs/source/en/model_doc/gemma4.md) identify E4B and vision capability. Check the exact weight and projector licence before commercial use. The runtime licence alone does not grant rights to weights. E2B merits comparison if E4B is too large. |
| llama.cpp | Local server for both candidates | [Server API](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) supports Unix sockets, image data and constrained output. [MIT licence](https://github.com/ggml-org/llama.cpp/blob/master/LICENSE). Require local-only weights, no request logging, no egress and no tool plugins. |
| Ollama | Alternative local runtime | [FAQ](https://github.com/ollama/ollama/blob/main/docs/faq.mdx) states local prompts stay local and documents disabling cloud features. No Ollama connector enabled. A second runtime would add operational work without measured benefit. |
| Cloudflare Workers AI | Hosted comparison only | [Pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) lists 10,000 neurons/day on Free, reset at 00:00 UTC. The free cap rejects further requests. Paid overage is $0.011/1,000 neurons. [Limits](https://developers.cloudflare.com/workers-ai/platform/limits/) list 300 text requests/minute by default and separate paid-only models. [Data usage](https://developers.cloudflare.com/workers-ai/platform/data-usage/) describes no training and no content retention for standard stateless inference, with metadata, stateful-service and legal exceptions. Check model-specific commercial rights and account eligibility. No account created, no adapter and no external calls. |

Official sources were read via their GitHub repositories including [Cloudflare's docs](https://github.com/cloudflare/cloudflare-docs/tree/production/src/content/docs/workers-ai/platform). Direct model-card and weight hosts were inaccessible. Verify each exact artifact, terms, attribution and checksum before deployment. No third specialist was selected without a measured improvement. No claim of clinical quality or paid-provider equivalence is made.

For local trials, run separate approved llama-server processes on existing Nigerian hardware with outbound traffic denied. Supply reviewed GGUFs, the matching vision projector and the exact aliases in backend/src/assistant.js. Use --host /run/dibia/qwen.sock or --host /run/dibia/gemma.sock and limit socket access to the service accounts. Never proxy these sockets to a hosted provider. Set DIBIA_MODELS=qwen,gemma to select text order or omit a name to remove it. The vision check still excludes text-only models. Adding a model requires a reviewed registry entry, capability test and licence review. No weights load on Render. No inference budget is authorized.

## Reproducible synthetic measurements

Run node backend/scripts/benchmark-assistant.js inside a disposable Node 24 Linux container with networking disabled, 128 MiB memory and 0.1 CPU. Six scenarios repeated 100 times per mode cover pending transfers, queue lookup, offline changes, synthetic indicator recognition and English/Pidgin. Values below measure the router process only, without the full hospital API, model memory or browser.

| Mode | Requests | Model attempts | p95 ms | Process high-water MiB |
|---|---:|---:|---:|---:|
| Deterministic guide | 600 | 0 | 0.028 | 68 |
| Missing local sockets | 600 | 900 failed | 1.421 | 107 |
| Scripted first-card fixture | 600 | 500 simulated | 0.345 | 107 |

All 1,800 outputs matched the expected guide cards including fallback. Peak memory is cumulative across modes. These figures establish bounded routing and outage behaviour only. Model speed, model accuracy and deployed capacity are unmeasured. To evaluate real local servers use the same script with --models and review attempt and failure counts separately. A fallback must never count as a successful model prediction. Before enabling local inference require independent bilingual review, blinded prompts with shuffled answer order, unacceptable error counts, p95 end-to-end latency and incremental power and hardware cost. Keep the guide if the models add no measurable benefit.
