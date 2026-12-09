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

## Visual design

- [x] Choose the visual direction: branding, colors, typography, and tone.
- [x] Design the full-page chat landing state and suggested questions.
- [x] Style user/assistant messages, input, loading, and error states.
- [x] Design source citations and expandable evidence.
- [x] Design the full resume and minimized conversation panel.
- [x] Design the recharging screen with an expressive mascot and direct CV access.
- [x] Support mobile and desktop layouts.
- [x] Verify chat and CV layouts, keyboard navigation, focus, themes, and accessibility in the manual visual pass.
- [x] Verify mobile Safari keyboard behavior and the About and meeting layouts on desktop and mobile.
- [x] Add share-preview metadata and a portfolio image.
- [ ] Verify a fresh shared link in Instagram after deployment and redirect `www.saulsilva.dev` to `saulsilva.dev`.
- [x] Run the five Cypress visitor-flow tests in Chrome and Electron after the visual changes.

## Retrieval and answer quality

- [ ] Improve retrieval for typos and ambiguous industry terms. Use “Does Saul have experience in the airspace field?” as a regression case. Surface the Collins Aerospace role as a possible match, clarify “aerospace,” and avoid implying airspace management experience.

- [x] Document representative recruiter questions and expected sources in the [regression checklist](docs/regression-checklist.md#recruiter-questions).
- [ ] Evaluate retrieval relevance, unsupported claims, follow-up resolution, latency, and usage.
- [ ] Compare RAG against the full-profile baseline before choosing production defaults.
- [ ] Review keyword/semantic weights and the unsupported-technology heuristic using evaluation results.
- [x] Pin the embedding model revision used for ingestion and retrieval.
- [ ] Record chunking and index-generation versions in the artifact.
- [ ] Make index publication atomic so interrupted rebuilds cannot replace a working artifact with a partial file.
- [ ] Add regression tests for automatic content-hash version generation.
- [ ] Add education and languages to knowledge chunks if they are needed for RAG answers.
- [ ] Replace remaining temporary search prints with deliberate structured diagnostics.
- [ ] Revisit wording and answer formatting in one focused pass.

## Portfolio content and additional features

- [ ] Review all public profile content and contact information before release.
- [x] Publish a first-person About page at `/about` with Saul's photo and Toptal badge.
- [x] Publish a Request a meeting page at `/meet` under Explore, with a Cal.com link that requires approval and an email option.
- [ ] Let the assistant offer buttons for the CV, About, and meeting request pages through predefined site routes. Keep calendar approval with Saul.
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

## Next milestone — mock AWS preview

- [x] Prepare the [CDK stack, packaging, and rollout guide](infra/README.md). Synthesize both mock and live templates locally.
- [x] Package the pinned embedding model and résumé index in the Lambda image and verify offline retrieval.
- [x] Implement shared DynamoDB quotas and verify simultaneous claims with DynamoDB Local.
- [x] Review, commit, and push the deployment draft. Verify the active Free plan and renew the `portfolio-dev` session.
- [ ] Check billing protections. On the Free plan, verify remaining credits and expiration. On Paid, configure the agreed $20 monthly project spend limit if offered and verify it in AWS Settings → Billing. Review any higher required minimum with Saul. Set a $1 budget alert.
- [x] Create the portfolio deployment and execution roles and runtime permissions boundaries in the IAM-only access stack.
- [x] Review the roles in IAM, approve the asset bootstrap and application diff, then deploy the mock preview in `us-east-2`.
- [x] Verify the deployed CV, PDF, and mock chat through CloudFront, denial of direct anonymous origin access, and quota enforcement. First mock chat took 18.94 s, subsequent requests took 0.15–0.31 s, and Lambda reported 202 MB peak usage.
- [ ] Investigate the initial Lambda initialization timeout and repeat cold-start measurements before enabling live chat.

## Before public launch

- [x] Enforce browser question windows and shared model-call limits in the single-process API.
- [ ] Add settings-validation tests and startup/configuration checks.
- [ ] Review input limits, prompt injection, citation handling, and safe errors.
- [ ] Configure CORS, production secrets, and private document access.
- [ ] Run backend tests, the frontend build and lint, and Cypress on pull requests and pushes to main.
- [ ] Queue a GitHub Actions deployment to `PortfolioPreview` on pushes to main after checks pass. Review the CDK diff, require approval through a main-only production environment, and run one deployment at a time with live Gemini enabled.
- [ ] Use a GitHub OIDC role scoped to the portfolio deployment environment and stack. Keep the Gemini key in AWS Parameter Store.
- [x] Add local Cypress regression tests for the CV, downloads, contact links, chat citations, cooldown, and recharging.
- [ ] Restrict the public chat route to POST at the edge and review IP-based rate limiting and CloudFront pricing-plan eligibility. Verify blocked traffic does not invoke Lambda.
- [ ] Monitor Lambda invocations, throttles, errors, duration, and usage after launch.
- [ ] Handle retired Gemini models with one budgeted retry against a fallback verified for free-tier access and structured output.
- [ ] Verify free-tier model access and cost controls; do not treat application quotas as a billing guarantee.
- [x] Document preview deployment, rollback, image/index rebuilds, and cleanup.
- [ ] Document recovery after a deployed incident or spend-limit pause.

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
