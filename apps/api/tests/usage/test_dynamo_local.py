"""Optional integration tests against DynamoDB Local. No AWS identity is used."""
import os
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from uuid import uuid4

import pytest

pytestmark = pytest.mark.skipif(not os.getenv("DYNAMO_TEST_PORT"), reason="requires DynamoDB Local")


@pytest.fixture
def shared_table():
    import boto3

    port = int(os.environ["DYNAMO_TEST_PORT"])
    client = boto3.client("dynamodb", endpoint_url=f"http://127.0.0.1:{port}",
                          region_name="us-east-2", aws_access_key_id="local", aws_secret_access_key="local")
    name = f"test-{uuid4().hex}"
    client.create_table(TableName=name, KeySchema=[{"AttributeName": "pk", "KeyType": "HASH"}],
                        AttributeDefinitions=[{"AttributeName": "pk", "AttributeType": "S"}],
                        BillingMode="PAY_PER_REQUEST")
    try:
        yield client, name
    finally:
        client.delete_table(TableName=name)


def test_two_workers_racing_for_last_daily_call(shared_table, monkeypatch):
    from api.usage import dynamo

    now = 1_800_000_000
    monkeypatch.setattr(dynamo, "time", lambda: now)
    settings = SimpleNamespace(quota_timezone="America/Los_Angeles", daily_model_call_limit=500,
                               minute_model_call_limit=15)
    workers = [dynamo.ModelQuota(dynamo.QuotaStore(*shared_table), settings) for _ in range(2)]
    assert workers[0].reserve()
    client, name = shared_table
    client.update_item(TableName=name, Key={"pk": {"S": "model"}},
                       UpdateExpression="SET used = :n", ExpressionAttributeValues={":n": {"N": "499"}})
    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(lambda worker: worker.reserve(), workers)) == [False, True]
    assert not workers[0].reserve()
    now += 86400
    assert workers[1].reserve()


def test_minute_and_visitor_windows_survive_worker_changes(shared_table, monkeypatch):
    from api.usage import dynamo

    now = 1_800_000_000
    monkeypatch.setattr(dynamo, "time", lambda: now)
    settings = SimpleNamespace(quota_timezone="UTC", daily_model_call_limit=500, minute_model_call_limit=1,
                               visitor_questions_per_15_minutes=1, visitor_questions_per_hour=2)
    store = dynamo.QuotaStore(*shared_table)
    assert dynamo.ModelQuota(store, settings).reserve()
    with pytest.raises(dynamo.MinuteLimitReached) as exc:
        dynamo.ModelQuota(dynamo.QuotaStore(*shared_table), settings).reserve()
    assert exc.value.retry_after == 60
    visitor = dynamo.VisitorQuota(store, settings).reserve(None)
    other_worker = dynamo.VisitorQuota(dynamo.QuotaStore(*shared_table), settings)
    assert not other_worker.reserve(visitor.visitor_id).accepted
    now += 900
    assert other_worker.reserve(visitor.visitor_id).accepted
    assert dynamo.ModelQuota(store, settings).reserve()
    now += 900
    assert not other_worker.reserve(visitor.visitor_id).accepted
    now += 1800
    assert other_worker.reserve(visitor.visitor_id).accepted
