# Scribe recommendation before implementation

**Hold clinical use. Benchmark Gemma 4 E4B on a dedicated Nigerian server first.** It can accept speech directly. Compare E2B for latency and memory. Use the existing typed note when disconnected on a 3 GB handset. No server has been rented. Keep foreign processing disabled, including browser cloud dictation. A local model still needs clinical validation and privacy review. No billing decision has been made.

## Candidates and capacity

These are planning estimates for one short dictation at a time, 4-bit weights and a short context. GPU RAM budgets include rough headroom for the audio encoder, runtime, context and workspace. Quantization can affect transcription. Measure resident and peak memory before procurement.

| Candidate | Speech path | Approximate weights alone at 4 bits | Suggested trial hardware in Nigeria | 3 GB phone | Server speed and accuracy |
|---|---|---|---|---|---|
| Gemma 4 E2B | Native audio, use audio-capable runtime | ~2.6 GB for ~5.1B total | 8–12 GB GPU | Insufficient practical headroom | Unmeasured |
| Gemma 4 E4B | Native audio | ~4 GB for ~8B total | 12–16 GB GPU | Exceeds RAM | Unmeasured |
| Gemma 4 26B A4B | Separate local speech recognizer | ~13 GB | 24–32 GB GPU | Exceeds RAM | Unmeasured |
| Gemma 4 31B | Separate local speech recognizer | ~15.5 GB | 32–48 GB GPU | Exceeds RAM | Unmeasured |
| MedGemma 1.5 4B | Text and image input. Needs local speech recognizer | ~2 GB | 12–16 GB GPU with sequential recognition | Too little memory left for Android and recognizer | Unmeasured |

E2B and E4B are effective sizes. A4B activates roughly four billion parameters per token but the other experts still need storage. At a hypothetical sustained 100 GB/s, streaming 15.5 GB per token caps dense 31B decode near 6.5 tokens/s before compute and other overhead. This is a bandwidth illustration only. It cannot predict time to transcribe speech. E2B is the first latency candidate. Compare 26B A4B against 31B only if smaller models miss important facts. Include recognizer time and cost in both. MedGemma is a candidate for structuring a local transcript, with no assumed advantage for Nigerian accents.

## Licensing checks

Gemma 4 is published under Apache 2.0. Commercial use and modification generally permitted. Retain the licence, applicable notices and attribution, mark changes, and review patent and trademark provisions. Confirm the actual weight release and runtime licences. MedGemma is governed by Google's Health AI Developer Foundations terms and use restrictions. Review acceptance, downstream notices, redistribution conditions, prohibited uses and clinical validation with counsel. Access does not grant regulatory clearance or establish clinical safety. Check any separate speech model too.

