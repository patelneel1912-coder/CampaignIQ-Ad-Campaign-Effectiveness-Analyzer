"""Statistical engine using SciPy, Statsmodels, NumPy, and Pandas."""
from __future__ import annotations

from typing import Any, Dict
import numpy as np
import pandas as pd
from scipy import stats
import statsmodels.formula.api as smf


def descriptive_summary(df: pd.DataFrame) -> pd.DataFrame:
    def _stats(series: pd.Series, label: str) -> Dict[str, Any]:
        mode_res = series.round(0).mode()
        return {
            "Cohort": label,
            "N": int(len(series)),
            "Mean": float(series.mean()),
            "Median": float(series.median()),
            "Mode": float(mode_res.iloc[0]) if len(mode_res) > 0 else 0.0,
            "Variance": float(series.var(ddof=1)) if len(series) > 1 else 0.0,
            "Std Dev": float(series.std(ddof=1)) if len(series) > 1 else 0.0,
        }

    rows = [_stats(df["sales"], "All Filtered")]
    for g in ["Treatment", "Control"]:
        for p in ["Before", "After"]:
            sub = df[(df["group"] == g) & (df["period"] == p)]["sales"]
            if len(sub) > 0:
                rows.append(_stats(sub, f"{g} · {p}"))
    return pd.DataFrame(rows)


def paired_t_test(df: pd.DataFrame) -> Dict[str, Any]:
    treat = df[df["group"] == "Treatment"]
    piv = treat.pivot_table(index="store_id", columns="period", values="sales", aggfunc="mean").dropna()
    if len(piv) < 2 or "Before" not in piv.columns or "After" not in piv.columns:
        return {"n_pairs": len(piv), "error": "Minimum 2 matched treatment stores required."}

    diff = piv["After"] - piv["Before"]
    t_stat, p_val = stats.ttest_rel(piv["After"], piv["Before"])
    mean_diff = float(diff.mean())
    se = float(diff.std(ddof=1) / np.sqrt(len(diff)))
    df_val = len(diff) - 1
    t_crit = float(stats.t.ppf(0.975, df_val))

    return {
        "n_pairs": int(len(piv)),
        "before_mean": float(piv["Before"].mean()),
        "after_mean": float(piv["After"].mean()),
        "mean_difference": mean_diff,
        "standard_error": se,
        "t_statistic": float(t_stat),
        "df": int(df_val),
        "p_value": float(p_val),
        "ci_lower": mean_diff - t_crit * se,
        "ci_upper": mean_diff + t_crit * se,
        "store_pairs": piv.assign(difference=diff).reset_index(),
    }


def difference_in_differences(df: pd.DataFrame) -> Dict[str, Any]:
    work = df.copy()
    work["treat"] = (work["group"] == "Treatment").astype(int)
    work["post"] = (work["period"] == "After").astype(int)

    model = smf.ols("sales ~ treat * post", data=work).fit(
        cov_type="cluster", cov_kwds={"groups": work["store_id"]}
    )
    adj_model = smf.ols("sales ~ treat * post + discount_pct + customers", data=work).fit(
        cov_type="cluster", cov_kwds={"groups": work["store_id"]}
    )

    ci = model.conf_int().loc["treat:post"]
    adj_ci = adj_model.conf_int().loc["treat:post"]

    return {
        "n_obs": int(len(work)),
        "n_clusters": int(work["store_id"].nunique()),
        "did_estimate": float(model.params["treat:post"]),
        "clustered_se": float(model.bse["treat:post"]),
        "t_statistic": float(model.tvalues["treat:post"]),
        "p_value": float(model.pvalues["treat:post"]),
        "ci_lower": float(ci[0]),
        "ci_upper": float(ci[1]),
        "r_squared": float(model.rsquared),
        "adjusted_did": float(adj_model.params["treat:post"]),
        "adjusted_p_value": float(adj_model.pvalues["treat:post"]),
        "adjusted_ci_lower": float(adj_ci[0]),
        "adjusted_ci_upper": float(adj_ci[1]),
        "summary_table": model.summary2().tables[1],
    }


def cluster_bootstrap_did(df: pd.DataFrame, n_boot: int = 400, seed: int = 42) -> Dict[str, Any]:
    rng = np.random.default_rng(seed)
    t_stores = df[df["group"] == "Treatment"]["store_id"].unique()
    c_stores = df[df["group"] == "Control"]["store_id"].unique()
    grouped = {sid: g for sid, g in df.groupby("store_id")}

    estimates = []
    for _ in range(n_boot):
        picked_t = rng.choice(t_stores, size=len(t_stores), replace=True)
        picked_c = rng.choice(c_stores, size=len(c_stores), replace=True)
        t_df = pd.concat([grouped[s] for s in picked_t], ignore_index=True)
        c_df = pd.concat([grouped[s] for s in picked_c], ignore_index=True)
        tb = t_df[t_df["period"] == "Before"]["sales"].mean()
        ta = t_df[t_df["period"] == "After"]["sales"].mean()
        cb = c_df[c_df["period"] == "Before"]["sales"].mean()
        ca = c_df[c_df["period"] == "After"]["sales"].mean()
        estimates.append((ta - tb) - (ca - cb))

    arr = np.array(estimates)
    return {
        "mean": float(arr.mean()),
        "se": float(arr.std(ddof=1)),
        "ci_lower": float(np.percentile(arr, 2.5)),
        "ci_upper": float(np.percentile(arr, 97.5)),
        "distribution": arr,
    }


def parallel_trends_test(df: pd.DataFrame) -> Dict[str, Any]:
    pre = df[df["period"] == "Before"].copy()
    pre["treat"] = (pre["group"] == "Treatment").astype(int)
    dates = sorted(pre["date"].unique())
    date_idx = {d: i for i, d in enumerate(dates)}
    pre["t_idx"] = pre["date"].map(date_idx)

    model = smf.ols("sales ~ treat * t_idx", data=pre).fit(
        cov_type="cluster", cov_kwds={"groups": pre["store_id"]}
    )
    return {
        "slope_diff": float(model.params["treat:t_idx"]),
        "se": float(model.bse["treat:t_idx"]),
        "p_value": float(model.pvalues["treat:t_idx"]),
        "supported": float(model.pvalues["treat:t_idx"]) >= 0.05,
    }
