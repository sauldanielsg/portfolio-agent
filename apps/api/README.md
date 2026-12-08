# Portfolio API

From this directory:

```bash
uv sync
AI_MODE=mock RAG_ENABLED=false uv run uvicorn api.main:app --app-dir src --reload
```

Run tests with `AI_MODE=mock RAG_ENABLED=false uv run pytest` so local `.env`
settings do not initialize the real RAG model during test collection.
See the root README for configuration and frontend setup.

For LangChain with local RAG, configure `.env` with `AI_MODE=gemini`,
`AGENT_BACKEND=langchain`, and `RAG_ENABLED=true`, plus your key and model.
Start with the same `uv run uvicorn` command above without the mock overrides.
The default keyword search builds from the profile at startup.

To try semantic retrieval locally, set `RAG_RETRIEVAL=embedding` and run:

```bash
uv sync --extra local-embeddings
uv run --extra local-embeddings python -m api.cli.ingest
uv run --extra local-embeddings uvicorn api.main:app --app-dir src --reload
```

Re-run ingestion after profile edits or when the index is missing or stale,
then restart the backend and refresh the browser. See
[the root README](../../README.md#langchain-and-local-rag) for full instructions.

With RAG enabled, each knowledge request searches once. Empty results return a
normal "not documented" answer; otherwise one generation call uses the evidence.
An initial classification/context call preserves follow-ups and resume requests.
A message normally uses one or two model calls. Transient server errors can retry
the failed stage once when there is time left, with quota reserved for each attempt.

### Chat limits during local development

The backend issues an HTTP-only browser cookie and counts each accepted chat
submission once. Defaults are 5 questions per rolling 15 minutes and 10 per
rolling hour. The last available question triggers a warning; the final answer
is still delivered. The CV offer in the warning opens the loaded profile locally.
Model calls have independent limits of 15 per rolling minute and 500 per day.
Override these values in `.env` using the names in `.env.example`.

Both counters live in one API process and reset on restart. Clearing cookies or
switching browsers starts a new visitor allowance. Use shared atomic storage
before deploying multiple API workers. For a quick local check, start in mock
mode and send five questions in the same browser.
