import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

import pytest

from medication_schedule import duration_days, end_date_for, times_from_frequency


@pytest.mark.parametrize(
    "text, expected",
    [
        ("Once a day", ["08:00"]),
        ("OD", ["08:00"]),
        ("Twice a day", ["08:00", "20:00"]),
        ("BD", ["08:00", "20:00"]),
        ("2 times daily", ["08:00", "20:00"]),
        ("Three times a day", ["08:00", "14:00", "20:00"]),
        ("TDS", ["08:00", "14:00", "20:00"]),
        ("QID", ["08:00", "12:00", "16:00", "20:00"]),
        ("1-0-1", ["08:00", "20:00"]),
        ("1-1-1", ["08:00", "14:00", "20:00"]),
        ("0-0-1", ["20:00"]),
        ("At bedtime", ["22:00"]),
        ("HS", ["22:00"]),
        ("Every 8 hours", ["08:00", "14:00", "20:00"]),
        ("Every 12 hours", ["08:00", "20:00"]),
        ("", ["08:00"]),
        ("something unreadable", ["08:00"]),
    ],
)
def test_frequency_to_times(text, expected):
    assert times_from_frequency(text) == expected


@pytest.mark.parametrize("text", ["SOS", "only if needed", "as needed for pain", "PRN"])
def test_as_needed_has_no_fixed_times(text):
    assert times_from_frequency(text) == []


@pytest.mark.parametrize(
    "text, expected",
    [
        ("5 days", 5),
        ("for 10 Days", 10),
        ("2 weeks", 14),
        ("1 month", 30),
        ("x 7d", 7),
        ("", None),
        ("until finished", None),
        ("400 days", None),
    ],
)
def test_duration_to_days(text, expected):
    assert duration_days(text) == expected


def test_end_date_counts_the_start_day():
    assert end_date_for(date(2026, 12, 1), 5) == date(2026, 12, 5)
    assert end_date_for(date(2026, 12, 1), 1) == date(2026, 12, 1)
    assert end_date_for(date(2026, 12, 1), None) is None
