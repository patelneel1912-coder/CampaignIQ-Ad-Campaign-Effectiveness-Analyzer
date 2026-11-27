import React, { useMemo } from 'react';
import { FilterBar } from '../components/FilterBar';
import { PlotlyChart } from '../components/PlotlyChart';
import { useCampaign } from '../context/CampaignContext';
import { computeDiD, computePairedTTest } from '../utils/statsEngine';
import { formatINR, formatSignedINR } from '../utils/currency';

export const CampaignComparisonPage: React.FC = () => {
  const { cleanedData, filters, campaignComparisons } = useCampaign();

  const regionalComparisons = useMemo(() => {
    const active = cleanedData.filter((r) => {
      if (filters.startDate && r.date < filters.startDate) return false;
      if (filters.endDate && r.date > filters.endDate) return false;
      if (filters.campaign !== 'All' && r.campaign !== filters.campaign) return false;
      return true;
    });

    const regions = Array.from(new Set(active.map((r) => r.region))).sort();
    return regions.map((reg) => {
      const sub = active.filter((r) => r.region === reg);
      const did = computeDiD(sub);
      const paired = computePairedTTest(sub);
      return {
        region: reg,
        observations: sub.length,
        stores: did.nClusters,
        naiveLift: paired.meanDifference,
        didLift: did.didEstimate,
        ciLower: did.ciLower,
        ciUpper: did.ciUpper,
        pValue: did.pValue,
        relativeLiftPct: did.relativeLiftPct,
      };
    });
  }, [cleanedData, filters]);

  if (campaignComparisons.length === 0) {
    return (
      <div>
        <FilterBar />
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
          No campaigns available in the current dataset.
        </div>
      </div>
    );
  }

  const campaignForestTraces: Plotly.Data[] = [
    {
      x: campaignComparisons.map((c) => c.didEstimate),
      y: campaignComparisons.map((c) => c.campaign.replace(/_/g, ' ')),
      type: 'scatter',
      mode: 'markers',
      name: 'DiD Point Estimate ± 95% CI',
      marker: { color: '#0D9488', size: 11 },
      error_x: {
        type: 'data',
        symmetric: false,
        array: campaignComparisons.map((c) => c.ciUpper - c.didEstimate),
        arrayminus: campaignComparisons.map((c) => c.didEstimate - c.ciLower),
        color: '#0F2942',
        thickness: 2,
        width: 6,
      },
    },
  ];

  const regionalBarTraces: Plotly.Data[] = [
    {
      x: regionalComparisons.map((r) => r.region),
      y: regionalComparisons.map((r) => r.naiveLift),
      type: 'bar',
      name: 'Naive Before–After (Confounded by Macro Trend)',
      marker: { color: '#94A3B8' },
    },
    {
      x: regionalComparisons.map((r) => r.region),
      y: regionalComparisons.map((r) => r.didLift),
      type: 'bar',
      name: 'DiD Causal Estimate (Controlled)',
      marker: { color: '#0D9488' },
      error_y: {
        type: 'data',
        symmetric: false,
        array: regionalComparisons.map((r) => r.ciUpper - r.didLift),
        arrayminus: regionalComparisons.map((r) => r.didLift - r.ciLower),
        color: '#0F2942',
      },
    },
  ];

  return (
    <div className="space-y-6">
      <FilterBar />

      {/* Campaign Comparison Matrix */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-lg font-semibold text-[#0F2942]">
            Cross-Campaign Effectiveness Benchmark
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Side-by-side Difference-in-Differences evaluation across every campaign in the dataset (respecting date & region filters)
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="text-left px-4 py-3">Campaign</th>
                <th className="text-right px-4 py-3">Obs</th>
                <th className="text-right px-4 py-3">Stores</th>
                <th className="text-right px-4 py-3">Treat Pre → Post</th>
                <th className="text-right px-4 py-3">Ctrl Pre → Post</th>
                <th className="text-right px-4 py-3">DiD Lift (₹/day)</th>
                <th className="text-right px-4 py-3">95% Cluster CI</th>
                <th className="text-right px-4 py-3">p-value</th>
                <th className="text-right px-4 py-3">Rel. Lift</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {campaignComparisons.map((c) => (
                <tr key={c.campaign} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-sans font-semibold text-[#0F2942] text-sm">
                    {c.campaign.replace(/_/g, ' ')}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700">
                    {c.observations.toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700">{c.stores}</td>
                  <td className="px-4 py-3 text-right text-slate-600">
                    {formatINR(c.treatmentBefore, 0)} → {formatINR(c.treatmentAfter, 0)}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600">
                    {formatINR(c.controlBefore, 0)} → {formatINR(c.controlAfter, 0)}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-[#0D9488]">
                    {formatSignedINR(c.didEstimate, 2)}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700">
                    [{formatINR(c.ciLower, 1)}, {formatINR(c.ciUpper, 1)}]
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700">
                    {c.pValue < 0.0001 ? '< 0.0001' : c.pValue.toFixed(4)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-[#0F2942]">
                    {c.relativeLiftPct >= 0 ? '+' : ''}
                    {c.relativeLiftPct.toFixed(2)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Plots Row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-[#0F2942]">
            Campaign DiD Confidence Interval Forest Plot
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">
            Point estimates with store-clustered 95% confidence bounds
          </p>
          <PlotlyChart
            data={campaignForestTraces}
            height={300}
            layout={{
              margin: { l: 155, r: 24, t: 24, b: 48 },
              xaxis: { title: { text: 'DiD Lift (₹ / Store-Day)' }, tickprefix: '₹' },
              shapes: [
                {
                  type: 'line',
                  x0: 0,
                  x1: 0,
                  y0: 0,
                  y1: 1,
                  yref: 'paper',
                  line: { color: '#94A3B8', width: 1.5, dash: 'dash' },
                },
              ],
            }}
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-[#0F2942]">
            Regional Lift: Naive Before–After vs. DiD
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">
            Demonstrating how control groups strip out shared macro/seasonal drift across regions
          </p>
          <PlotlyChart
            data={regionalBarTraces}
            height={300}
            layout={{
              barmode: 'group',
              yaxis: { title: { text: 'Estimated Lift (₹ / Store-Day)' }, tickprefix: '₹' },
            }}
          />
        </div>
      </section>
    </div>
  );
};
