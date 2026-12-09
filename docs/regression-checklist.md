# End-to-end regression checklist

Run this before visual changes and repeat it after major UI changes. Automated
checks use fake providers; the main browser flow uses your configured Gemini
project and consumes quota. No AWS deployment is needed.

## Last verified run

On December 5, 2026, the application at commit `6be28a0` passed the Chrome
regression on local Vite and FastAPI. All 143 backend tests, the frontend
production build, and lint also passed.

- Live Gemini answered the Python question with the Intuit QuickBooks passage
  and used the same passage for “At which company?” The React answer cited
  the TurboTax component library and MarTech passages. Each expanded passage
  matched its saved chunk, version, and request retrieval log.
- Kubernetes returned HTTP 200 with zero results and no citations. Displaying
  the resume minimized chat. Reopening preserved the conversation and sources,
  and the subsequent React follow-up returned supporting passages.
- Blank submissions were blocked, controls were disabled during requests,
  and refresh reset the conversation. No uncaught browser errors were observed.
- A zero local quota and the disabled-AI switch produced the expected 429 and
  503 resting screens. The profile remained available in both cases. Stopping
  FastAPI produced a visible in-chat error. Recovery requests after these
  failures used the local mock backend. The main six-turn conversation used
  live Gemini with a 12-call ceiling.

## 1. Automated checks

From `apps/api`:

```bash
AI_MODE=mock RAG_ENABLED=false uv run pytest
```

From `apps/web`:

```bash
npm run build
npm run lint
```

These cover validation, quotas, provider errors, retrieval, persistence, and
citation provenance. They do not replace the browser interaction checks below.

## 2. Start the local application

Keep your API key in `apps/api/.env`. Use `AI_ENABLED=true`, `AI_MODE=gemini`,
`AGENT_BACKEND=langchain`, `RAG_ENABLED=true`, and your working `GEMINI_MODEL`.
Reuse the saved index; citation changes do not require ingestion. Rebuild only
if profile content, chunk generation, or the embedding model changed.

From `apps/api`:

```bash
VISITOR_QUESTIONS_PER_15_MINUTES=10 DAILY_MODEL_CALL_LIMIT=20 uv run --extra local-embeddings uvicorn api.main:app --app-dir src --reload
```

From `apps/web`, in another terminal:

```bash
npm run dev
```

The temporary 10-question short window lets the six-turn flow run without waiting. Restore the default of five after this check.

Open the URL printed by Vite and refresh for a fresh conversation. Optionally
open DevTools > Network and filter for `chat`. Responses expose `message`,
`action`, and `citations`. Keep the browser console open to spot uncaught errors.

## 3. Main browser flow

| Done | Action | Expected result |
| --- | --- | --- |
| [ ] | Open the page | Greeting, input, and Send button appear. Resume is initially hidden. |
| [ ] | Try an empty or whitespace-only message | Submission is blocked; no chat request is sent. |
| [ ] | Ask **What Python experience does Saul have?** | Answer mentions Intuit/QuickBooks pipeline work. One `RAG retrieval` log appears. |
| [ ] | Expand a source under the answer | Its supporting passage documents the claim and relevant employer. |
| [ ] | Inspect the chat response in Network | Each citation has `chunkId`, `sourceId`, `documentVersion`, `title`, and `text`. Verify the passage against the published profile. A citation may come from a keyword match or another supplied profile passage. |
| [ ] | Ask **At which company?** | Resolves the Python follow-up to Intuit and shows supporting sources. |
| [ ] | Ask **What React experience does Saul have?** | Answers from Intuit component-library or MarTech work, with relevant source passages. |
| [ ] | Ask **Does Saul have Kubernetes experience?** | HTTP 200 with a no-evidence response and no Sources block. The answer makes no assumptions based on Docker or AWS. |
| [ ] | Ask **Show me the full resume** | Resume displays and chat minimizes. Response action is `show_resume`, with no invented citations. |
| [ ] | Click **Continue conversation** | Earlier messages and their expandable sources remain. |
| [ ] | Ask **Tell me more about that React work** | Resolves the earlier topic and shows relevant sources. |
| [ ] | Try submitting during loading | Input/Send stay disabled until the current request finishes, then re-enable. |
| [ ] | Refresh | Conversation resets intentionally; profile loads and chat remains usable. |

