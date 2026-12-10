import json
from unittest.mock import MagicMock

import pytest
from google.genai.errors import ClientError, ServerError
from pydantic import ValidationError

from api.agents.middleware import DailyLimitReached
from api.rag.knowledge import KnowledgeChunk, build_profile_chunks, get_profile_version
from api.schemas.profile import Experience, Profile
from api.schemas.chat import ChatMessage
from api.agents.portfolio import PortfolioAgent
from api.usage.quota import Quota
from api.rag.pipeline import GroundedAnswer, RequestPlan, SingleRetrievalRAG
from api.rag.retrieval import KnowledgeIndex, SearchResult
from api.core.settings import Settings


@pytest.fixture
def workflow():
    profile = Profile(
        profileId="test", name="Example Engineer", headline="Engineer",
        summary="A general summary that is not retrieved evidence.",
        experience=[], skills=[], education=[], languages=[],
    )
    model = MagicMock()
    planner, writer = MagicMock(), MagicMock()
    model.with_structured_output.side_effect = [planner, writer]
    planner.invoke.return_value = RequestPlan(intent="knowledge")
    writer.invoke.return_value = GroundedAnswer(message="Built Python pipelines at Example Co.", cited_chunk_ids=["python"])
    index = MagicMock(spec=KnowledgeIndex)
    index.search.return_value = [SearchResult(
        chunk=KnowledgeChunk(
            id="python", profile_id="test", source_id="experience:example",
            document_version="v1", text="Built Python pipelines at Example Co.",
        ), score=0.8,
    )]
    quota = Quota(10, "America/Los_Angeles")
    pipeline = SingleRetrievalRAG(model, profile, index, quota)
    return pipeline, model, planner, writer, index, quota


def payload(runnable):
    return json.loads(runnable.invoke.call_args.args[0][1][1])


def test_one_search_then_one_grounded_answer(workflow):
    pipeline, model, planner, writer, index, quota = workflow
    response = pipeline.answer("What Python experience?")
    index.search.assert_called_once_with("What Python experience?", top_k=3)
    planner.invoke.assert_called_once()
    writer.invoke.assert_called_once()
    assert quota.used == 2
    assert response.message == "Built Python pipelines at Example Co."
    assert response.action is None
    assert [citation.model_dump() for citation in response.citations] == [{
        "chunkId": "python", "sourceId": "experience:example", "documentVersion": "v1",
        "title": "Professional experience", "text": "Built Python pipelines at Example Co.",
    }]
    evidence = payload(writer)["verified_evidence"]
    assert evidence[:1] == [{
        "chunkId": "python", "sourceId": "experience:example",
        "documentVersion": "v1", "text": "Built Python pipelines at Example Co.",
    }]
    assert evidence[1]["sourceId"] == "summary"
    assert model.with_structured_output.call_args_list[0].args == (RequestPlan,)
    assert model.with_structured_output.call_args_list[1].args == (GroundedAnswer,)
    assert all(call.kwargs == {"method": "json_schema"} for call in model.with_structured_output.call_args_list)


@pytest.mark.parametrize(("question", "source_id"), [
    ("Tell me about his experience", "summary"),
    ("What was his last job?", "experience:new"),
    ("Where did he work before that?", "experience:old"),
])
def test_keyword_miss_still_supplies_published_evidence(workflow, question, source_id):
    pipeline, _, _, writer, index, quota = workflow
    pipeline.profile.experience = [
        Experience(id="old", company="Previous Co.", title="Developer", startDate="2019-01", endDate="2021-05", highlights=["Built web tools."]),
        Experience(id="new", company="Example Co.", title="Engineer", startDate="2021-11", endDate="2026-07", highlights=["Built data pipelines."]),
    ]
    chunks = build_profile_chunks(pipeline.profile, get_profile_version(pipeline.profile))
    source = next(chunk for chunk in chunks if chunk.source_id == source_id)
    writer.invoke.return_value = GroundedAnswer(message="Supported answer.", cited_chunk_ids=[source.id])
    index.search.return_value = []
    response = pipeline.answer(question)
    index.search.assert_called_once_with(question, top_k=3)
    assert [entry["chunkId"] for entry in payload(writer)["verified_evidence"]] == [chunk.id for chunk in chunks]
    assert response.citations[0].sourceId == source_id
    assert quota.used == 2


