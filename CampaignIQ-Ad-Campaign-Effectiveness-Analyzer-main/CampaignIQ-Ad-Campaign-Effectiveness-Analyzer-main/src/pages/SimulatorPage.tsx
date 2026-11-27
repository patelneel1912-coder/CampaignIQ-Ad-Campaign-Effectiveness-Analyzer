import React, { useMemo, useState } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { PlotlyChart } from '../components/PlotlyChart';
import { SimulationParams } from '../types/campaign';
import { runCampaignSimulation } from '../utils/simulator';
import { formatINR, formatSignedINR } from '../utils/currency';

const DEFAULT_PARAMS: SimulationParams = {
  seed: 2026,
  trueEffect: 450,
  nTreatmentStores: 14,
  nControlStores: 14,
  preDays: 28,
  postDays: 28,
  noiseStd: 180,
  seasonalityAmplitude: 140,
  macroTrendShift: 260,
  baselineSales: 3400,
};

export const SimulatorPage: React.FC = () => {
  const [params, setParams] = useState<SimulationParams>(DEFAULT_PARAMS);

  const output = useMemo(() => runCampaignSimulation(params), [params]);

  const trajectoryTraces: Plotly.Data[] = [
    {
      x: output.dailySeries.map((d) => `Day ${d.day}`),
      y: output.dailySeries.map((d) => d.treatmentMean),
      type: 'scatter',
      mode: 'lines',
      name: 'Simulated Treatment Mean',
      line: { color: '#0D9488', width: 2.5 },
    },
    {
      x: output.dailySeries.map((d) => `Day ${d.day}`),
      y: output.dailySeries.map((d) => d.controlMean),
      type: 'scatter',
      mode: 'lines',
      name: 'Simulated Control Mean',
      line: { color: '#0F2942', width: 2.2, dash: 'dot' },
    },
    {
      x: output.dailySeries.map((d) => `Day ${d.day}`),
      y: output.dailySeries.map((d) => d.counterfactualTreatment),
      type: 'scatter',
      mode: 'lines',
      name: 'Unobserved Counterfactual',
      line: { color: '#94A3B8', width: 1.8, dash: 'dash' },
    },
  ];

  const mcTraces: Plotly.Data[] = [
    {
      x: output.monteCarloSummary.map((r) => `Run ${r.run}`),
      y: output.monteCarloSummary.map((r) => r.didEstimate),
      type: 'scatter',
      mode: 'markers',
      name: 'DiD Estimate ± 95% CI',
      marker: {
        color: output.monteCarloSummary.map((r) => (r.covered ? '#0D9488' : '#DC2626')),
        size: 8,
      },
      error_y: {
        type: 'data',
        symmetric: false,
        array: output.monteCarloSummary.map((r) => r.ciUpper - r.didEstimate),
        arrayminus: output.monteCarloSummary.map((r) => r.didEstimate - r.ciLower),
        color: '#64748B',
        thickness: 1.5,
      },
    },
    {
      x: output.monteCarloSummary.map((r) => `Run ${r.run}`),
      y: output.monteCarloSummary.map((r) => r.naiveEstimate),
      type: 'scatter',
      mode: 'markers',
      name: 'Naive Before–After Estimate',
      marker: { color: '#D97706', size: 6, symbol: 'diamond' },
    },
  ];

  return (
    <div className="space-y-6">
      {/* Explicit Simulated Data Disclaimer */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-3.5 flex items-start gap-3 text-xs text-amber-900">
        <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <strong>Simulated Experiment — Methodological Validation Only:</strong> All numbers below are generated synthetically using a deterministic random seed ({params.seed}) to demonstrate Theory vs. Experiment recovery, confounding bias, and 95% confidence interval coverage. They do not represent real-world empirical findings.
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Controls Panel */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F2942]">Simulation Parameters</h2>
            <button
              type="button"
              onClick={() => setParams(DEFAULT_PARAMS)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-[#0F2942]"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>

          <div className="space-y-3.5 text-xs">
            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>True Campaign Effect (₹/store-day)</span>
                <span className="font-mono text-[#0D9488]">₹{params.trueEffect}</span>
              </div>
              <input
                type="range"
                min={-200}
                max={1200}
                step={25}
                value={params.trueEffect}
                onChange={(e) =>
                  setParams((p) => ({ ...p, trueEffect: Number(e.target.value) }))
                }
                className="w-full accent-[#0D9488]"
              />
            </div>

            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Macro Trend Shift (After Period Bias)</span>
                <span className="font-mono text-[#0F2942]">+₹{params.macroTrendShift}</span>
              </div>
              <input
                type="range"
                min={-400}
                max={600}
                step={20}
                value={params.macroTrendShift}
                onChange={(e) =>
                  setParams((p) => ({ ...p, macroTrendShift: Number(e.target.value) }))
                }
                className="w-full accent-[#0F2942]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between font-medium text-slate-700 mb-1">
                  <span>Treat Stores</span>
                  <span className="font-mono">{params.nTreatmentStores}</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={50}
                  step={2}
                  value={params.nTreatmentStores}
                  onChange={(e) =>
                    setParams((p) => ({ ...p, nTreatmentStores: Number(e.target.value) }))
                  }
                  className="w-full accent-[#0D9488]"
                />
              </div>
              <div>
                <div className="flex justify-between font-medium text-slate-700 mb-1">
                  <span>Control Stores</span>
                  <span className="font-mono">{params.nControlStores}</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={50}
                  step={2}
                  value={params.nControlStores}
                  onChange={(e) =>
                    setParams((p) => ({ ...p, nControlStores: Number(e.target.value) }))
                  }
                  className="w-full accent-[#0F2942]"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Campaign Duration (Post Days)</span>
                <span className="font-mono">{params.postDays} days</span>
              </div>
              <input
                type="range"
                min={7}
                max={60}
                step={1}
                value={params.postDays}
                onChange={(e) =>
                  setParams((p) => ({ ...p, postDays: Number(e.target.value) }))
                }
                className="w-full accent-[#0D9488]"
              />
            </div>

            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Random Noise (sigma)</span>
                <span className="font-mono">₹{params.noiseStd}</span>
              </div>
              <input
                type="range"
                min={30}
                max={500}
                step={10}
                value={params.noiseStd}
                onChange={(e) =>
                  setParams((p) => ({ ...p, noiseStd: Number(e.target.value) }))
                }
                className="w-full accent-[#0F2942]"
              />
            </div>

            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Seasonality Amplitude</span>
                <span className="font-mono">₹{params.seasonalityAmplitude}</span>
              </div>
              <input
                type="range"
                min={0}
                max={400}
                step={20}
                value={params.seasonalityAmplitude}
                onChange={(e) =>
                  setParams((p) => ({ ...p, seasonalityAmplitude: Number(e.target.value) }))
                }
                className="w-full accent-[#0F2942]"
              />
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <label htmlFor="sim-seed" className="font-medium text-slate-700">
                Reproducible Seed
              </label>
              <input
                id="sim-seed"
                type="number"
                value={params.seed}
                onChange={(e) =>
                  setParams((p) => ({ ...p, seed: Number(e.target.value) || 1 }))
                }
                className="w-28 h-8 px-2.5 rounded border border-slate-200 font-mono text-xs text-right"
              />
            </div>
          </div>
        </section>

        {/* Results & Charts */}
        <section className="xl:col-span-2 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">True Simulated Effect</div>
              <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#0F2942]">
                {formatINR(output.trueEffect, 2)}
              </div>
              <div className="mt-1 text-xs text-slate-500">Ground truth parameter</div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Naive Before–After</div>
              <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-amber-700">
                {formatINR(output.naiveEstimate, 2)}
              </div>
              <div className="mt-1 text-xs text-amber-700 font-mono tabular-nums">
                Error: {formatSignedINR(output.naiveError, 2)}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">DiD Estimate</div>
              <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#0D9488]">
                {formatINR(output.didEstimate, 2)}
              </div>
              <div className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
                Error: {formatSignedINR(output.didError, 2)}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">95% Clustered CI</div>
              <div className="mt-1.5 text-sm font-bold font-mono tabular-nums text-[#0F2942]">
                [{formatINR(output.didCiLower, 1)}, {formatINR(output.didCiUpper, 1)}]
              </div>
              <div
                className={`mt-1.5 text-xs font-medium ${
                  output.ciCoversTrueEffect ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {output.ciCoversTrueEffect ? 'Covers true effect' : 'Misses true effect'} · MC Cov:{' '}
                {output.empiricalCoverageRate.toFixed(0)}%
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-base font-semibold text-[#0F2942]">
              Simulated Daily Store Trajectory vs. Counterfactual
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 mb-2">
              Control stores track shared macro & seasonal shifts, isolating true lift from confounding
            </p>
            <PlotlyChart
              data={trajectoryTraces}
              height={260}
              layout={{
                yaxis: { title: { text: 'Simulated Sales (₹)' }, tickprefix: '₹' },
                shapes: [
                  {
                    type: 'line',
                    x0: `Day ${params.preDays + 1}`,
                    x1: `Day ${params.preDays + 1}`,
                    y0: 0,
                    y1: 1,
                    yref: 'paper',
                    line: { color: '#0D9488', width: 1.5, dash: 'dash' },
                  },
                ],
              }}
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-base font-semibold text-[#0F2942]">
              Theory vs. Experiment: 20-Run Confidence Interval Coverage
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 mb-2">
              Nominal 95% CI coverage vs. observed empirical coverage ({output.empiricalCoverageRate.toFixed(0)}% across 20 seeded experiments)
            </p>
            <PlotlyChart
              data={mcTraces}
              height={260}
              layout={{
                yaxis: { title: { text: 'Estimated Effect (₹)' }, tickprefix: '₹' },
                shapes: [
                  {
                    type: 'line',
                    x0: 0,
                    x1: 1,
                    xref: 'paper',
                    y0: params.trueEffect,
                    y1: params.trueEffect,
                    line: { color: '#0F2942', width: 2, dash: 'dash' },
                  },
                ],
              }}
            />
          </div>
        </section>
      </div>
    </div>
  );
};
