"""Turn the free-text schedule on a prescription into reminder times and an end date."""
import re
from datetime import date, timedelta
from typing import List, Optional

MORNING, NOON, AFTERNOON, EVENING, NIGHT = "08:00", "12:00", "14:00", "20:00", "22:00"

_DEFAULT_TIMES = {
    1: [MORNING],
    2: [MORNING, EVENING],
    3: [MORNING, AFTERNOON, EVENING],
    4: [MORNING, NOON, "16:00", EVENING],
}

_AS_NEEDED = re.compile(r"\b(sos|prn|as needed|only if needed|if needed|if required|when required|when needed)\b")
_DOTTED = re.compile(r"(?<!\d)([01])\s*[-–]\s*([01])\s*[-–]\s*([01])(?!\d)")  # Indian "1-0-1" style: morning-afternoon-night
_EVERY_HOURS = re.compile(r"(?:every|q)\s*(\d{1,2})\s*(?:hours?|hrs?|h)\b")
_BEDTIME = re.compile(r"\b(bed ?time|at night|night|hs)\b")
_COUNTS = [
    (4, re.compile(r"\b(four times|4 times|4x|qid|q\.?i\.?d)\b")),
    (3, re.compile(r"\b(three times|thrice|3 times|3x|tds|tid|t\.?d\.?s)\b")),
    (2, re.compile(r"\b(twice|two times|2 times|2x|bd|bid|b\.?d)\b")),
    (1, re.compile(r"\b(once|one time|1 time|1x|od|daily|every day|per day a day)\b")),
]
_DURATION = re.compile(r"(\d{1,3})\s*(days?|d|weeks?|wks?|w|months?|mos?)\b")


def times_from_frequency(frequency: str) -> List[str]:
    """Reminder times (HH:MM) for a frequency such as 'Twice a day', 'TDS' or '1-0-1'.

    Returns [] for as-needed medicines and a single morning dose when the text is unclear.
    """
    text = (frequency or "").lower().strip()
    if not text:
        return [MORNING]
    if _AS_NEEDED.search(text):
        return []

    dotted = _DOTTED.search(text)
    if dotted:
        morning, afternoon, night = (int(g) for g in dotted.groups())
        times = [t for taken, t in ((morning, MORNING), (afternoon, AFTERNOON), (night, EVENING)) if taken]
        if times:
            return times

    hours = _EVERY_HOURS.search(text)
    if hours and int(hours.group(1)) > 0:
        count = max(1, min(4, 24 // int(hours.group(1))))
        return list(_DEFAULT_TIMES[count])

    count = next((n for n, pattern in _COUNTS if pattern.search(text)), 1)
    if count == 1 and _BEDTIME.search(text):
        return [NIGHT]
    return list(_DEFAULT_TIMES[count])


def duration_days(duration: str) -> Optional[int]:
    """Number of days in text such as '5 days', '2 weeks' or '1 month'; None if unclear."""
    match = _DURATION.search((duration or "").lower())
    if not match:
        return None

    amount, unit = int(match.group(1)), match.group(2)
    if unit.startswith("w"):
        amount *= 7
    elif unit.startswith("m"):
        amount *= 30
    return amount if 1 <= amount <= 365 else None


def end_date_for(start: date, days: Optional[int]) -> Optional[date]:
    """Last day of a course that starts on `start` and lasts `days` days."""
    return start + timedelta(days=days - 1) if days else None
