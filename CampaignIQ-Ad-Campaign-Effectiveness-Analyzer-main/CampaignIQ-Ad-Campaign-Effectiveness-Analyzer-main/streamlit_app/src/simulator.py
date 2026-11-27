"""Reproducible Campaign Impact Simulator for Python/Streamlit."""
from __future__ import annotations

import numpy as np
import pandas as pd
from .stats_engine import difference_in_differences


def simulate_campaign(
    seed: int = 2026,
    true_effect: float = 450.0,
    n_treat: int = 14,
    n_ctrl: int = 14,
    pre_days: int = 28,
    post_days: int = 28,
    noise_std: float = 180.0,
    seasonality_amp: float = 140.0,
    macro_shift: float = 260.0,
) -> dict:
    rng = np.random.default_rng(seed)
    rows = []
    total_days = pre_days + post_days
    total_stores = n_treat + n_ctrl
    store_effects = rng.normal(0, 160, size=total_stores)
    store_effects[:n_treat] += 110.0

    for d in range(total_days):
        period = "Before" if d < pre_days else "After"
        season = np.sin(2 * np.pi * d / 7.0) * seasonality_amp
        macro = macro_shift if period == "After" else 0.0
        for s in range(total_stores):
            grp = "Treatment" if s < n_treat else "Control"
            lift = true_effect if (grp == "Treatment" and period == "After") else 0.0
            sales = max(
                50.0,
                3400.0 + store_effects[s] + season + macro + lift + rng.normal(0, noise_std),
            )
            rows.append(
                {
                    "store_id": f"SIM-{s+1:03d}",
                    "region": "Simulated",
                    "date": f"2026-01-{(d % 28) + 1:02d}",
                    "group": grp,
                    "period": period,
                    "campaign": "Simulated_Campaign",
                    "sales": round(float(sales), 2),
                    "customers": max(10, int(round(sales / 25.0))),
                    "discount_pct": 0.0,
                }
            )

    df = pd.DataFrame(rows)
    did = difference_in_differences(df)
    tb = df[(df["group"] == "Treatment") & (df["period"] == "Before")]["sales"].mean()
    ta = df[(df["group"] == "Treatment") & (df["period"] == "After")]["sales"].mean()
    naive = float(ta - tb)
    return {
        "df": df,
        "true_effect": true_effect,
        "naive_estimate": naive,
        "did_estimate": did["did_estimate"],
        "estimation_error": did["did_estimate"] - true_effect,
        "ci_lower": did["ci_lower"],
        "ci_upper": did["ci_upper"],
        "p_value": did["p_value"],
    }
