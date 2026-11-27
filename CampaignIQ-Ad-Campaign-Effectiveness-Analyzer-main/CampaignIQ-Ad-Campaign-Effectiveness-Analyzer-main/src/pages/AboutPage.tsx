import React from 'react';

export const AboutPage: React.FC = () => {
  return (
    <div className="space-y-6 max-w-5xl">
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-xl font-semibold text-[#0F2942]">
          About CampaignIQ – Ad Campaign Effectiveness Analyzer
        </h2>
        <p className="text-sm text-slate-700 mt-2 leading-relaxed">
          CampaignIQ is a causal-inference analytics platform built to answer a central commercial question: <em>Did an advertising campaign generate incremental sales beyond what would have occurred naturally due to seasonality, store baselines, or macroeconomic drift?</em>
        </p>
        <p className="text-sm text-slate-700 mt-2 leading-relaxed">
          By pairing longitudinal store-level data with formal hypothesis testing, Difference-in-Differences (DiD) regression, store-clustered standard errors, cluster block bootstrapping, and parallel-trends diagnostics, CampaignIQ bridges probability theory with practical marketing measurement.
        </p>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-semibold text-[#0F2942]">
            01. Paired t-Test Formulation
          </h3>
          <p className="text-xs text-slate-600 mt-2 leading-relaxed">
            For each matched store <span className="font-mono">i</span> in the Treatment group, we compute store-level Before and After means and their paired difference <span className="font-mono">d_i = Y_i,post − Y_i,pre</span>:
          </p>
          <pre className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs font-mono text-[#0F2942] overflow-x-auto">
{`t = d_bar / (s_d / sqrt(n_stores))
df = n_stores - 1
CI_95 = d_bar +/- t_{0.025, df} * (s_d / sqrt(n_stores))`}
          </pre>
          <p className="text-xs text-slate-600 mt-2 leading-relaxed">
            While paired comparisons eliminate time-invariant store baselines, they cannot isolate campaign lift from shared macro trends or seasonal shifts affecting all stores.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-semibold text-[#0F2942]">
            02. Difference-in-Differences & Cluster Inference
          </h3>
          <p className="text-xs text-slate-600 mt-2 leading-relaxed">
            Comparing Treatment changes against Control changes removes common time shocks. The regression specification and CR1 cluster-robust variance matrix are:
          </p>
          <pre className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs font-mono text-[#0F2942] overflow-x-auto">
{`Y_it = b0 + b1*Treat_i + b2*Post_t + b3*(Treat_i * Post_t) + e_it
V_CR1 = [G/(G-1) * (N-1)/(N-k)] * (X'X)^-1 * SUM(s_g s_g') * (X'X)^-1`}
          </pre>
          <p className="text-xs text-slate-600 mt-2 leading-relaxed">
            Clustering at <span className="font-mono">store_id</span> (G clusters, df = G − 1) prevents overstated statistical significance caused by positive serial correlation in daily store sales.
          </p>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-base font-semibold text-[#0F2942]">
          03. Relational Database & Multi-Platform Project Structure
        </h3>
        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
          The project includes both this live interactive web platform (React + TypeScript + Express + Plotly + MySQL) and a companion modular Python/Streamlit implementation in <span className="font-mono">streamlit_app/</span> alongside <span className="font-mono">sql/schema.sql</span> and <span className="font-mono">sql/analytical_queries.sql</span>.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="text-left px-4 py-2.5">Table Name</th>
                <th className="text-left px-4 py-2.5">Primary Key</th>
                <th className="text-left px-4 py-2.5">Foreign Keys</th>
                <th className="text-left px-4 py-2.5">Role in CampaignIQ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              <tr>
                <td className="px-4 py-2.5 font-semibold text-[#0F2942]">Stores</td>
                <td className="px-4 py-2.5">store_id</td>
                <td className="px-4 py-2.5 text-slate-500">—</td>
                <td className="px-4 py-2.5 font-sans text-slate-600">Store metadata, region, and default experimental assignment</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-semibold text-[#0F2942]">Campaigns</td>
                <td className="px-4 py-2.5">campaign_id</td>
                <td className="px-4 py-2.5 text-slate-500">—</td>
                <td className="px-4 py-2.5 font-sans text-slate-600">Catalog of advertising campaigns and launch windows</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-semibold text-[#0F2942]">Campaign_Stores</td>
                <td className="px-4 py-2.5">(campaign_id, store_id)</td>
                <td className="px-4 py-2.5">campaign_id, store_id</td>
                <td className="px-4 py-2.5 font-sans text-slate-600">Many-to-many Treatment/Control assignment per campaign</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-semibold text-[#0F2942]">Sales</td>
                <td className="px-4 py-2.5">sale_id</td>
                <td className="px-4 py-2.5">store_id, campaign_id</td>
                <td className="px-4 py-2.5 font-sans text-slate-600">Daily store sales, customer traffic, discount %, and period</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-semibold text-[#0F2942]">Analysis_History</td>
                <td className="px-4 py-2.5">analysis_id</td>
                <td className="px-4 py-2.5 text-slate-500">—</td>
                <td className="px-4 py-2.5 font-sans text-slate-600">Audit log of DiD estimates, CIs, p-values, and dataset provenance</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
