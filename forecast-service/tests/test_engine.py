import unittest
from datetime import date, timedelta

from app.engine import (
    LeadTimeSample,
    SalesPoint,
    compute_dynamic_reorder_point,
    compute_lead_time_stats,
    compute_mape_and_wape,
    generate_seasonal_forecast,
    seasonal_multiplier,
)


class ForecastEngineTest(unittest.TestCase):
    def test_indian_festival_seasonality_boosts_diwali_window(self):
        normal_day = date(2026, 4, 15)
        diwali_day = date(2026, 11, 5)
        self.assertGreater(seasonal_multiplier(diwali_day), seasonal_multiplier(normal_day))

    def test_sparse_history_falls_back_to_moving_average(self):
        history = [
            SalesPoint(sale_date=date(2026, 10, 1), qty=10),
            SalesPoint(sale_date=date(2026, 10, 2), qty=14),
        ]
        projections, model = generate_seasonal_forecast(history, date(2026, 10, 3), horizon_days=7)
        self.assertEqual(model, "moving-average-sparse-v1")
        self.assertEqual(len(projections), 7)
        for p in projections:
            self.assertLessEqual(p.worst_case_qty, p.expected_qty)
            self.assertLessEqual(p.expected_qty, p.best_case_qty)

    def test_full_history_produces_seasonal_model_and_confidence_intervals(self):
        start = date(2026, 9, 1)
        history = [SalesPoint(sale_date=start + timedelta(days=i), qty=20 + (i % 5)) for i in range(21)]
        projections, model = generate_seasonal_forecast(history, date(2026, 9, 22), horizon_days=14)
        self.assertEqual(model, "zer0ut-seasonal-v1")
        self.assertEqual(len(projections), 14)

    def test_lead_time_variance_and_dynamic_rop(self):
        samples = [
            LeadTimeSample(ordered_at=date(2026, 10, 1), received_at=date(2026, 10, 6)),
            LeadTimeSample(ordered_at=date(2026, 10, 10), received_at=date(2026, 10, 19)),
        ]
        mean_lt, std_lt = compute_lead_time_stats(samples, default_lead_time_days=7)
        self.assertEqual(mean_lt, 7.0)
        self.assertGreater(std_lt, 0.0)

        rop, safety = compute_dynamic_reorder_point(
            daily_expected=12.0,
            daily_std_proxy=3.0,
            lead_time_mean_days=mean_lt,
            lead_time_std_days=std_lt,
            service_level_target=0.95,
        )
        self.assertGreater(safety, 0)
        self.assertGreater(rop, 12 * 7)

    def test_mape_and_wape_computation(self):
        mape, wape = compute_mape_and_wape([(100.0, 90.0), (50.0, 55.0)])
        self.assertEqual(mape, 10.0)
        self.assertEqual(wape, 10.0)


if __name__ == "__main__":
    unittest.main()
