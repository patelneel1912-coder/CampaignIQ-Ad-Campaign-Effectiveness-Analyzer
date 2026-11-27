import React from 'react';
import { FilterBar } from '../components/FilterBar';
import { PlotlyChart } from '../components/PlotlyChart';
import { useCampaign } from '../context/CampaignContext';
import { formatINR, formatSignedINR } from '../utils/currency';

export const StatisticalAnalysisPage: React.FC = () => {
  const {
    filteredData,
    pairedTTest,
    didResult,
    bootstrapResult,
    bootstrapIterations,
    setBootstrapIterations,
    bootstrapSeed,
    setBootstrapSeed,
    parallelTrends,
  } = useCampaign();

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

  const pairedBarTraces: Plotly.Data[] = [
    {
      x: pairedTTest.storePairs.map((s) => s.store_id),
      y: pairedTTest.storePairs.map((s) => s.difference),
      type: 'bar',
      name: 'After − Before Mean Sales (₹)',
      marker: {
        color: pairedTTest.storePairs.map((s) =>
          s.difference >= 0 ? '#0D9488' : '#DC2626'
        ),
      },
    },
  ];

  const bootHistTraces: Plotly.Data[] = [
    {
      x: bootstrapResult.distribution,
      type: 'histogram',
      nbinsx: 28,
      name: 'Bootstrap DiD Estimates',
      marker: { color: '#0F2942', opacity: 0.85 },
    },
  ];

  // Parallel trends chart with +/- 1 SE shading in pre-period
  const preSeries = parallelTrends.dailySeries.filter((d) => d.period === 'Before');
  const postSeries = parallelTrends.dailySeries.filter((d) => d.period === 'After');
  const firstPostDate = postSeries[0]?.date ?? null;

  const parallelTraces: Plotly.Data[] = [
    {
      x: parallelTrends.dailySeries.map((d) => d.date),
      y: parallelTrends.dailySeries.map((d) => d.treatmentMean),
      type: 'scatter',
      mode: 'lines',
      name: 'Treatment Mean',
      line: { color: '#0D9488', width: 2.5 },
    },
    {
      x: parallelTrends.dailySeries.map((d) => d.date),
      y: parallelTrends.dailySeries.map((d) => d.controlMean),
      type: 'scatter',
      mode: 'lines',
      name: 'Control Mean',
      line: { color: '#0F2942', width: 2.2, dash: 'dot' },
    },
    {
      x: preSeries.map((d) => d.date),
      y: preSeries.map((d) => d.treatmentMean - d.controlMean),
      type: 'scatter',
      mode: 'lines',
      name: 'Pre-Period Gap (T − C)',
      yaxis: 'y2',
      line: { color: '#64748B', width: 1.6 },
    },
  ];

  return (
    <div className="space-y-6">
      <FilterBar />

      {/* 1. Difference-in-Differences (DiD) Model */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-[#0F2942]">
              Difference-in-Differences (DiD) Regression Model
            </h2>
            <p className="text-xs text-slate-600 mt-1 font-mono">
              Y_it = beta_0 + beta_1·Treat_i + beta_2·Post_t + beta_3·(Treat_i × Post_t) + epsilon_it
            </p>
          </div>
          <div className="text-right tabular-nums">
            <div className="text-xs text-slate-500">Estimated Causal Impact (beta_3)</div>
            <div className="text-2xl font-bold text-[#0D9488] font-mono">
              {formatSignedINR(didResult.didEstimate, 2)} / day
            </div>
            <div
              className={`text-xs font-medium ${
                didResult.significant ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              95% CI: [{formatINR(didResult.ciLower, 2)}, {formatINR(didResult.ciUpper, 2)}] · p ={' '}
              {didResult.pValue < 0.0001 ? '< 0.0001' : didResult.pValue.toFixed(4)}
            </div>
          </div>
        </div>

        {/* 2x2 Cell Means Table & Regression Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-5">
          <div>
            <h3 className="text-sm font-semibold text-[#0F2942] mb-2">
              2×2 Group-by-Period Cell Means
            </h3>
            <table className="w-full text-xs border border-slate-200 rounded-lg overflow-hidden">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="text-left px-3 py-2">Group</th>
                  <th className="text-right px-3 py-2">Before</th>
                  <th className="text-right px-3 py-2">After</th>
                  <th className="text-right px-3 py-2">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                <tr>
                  <td className="px-3 py-2 font-sans font-medium text-slate-900">Treatment</td>
                  <td className="px-3 py-2 text-right">{formatINR(didResult.treatmentBeforeMean, 2)}</td>
                  <td className="px-3 py-2 text-right">{formatINR(didResult.treatmentAfterMean, 2)}</td>
                  <td className="px-3 py-2 text-right font-semibold text-[#0D9488]">
                    {formatSignedINR(didResult.treatmentDiff, 2)}
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-sans font-medium text-slate-900">Control</td>
                  <td className="px-3 py-2 text-right">{formatINR(didResult.controlBeforeMean, 2)}</td>
                  <td className="px-3 py-2 text-right">{formatINR(didResult.controlAfterMean, 2)}</td>
                  <td className="px-3 py-2 text-right font-semibold text-[#0F2942]">
                    {formatSignedINR(didResult.controlDiff, 2)}
                  </td>
                </tr>
                <tr className="bg-slate-50">
                  <td className="px-3 py-2 font-sans font-semibold text-[#0F2942]">DiD (T − C)</td>
                  <td className="px-3 py-2 text-right text-slate-500">—</td>
                  <td className="px-3 py-2 text-right text-slate-500">—</td>
                  <td className="px-3 py-2 text-right font-bold text-[#0D9488]">
                    {formatSignedINR(didResult.didEstimate, 2)}
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1.5 tabular-nums">
              <div className="flex justify-between">
                <span>Clusters (Unique Stores):</span>
                <span className="font-mono font-semibold text-slate-900">{didResult.nClusters} (df = {didResult.df})</span>
              </div>
              <div className="flex justify-between">
                <span>Model R² / Adj. R²:</span>
                <span className="font-mono text-slate-900">
                  {didResult.rSquared.toFixed(4)} / {didResult.adjustedRSquared.toFixed(4)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Covariate-Adjusted DiD (w/ Discount & Traffic):</span>
                <span className="font-mono font-semibold text-[#0F2942]">
                  {formatINR(didResult.adjustedDiDEstimate, 2)} (p ={' '}
                  {didResult.adjustedPValue < 0.0001 ? '<0.0001' : didResult.adjustedPValue.toFixed(4)})
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2">
            <h3 className="text-sm font-semibold text-[#0F2942] mb-2">
              OLS Parameter Estimates (Store-Clustered CR1 Standard Errors)
            </h3>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="text-left px-3 py-2.5">Term</th>
                    <th className="text-right px-3 py-2.5">Estimate</th>
                    <th className="text-right px-3 py-2.5">OLS SE</th>
                    <th className="text-right px-3 py-2.5">Clustered SE</th>
                    <th className="text-right px-3 py-2.5">t-stat</th>
                    <th className="text-right px-3 py-2.5">p-value</th>
                    <th className="text-right px-3 py-2.5">95% Cluster CI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {didResult.coefficients.map((c) => (
                    <tr
                      key={c.term}
                      className={
                        c.term.includes('DiD') ? 'bg-teal-50/40 font-semibold' : 'hover:bg-slate-50'
                      }
                    >
                      <td className="px-3 py-2.5 font-sans text-slate-900">{c.term}</td>
                      <td className="px-3 py-2.5 text-right text-[#0F2942]">
                        {c.estimate.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-500">
                        {c.seUnadjusted.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-800">
                        {c.seClustered.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        {c.tStatistic.toFixed(3)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        {c.pValue < 0.0001 ? '< 0.0001' : c.pValue.toFixed(4)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        [{c.ciLower.toFixed(2)}, {c.ciUpper.toFixed(2)}]
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2.5 text-xs text-slate-500 leading-relaxed">
              Notice how naive OLS standard errors understate uncertainty when daily observations within the same store are serially correlated. CR1 clustering by <span className="font-mono">store_id</span> corrects inference using G − 1 degrees of freedom.
            </p>
          </div>
        </div>
      </section>

      {/* 2. Paired t-Test + Cluster Bootstrap */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-[#0F2942]">
            Paired t-Test (Matched Treatment Stores: Before vs. After)
          </h2>
          <div className="mt-3 space-y-1 text-xs text-slate-600 font-mono bg-slate-50 p-3 rounded-lg border border-slate-100">
            <div>{pairedTTest.nullHypothesis}</div>
            <div>{pairedTTest.altHypothesis}</div>
          </div>

          <div className="grid grid-cols-3 gap-4 my-4 py-3 border-y border-slate-100 tabular-nums font-mono">
            <div>
              <div className="text-xs font-sans text-slate-500">Matched Stores</div>
              <div className="text-lg font-bold text-[#0F2942]">{pairedTTest.nPairs}</div>
            </div>
            <div>
              <div className="text-xs font-sans text-slate-500">Mean Difference</div>
              <div className="text-lg font-bold text-[#0D9488]">
                {formatSignedINR(pairedTTest.meanDifference, 2)}
              </div>
            </div>
            <div>
              <div className="text-xs font-sans text-slate-500">t-stat / p-value</div>
              <div className="text-sm font-bold text-[#0F2942] mt-1">
                t({pairedTTest.df}) = {pairedTTest.tStatistic.toFixed(3)} · p ={' '}
                {pairedTTest.pValue < 0.0001 ? '<0.0001' : pairedTTest.pValue.toFixed(4)}
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-700 leading-relaxed mb-3">
            {pairedTTest.interpretation}
          </p>

          <PlotlyChart
            data={pairedBarTraces}
            height={230}
            layout={{
              margin: { l: 50, r: 16, t: 16, b: 44 },
              yaxis: { title: { text: 'Store Lift (₹)' }, tickprefix: '₹' },
            }}
          />
        </div>

        {/* Store-Cluster Block Bootstrap CI */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F2942]">
                Store-Cluster Block Bootstrap CI
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Resampling entire store trajectories with replacement preserves intra-store autocorrelation
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 mb-4">
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <span>Iterations:</span>
              <select
                value={bootstrapIterations}
                onChange={(e) => setBootstrapIterations(Number(e.target.value))}
                className="h-8 px-2 rounded border border-slate-200 bg-white font-mono text-xs"
              >
                <option value={200}>200</option>
                <option value={400}>400</option>
                <option value={1000}>1,000</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <span>Seed:</span>
              <input
                type="number"
                value={bootstrapSeed}
                onChange={(e) => setBootstrapSeed(Number(e.target.value) || 42)}
                className="w-20 h-8 px-2 rounded border border-slate-200 font-mono text-xs"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-4 py-3 border-y border-slate-100 tabular-nums font-mono mb-3">
            <div>
              <div className="text-xs font-sans text-slate-500">Bootstrap Mean</div>
              <div className="text-lg font-bold text-[#0F2942]">
                {formatINR(bootstrapResult.estimateMean, 2)}
              </div>
            </div>
            <div>
              <div className="text-xs font-sans text-slate-500">Bootstrap SE</div>
              <div className="text-lg font-bold text-slate-700">
                {formatINR(bootstrapResult.bootstrapSE, 2)}
              </div>
            </div>
            <div>
              <div className="text-xs font-sans text-slate-500">95% Percentile CI</div>
              <div className="text-xs font-bold text-[#0D9488] mt-1.5">
                [{formatINR(bootstrapResult.ciLower, 2)}, {formatINR(bootstrapResult.ciUpper, 2)}]
              </div>
            </div>
          </div>

          <PlotlyChart
            data={bootHistTraces}
            height={230}
            layout={{
              margin: { l: 48, r: 16, t: 16, b: 40 },
              xaxis: { title: { text: 'Bootstrap DiD Lift (₹)' }, tickprefix: '₹' },
              yaxis: { title: { text: 'Frequency' } },
              shapes: [
                {
                  type: 'line',
                  x0: bootstrapResult.ciLower,
                  x1: bootstrapResult.ciLower,
                  y0: 0,
                  y1: 1,
                  yref: 'paper',
                  line: { color: '#0D9488', width: 2, dash: 'dash' },
                },
                {
                  type: 'line',
                  x0: bootstrapResult.ciUpper,
                  x1: bootstrapResult.ciUpper,
                  y0: 0,
                  y1: 1,
                  yref: 'paper',
                  line: { color: '#0D9488', width: 2, dash: 'dash' },
                },
              ],
            }}
          />
        </div>
      </section>

      {/* 3. Parallel-Trends Diagnostics & Assumptions */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-3">
          <div>
            <h2 className="text-base font-semibold text-[#0F2942]">
              Parallel-Trends Pre-Treatment Diagnostic
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Testing H0: Differential pre-treatment linear slope = 0 (Treatment × Day in Before period)
            </p>
          </div>
          <div className="text-right text-xs tabular-nums">
            <span
              className={`font-semibold ${
                parallelTrends.parallelTrendsSupported ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {parallelTrends.parallelTrendsSupported
                ? 'Parallel Trends Supported (p >= 0.05)'
                : 'Caution: Pre-Trend Slope Divergence (p < 0.05)'}
            </span>
            <div className="font-mono text-slate-500 mt-0.5">
              Slope diff: ₹{parallelTrends.preTrendSlopeDiff.toFixed(3)}/day (SE ₹
              {parallelTrends.preTrendSE.toFixed(3)}, p = {parallelTrends.preTrendPValue.toFixed(4)})
            </div>
          </div>
        </div>

        <PlotlyChart
          data={parallelTraces}
          height={310}
          layout={{
            yaxis: { title: { text: 'Mean Sales (₹)' }, tickprefix: '₹' },
            yaxis2: {
              title: { text: 'Pre Gap T−C (₹)' },
              overlaying: 'y',
              side: 'right',
              showgrid: false,
            },
            shapes: firstPostDate
              ? [
                  {
                    type: 'line',
                    x0: firstPostDate,
                    x1: firstPostDate,
                    y0: 0,
                    y1: 1,
                    yref: 'paper',
                    line: { color: '#0D9488', width: 1.8, dash: 'dash' },
                  },
                ]
              : [],
          }}
        />

        <div className="mt-5 pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs text-slate-600 leading-relaxed">
          <div>
            <h4 className="font-semibold text-[#0F2942] mb-1">1. Parallel Trends Assumption</h4>
            <p>
              Causal identification requires that Treatment and Control stores would have followed parallel average paths absent the campaign. A non-significant pre-trend slope test supports—but never definitively proves—this counterfactual assumption.
            </p>
          </div>
          <div>
            <h4 className="font-semibold text-[#0F2942] mb-1">2. Serial Correlation & Clustering</h4>
            <p>
              Daily store observations are positively autocorrelated. Standard errors are clustered at the <span className="font-mono">store_id</span> level using CR1 corrections, and cross-checked with a store-block bootstrap.
            </p>
          </div>
          <div>
            <h4 className="font-semibold text-[#0F2942] mb-1">3. Confounding & Spillovers (SUTVA)</h4>
            <p>
              Promotional discounts or customer traffic changes coinciding with the campaign can confound unadjusted lift. Compare baseline DiD with the covariate-adjusted model and verify no ad spillover into Control markets.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
