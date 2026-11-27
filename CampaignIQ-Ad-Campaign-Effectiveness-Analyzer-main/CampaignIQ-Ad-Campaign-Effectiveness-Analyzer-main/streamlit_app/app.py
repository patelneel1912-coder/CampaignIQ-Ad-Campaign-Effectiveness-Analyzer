"""Main Streamlit multipage entrypoint for CampaignIQ."""
import streamlit as st
import plotly.express as px
from src.data_processing import load_sample_csv
from src.stats_engine import difference_in_differences, paired_t_test

st.set_page_config(
    page_title="CampaignIQ – Ad Campaign Effectiveness Analyzer",
    layout="wide",
    initial_sidebar_state="expanded",
)

st.title("CampaignIQ – Ad Campaign Effectiveness Analyzer")
st.caption("Causal inference & statistical experimentation workspace (Difference-in-Differences & Paired t-Test)")

if "df" not in st.session_state:
    st.session_state["df"] = load_sample_csv()

df = st.session_state["df"]

with st.sidebar:
    st.header("Global Filters")
    campaigns = ["All"] + sorted(df["campaign"].unique().tolist())
    sel_campaign = st.selectbox("Campaign", campaigns)
    regions = sorted(df["region"].unique().tolist())
    sel_regions = st.multiselect("Regions", regions, default=regions)

filtered = df[df["region"].isin(sel_regions)]
if sel_campaign != "All":
    filtered = filtered[filtered["campaign"] == sel_campaign]

did = difference_in_differences(filtered)
paired = paired_t_test(filtered)

c1, c2, c3, c4 = st.columns(4)
c1.metric("Total Sales", f"₹{filtered['sales'].sum():,.0f}")
c2.metric("Average Daily Sales", f"₹{filtered['sales'].mean():,.2f}")
c3.metric("Active Stores", int(filtered["store_id"].nunique()))
c4.metric(
    "Estimated DiD Lift",
    f"₹{did['did_estimate']:,.2f}",
    f"p = {did['p_value']:.4f}",
)

daily = filtered.groupby(["date", "group"], as_index=False)["sales"].mean()
fig = px.line(
    daily,
    x="date",
    y="sales",
    color="group",
    color_discrete_map={"Treatment": "#0D9488", "Control": "#0F2942"},
    title="Daily Mean Store Sales Trajectory",
)
st.plotly_chart(fig, use_container_width=True)
