# Project TODO

Build incrementally. Keep wording refinements and retrieval tuning for a later
pass unless they block a core flow. AWS provisioning and paid services require
explicit approval.

## Functionality checkpoint

- [x] Run the [browser regression checklist](docs/regression-checklist.md).
- [x] Verify Python and React answers display passages that support their claims.
- [x] Verify follow-ups keep context and return appropriate citations.
- [x] Verify unsupported technologies return a normal "not documented" answer.
- [x] Verify resume rendering, chat minimization, and reopening preserve messages and sources.
- [x] Verify quota exhaustion, unavailable mode, connection failure, and recovery.
- [x] Verify the committed functionality baseline before visual changes (`6be28a0`).

## Next: visual design

- [ ] Choose the visual direction: branding, colors, typography, and tone.
- [ ] Design the full-page chat landing state and suggested questions.
- [ ] Style user/assistant messages, input, loading, and error states.
- [ ] Design source citations and expandable evidence.
- [ ] Design the full resume and minimized conversation panel.
- [x] Design the recharging screen with an expressive mascot and direct CV access.
- [ ] Support mobile and desktop layouts.
- [ ] Check keyboard navigation, focus behavior, labels, contrast, and reduced motion.
- [ ] Repeat regression checks after the visual changes.

## Retrieval and answer quality

- [ ] Create a representative recruiter-question evaluation dataset with expected sources.
- [ ] Evaluate retrieval relevance, unsupported claims, follow-up resolution, latency, and usage.
- [ ] Compare RAG against the full-profile baseline before choosing production defaults.
- [ ] Review keyword/semantic weights and the unsupported-technology heuristic using evaluation results.
- [ ] Pin the embedding model revision and record chunking/index-generation versions.
- [ ] Make index publication atomic so interrupted rebuilds cannot replace a working artifact with a partial file.
- [ ] Add regression tests for automatic content-hash version generation.
- [ ] Add education and languages to knowledge chunks if they are needed for RAG answers.
- [ ] Replace remaining temporary search prints with deliberate structured diagnostics.
- [ ] Revisit wording and answer formatting in one focused pass.

## Portfolio content and additional features

- [ ] Review all public profile content and contact information before release.
- [ ] Add project descriptions and structured project data.
- [ ] Add project cards and experience views when useful to the conversation.
- [x] Offer the original full-stack résumé PDF on the CV page.
- [ ] Add PDF/document ingestion when structured profile data is no longer sufficient.
- [ ] Add the data-engineering CV variant after the full-stack version is stable.
- [ ] Decide whether persistent conversation sessions are needed; current history clears on refresh.
- [ ] Verify another portfolio owner can configure the application without editing application logic.

## Portfolio analytics

- [ ] Count visits, chat starts, and CV opens to see how visitors use the portfolio.
- [ ] Track contact-link clicks and count confirmed inquiries separately when a contact channel supports it. Report how many distinct people reached out during the selected period.
- [ ] Summarize common question topics and questions the assistant could not answer. Prefer aggregate topics and redact personal details in any retained examples.
- [ ] Report failed chat requests as a share of total chat requests, with separate counts for provider failures, quota limits, and connection errors. Track response latency alongside volume.

## Before public deployment

- [x] Enforce browser question windows and shared model-call limits in the single-process API.
- [ ] Replace local quota accounting with shared atomic production storage.
- [ ] Add settings-validation tests and startup/configuration checks.
- [ ] Review input limits, prompt injection, citation handling, and safe errors.
- [ ] Configure CORS, production secrets, and private document access.
- [ ] Add CI checks for backend tests, frontend build, and lint.
- [x] Add local Cypress regression tests for the CV, downloads, contact links, chat citations, cooldown, and recharging.
- [ ] Choose an embedding deployment approach compatible with the hosting budget and startup latency.
- [ ] Create and review AWS CDK infrastructure before provisioning.
- [ ] Deploy regional resources in `us-east-2` with minimal IAM permissions.
- [ ] Add monitoring, useful structured logs, usage visibility, and budget alerts.
- [ ] Handle retired Gemini models with one budgeted retry against a fallback verified for free-tier access and structured output.
- [ ] Verify free-tier model access and cost controls; do not treat application quotas as a billing guarantee.
- [ ] Document deployment, rollback, source/index updates, and operational recovery.

## Already working

- [x] React frontend and FastAPI backend run locally.
- [x] Reusable full-stack profile data and resume rendering.
- [x] Direct Gemini SDK integration.
- [x] LangChain integration with portfolio tools.
- [x] Bounded conversation history.
- [x] Local embeddings, versioned retrieval artifacts, and hybrid search.
- [x] Single-retrieval RAG workflow without model-controlled search loops.
- [x] Daily local model-call quota and AI kill switch.
- [x] Resting screen and resume/chat transitions.
- [x] Backend-validated citation references and expandable source passages.
- [x] Backend/frontend folder organization and updated local commands.
- [x] Automated backend coverage and a documented manual regression checklist.
