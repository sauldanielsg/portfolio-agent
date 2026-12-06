from api.usage import visitors


def test_windows_expire_independently(monkeypatch):
    now = 0
    monkeypatch.setattr(visitors, "monotonic", lambda: now)
    limits = visitors.VisitorLimits(5, 10)
    visitor = limits.reserve(None).visitor_id
    for _ in range(4):
        assert limits.reserve(visitor).accepted
    assert limits.reserve(visitor).reset_at == 900
    now = 900
    for _ in range(5):
        assert limits.reserve(visitor).accepted
    now = 1800
    blocked = limits.reserve(visitor)
    assert not blocked.accepted
    assert blocked.reset_at == 3600
    now = 3600
    assert limits.reserve(visitor).remaining == 4
