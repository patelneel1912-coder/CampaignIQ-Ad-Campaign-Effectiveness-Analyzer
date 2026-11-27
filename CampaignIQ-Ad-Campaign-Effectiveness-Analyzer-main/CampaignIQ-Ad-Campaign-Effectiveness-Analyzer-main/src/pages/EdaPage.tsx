import React, { useState } from 'react';
import { FilterBar } from '../components/FilterBar';
import { PlotlyChart } from '../components/PlotlyChart';
import { useCampaign } from '../context/CampaignContext';

export const EdaPage: React.FC = () => {
  const { filteredData, descriptiveStats, correlations, parallelTrends } = useCampaign();
  const [scatterX, setScatterX] = useState<'customers' | 'discount_pct'>('customers');

  if (filteredData.length === 0) {
    return (
      <div>
        <FilterBar />
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
          No records match the current filter selection.
        </div>
      </div>
    );
  }

  const treatSales = filteredData.filter((r) => r.group === 'Treatment').map((r) => r.sales);
  const ctrlSales = filteredData.filter((r) => r.group === 'Control').map((r) => r.sales);

  const histTraces: Plotly.Data[] = [
    {
      x: treatSales,
      type: 'histogram',
      name: 'Treatment',
      opacity: 0.65,
      marker: { color: '#0D9488' },
      nbinsx: 30,
    },
    {
      x: ctrlSales,
      type: 'histogram',
      name: 'Control',
      opacity: 0.55,
      marker: { color: '#0F2942' },
      nbinsx: 30,
    },
  ];

  const boxCohorts = [
    {
      name: 'Treatment · Before',
      y: filteredData
        .filter((r) => r.group === 'Treatment' && r.period === 'Before')
        .map((r) => r.sales),
      color: '#5EEAD4',
    },
    {
      name: 'Treatment · After',
      y: filteredData
        .filter((r) => r.group === 'Treatment' && r.period === 'After')
        .map((r) => r.sales),
      color: '#0D9488',
    },
    {
      name: 'Control · Before',
      y: filteredData
        .filter((r) => r.group === 'Control' && r.period === 'Before')
        .map((r) => r.sales),
      color: '#94A3B8',
    },
    {
      name: 'Control · After',
      y: filteredData
        .filter((r) => r.group === 'Control' && r.period === 'After')
        .map((r) => r.sales),
      color: '#0F2942',
    },
  ];

  const boxTraces: Plotly.Data[] = boxCohorts.map((c) => ({
    y: c.y,
    name: c.name,
    type: 'box',
    marker: { color: c.color },
    boxmean: 'sd',
  }));

  const treatRows = filteredData.filter((r) => r.group === 'Treatment').slice(0, 800);
  const ctrlRows = filteredData.filter((r) => r.group === 'Control').slice(0, 800);

  const scatterTraces: Plotly.Data[] = [
    {
      x: treatRows.map((r) => r[scatterX]),
      y: treatRows.map((r) => r.sales),
      type: 'scatter',
      mode: 'markers',
      name: 'Treatment',
      marker: { color: '#0D9488', size: 5, opacity: 0.55 },
    },
    {
      x: ctrlRows.map((r) => r[scatterX]),
      y: ctrlRows.map((r) => r.sales),
      type: 'scatter',
      mode: 'markers',
      name: 'Control',
      marker: { color: '#0F2942', size: 5, opacity: 0.45 },
    },
  ];

  const seasonalityTraces: Plotly.Data[] = [
    {
      x: parallelTrends.seasonalityByWeekday.map((s) => s.weekday),
      y: parallelTrends.seasonalityByWeekday.map((s) => s.overallIndex),
      type: 'bar',
      name: 'Day-of-Week Sales Index (100 = Mean)',
      marker: {
        color: parallelTrends.seasonalityByWeekday.map((s) =>
          s.overallIndex >= 100 ? '#0D9488' : '#0F2942'
        ),
      },
    },
  ];

  return (
    <div className="space-y-6">
      <FilterBar />

      {/* Descriptive Statistics Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-[#0F2942]">
            Descriptive Statistics Summary (Sales ₹)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Mean, median, modal value, sample variance, standard deviation, and quartiles across cohorts
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="text-left px-4 py-3">Cohort</th>
                <th className="text-right px-4 py-3">N</th>
                <th className="text-right px-4 py-3">Mean (₹)</th>
                <th className="text-right px-4 py-3">Median (₹)</th>
                <th className="text-right px-4 py-3">Mode (₹)</th>
                <th className="text-right px-4 py-3">Std Dev (₹)</th>
                <th className="text-right px-4 py-3">Variance</th>
                <th className="text-right px-4 py-3">Q1 – Q3 (₹)</th>
                <th className="text-right px-4 py-3">Min – Max (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {descriptiveStats.map((d) => (
                <tr key={d.label} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-sans font-medium text-slate-900 text-sm">
                    {d.label}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-700">{d.n.toLocaleString('en-IN')}</td>
                  <td className="px-4 py-2.5 text-right font-semibold text-[#0F2942]">
                    {d.mean.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-700">
                    {d.median.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-700">
                    {d.mode.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-700">
                    {d.stdDev.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-500">
                    {d.variance.toLocaleString('en-IN', { maximumFractionDigits: 1 })}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-600">
                    {d.q1.toFixed(0)} – {d.q3.toFixed(0)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-600">
                    {d.min.toFixed(0)} – {d.max.toFixed(0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Distributions Row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-[#0F2942]">Sales Distribution Histogram</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">
            Comparing empirical spread of Treatment vs. Control store-days
          </p>
          <PlotlyChart
            data={histTraces}
            height={320}
            layout={{
              barmode: 'overlay',
              xaxis: { title: { text: 'Daily Sales (₹)' }, tickprefix: '₹' },
              yaxis: { title: { text: 'Frequency' } },
            }}
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-[#0F2942]">Cohort Box Plots (Mean & SD)</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">
            Quartile ranges and outliers across the 2×2 Difference-in-Differences cells
          </p>
          <PlotlyChart
            data={boxTraces}
            height={320}
            layout={{
              showlegend: false,
              yaxis: { title: { text: 'Daily Sales (₹)' }, tickprefix: '₹' },
            }}
          />
        </div>
      </section>

      {/* Correlation, Confounding & Seasonality */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div>
              <h3 className="text-base font-semibold text-[#0F2942]">
                Covariate & Confounding Scatter
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Inspecting relationship between sales and traffic or promotional discounting
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setScatterX('customers')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  scatterX === 'customers' ? 'bg-white text-[#0F2942] shadow-xs' : 'text-slate-600'
                }`}
              >
                Customers
              </button>
              <button
                type="button"
                onClick={() => setScatterX('discount_pct')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  scatterX === 'discount_pct'
                    ? 'bg-white text-[#0F2942] shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Discount %
              </button>
            </div>
          </div>
          <PlotlyChart
            data={scatterTraces}
            height={310}
            layout={{
              xaxis: {
                title: { text: scatterX === 'customers' ? 'Daily Customers' : 'Discount (%)' },
              },
              yaxis: { title: { text: 'Daily Sales (₹)' }, tickprefix: '₹' },
            }}
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-[#0F2942]">
            Day-of-Week Seasonality Index
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">
            Relative sales index by weekday (100 = overall period mean; weekend peaks highlight seasonality)
          </p>
          <PlotlyChart
            data={seasonalityTraces}
            height={310}
            layout={{
              showlegend: false,
              yaxis: { title: { text: 'Seasonality Index (Base = 100)' } },
              shapes: [
                {
                  type: 'line',
                  x0: -0.5,
                  x1: 6.5,
                  y0: 100,
                  y1: 100,
                  line: { color: '#64748B', width: 1.5, dash: 'dash' },
                },
              ],
            }}
          />
        </div>
      </section>

      {/* Correlation Matrix Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-[#0F2942]">
            Pearson & Spearman Correlation Matrix
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Quantifying linear and monotonic associations to identify potential confounding covariates
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="text-left px-5 py-3">Variable Pair</th>
                <th className="text-right px-5 py-3">Pearson r</th>
                <th className="text-right px-5 py-3">Two-Tailed p-value</th>
                <th className="text-right px-5 py-3">Spearman rho</th>
                <th className="text-left px-5 py-3">Strength Interpretation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {correlations.map((c) => {
                const absR = Math.abs(c.pearsonR);
                const strength =
                  absR >= 0.7
                    ? 'Strong'
                    : absR >= 0.35
                      ? 'Moderate'
                      : absR >= 0.1
                        ? 'Weak'
                        : 'Negligible';
                return (
                  <tr key={`${c.varA}-${c.varB}`} className="hover:bg-slate-50/70">
                    <td className="px-5 py-2.5 font-sans font-medium text-slate-900 text-sm">
                      {c.varA} vs. {c.varB}
                    </td>
                    <td className="px-5 py-2.5 text-right font-semibold text-[#0F2942]">
                      {c.pearsonR.toFixed(4)}
                    </td>
                    <td className="px-5 py-2.5 text-right text-slate-700">
                      {c.pValue < 0.0001 ? '< 0.0001' : c.pValue.toFixed(4)}
                    </td>
                    <td className="px-5 py-2.5 text-right text-[#0D9488]">
                      {c.spearmanRho.toFixed(4)}
                    </td>
                    <td className="px-5 py-2.5 font-sans text-slate-600">
                      {strength} {c.pearsonR >= 0 ? 'positive' : 'negative'} correlation
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
