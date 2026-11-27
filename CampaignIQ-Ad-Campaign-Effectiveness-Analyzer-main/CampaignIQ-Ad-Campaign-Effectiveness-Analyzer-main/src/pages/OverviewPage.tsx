import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Check } from 'lucide-react';
import { FilterBar } from '../components/FilterBar';
import { PlotlyChart } from '../components/PlotlyChart';
import { useCampaign } from '../context/CampaignContext';
import { formatCompactINR, formatINR } from '../utils/currency';

const formatCurrency = (v: number) => formatINR(v, 2);
const formatCompactCurrency = (v: number) => formatCompactINR(v);

export const OverviewPage: React.FC<{ onNavigateToDataset: () => void }> = ({
  onNavigateToDataset,
}) => {
  const {
    filteredData,
    didResult,
    parallelTrends,
    resetFilters,
    saveAnalysisSnapshot,
    isSavingHistory,
    dbStatus,
  } = useCampaign();

  const [savedToast, setSavedToast] = useState(false);

  const metrics = useMemo(() => {
    const totalSales = filteredData.reduce((a, r) => a + r.sales, 0);
    const avgSales = filteredData.length > 0 ? totalSales / filteredData.length : 0;
    const storeCount = new Set(filteredData.map((r) => r.store_id)).size;
    const treatSales = filteredData
      .filter((r) => r.group === 'Treatment')
      .reduce((a, r) => a + r.sales, 0);
    const ctrlSales = filteredData
      .filter((r) => r.group === 'Control')
      .reduce((a, r) => a + r.sales, 0);

    const treatBefore = didResult.treatmentBeforeMean;
    const treatAfter = didResult.treatmentAfterMean;
    const salesGrowthPct =
      treatBefore > 0 ? ((treatAfter - treatBefore) / treatBefore) * 100 : 0;

    return {
      totalSales,
      avgSales,
      storeCount,
      treatSales,
      ctrlSales,
      salesGrowthPct,
      estimatedImpact: didResult.didEstimate,
    };
  }, [filteredData, didResult]);

  const regionalSummary = useMemo(() => {
    const map = new Map<
      string,
      { stores: Set<string>; totalSales: number; treatSales: number; ctrlSales: number; rows: number }
    >();
    for (const r of filteredData) {
      let entry = map.get(r.region);
      if (!entry) {
        entry = { stores: new Set(), totalSales: 0, treatSales: 0, ctrlSales: 0, rows: 0 };
        map.set(r.region, entry);
      }
      entry.stores.add(r.store_id);
      entry.totalSales += r.sales;
      entry.rows++;
      if (r.group === 'Treatment') entry.treatSales += r.sales;
      else entry.ctrlSales += r.sales;
    }
    return Array.from(map.entries())
      .map(([region, v]) => ({
        region,
        stores: v.stores.size,
        observations: v.rows,
        totalSales: v.totalSales,
        avgSales: v.totalSales / v.rows,
        treatSales: v.treatSales,
        ctrlSales: v.ctrlSales,
      }))
      .sort((a, b) => b.totalSales - a.totalSales);
  }, [filteredData]);

  const handleSaveSnapshot = async () => {
    await saveAnalysisSnapshot();
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 3000);
  };

  if (filteredData.length === 0) {
    return (
      <div>
        <FilterBar />
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <h2 className="text-lg font-semibold text-[#0F2942]">No records match current filters</h2>
          <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
            Adjust the date range, regions, or treatment/control groups above, or load a fresh dataset.
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 rounded-lg bg-[#0F2942] text-white text-sm font-medium hover:bg-[#163a5c]"
            >
              Reset Filters
            </button>
            <button
              type="button"
              onClick={onNavigateToDataset}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Manage Dataset
            </button>
          </div>
        </div>
      </div>
    );
  }

  const firstAfterDate =
    parallelTrends.dailySeries.find((d) => d.period === 'After')?.date ?? null;

  const timeSeriesTraces: Plotly.Data[] = [
    {
      x: parallelTrends.dailySeries.map((d) => d.date),
      y: parallelTrends.dailySeries.map((d) => d.treatmentMean),
      type: 'scatter',
      mode: 'lines+markers',
      name: 'Treatment Stores (Mean Daily Sales)',
      line: { color: '#0D9488', width: 2.5 },
      marker: { size: 4, color: '#0D9488' },
      hovertemplate: '<b>Treatment</b><br>%{x}<br>Mean Sales: ₹%{y:,.2f}<extra></extra>',
    },
    {
      x: parallelTrends.dailySeries.map((d) => d.date),
      y: parallelTrends.dailySeries.map((d) => d.controlMean),
      type: 'scatter',
      mode: 'lines+markers',
      name: 'Control Stores (Mean Daily Sales)',
      line: { color: '#0F2942', width: 2.2, dash: 'dot' },
      marker: { size: 4, color: '#0F2942' },
      hovertemplate: '<b>Control</b><br>%{x}<br>Mean Sales: ₹%{y:,.2f}<extra></extra>',
    },
  ];

  const didCellTraces: Plotly.Data[] = [
    {
      x: ['Before Campaign', 'After Campaign'],
      y: [didResult.treatmentBeforeMean, didResult.treatmentAfterMean],
      type: 'scatter',
      mode: 'lines+markers',
      name: 'Treatment Group',
      line: { color: '#0D9488', width: 3 },
      marker: { size: 9, color: '#0D9488' },
    },
    {
      x: ['Before Campaign', 'After Campaign'],
      y: [didResult.controlBeforeMean, didResult.controlAfterMean],
      type: 'scatter',
      mode: 'lines+markers',
      name: 'Control Group',
      line: { color: '#0F2942', width: 2.5 },
      marker: { size: 8, color: '#0F2942' },
    },
    {
      x: ['Before Campaign', 'After Campaign'],
      y: [
        didResult.treatmentBeforeMean,
        didResult.treatmentBeforeMean + didResult.controlDiff,
      ],
      type: 'scatter',
      mode: 'lines',
      name: 'Counterfactual Trend',
      line: { color: '#94A3B8', width: 2, dash: 'dash' },
    },
  ];

  return (
    <div className="space-y-6">
      <FilterBar />

      {/* Action Context Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[#0F2942]">Executive Campaign Performance</h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {filteredData.length.toLocaleString()} observations · {metrics.storeCount} stores · Storage: {dbStatus.mode}
          </p>
        </div>
        <button
          type="button"
          onClick={handleSaveSnapshot}
          disabled={isSavingHistory}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-[#0F2942] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          {savedToast ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              <span className="text-emerald-700">Snapshot Saved to History</span>
            </>
          ) : (
            <>
              <BookmarkPlus className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>{isSavingHistory ? 'Saving...' : 'Save Analysis Snapshot'}</span>
            </>
          )}
        </button>
      </div>

      {/* 7 Required KPI Metrics in clean hairline grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Total Filtered Sales</div>
          <div className="mt-2 text-2xl font-bold text-[#0F2942] font-mono tabular-nums">
            {formatCompactCurrency(metrics.totalSales)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Across {filteredData.length.toLocaleString()} store-day records
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Average Daily Store Sales</div>
          <div className="mt-2 text-2xl font-bold text-[#0F2942] font-mono tabular-nums">
            {formatCurrency(metrics.avgSales)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.storeCount} active stores in selection
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Treatment vs Control Sales</div>
          <div className="mt-2 text-lg font-bold text-[#0F2942] font-mono tabular-nums">
            {formatCompactCurrency(metrics.treatSales)} / {formatCompactCurrency(metrics.ctrlSales)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Treatment growth (Before → After): {metrics.salesGrowthPct >= 0 ? '+' : ''}
            {metrics.salesGrowthPct.toFixed(2)}%
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Estimated Campaign Impact (DiD)</div>
          <div className="mt-2 text-2xl font-bold text-[#0D9488] font-mono tabular-nums">
            {didResult.didEstimate >= 0 ? '+' : ''}
            {formatCurrency(metrics.estimatedImpact)}
          </div>
          <div
            className={`mt-1.5 text-xs font-medium tabular-nums ${
              didResult.significant ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {didResult.significant ? 'Significant' : 'Not significant'} · p ={' '}
            {didResult.pValue < 0.0001 ? '< 0.0001' : didResult.pValue.toFixed(4)} ·{' '}
            {didResult.relativeLiftPct >= 0 ? '+' : ''}
            {didResult.relativeLiftPct.toFixed(2)}% lift
          </div>
        </div>
      </section>

      {/* Primary Charts Row */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
            <div>
              <h3 className="text-base font-semibold text-[#0F2942]">
                Daily Mean Store Sales Trajectory
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Treatment vs. Control daily averages before and after campaign launch
              </p>
            </div>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {firstAfterDate ? `Launch: ${firstAfterDate}` : 'Pre/Post split'}
            </span>
          </div>
          <PlotlyChart
            data={timeSeriesTraces}
            height={340}
            layout={{
              yaxis: { title: { text: 'Mean Sales (₹ / Store-Day)' }, tickprefix: '₹' },
              shapes: firstAfterDate
                ? [
                    {
                      type: 'line',
                      x0: firstAfterDate,
                      x1: firstAfterDate,
                      y0: 0,
                      y1: 1,
                      yref: 'paper',
                      line: { color: '#0D9488', width: 1.5, dash: 'dash' },
                    },
                  ]
                : [],
            }}
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-[#0F2942]">Difference-in-Differences</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">
            Observed trajectory vs. parallel counterfactual
          </p>
          <PlotlyChart
            data={didCellTraces}
            height={340}
            layout={{
              yaxis: { title: { text: 'Mean Sales (₹)' }, tickprefix: '₹' },
            }}
          />
        </div>
      </section>

      {/* Regional Breakdown Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#0F2942]">Regional Sales Breakdown</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Aggregated dynamically from the active filtered selection
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {regionalSummary.length} regions
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
              <tr>
                <th className="text-left px-5 py-3">Region</th>
                <th className="text-right px-5 py-3">Stores</th>
                <th className="text-right px-5 py-3">Observations</th>
                <th className="text-right px-5 py-3">Treatment Sales</th>
                <th className="text-right px-5 py-3">Control Sales</th>
                <th className="text-right px-5 py-3">Total Sales</th>
                <th className="text-right px-5 py-3">Avg Sales / Day</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums font-mono text-xs">
              {regionalSummary.map((row) => (
                <tr key={row.region} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-sans font-medium text-slate-900 text-sm">
                    {row.region}
                  </td>
                  <td className="px-5 py-3 text-right text-slate-700">{row.stores}</td>
                  <td className="px-5 py-3 text-right text-slate-700">
                    {row.observations.toLocaleString()}
                  </td>
                  <td className="px-5 py-3 text-right text-slate-700">
                    {formatCurrency(row.treatSales)}
                  </td>
                  <td className="px-5 py-3 text-right text-slate-700">
                    {formatCurrency(row.ctrlSales)}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold text-[#0F2942]">
                    {formatCurrency(row.totalSales)}
                  </td>
                  <td className="px-5 py-3 text-right text-[#0D9488] font-medium">
                    {formatCurrency(row.avgSales)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