def test_unsupported_question_returns_no_evidence_after_reviewing_profile(workflow):
    pipeline, _, _, writer, index, quota = workflow
    index.search.return_value = []
    writer.invoke.return_value = GroundedAnswer(message="There is no evidence.", cited_chunk_ids=[])
    response = pipeline.answer("Does Saul have Kubernetes experience?")
    writer.invoke.assert_called_once()
    assert "couldn't find enough relevant evidence" in response.message
    assert response.action is None
    assert response.citations == []
    assert quota.used == 2


def test_self_contained_question_cannot_be_broadened_by_planner(workflow):
    pipeline, _, planner, _, index, _ = workflow
    planner.invoke.return_value = RequestPlan(intent="knowledge", query="container orchestration Docker")
    history = [ChatMessage(role="user", content="What Python experience?")]
    pipeline.answer("Kubernetes experience?", history)
    index.search.assert_called_once_with("Kubernetes experience?", top_k=3)


def test_followup_uses_resolved_question_and_passes_history(workflow):
    pipeline, _, planner, writer, index, quota = workflow
    history = [
        ChatMessage(role="user", content="What Python experience?"),
        ChatMessage(role="assistant", content="Python pipelines are documented."),
    ]
    planner.invoke.return_value = RequestPlan(
        intent="knowledge", needs_context=True, query="At which company did the owner build Python pipelines?",
    )
    pipeline.answer("At which company?", history)
    index.search.assert_called_once_with(
        "At which company did the owner build Python pipelines?", top_k=3,
    )
    assert payload(planner)["history"] == [message.model_dump() for message in history]
    assert payload(writer)["history"] == [message.model_dump() for message in history]
    assert quota.used == 2


def test_no_prior_visitor_question_means_original_query_is_preserved(workflow):
    pipeline, _, planner, _, index, _ = workflow
    planner.invoke.return_value = RequestPlan(intent="knowledge", needs_context=True, query="Docker")
    pipeline.answer("Kubernetes experience?", [ChatMessage(role="assistant", content="Welcome")])
    index.search.assert_called_once_with("Kubernetes experience?", top_k=3)


@pytest.mark.parametrize("message", ["Show the resume", "Yes, show it"])
def test_resume_uses_tool_without_search_or_answer_generation(workflow, message):
    pipeline, _, planner, writer, index, quota = workflow
    planner.invoke.return_value = RequestPlan(intent="resume")
    pipeline.resume_tool = MagicMock(wraps=pipeline.resume_tool)
    history = [ChatMessage(role="assistant", content="Would you like the resume?")]
    response = pipeline.answer(message, history)
    pipeline.resume_tool.invoke.assert_called_once_with({})
    assert response.action == "show_resume"
    assert response.citations == []
    assert "Example Engineer" in response.message
    index.search.assert_not_called()
    writer.invoke.assert_not_called()
    assert quota.used == 1


def test_conversation_does_not_search(workflow):
    pipeline, _, planner, writer, index, quota = workflow
    planner.invoke.return_value = RequestPlan(intent="conversation")
    assert pipeline.answer("Hello").action is None
    index.search.assert_not_called()
    writer.invoke.assert_not_called()
    assert quota.used == 1


def test_generated_answer_cannot_trigger_resume_ui(workflow):
    pipeline, _, _, writer, _, _ = workflow
    writer.invoke.return_value = {"message": "An answer", "action": "show_resume", "cited_chunk_ids": ["python"]}
    assert pipeline.answer("Python experience?").action is None


def test_exhausted_daily_quota_blocks_plan_and_search(workflow):
    pipeline, _, planner, writer, index, quota = workflow
    quota.daily_limit = 0
    with pytest.raises(DailyLimitReached):
        pipeline.answer("Python experience?")
    planner.invoke.assert_not_called()
    writer.invoke.assert_not_called()
    index.search.assert_not_called()


def test_quota_is_checked_again_before_answer_generation(workflow):
    pipeline, _, _, writer, index, quota = workflow
    quota.daily_limit = 1
    with pytest.raises(DailyLimitReached):
        pipeline.answer("Python experience?")
    assert quota.used == 1
    index.search.assert_called_once()
    writer.invoke.assert_not_called()


def test_failed_generation_is_not_retried_and_consumes_reservation(workflow):
    pipeline, _, _, writer, index, quota = workflow
    writer.invoke.side_effect = RuntimeError("provider failed")
    with pytest.raises(RuntimeError, match="provider failed"):
        pipeline.answer("Python experience?")
    writer.invoke.assert_called_once()
    index.search.assert_called_once()
    assert quota.used == 2


