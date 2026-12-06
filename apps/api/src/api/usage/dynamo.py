"""Shared quota state for the deployed API. Each successful claim is one CAS write."""
import re
from datetime import datetime
from math import ceil
from secrets import token_urlsafe
from time import monotonic, time
from zoneinfo import ZoneInfo

from botocore.exceptions import BotoCoreError, ClientError
from boto3.dynamodb.types import TypeDeserializer, TypeSerializer

from api.usage.quota import MinuteLimitReached, QuotaUnavailable
from api.usage.visitors import Visit, question_budget


class QuotaStore:
    def __init__(self, client, table):
        self.client = client
        self.table = table

    def claim(self, key, decide):
        """Re-evaluate the budget on conflicts. Fail closed on storage failure."""
        encode = TypeSerializer().serialize
        decode = TypeDeserializer().deserialize
        for _ in range(6):
            try:
                result = self.client.get_item(
                    TableName=self.table, Key={"pk": {"S": key}}, ConsistentRead=True,
                )
                state = {k: decode(v) for k, v in result.get("Item", {}).items()}
                now = int(time() * 1000)
                value, changes = decide(state, now)
                if changes is None:
                    return value
                version = int(state.get("revision", 0))
                item = {"pk": key, "revision": version + 1, **changes}
                condition = (
                    {"ConditionExpression": "revision = :v",
                     "ExpressionAttributeValues": {":v": encode(version)}}
                    if state else {"ConditionExpression": "attribute_not_exists(pk)"}
                )
                self.client.put_item(TableName=self.table,
                                     Item={k: encode(v) for k, v in item.items()}, **condition)
                return value
            except ClientError as error:
                if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
                    continue
                raise QuotaUnavailable() from error
            except BotoCoreError as error:
                raise QuotaUnavailable() from error
        raise QuotaUnavailable()


class ModelQuota:
    def __init__(self, store, settings):
        self.store = store
        self.settings = settings

    def reserve(self):
        def decide(state, now):
            day = datetime.fromtimestamp(now / 1000, ZoneInfo(self.settings.quota_timezone)).date().isoformat()
            used = int(state["used"]) if state.get("day") == day else 0
            if used >= self.settings.daily_model_call_limit:
                return False, None
            recent = [int(t) for t in state.get("recent", []) if t > now - 60_000]
            if len(recent) >= self.settings.minute_model_call_limit:
                raise MinuteLimitReached(ceil((min(recent) + 60_000 - now) / 1000))
            return True, {"day": day, "used": used + 1, "recent": recent + [now]}
        return self.store.claim("model", decide)


class VisitorQuota:
    def __init__(self, store, settings):
        self.store = store
        self.windows = ((900, settings.visitor_questions_per_15_minutes),
                        (3600, settings.visitor_questions_per_hour))

    def reserve(self, visitor_id):
        if not visitor_id or not re.fullmatch(r"[A-Za-z0-9_-]{32}", visitor_id):
            visitor_id = token_urlsafe(24)

        def decide(state, now):
            times = sorted(int(t) for t in state.get("recent", []) if t > now - 3_600_000)
            accepted, remaining, reset = question_budget(
                [t / 1000 for t in times], now / 1000, self.windows,
            )
            visit = Visit(visitor_id, accepted, remaining, monotonic() + reset - now / 1000)
            update = {"recent": times + [now], "expires": now // 1000 + 3601} if accepted else None
            return visit, update
        return self.store.claim("visitor#" + visitor_id, decide)
