import pytest

from api.core.paths import PROFILE_PATH
from api.rag.knowledge import build_profile_chunks, get_profile_version
from api.rag.retrieval import KeywordIndex
from api.schemas.profile import Profile


@pytest.fixture
def index():
    profile = Profile.model_validate_json(PROFILE_PATH.read_text(encoding="utf-8"))
    return KeywordIndex(build_profile_chunks(profile, get_profile_version(profile)))


def test_react_question_returns_both_intuit_highlights(index):
    results = index.search("What React experience does Saul have?")
    assert all(result.chunk.source_id == "experience:intuit" for result in results[:2])
    assert "component library" in results[0].chunk.text
    assert "MarTech" in results[1].chunk.text


@pytest.mark.parametrize("query", [
    "What Python pipeline experience does Saul have?",
    "At which company did Saul build Python pipelines?",
])
def test_python_question_and_resolved_followup_find_pipeline_work(index, query):
    best_match = index.search(query, top_k=1)[0].chunk
    assert best_match.source_id == "experience:intuit"
    assert "QuickBooks Online data pipelines" in best_match.text


def test_undocumented_technology_returns_no_results(index):
    assert index.search("Does Saul have Kubernetes experience?") == []