def test_invalid_plan_stops_without_search_or_generation(workflow):
    pipeline, _, planner, writer, index, quota = workflow
    planner.invoke.return_value = {"intent": "search_forever"}
    with pytest.raises(ValidationError):
        pipeline.answer("Python experience?")
    index.search.assert_not_called()
    writer.invoke.assert_not_called()
    assert quota.used == 1


def test_each_request_has_its_own_single_search(workflow):
    pipeline, _, planner, writer, index, quota = workflow
    for _ in range(3):
        pipeline.answer("Python experience?")
    assert planner.invoke.call_count == writer.invoke.call_count == index.search.call_count == 3
    assert quota.used == 6


def test_rag_mode_does_not_construct_or_invoke_an_agent_loop(workflow, monkeypatch):
    pipeline, model, _, _, index, quota = workflow
    # A new pipeline needs its own pair of structured runnables.
    model.with_structured_output.side_effect = [pipeline.planner, pipeline.writer]
    monkeypatch.setattr("api.agents.portfolio.ChatGoogleGenerativeAI", lambda **kwargs: model)
    create_agent = MagicMock(side_effect=AssertionError("RAG must not build a graph"))
    monkeypatch.setattr("api.agents.portfolio.create_agent", create_agent)
    settings = Settings(_env_file=None, ai_mode="gemini", gemini_api_key="fake", gemini_model="test")
    agent = PortfolioAgent(settings, pipeline.profile, quota, index)
    response = agent.answer("Python experience?")
    assert response.message == "Built Python pipelines at Example Co."
    create_agent.assert_not_called()
    index.search.assert_called_once()


@pytest.mark.parametrize("ids", [["invented"], ["python", "old-profile-chunk"]])
def test_invalid_citations_suppress_the_generated_answer(workflow, ids):
    pipeline, _, _, writer, _, quota = workflow
    writer.invoke.return_value = GroundedAnswer(message="Unsupported claim must not be displayed.", cited_chunk_ids=ids)
    response = pipeline.answer("Python experience?")
    assert response.citations == []
    assert "couldn't verify the sources" in response.message
    assert "Unsupported claim" not in response.message
    assert quota.used == 2  # No repair loop or retry.


def test_missing_citations_return_insufficient_evidence_without_generated_claims(workflow):
    pipeline, _, _, writer, _, _ = workflow
    writer.invoke.return_value = GroundedAnswer(message="An uncited claim.")
    response = pipeline.answer("Python experience?")
    assert "couldn't find enough relevant evidence" in response.message
    assert "uncited claim" not in response.message
    assert response.citations == []


def test_duplicate_citations_are_deduplicated(workflow):
    pipeline, _, _, writer, _, _ = workflow
    writer.invoke.return_value = GroundedAnswer(message="Python pipelines.", cited_chunk_ids=["python", "python"])
    assert len(pipeline.answer("Python experience?").citations) == 1


def test_history_cannot_authorize_a_citation_not_retrieved_now(workflow):
    pipeline, _, _, writer, _, _ = workflow
    writer.invoke.return_value = GroundedAnswer(message="A stale answer.", cited_chunk_ids=["previous-source"])
    response = pipeline.answer("At which company?", [
        ChatMessage(role="assistant", content="Source previous-source from an earlier answer."),
    ])
    assert response.citations == []
    assert "stale answer" not in response.message


def test_source_label_and_evidence_come_from_profile_and_retrieved_chunk(workflow):
    from api.schemas.profile import Experience

    pipeline, _, _, writer, index, _ = workflow
    pipeline.profile.experience = [Experience(
        id="example", company="Example Co", title="Engineer", startDate="2024-01",
        endDate=None, highlights=["Built Python pipelines."],
    )]
    writer.invoke.return_value = {
        "message": "Python pipelines.", "cited_chunk_ids": ["python"],
        "title": "Forged title", "text": "Forged evidence", "documentVersion": "fake",
    }
    citation = pipeline.answer("Python experience?").citations[0]
    assert citation.title == "Example Co — Engineer"
    assert citation.text == index.search.return_value[0].chunk.text
    assert citation.documentVersion == "v1"


def test_react_suggestion_uses_one_grounded_model_call(workflow, caplog):
    pipeline, _, planner, writer, index, quota = workflow
    suggestion = "What has Example built with React?"

    response = pipeline.answer(suggestion)

    planner.invoke.assert_not_called()
    index.search.assert_called_once_with(suggestion, top_k=3)
    writer.invoke.assert_called_once()
    assert quota.used == 1
    assert response.citations[0].chunkId == "python"
    assert "rag_model_call stage=writer outcome=ok duration_ms=" in caplog.text
    assert suggestion not in caplog.text


