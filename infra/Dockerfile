FROM ghcr.io/astral-sh/uv:0.12.12 AS uv
FROM public.ecr.aws/lambda/python:3.12
COPY --from=uv /uv /usr/local/bin/uv
ENV UV_LINK_MODE=copy UV_NO_CACHE=1 UV_PYTHON_DOWNLOADS=never
WORKDIR /app/apps/api
COPY apps/api/pyproject.toml apps/api/uv.lock ./
RUN uv sync --locked --no-dev --extra cloud --no-install-project --python /var/lang/bin/python3.12
COPY apps/api/src ./src
COPY profiles /app/profiles
ENV PYTHONPATH=/app/apps/api/src:/app/apps/api/.venv/lib/python3.12/site-packages
RUN chmod -R a+rX /app
ENV RAG_RETRIEVAL=keyword
WORKDIR /var/task
CMD ["api.lambda_handler.handler"]
