from __future__ import annotations

from datetime import date
from typing import Dict, List, Optional

from fastapi import FastAPI
from pydantic import BaseModel, Field

from .engine import (
    LeadTimeSample,
    SalesPoint,
    compute_dynamic_reorder_point,
    compute_lead_time_stats,
    compute_mape_and_wape,
    generate_seasonal_forecast,
)
from .phase3 import (
    SimulationSkuInput,
    WarehouseBalanceInput,
    classify_abc_xyz,
    compute_rebalancing_recommendations,
    run_what_if_simulation,
)

app = FastAPI(title="zer0ut AI Forecast Engine", version="2.0.0")

# In-memory model registry per organization (updated by /retrain)
MODEL_REGISTRY: Dict[str, dict] = {}


class SalesPointDto(BaseModel):
    sale_date: date
    qty: float = Field(ge=0)


class LeadTimeSampleDto(BaseModel):
    ordered_at: date
    received_at: date


class SkuForecastInput(BaseModel):
    product_id: str
    warehouse_id: str
    default_lead_time_days: int = Field(default=7, ge=1)
    service_level_target: float = Field(default=0.95, ge=0.5, le=0.999)
    sales_history: List[SalesPointDto] = Field(default_factory=list)
    lead_time_samples: List[LeadTimeSampleDto] = Field(default_factory=list)


class RunForecastRequest(BaseModel):
    organization_id: str
    horizon_days: int = Field(default=14, ge=1, le=90)
    start_date: Optional[date] = None
    items: List[SkuForecastInput] = Field(default_factory=list)


class DailyProjectionDto(BaseModel):
    forecast_date: date
    worst_case_qty: float
    expected_qty: float
    best_case_qty: float


class SkuForecastOutput(BaseModel):
    product_id: str
    warehouse_id: str
    model_version: str
    lead_time_mean_days: float
    lead_time_std_days: float
    dynamic_reorder_point: int
    safety_stock_qty: int
    projections: List[DailyProjectionDto]


class RunForecastResponse(BaseModel):
    organization_id: str
    model_version: str
    items: List[SkuForecastOutput]


class RetrainRequest(BaseModel):
    organization_id: str
    evaluation_pairs: List[List[float]] = Field(default_factory=list)


class AccuracyRequest(BaseModel):
    organization_id: str
    pairs: List[List[float]] = Field(default_factory=list)


@app.get("/health")
def health():
    return {
        "status": "UP",
        "service": "zer0ut-forecast-engine",
        "registered_tenants": len(MODEL_REGISTRY),
    }


@app.post("/api/v1/forecasts/run", response_model=RunForecastResponse)
def run_forecasts(req: RunForecastRequest):
    start = req.start_date or date.today()
    outputs: List[SkuForecastOutput] = []
    chosen_version = MODEL_REGISTRY.get(req.organization_id, {}).get("model_version", "zer0ut-seasonal-v1")

    for item in req.items:
        sales = [SalesPoint(sale_date=s.sale_date, qty=s.qty) for s in item.sales_history]
        lt_samples = [
            LeadTimeSample(ordered_at=l.ordered_at, received_at=l.received_at)
            for l in item.lead_time_samples
        ]

        projections, model_tag = generate_seasonal_forecast(sales, start, req.horizon_days)
        lt_mean, lt_std = compute_lead_time_stats(lt_samples, item.default_lead_time_days)

        avg_expected = sum(p.expected_qty for p in projections) / max(1, len(projections))
        avg_band = sum((p.best_case_qty - p.expected_qty) / 1.28 for p in projections) / max(1, len(projections))
        rop, safety = compute_dynamic_reorder_point(
            daily_expected=avg_expected,
            daily_std_proxy=avg_band,
            lead_time_mean_days=lt_mean,
            lead_time_std_days=lt_std,
            service_level_target=item.service_level_target,
        )

        outputs.append(
            SkuForecastOutput(
                product_id=item.product_id,
                warehouse_id=item.warehouse_id,
                model_version=model_tag,
                lead_time_mean_days=lt_mean,
                lead_time_std_days=lt_std,
                dynamic_reorder_point=rop,
                safety_stock_qty=safety,
                projections=[
                    DailyProjectionDto(
                        forecast_date=p.forecast_date,
                        worst_case_qty=p.worst_case_qty,
                        expected_qty=p.expected_qty,
                        best_case_qty=p.best_case_qty,
                    )
                    for p in projections
                ],
            )
        )

    return RunForecastResponse(
        organization_id=req.organization_id,
        model_version=chosen_version,
        items=outputs,
    )


@app.post("/api/v1/forecasts/retrain")
def retrain(req: RetrainRequest):
    pairs = [(float(p[0]), float(p[1])) for p in req.evaluation_pairs if len(p) >= 2]
    mape, wape = compute_mape_and_wape(pairs)
    prev = MODEL_REGISTRY.get(req.organization_id)

    # Rollback protection: keep previous model if new MAPE degrades > 5 percentage points
    if prev and prev.get("mape") is not None and mape is not None and mape > prev["mape"] + 5.0:
        return {
            "organization_id": req.organization_id,
            "status": "ROLLED_BACK",
            "active_model_version": prev["model_version"],
            "mape": prev["mape"],
            "candidate_mape": mape,
        }

    new_version = "zer0ut-seasonal-v1" if len(pairs) >= 7 else "moving-average-sparse-v1"
    MODEL_REGISTRY[req.organization_id] = {
        "model_version": new_version,
        "mape": mape,
        "wape": wape,
    }
    return {
        "organization_id": req.organization_id,
        "status": "UPDATED",
        "active_model_version": new_version,
        "mape": mape,
        "wape": wape,
    }


@app.get("/api/v1/forecasts/accuracy")
def get_accuracy(organization_id: str):
    entry = MODEL_REGISTRY.get(organization_id, {})
    return {
        "organization_id": organization_id,
        "model_version": entry.get("model_version", "zer0ut-seasonal-v1"),
        "mape": entry.get("mape"),
        "wape": entry.get("wape"),
    }