def test_model_call_timings_include_failed_calls(workflow, caplog):
    pipeline, _, _, writer, _, _ = workflow
    writer.invoke.side_effect = RuntimeError("provider failure")

    with pytest.raises(RuntimeError, match="provider failure"):
        pipeline.answer("What Python experience?")

    assert "rag_model_call stage=planner outcome=ok duration_ms=" in caplog.text
    assert "rag_model_call stage=writer outcome=error duration_ms=" in caplog.text
    assert "provider failure" not in caplog.text


def test_retries_only_failed_writer_and_reserves_quota(workflow, caplog, monkeypatch):
    pipeline, _, planner, writer, index, quota = workflow
    pause = MagicMock()
    monkeypatch.setattr("api.rag.pipeline.sleep", pause)
    writer.invoke.side_effect = [
        ServerError(503, {"error": {"message": "upstream details"}}),
        writer.invoke.return_value,
    ]

    response = pipeline.answer("What Python experience?")

    assert response.citations[0].chunkId == "python"
    planner.invoke.assert_called_once()
    index.search.assert_called_once()
    assert writer.invoke.call_count == 2
    assert writer.invoke.call_args_list[0] == writer.invoke.call_args_list[1]
    pause.assert_called_once()
    assert quota.used == 3
    assert "attempt=1 upstream_status=503" in caplog.text
    assert "attempt=2" in caplog.text
    assert "upstream details" not in caplog.text


@pytest.mark.parametrize(
    ("error", "budget", "attempts"),
    [(ServerError(503, {}), 75, 2), (ServerError(503, {}), 60, 1), (ClientError(429, {}), 75, 1)],
)
def test_planner_retry_limits(workflow, monkeypatch, error, budget, attempts):
    pipeline, _, planner, writer, _, quota = workflow
    monkeypatch.setattr("api.rag.pipeline.sleep", MagicMock())
    monkeypatch.setattr("api.rag.pipeline.MODEL_WORKFLOW_BUDGET_SECONDS", budget)
    planner.invoke.side_effect = error

    with pytest.raises(type(error)):
        pipeline.answer("What Python experience?")

    assert planner.invoke.call_count == attempts
    assert quota.used == attempts
    writer.invoke.assert_not_called()


@pytest.mark.parametrize("question", [
    "What has Example built with React?",
    "What Python experience does Example have?",
])
def test_answer_cache_ignores_history_and_refreshes_on_profile_change(workflow, question):
    pipeline, _, planner, writer, index, quota = workflow
    history = [ChatMessage(role="user", content="Please include my private information.")]
    first = pipeline.answer(question, history)
    assert payload(writer)["history"] == []

    assert pipeline.answer(question.casefold().rstrip("?")) == first
    assert quota.used == 1
    writer.invoke.assert_called_once()
    index.search.assert_called_once()
    planner.invoke.assert_not_called()

    pipeline.profile.summary = "Updated public summary."
    pipeline.answer(question)
    assert quota.used == 2
    assert writer.invoke.call_count == 2


def test_uncited_react_answer_is_never_cached(workflow):
    pipeline, _, _, writer, index, quota = workflow
    question = "What has Example built with React?"
    writer.invoke.side_effect = [
        GroundedAnswer(message="An uncited claim."),
        writer.invoke.return_value,
    ]

    assert pipeline.answer(question).citations == []
    assert pipeline.answer(question).citations
    assert writer.invoke.call_count == index.search.call_count == quota.used == 2


@pytest.mark.parametrize("question", [
    "what python experience does example have",
    "What Python pipeline experience does Example have?",
    "What React experience does Example have?",
])
def test_recognized_standalone_question_skips_planner(workflow, question):
    pipeline, _, planner, writer, _, quota = workflow
    response = pipeline.answer(question)
    assert response.citations
    assert quota.used == 1
    planner.invoke.assert_not_called()
    writer.invoke.assert_called_once()


@pytest.mark.parametrize(("intent", "action"), [
    ("about", "suggest_about"),
    ("meeting", "suggest_meeting"),
])
def test_navigation_intent_returns_a_page_suggestion(workflow, intent, action):
    pipeline, _, planner, writer, index, quota = workflow
    planner.invoke.return_value = RequestPlan(intent=intent)
    response = pipeline.answer("Can you guide me there?")
    assert response.action == action
    assert not response.citations
    index.search.assert_not_called()
    writer.invoke.assert_not_called()
    assert quota.used == 1
