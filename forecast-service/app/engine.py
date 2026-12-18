from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date, timedelta
from statistics import mean, stdev
from typing import Dict, List, Optional, Tuple


# Configurable Indian seasonal calendar windows (month, day_start, day_end, multiplier, label)
INDIAN_SEASONAL_WINDOWS: List[Tuple[int, int, int, float, str]] = [
    (10, 15, 31, 1.35, "Pre-Diwali Festive Surge"),
    (11, 1, 15, 1.40, "Diwali / Peak Festive"),
    (7, 1, 31, 1.12, "Monsoon Peak"),
    (8, 1, 31, 1.15, "Monsoon & Rakhi"),
    (1, 15, 28, 1.18, "Republic Day EOSS"),
]

# Day-of-week multipliers (0=Mon .. 6=Sun)
DEFAULT_DOW_WEIGHTS: Dict[int, float] = {
    0: 0.96,
    1: 0.98,
    2: 1.00,
    3: 1.02,
    4: 1.08,
    5: 1.05,
    6: 0.91,
}


@dataclass
class SalesPoint:
    sale_date: date
    qty: float


@dataclass
class LeadTimeSample:
    ordered_at: date
    received_at: date


@dataclass
class ForecastPoint:
    forecast_date: date
    worst_case_qty: float
    expected_qty: float
    best_case_qty: float


def seasonal_multiplier(d: date) -> float:
    mult = DEFAULT_DOW_WEIGHTS.get(d.weekday(), 1.0)
    for month, start_day, end_day, factor, _ in INDIAN_SEASONAL_WINDOWS:
        if d.month == month and start_day <= d.day <= end_day:
            mult *= factor
            break
    return mult


def compute_lead_time_stats(
    samples: List[LeadTimeSample],
    default_lead_time_days: int,
) -> Tuple[float, float]:
    """Compute empirical mean and std-dev of supplier lead time with graceful fallback."""
    durations = [
        max(1.0, float((s.received_at - s.ordered_at).days))
        for s in samples
        if s.received_at >= s.ordered_at
    ]
    if not durations:
        return float(max(1, default_lead_time_days)), 0.0
    if len(durations) == 1:
        return round(durations[0], 2), 0.0
    return round(mean(durations), 2), round(stdev(durations), 2)


def compute_mape_and_wape(pairs: List[Tuple[float, float]]) -> Tuple[Optional[float], Optional[float]]:
    """
    Compute Mean Absolute Percentage Error (MAPE %) and Weighted Absolute Percentage Error (WAPE %).
    Pairs are (actual, predicted).
    """
    if not pairs:
        return None, None
    non_zero = [(a, p) for a, p in pairs if a > 0]
    mape = (
        round(sum(abs(a - p) / a for a, p in non_zero) / len(non_zero) * 100.0, 2)
        if non_zero
        else None
    )
    total_actual = sum(abs(a) for a, _ in pairs)
    wape = (
        round(sum(abs(a - p) for a, p in pairs) / total_actual * 100.0, 2)
        if total_actual > 0
        else None
    )
    return mape, wape


def generate_seasonal_forecast(
    history: List[SalesPoint],
    start_date: date,
    horizon_days: int = 14,
    z_score: float = 1.28,  # ~P10 / P90 interval
) -> Tuple[List[ForecastPoint], str]:
    """
    Generate daily demand projections with P10 (worst_case), P50 (expected), and P90 (best_case).
    Falls back to moving average when history is sparse (< 7 points).
    """
    if not history:
        return [
            ForecastPoint(
                forecast_date=start_date + timedelta(days=i),
                worst_case_qty=0.0,
                expected_qty=0.0,
                best_case_qty=0.0,
            )
            for i in range(horizon_days)
        ], "fallback-zero-history"

    # Aggregate multiple sales on the same date into chronological daily totals
    daily_totals: Dict[date, float] = {}
    for pt in history:
        daily_totals[pt.sale_date] = daily_totals.get(pt.sale_date, 0.0) + max(0.0, pt.qty)

    first_day = min(daily_totals.keys())
    last_day = max(max(daily_totals.keys()), start_date - timedelta(days=1))
    span_days = min(90, max(1, (last_day - first_day).days + 1))
    series_start = last_day - timedelta(days=span_days - 1)
    sorted_hist = [
        SalesPoint(sale_date=series_start + timedelta(days=d), qty=daily_totals.get(series_start + timedelta(days=d), 0.0))
        for d in range(span_days)
    ]
    qtys = [p.qty for p in sorted_hist]

    if len(qtys) < 7:
        base = mean(qtys)
        sigma = stdev(qtys) if len(qtys) > 1 else max(0.5, base * 0.2)
        model_tag = "moving-average-sparse-v1"
        trend_slope = 0.0
    else:
        # Deseasonalized weighted moving average + linear trend
        deseasonalized = [
            q / max(0.5, seasonal_multiplier(p.sale_date))
            for p, q in zip(sorted_hist, qtys)
        ]
        recent = deseasonalized[-14:]
        weights = list(range(1, len(recent) + 1))
        base = sum(v * w for v, w in zip(recent, weights)) / sum(weights)

        n = len(deseasonalized)
        half = max(1, n // 2)
        first_avg = mean(deseasonalized[:half])
        second_avg = mean(deseasonalized[half:])
        trend_slope = max(-0.05 * base, min(0.05 * base, (second_avg - first_avg) / max(1, n)))

        residuals = [q - base * seasonal_multiplier(p.sale_date) for p, q in zip(sorted_hist, qtys)]
        sigma = stdev(residuals) if len(residuals) > 1 else max(0.5, base * 0.15)
        model_tag = "zer0ut-seasonal-v1"

    projections: List[ForecastPoint] = []
    for i in range(horizon_days):
        target_date = start_date + timedelta(days=i)
        mult = seasonal_multiplier(target_date)
        expected = max(0.0, (base + trend_slope * (i + 1)) * mult)
        band = z_score * sigma * math.sqrt(1.0 + i * 0.03)
        worst_case = max(0.0, expected - band)
        best_case = max(expected, expected + band)
        projections.append(
            ForecastPoint(
                forecast_date=target_date,
                worst_case_qty=round(worst_case, 2),
                expected_qty=round(expected, 2),
                best_case_qty=round(best_case, 2),
            )
        )

    return projections, model_tag


def compute_dynamic_reorder_point(
    daily_expected: float,
    daily_std_proxy: float,
    lead_time_mean_days: float,
    lead_time_std_days: float,
    service_level_target: float = 0.95,
) -> Tuple[int, int]:
    """
    Standard stochastic ROP:
      SafetyStock = Z * sqrt(LT_mean * sigma_d^2 + d^2 * sigma_LT^2)
      ROP = ceil(d * LT_mean + SafetyStock)
    """
    z = 1.645 if service_level_target >= 0.95 else (1.28 if service_level_target >= 0.90 else 1.96)
    if service_level_target >= 0.99:
        z = 2.326

    demand_var = daily_std_proxy ** 2
    lt_var = lead_time_std_days ** 2
    safety_stock = z * math.sqrt(max(0.0, lead_time_mean_days * demand_var + (daily_expected ** 2) * lt_var))
    safety_int = max(0, math.ceil(safety_stock))
    rop = max(safety_int, math.ceil(daily_expected * lead_time_mean_days + safety_stock))
    return rop, safety_int
