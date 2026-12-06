from collections import OrderedDict
from dataclasses import dataclass
from math import ceil
from secrets import token_urlsafe
from threading import Lock
from time import monotonic


@dataclass(frozen=True)
class Visit:
    visitor_id: str
    accepted: bool
    remaining: int
    reset_at: float


class VisitorLimits:
    """Rolling question budgets for a single API process."""

    def __init__(self, quarter_hour: int, hour: int):
        self.windows = ((900, quarter_hour), (3600, hour))
        self.visits: OrderedDict[str, list[float]] = OrderedDict()
        self.lock = Lock()

    def reserve(self, visitor_id: str | None) -> Visit:
        with self.lock:
            now = monotonic()
            while self.visits and next(iter(self.visits.values()))[-1] <= now - 3600:
                self.visits.popitem(last=False)

            if visitor_id not in self.visits:
                visitor_id = token_urlsafe(24)
            times = [t for t in self.visits.get(visitor_id, []) if t > now - 3600]
            accepted, remaining, reset_at = question_budget(times, now, self.windows)
            if accepted:
                self.visits[visitor_id] = times + [now]
                self.visits.move_to_end(visitor_id)
            return Visit(visitor_id, accepted, remaining, reset_at)


def question_budget(times, now, windows):
    blocked_until = max(
        (times[-limit] + seconds for seconds, limit in windows if len(times) >= limit),
        default=now,
    )
    if blocked_until > now:
        return False, 0, blocked_until
    budgets = []
    for seconds, limit in windows:
        active = [t for t in times if t > now - seconds] + [now]
        budgets.append((limit - len(active), active[0] + seconds))
    remaining = min(count for count, _ in budgets)
    return True, remaining, max(deadline for count, deadline in budgets if count == remaining)



def seconds_until(deadline: float) -> int:
    return max(0, ceil(deadline - monotonic()))
