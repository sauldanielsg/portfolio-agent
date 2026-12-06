from collections import deque
from math import ceil
from time import monotonic
from datetime import datetime
from threading import Lock
from zoneinfo import ZoneInfo

class QuotaUnavailable(Exception):
    pass


class MinuteLimitReached(Exception):
    def __init__(self, retry_after: int):
        self.retry_after = retry_after
        super().__init__("Model calls per minute exhausted")


class Quota:
    def __init__(self, daily_limit: int, timezone: str, minute_limit: int = 15):
        self.daily_limit = daily_limit
        self.timezone = ZoneInfo(timezone)
        self.current_date = datetime.now(self.timezone).date()
        self.minute_limit = minute_limit
        self.recent = deque()
        self.used = 0
        self.lock = Lock()

    def reserve(self) -> bool:
        """Reserve one call, returning False when today's limit is reached."""
        with self.lock:
            today = datetime.now(self.timezone).date()
            if self.current_date != today:
                self.used = 0
                self.current_date = today
            if self.used >= self.daily_limit:
                return False
            now = monotonic()
            while self.recent and self.recent[0] <= now - 60:
                self.recent.popleft()
            if len(self.recent) >= self.minute_limit:
                raise MinuteLimitReached(ceil(self.recent[0] + 60 - now))
            self.recent.append(now)
            self.used += 1
            return True
