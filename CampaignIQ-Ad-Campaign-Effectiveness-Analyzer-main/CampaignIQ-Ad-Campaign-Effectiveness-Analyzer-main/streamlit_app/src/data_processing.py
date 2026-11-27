"""Data ingestion, validation, cleaning, and filtering for CampaignIQ."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Tuple
import pandas as pd

REQUIRED_COLUMNS = [
    "store_id",
    "region",
    "date",
    "group",
    "period",
    "campaign",
    "sales",
    "customers",
    "discount_pct",
]


@dataclass
class DataQualitySummary:
    total_rows: int
    missing_columns: List[str]
    missing_by_col: Dict[str, int]
    duplicate_count: int
    invalid_value_count: int
    is_valid_schema: bool


def load_sample_csv(path: str = "data/sample_campaign_data.csv") -> pd.DataFrame:
    df = pd.read_csv(path)
    df["date"] = pd.to_datetime(df["date"]).dt.strftime("%Y-%m-%d")
    return df


def validate_dataframe(df: pd.DataFrame) -> DataQualitySummary:
    cols = [c.strip().lower() for c in df.columns]
    missing_cols = [c for c in REQUIRED_COLUMNS if c not in cols]
    is_valid_schema = len(missing_cols) == 0

    missing_by_col: Dict[str, int] = {}
    for c in REQUIRED_COLUMNS:
        missing_by_col[c] = int(df[c].isna().sum()) if c in df.columns else len(df)

    dup_count = (
        int(df.duplicated(subset=["store_id", "date", "campaign"]).sum())
        if all(c in df.columns for c in ["store_id", "date", "campaign"])
        else 0
    )

    invalid = 0
    if "sales" in df.columns:
        s = pd.to_numeric(df["sales"], errors="coerce")
        invalid += int((s < 0).sum())
    if "customers" in df.columns:
        cu = pd.to_numeric(df["customers"], errors="coerce")
        invalid += int((cu < 0).sum())
    if "discount_pct" in df.columns:
        d = pd.to_numeric(df["discount_pct"], errors="coerce")
        invalid += int(((d < 0) | (d > 100)).sum())

    return DataQualitySummary(
        total_rows=len(df),
        missing_columns=missing_cols,
        missing_by_col=missing_by_col,
        duplicate_count=dup_count,
        invalid_value_count=invalid,
        is_valid_schema=is_valid_schema,
    )


def clean_dataframe(
    df: pd.DataFrame,
    normalize_labels: bool = True,
    drop_duplicates: bool = True,
    impute_median: bool = True,
    clamp_discounts: bool = True,
    drop_negative: bool = True,
) -> Tuple[pd.DataFrame, Dict[str, int]]:
    out = df.copy()
    out.columns = [c.strip().lower() for c in out.columns]
    orig_len = len(out)

    if normalize_labels:
        out["group"] = out["group"].astype(str).str.strip().str.title()
        out["period"] = out["period"].astype(str).str.strip().str.title()

    out = out[out["group"].isin(["Treatment", "Control"]) & out["period"].isin(["Before", "After"])]

    for num_col in ["sales", "customers", "discount_pct"]:
        out[num_col] = pd.to_numeric(out[num_col], errors="coerce")

    if impute_median:
        for num_col in ["sales", "customers", "discount_pct"]:
            out[num_col] = out[num_col].fillna(out[num_col].median())
    else:
        out = out.dropna(subset=REQUIRED_COLUMNS)

    if drop_negative:
        out = out[(out["sales"] >= 0) & (out["customers"] >= 0)]

    if clamp_discounts:
        out["discount_pct"] = out["discount_pct"].clip(0, 100)
    else:
        out = out[(out["discount_pct"] >= 0) & (out["discount_pct"] <= 100)]

    dups_removed = 0
    if drop_duplicates:
        before_dup = len(out)
        out = out.drop_duplicates(subset=["store_id", "date", "campaign"])
        dups_removed = before_dup - len(out)

    out["date"] = pd.to_datetime(out["date"]).dt.strftime("%Y-%m-%d")
    out["customers"] = out["customers"].round().astype(int)

    return out.reset_index(drop=True), {
        "original_rows": orig_len,
        "cleaned_rows": len(out),
        "duplicates_removed": dups_removed,
    }
