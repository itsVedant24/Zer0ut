from __future__ import annotations

import math
from dataclasses import dataclass
from statistics import mean, stdev
from typing import Dict, List


@dataclass
class WarehouseBalanceInput:
    product_id: str
    sku_code: str
    warehouse_id: str
    warehouse_code: str
    available_qty: int
    reorder_point: int
    unit_cost: float


@dataclass
class RebalanceProposal:
    product_id: str
    sku_code: str
    source_warehouse_id: str
    source_warehouse_code: str
    target_warehouse_id: str
    target_warehouse_code: str
    recommended_qty: int
    estimated_transfer_cost: float
    transit_days: int
    reason: str


def compute_rebalancing_recommendations(
    balances: List[WarehouseBalanceInput],
    unit_transfer_cost: float = 1.50,
    default_transit_days: int = 2,
) -> List[RebalanceProposal]:
    """
    Match excess stock (available > 1.5 * ROP) to projected shortages (available <= ROP)
    within the same SKU across warehouses before triggering new supplier POs.
    """
    by_sku: Dict[str, List[WarehouseBalanceInput]] = {}
    for b in balances:
        by_sku.setdefault(b.product_id, []).append(b)

    proposals: List[RebalanceProposal] = []
    for product_id, rows in by_sku.items():
        if len(rows) < 2:
            continue

        surpluses = [
            (r, r.available_qty - max(r.reorder_point + 5, int(math.ceil(r.reorder_point * 1.5))))
            for r in rows
        ]
        surpluses = [(r, ex) for r, ex in surpluses if ex > 0]
        shortages = [
            (r, max(1, r.reorder_point - r.available_qty + 5))
            for r in rows
            if r.available_qty <= r.reorder_point
        ]

        if not surpluses or not shortages:
            continue

        surpluses.sort(key=lambda x: x[1], reverse=True)
        shortages.sort(key=lambda x: x[1], reverse=True)

        s_idx = 0
        for target_row, need_qty in shortages:
            remaining_need = need_qty
            while remaining_need > 0 and s_idx < len(surpluses):
                src_row, avail_surplus = surpluses[s_idx]
                if avail_surplus <= 0:
                    s_idx += 1
                    continue
                move_qty = min(remaining_need, avail_surplus)
                proposals.append(
                    RebalanceProposal(
                        product_id=product_id,
                        sku_code=src_row.sku_code,
                        source_warehouse_id=src_row.warehouse_id,
                        source_warehouse_code=src_row.warehouse_code,
                        target_warehouse_id=target_row.warehouse_id,
                        target_warehouse_code=target_row.warehouse_code,
                        recommended_qty=move_qty,
                        estimated_transfer_cost=round(move_qty * unit_transfer_cost, 2),
                        transit_days=default_transit_days,
                        reason=(
                            f"{src_row.warehouse_code} holds {avail_surplus} surplus units above safety buffer; "
                            f"{target_row.warehouse_code} is at {target_row.available_qty} <= ROP {target_row.reorder_point}"
                        ),
                    )
                )
                surpluses[s_idx] = (src_row, avail_surplus - move_qty)
                remaining_need -= move_qty

    return proposals


@dataclass
class SimulationSkuInput:
    product_id: str
    sku_code: str
    warehouse_code: str
    available_qty: int
    daily_demand: float
    lead_time_days: int
    unit_cost: float
    selling_price: float


def run_what_if_simulation(
    items: List[SimulationSkuInput],
    lead_time_delta_days: int = 0,
    demand_multiplier: float = 1.0,
    horizon_days: int = 30,
) -> dict:
    affected = []
    stockout_value = 0.0
    working_capital_delta = 0.0

    for item in items:
        sim_daily = max(0.0, item.daily_demand * demand_multiplier)
        sim_lt = max(1, item.lead_time_days + lead_time_delta_days)
        demand_during_lt = sim_daily * sim_lt

        days_of_cover = (item.available_qty / sim_daily) if sim_daily > 0 else float(horizon_days)
        if item.available_qty < demand_during_lt or days_of_cover < horizon_days:
            shortfall = max(0.0, demand_during_lt - item.available_qty)
            if shortfall > 0:
                stockout_value += shortfall * item.selling_price
                working_capital_delta += shortfall * item.unit_cost
                affected.append(
                    {
                        "product_id": item.product_id,
                        "sku_code": item.sku_code,
                        "warehouse_code": item.warehouse_code,
                        "days_of_cover": round(days_of_cover, 1),
                        "shortfall_qty": math.ceil(shortfall),
                        "recommended_action": f"Pre-order {math.ceil(shortfall)} units ({sim_lt}d simulated lead time)",
                    }
                )

    return {
        "affected_skus_count": len(affected),
        "projected_stockout_value": round(stockout_value, 2),
        "working_capital_delta": round(working_capital_delta, 2),
        "affected_items": affected,
    }


def classify_abc_xyz(
    revenue_by_sku: Dict[str, float],
    daily_sales_series: Dict[str, List[float]],
) -> Dict[str, dict]:
    """
    ABC: Pareto 80% / 15% / 5% by revenue contribution.
    XYZ: Coefficient of variation (CV = std / mean): X <= 0.5, Y <= 1.0, Z > 1.0.
    """
    total_rev = sum(max(0.0, v) for v in revenue_by_sku.values())
    sorted_skus = sorted(revenue_by_sku.items(), key=lambda kv: kv[1], reverse=True)

    abc_map: Dict[str, str] = {}
    cum = 0.0
    for sku_id, rev in sorted_skus:
        if total_rev <= 0:
            abc_map[sku_id] = "C"
            continue
        share = cum / total_rev
        abc_map[sku_id] = "A" if share < 0.80 else ("B" if share < 0.95 else "C")
        cum += max(0.0, rev)

    result: Dict[str, dict] = {}
    for sku_id in revenue_by_sku.keys():
        series = daily_sales_series.get(sku_id, [])
        if len(series) >= 2 and mean(series) > 0:
            cv = stdev(series) / mean(series)
        else:
            cv = 0.0 if series and mean(series) > 0 else 1.5
        xyz = "X" if cv <= 0.5 else ("Y" if cv <= 1.0 else "Z")
        result[sku_id] = {
            "abc_class": abc_map.get(sku_id, "C"),
            "xyz_class": xyz,
            "demand_cv": round(cv, 2),
        }
    return result
