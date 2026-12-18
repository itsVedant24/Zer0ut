import unittest

from app.phase3 import (
    SimulationSkuInput,
    WarehouseBalanceInput,
    classify_abc_xyz,
    compute_rebalancing_recommendations,
    run_what_if_simulation,
)


class Phase3AnalyticsTest(unittest.TestCase):
    def test_rebalancing_transfers_surplus_to_shortage_before_po(self):
        balances = [
            WarehouseBalanceInput("p1", "SKU-1", "w1", "WH-NYC", 80, 20, 10.0),
            WarehouseBalanceInput("p1", "SKU-1", "w2", "WH-LAX", 5, 20, 10.0),
        ]
        proposals = compute_rebalancing_recommendations(balances)
        self.assertEqual(len(proposals), 1)
        self.assertEqual(proposals[0].source_warehouse_code, "WH-NYC")
        self.assertEqual(proposals[0].target_warehouse_code, "WH-LAX")
        self.assertEqual(proposals[0].recommended_qty, 20)

    def test_what_if_simulation_detects_stockout_impact(self):
        items = [
            SimulationSkuInput("p1", "SKU-1", "WH-NYC", 100, 10.0, 7, 15.0, 30.0),
        ]
        res = run_what_if_simulation(items, lead_time_delta_days=14, demand_multiplier=1.3, horizon_days=30)
        self.assertEqual(res["affected_skus_count"], 1)
        self.assertGreater(res["projected_stockout_value"], 0)
        self.assertGreater(res["working_capital_delta"], 0)

    def test_abc_xyz_classification(self):
        rev = {"p1": 850.0, "p2": 120.0, "p3": 30.0}
        series = {
            "p1": [10.0, 11.0, 10.0, 9.0],
            "p2": [5.0, 15.0, 2.0, 12.0],
            "p3": [0.0, 10.0, 0.0, 0.0],
        }
        res = classify_abc_xyz(rev, series)
        self.assertEqual(res["p1"]["abc_class"], "A")
        self.assertEqual(res["p1"]["xyz_class"], "X")
        self.assertEqual(res["p3"]["abc_class"], "C")
        self.assertEqual(res["p3"]["xyz_class"], "Z")


if __name__ == "__main__":
    unittest.main()