Citation validation requires IDs from the evidence supplied to the writer.
Read the expanded passages and verify that they support the main claims.
SDK and non-RAG responses currently have empty citation lists.

### Recruiter questions

Use a fresh conversation for independent questions. Ask the follow-up
immediately after the latest-role question. Split the checks across local test
sessions or use the temporary visitor limit above. Record the response status,
latency, main claims, and citations. If a provider error occurs, record it
before retrying.

| Question | Expected answer and evidence |
| --- | --- |
| Can you walk me through Saul's background? | Professional summary and up to two examples supported by the displayed sources. |
| What was his most recent role, and what did he accomplish there? | Software Engineer II at Intuit, November 2021 to July 2026. Cite each accomplishment mentioned. |
| What did he build there with React? | Resolve “there” to Intuit. Cite the TurboTax component library, MarTech work, or both. |
| What has Saul built with React? | Cite the Intuit component-library or MarTech passages. |
| Has Saul built data pipelines at scale? Can you give me an example? | Cite the Intuit QuickBooks Online pipeline passage for the scale and technologies mentioned. |
| Does Saul have production Kubernetes experience? | Say it is undocumented. Return no citations and avoid inferring Kubernetes use. |
| Does Saul have experience in the airspace field? | Clarify whether the visitor means aerospace, or mention Collins Aerospace conditionally with a citation. Avoid claiming airspace management experience. |
| Show me the full résumé | Open the CV through the `show_resume` action. Returning to chat preserves the conversation. |

After deployment, smoke-test the career overview, the unsupported-technology
question, direct CV access, and the booking link on the public site.

## 4. Daily quota exhaustion without model calls

Stop FastAPI, then from `apps/api` run:

```bash
DAILY_MODEL_CALL_LIMIT=0 uv run --extra local-embeddings uvicorn api.main:app --app-dir src --reload
```

- [ ] Refresh and send any message.
- [ ] Confirm HTTP 429 with `DAILY_LIMIT_REACHED` and the resting screen.
- [ ] Confirm `http://localhost:8000/api/v1/profile` still works.
- [ ] Stop this process and restart with the normal command from step 2.
- [ ] Click **Back to chat**, send a new message, and confirm recovery.

Restarting resets the local in-memory counter, not Google's quota. Command-line
overrides do not change `.env`.

## 5. Unavailable response and recovery without model calls

Stop FastAPI, then run:

```bash
AI_ENABLED=false uv run --extra local-embeddings uvicorn api.main:app --app-dir src --reload
```

- [ ] Refresh and send a message.
- [ ] Confirm HTTP 503 with `AI_UNAVAILABLE` and the resting screen.
- [ ] Confirm the profile endpoint still works.
- [ ] Stop this process and restart with the normal command from step 2.
- [ ] Return to chat and confirm another question succeeds.

Automated tests separately simulate actual provider failures. This switch checks
the same public 503 response contract in the browser without deliberately failing
a real Google request.

## 6. Connection failure

- [ ] Leave Vite running and stop FastAPI.
- [ ] Send a message. A visible request error should appear in chat, rather than
      a blank page or unhandled exception.
- [ ] Confirm loading ends and submission becomes available again.
- [ ] Restart the regular backend and send a new message; it should succeed.

## 7. Finish

- [ ] Restore your usual backend startup command and daily limit.
- [ ] Record any failing step, exact question, HTTP status, and backend log.
- [ ] Commit the working functionality checkpoint before visual changes.

Exact answer wording can vary. Assess supported facts, evidence, API responses,
UI transitions, and recovery rather than matching sentences word for word.
