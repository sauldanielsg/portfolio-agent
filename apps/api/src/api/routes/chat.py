import logging
from time import monotonic

from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from fastapi import APIRouter, HTTPException, Request, Response

from api.usage.visitors import seconds_until
from api.usage.quota import MinuteLimitReached, QuotaUnavailable
from api.core import runtime
from api.schemas.chat import ChatRequest, ChatResponse

outcome_logger = logging.getLogger("portfolio.chat")
outcome_logger.setLevel(logging.INFO)


class ChatOutcomeRoute(APIRoute):
    def get_route_handler(self):
        handle = super().get_route_handler()

        async def logged(request: Request):
            started = monotonic()
            status, outcome = 500, "internal_error"
            try:
                response = await handle(request)
                status, outcome = response.status_code, request.state.chat_outcome
                return response
            except HTTPException as error:
                status = error.status_code
                outcome = error.detail.get("error", "http_error") if isinstance(error.detail, dict) else "http_error"
                raise
            except RequestValidationError:
                status, outcome = 422, "invalid_request"
                raise
            except QuotaUnavailable:
                status, outcome = 503, "quota_store_unavailable"
                raise
            finally:
                outcome_logger.info(
                    "chat_request outcome=%s status=%d duration_ms=%.0f",
                    outcome, status, (monotonic() - started) * 1000,
                )

        return logged


router = APIRouter(prefix="/api/v1", tags=["chat"], route_class=ChatOutcomeRoute)


@router.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest, http: Request, response: Response) -> ChatResponse:
    if not runtime.settings.ai_enabled:
        raise HTTPException(status_code=503, detail={'error': 'AI_UNAVAILABLE', 'message': "I'm taking a break. Please check back later."})
    visit = runtime.visitor_limits.reserve(http.cookies.get("portfolio_visitor"))
    if not visit.accepted:
        raise HTTPException(429, detail={"error": "VISITOR_COOLDOWN"},
                            headers={"Retry-After": str(max(1, seconds_until(visit.reset_at)))})
    response.set_cookie("portfolio_visitor", visit.visitor_id, max_age=86400,
                        httponly=True, secure=http.url.scheme == "https", samesite="lax")
    try:
        answer = answer_question(request)
    except MinuteLimitReached as error:
        raise HTTPException(429, detail={"error": "MODEL_BUSY"}, headers={
            "Retry-After": str(error.retry_after), "Set-Cookie": response.headers["set-cookie"],
        }) from error
    except HTTPException as error:
        error.headers = {**(error.headers or {}), "Set-Cookie": response.headers["set-cookie"]}
        raise
    response.headers["X-Questions-Remaining"] = str(visit.remaining)
    response.headers["X-Question-Reset-After"] = str(seconds_until(visit.reset_at))
    http.state.chat_outcome = answer.action or "answered"
    return answer


def answer_question(request: ChatRequest) -> ChatResponse:
    if runtime.settings.ai_mode == 'gemini' and runtime.settings.agent_backend == 'langchain':
        from api.agents.middleware import DailyLimitReached

        if runtime.portfolio_agent is None:
            raise HTTPException(status_code=503, detail={'error': 'AI_UNAVAILABLE', 'message': 'The assistant is unavailable. Please try again later.'})
        try:
            return runtime.portfolio_agent.answer(request.message, request.history)
        except MinuteLimitReached:
            raise
        except DailyLimitReached as error:
            raise HTTPException(status_code=429, detail={'error': 'DAILY_LIMIT_REACHED', 'message': 'The AI assistant has reached its daily limit. Please try again tomorrow.'}) from error
        except Exception as error:
            runtime.logger.warning('Portfolio agent failed: category=%s', type(error).__name__)
            raise HTTPException(status_code=503, detail={'error': 'AI_UNAVAILABLE', 'message': "I'm taking a break. Please check back later."}) from error
    if runtime.settings.ai_mode == 'gemini':
        from api.providers.gemini import ProviderError, ProviderRateLimitError

        if not runtime.quota.reserve():
            raise HTTPException(status_code=429, detail={'error': 'DAILY_LIMIT_REACHED', 'message': 'The AI assistant has reached its daily limit. Please try again tomorrow.'})
        try:
            return runtime.provider.answer(request.message, runtime.profile, request.history)
        except ProviderRateLimitError as error:
            raise HTTPException(status_code=503, detail={'error': 'AI_UNAVAILABLE', 'message': "The AI service's usage limit has been reached. Please try again later."}) from error
        except ProviderError as error:
            cause = error.__cause__
            runtime.logger.warning('Gemini request failed: category=%s cause=%s status=%s', str(error), type(cause).__name__ if cause else 'none', getattr(cause, 'code', 'none'))
            raise HTTPException(status_code=503, detail={'error': 'AI_UNAVAILABLE', 'message': "I'm taking a break. Please check back later."}) from error
    if 'resume' in request.message.lower():
        return ChatResponse(message=f"Here is {runtime.profile.name.split()[0]}’s full-stack resume.", action='show_resume')
    return ChatResponse(message=f"Ask me about {runtime.profile.name.split()[0]}’s full-stack experience or résumé.")
