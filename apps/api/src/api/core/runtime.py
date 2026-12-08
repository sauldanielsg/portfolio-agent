import logging
import os

from api.core.paths import PROFILE_PATH, PROJECT_ROOT
from api.core.settings import Settings
from api.schemas.profile import Profile
from api.usage.visitors import VisitorLimits
from api.usage.quota import Quota

settings = Settings()
logger = logging.getLogger("uvicorn.error")
if table := os.environ.get("QUOTA_TABLE"):
    import boto3
    from api.usage.dynamo import ModelQuota, QuotaStore, VisitorQuota

    store = QuotaStore(boto3.client("dynamodb"), table)
    quota = ModelQuota(store, settings)
    visitor_limits = VisitorQuota(store, settings)
else:
    quota = Quota(settings.daily_model_call_limit, settings.quota_timezone, settings.minute_model_call_limit)
    visitor_limits = VisitorLimits(settings.visitor_questions_per_15_minutes, settings.visitor_questions_per_hour)

profile = Profile.model_validate_json(
    PROFILE_PATH.read_text(encoding="utf-8")
)

knowledge_index = None

if settings.rag_enabled:
    if (
        settings.ai_mode != "gemini"
        or settings.agent_backend != "langchain"
    ):
        raise ValueError(
            "RAG requires AI_MODE=gemini and AGENT_BACKEND=langchain"
        )

    from api.rag.knowledge import build_profile_chunks, get_profile_version

    document_version = get_profile_version(profile)
    if settings.rag_retrieval == "keyword":
        from api.rag.retrieval import KeywordIndex

        knowledge_index = KeywordIndex(build_profile_chunks(profile, document_version))
    else:
        from api.rag.local_embedder import LocalEmbedder
        from api.rag.retrieval import KnowledgeIndex

        embedder = LocalEmbedder()
        knowledge_index = KnowledgeIndex.load(
            PROJECT_ROOT / "artifacts" / profile.profileId / "index.json",
            embedder,
            profile_id=profile.profileId,
            document_version=document_version,
            embedding_model=embedder.model_id,
        )

provider = None
portfolio_agent = None
if settings.ai_mode == "gemini":
    if settings.agent_backend == "langchain":
        from api.agents.portfolio import PortfolioAgent

        portfolio_agent = PortfolioAgent(settings, profile, quota, index=knowledge_index)
    else:
        from api.providers.gemini import GeminiProvider

        provider = GeminiProvider(settings)
