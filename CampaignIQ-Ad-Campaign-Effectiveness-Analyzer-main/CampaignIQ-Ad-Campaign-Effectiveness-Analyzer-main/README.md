# CampaignIQ – Ad Campaign Effectiveness Analyzer

**CampaignIQ** is a causal inference and statistical experimentation platform built to measure whether an advertising campaign generated incremental sales beyond baseline store differences, seasonal cycles, and macroeconomic drift.

## Key Capabilities

1. **Overview Dashboard**: Live KPIs (Total Sales, Average Daily Sales, Store Count, Treatment/Control Sales, Growth %, and DiD Impact), daily sales trajectories, 2×2 DiD counterfactual chart, and regional summaries with dynamic filters.
2. **Dataset Management**: CSV upload and sample dataset loading with schema validation (`store_id`, `region`, `date`, `group`, `period`, `campaign`, `sales`, `customers`, `discount_pct`), duplicate/missing/invalid detection, reviewable cleaning rules, and a MySQL Relational Storage & SQL Query Workbench (with seamless Sample-Data Mode fallback).
3. **Exploratory Data Analysis**: Mean, median, mode, variance, standard deviation, quartiles, histograms, box plots, Pearson/Spearman correlation matrix, confounding scatter plots, and day-of-week seasonality decomposition.
4. **Statistical Analysis**:
   - **Paired t-Test**: Matches treatment stores Before vs. After with formal hypotheses, $t$-statistic, $df$, $p$-value, Cohen's $d_z$, and 95% CI.
   - **Difference-in-Differences (DiD)**: 2×2 cell means + OLS regression ($Y_{it} = \beta_0 + \beta_1 \text{Treat}_i + \beta_2 \text{Post}_t + \beta_3 (\text{Treat}_i \times \text{Post}_t) + \varepsilon_{it}$) with CR1 **store-clustered standard errors**, covariate-adjusted DiD (`discount_pct`, `customers`), and 95% CI.
   - **Store-Cluster Block Bootstrap**: Reproducible non-parametric percentile confidence intervals.
   - **Parallel-Trends Diagnostics**: Pre-treatment linear trend interaction test and visual diagnostic.
5. **Campaign Comparison**: Cross-campaign DiD forest plot and regional Naive vs. DiD breakdown.
6. **Campaign Impact Simulator**: Reproducible seeded simulation comparing True Effect, Naive Before-After, and DiD estimates plus a 20-run Monte Carlo confidence interval coverage test.
7. **Reports & Export**: Multi-page PDF report, cleaned CSVs, statistical summary CSV, campaign comparison CSV, JSON export, SQL scripts, and Analysis History log.
8. **About Project**: Mathematical formulations, statistical assumptions, and relational database architecture.

---

## Project Structure

```text
├── server.ts                       # Express API + MySQL / Sample-Data Mode + Vite middleware
├── src/                            # React + TypeScript + Tailwind + Plotly web application
│   ├── context/CampaignContext.tsx
│   ├── data/sampleDataset.ts
│   ├── utils/
│   │   ├── dataProcessing.ts
│   │   ├── statsEngine.ts
│   │   ├── simulator.ts
│   │   └── exportUtils.ts
│   ├── components/
│   └── pages/                      # All 8 analytical pages
├── sql/
│   ├── schema.sql                  # 5 MySQL tables (Stores, Campaigns, Campaign_Stores, Sales, Analysis_History)
│   └── analytical_queries.sql      # 6 analytical SQL queries
├── data/
│   └── sample_campaign_data.csv    # Synthetic multi-campaign dataset (2,688 rows)
├── streamlit_app/                  # Companion Python/Streamlit multipage implementation
│   ├── app.py
│   ├── src/
│   └── pages/
└── requirements.txt
```

---

## Running the Web Platform (Port 3000)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Optional MySQL Configuration

Set environment variables or connect directly from **Dataset Management → MySQL Relational Storage**:

```bash
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=your_password
MYSQL_DATABASE=campaigniq
```

Run `sql/schema.sql` to initialize the 5 relational tables (`Stores`, `Campaigns`, `Campaign_Stores`, `Sales`, `Analysis_History`). If MySQL is not configured, CampaignIQ operates automatically in **Sample-Data Mode**.

---

## Running the Companion Python / Streamlit App

```bash
pip install -r requirements.txt
streamlit run streamlit_app/app.py
```
