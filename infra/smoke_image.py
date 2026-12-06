"""Run inside the built Lambda image with networking disabled and mock chat enabled."""
import json

from api.lambda_handler import handler
from api.rag.knowledge import get_profile_version
from api.rag.local_embedder import LocalEmbedder
from api.rag.retrieval import KnowledgeIndex
from api.core.runtime import profile
from api.core.paths import PROJECT_ROOT

event = {
    "version": "2.0", "routeKey": "$default", "rawPath": "/api/v1/chat", "rawQueryString": "",
    "headers": {"content-type": "application/json", "host": "localhost"},
    "requestContext": {"http": {"method": "POST", "path": "/api/v1/chat", "sourceIp": "127.0.0.1"}},
    "body": json.dumps({"message": "Show my resume"}), "isBase64Encoded": False,
}
response = handler(event, None)
assert response["statusCode"] == 200, response
assert json.loads(response["body"])["action"] == "show_resume"
assert any("portfolio_visitor=" in cookie for cookie in response["cookies"])
encoder = LocalEmbedder()
index = KnowledgeIndex.load(
    PROJECT_ROOT / "artifacts/default/index.json", encoder,
    profile_id=profile.profileId, document_version=get_profile_version(profile),
    embedding_model=encoder.model_id,
)
assert index.search("What React experience does Saul have?", top_k=1)[0].chunk.source_id == "experience:intuit"
print("Lambda chat event, browser cookie, packaged profile and offline retrieval passed.")
