"""Lambda-only startup. Local uvicorn and tests do not need AWS credentials."""
import os

import boto3
from mangum import Mangum


def _build_handler():
    if os.environ.get("AI_MODE") == "gemini":
        parameter = boto3.client("ssm").get_parameter(
            Name=os.environ["GEMINI_KEY_PARAMETER"], WithDecryption=True,
        )
        os.environ["GEMINI_API_KEY"] = parameter["Parameter"]["Value"]

    from api.main import app

    return Mangum(app, lifespan="off")


handler = _build_handler()