Reference links for verification before downloading weights: [Gemma 4 model card](https://ai.google.dev/gemma/docs/core/model_card_4), [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0), [MedGemma](https://developers.google.com/health-ai-developer-foundations/medgemma/model-card), [Health AI terms](https://developers.google.com/health-ai-developer-foundations/terms). Access to Google and Hugging Face returned HTTP 403 from this workspace. Licence notes and size assumptions remain provisional.

## Benchmark status and reproducible protocol

No recorded speech, weights, attached Android phone or GPU was available. The workspace memory limit was 8 GiB. No speed or accuracy result exists for any of these five candidates on either target. A CPU simulation or a synthetic voice would not establish Nigerian English or Pidgin performance.

1. Collect fictional role-play from consenting speakers in Nigeria. Keep audio, reference notes, model caches and diagnostics on approved Nigerian infrastructure. Use 10 speakers, 6 cases in each language per speaker, with quiet and noisy versions. Keep speakers in evaluation separate from tuning. Include interruptions, code switching, corrections, pregnancy, allergies, negation and decimal doses.
2. Example matched scripts for recording: “I had a fever for two days. No chest pain. Penicillin made my throat swell.” / “Fever dey worry me since two days. My chest no dey pain me. When I take penicillin my throat swell.” Second case: “I said fifteen, sorry, five milligrams. I have not taken it today.” / “Na five milligram I mean, no be fifteen. I never take am today.” Require the correction and negative finding. Never infer a drug or diagnosis.
3. Two clinicians independently annotate each fact, resolve disagreements and sign the reference. Report word error rate with a published Pidgin spelling convention, exact drug/dose/unit agreement, omitted or invented facts, reversed negatives and wrong speaker assignment by language, accent and noise level. Score the signed reference against the raw draft before corrections. Block release on unsafe errors pending investigation.
4. Record model revision, quantization, runtime, hardware and acoustic settings. Run three cold and ten warm repeats per device, then sustained trials. Report peak RAM, thermal throttling, failures, seconds to first draft, median and p95 end-to-end latency, audio processing seconds divided by clip duration, generation tokens/s, concurrent sessions and doctor correction time. Compare to manual notes.

## Mandatory workflow

Require patient consent before capture. Keep dictation transient and never transmit names, numbers, addresses or identifiers to an external provider. Default AI and billing off. Keep the foreign API switch off and blocked by policy. Disable third-party telemetry. If local recognition fails, return to typing. Show an editable draft with uncertain facts and provenance. Only the responsible authenticated doctor can review and sign the exact revision. Any edit invalidates review. Enforce this on the server and offline client. Never auto-sign, place orders, prescribe, bill, discharge or publish an unsigned AI draft. Audit reviewer, signature time, model version and revision without recording the conversation in logs.

## Two-model alternative and simultaneous capacity

Compare native Gemma 4 E4B audio against **Whisper large-v3-turbo → MedGemma 1.5 4B** on an isolated Nigerian host. Use the multilingual Whisper model for transcription in the source language. Never translate implicitly. Make corrections visible before the second model structures the transcript. Test Whisper → Gemma 4 E4B as a control to distinguish recognition errors from note-writing errors. The second model receives text only. Do not pass it medical images, reports, names, phone numbers, addresses or IDs. Withhold export whenever identification is uncertain.

[OpenAI's Whisper README](https://github.com/openai/whisper#available-models-and-languages) gives approximately 6 GB VRAM for turbo. Its [MIT licence](https://github.com/openai/whisper/blob/main/LICENSE) covers code and weights, permits commercial use and requires preservation of the copyright and permission notice. This does not confer a right to process patient data. Verify the second model's distinct licence and the quantized artifact before deployment.

| Simultaneously resident pair | GPU planning calculation for one short stream | Host planning target |
|---|---|---|
| Whisper turbo + MedGemma 1.5 4B | 6 GB recognition + about 2 GB raw 4-bit weights + 5–8 GB for cache, framework and workspace. 16 GB is a tight trial, prefer 24 GB. | 8 vCPU, 32 GB RAM, 100 GB encrypted SSD, one 24 GB GPU |
| Whisper turbo + Gemma 4 E4B | 6 GB recognition + about 4 GB raw 4-bit weights + 6–10 GB for runtime and cache. Target 24 GB. | 8–16 vCPU, 32–64 GB RAM, 100 GB encrypted SSD, one 24 GB GPU |

These estimates assume both engines stay loaded while stages run sequentially on each recording. Concurrent doctor sessions require measured throughput, queue limits and a load test. Avoid sharing GPU memory with the transactional hospital database. No 3 GB phone is approved for either pair.

## Nigeria cost decision

Current additional spend is ₦0 because no server has been rented. **No verified Nigerian GPU tariff is available.** Public price lookups returned HTTP 403. Do not treat a generic VPS price as a 24 GB GPU quote. Obtain a written quote for the actual GPU and city, compute minimums, persistent disk, network transfer, tax, support, backups and shutdown fees. Verify processing and backups remain in Nigeria. For an hourly rate R in naira, compare 176R for 22 eight-hour days with 730R for continuous availability, then add fixed charges. For sensitivity only, ₦1,000/hour would be ₦176,000 or ₦730,000 per month before extras. This is an illustrative input, not a market quote. No paid trial or purchase is approved.

## Recording scorecard and release gates

| Synthetic role-play group | Recordings scored | Whisper word error | Critical fact errors | Draft acceptance |
|---|---:|---|---|---|
| Nigerian English | 0 | Unmeasured | Unmeasured | Unmeasured |
| Nigerian Pidgin | 0 | Unmeasured | Unmeasured | Unmeasured |

The repository contains scripts for role-play, no suitable recordings or model weights. Do not infer dialect accuracy from English benchmarks. Count substitutions + deletions + insertions divided by reference words. Separately report missing allergies, incorrect doses, negation errors and inventions per recording, with raw counts and confidence intervals. Never report zero errors from zero recordings.

The external scribe route is unmounted, AI_SCRIBE_ENABLED defaults off and an independent guard refuses transcript export. There is no medical image interpretation. The assistant's only image is a generated training colour swatch. AI note creation is not deployed. Before introducing it, bind review and signature to the authenticated responsible doctor's ID, exact note revision and timestamp. Reject unsigned or changed drafts on server and client and verify that students, other doctors and automated jobs cannot finalize them. The current absence of a generation path is not proof of this future signing control.

## Busy clinic and operating theatre design

The current tool is explicit local dictation. It does not distinguish speakers. Before ambient use, test an opt-in, visibly active session with patient consent and an immediate pause. Use synthetic Nigerian English and Pidgin conversations with overlapping speech, interruptions, side conversations, fans, background music and Bluetooth dropouts. Separate speakers locally, discard unrelated speech, flag uncertainty and let the doctor resolve attribution and negation. Preserve quotes, later corrections and onset times. Never turn a symptom into a diagnosis automatically.

Compare local speech recognition plus the Nigerian-hosted note model against the audio model. Measure speaker errors, omitted complaints, incorrect durations, medication and dose errors, false wake-ups, battery drain and latency. Clinicians should approve test criteria and review drafts. Show follow-up questions separately from documented findings. Clinical decision support requires its own validation and review lock.

For hands-free operation, use an explicitly armed native session with an offline wake word, distinct listening and cancellation vibrations, headset controls and a visible recording indicator. Cancel on Bluetooth loss, timeout or wrong patient. Read back through the authorised headset only. Optional voice enrolment needs separate consent, local protected storage and deletion. Voice similarity alone cannot authorise access. Require authenticated review and confirmation before sending an order or signing. No always-on web microphone, unattended prescribing or spoken disclosure on a shared speaker. Test pocket use on actual Android and iOS devices.
