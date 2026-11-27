import React from 'react';
import { Download, FileCode2, FileSpreadsheet, FileText } from 'lucide-react';
import { FilterBar } from '../components/FilterBar';
import { useCampaign } from '../context/CampaignContext';
import {
  exportAnalysisResultsJson,
  exportCampaignComparisonCsv,
  exportCleanedCsv,
  exportPdfReport,
  exportStatisticalSummaryCsv,
} from '../utils/exportUtils';
import { formatINR } from '../utils/currency';

export const ReportsPage: React.FC = () => {
  const {
    datasetName,
    filteredData,
    cleanedData,
    filters,
    descriptiveStats,
    pairedTTest,
    didResult,
    bootstrapResult,
    correlations,
    parallelTrends,
    campaignComparisons,
    analysisHistory,
    saveAnalysisSnapshot,
    isSavingHistory,
  } = useCampaign();

  const totalSales = filteredData.reduce((a, r) => a + r.sales, 0);
  const storeCount = new Set(filteredData.map((r) => r.store_id)).size;

  const handleExportPdf = () => {
    exportPdfReport({
      datasetName,
      filters,
      recordCount: filteredData.length,
      storeCount,
      totalSales,
      descriptive: descriptiveStats,
      paired: pairedTTest,
      did: didResult,
      bootstrap: bootstrapResult,
      parallelTrends,
      comparisonRows: campaignComparisons,
    });
  };

  return (
    <div className="space-y-6">
      <FilterBar />

      {/* Export Package Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-[#0F2942]">
              Exportable Reports & Statistical Deliverables
            </h2>
            <p className="text-xs text-slate-600 mt-1 tabular-nums">
              Active scope: <span className="font-mono">{datasetName}</span> ·{' '}
              {filteredData.length.toLocaleString()} filtered rows · {storeCount} stores · Campaign:{' '}
              {filters.campaign}
            </p>
          </div>
          <button
            type="button"
            onClick={saveAnalysisSnapshot}
            disabled={isSavingHistory || filteredData.length === 0}
            className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-[#0F2942] hover:bg-slate-50 disabled:opacity-40 transition-colors"
          >
            {isSavingHistory ? 'Saving...' : 'Log Snapshot to Analysis History'}
          </button>
        </div>

        {/* Export Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-5">
          <div className="p-4 rounded-lg border border-slate-200 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F2942]">
                <FileText className="w-4 h-4 text-[#0D9488]" />
                <span>Executive PDF Report</span>
              </div>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Multi-page report containing dataset metadata, active filters, descriptive statistics, DiD & paired t-test tables, 95% CIs, assumptions, and limitations.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={filteredData.length === 0}
              className="w-full py-2 px-3 rounded-lg bg-[#0F2942] text-white text-xs font-medium hover:bg-[#163a5c] disabled:opacity-40 inline-flex items-center justify-center gap-2"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PDF Report</span>
            </button>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F2942]">
                <FileSpreadsheet className="w-4 h-4 text-[#0D9488]" />
                <span>Cleaned Dataset (CSV)</span>
              </div>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Export the validated and cleaned store-level panel ({cleanedData.length.toLocaleString()} total rows, or current filtered slice).
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => exportCleanedCsv(filteredData, 'campaigniq_filtered_cleaned.csv')}
                disabled={filteredData.length === 0}
                className="flex-1 py-2 px-3 rounded-lg bg-[#0D9488] text-white text-xs font-medium hover:bg-[#0f766e] disabled:opacity-40"
              >
                Filtered CSV
              </button>
              <button
                type="button"
                onClick={() => exportCleanedCsv(cleanedData, 'campaigniq_full_cleaned.csv')}
                disabled={cleanedData.length === 0}
                className="flex-1 py-2 px-3 rounded-lg border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-40"
              >
                Full Cleaned
              </button>
            </div>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F2942]">
                <FileSpreadsheet className="w-4 h-4 text-[#0D9488]" />
                <span>Statistical Summaries (CSV)</span>
              </div>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Descriptive metrics, paired t-test, DiD estimates, covariate-adjusted DiD, and cluster bootstrap results.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                exportStatisticalSummaryCsv(
                  descriptiveStats,
                  didResult,
                  pairedTTest,
                  bootstrapResult
                )
              }
              disabled={filteredData.length === 0}
              className="w-full py-2 px-3 rounded-lg border border-slate-300 text-[#0F2942] text-xs font-medium hover:bg-slate-50 disabled:opacity-40 inline-flex items-center justify-center gap-2"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Summary CSV</span>
            </button>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F2942]">
                <FileSpreadsheet className="w-4 h-4 text-[#0D9488]" />
                <span>Campaign Comparison (CSV)</span>
              </div>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Cross-campaign benchmark table with cell means, clustered standard errors, p-values, and relative lift percentages.
              </p>
            </div>
            <button
              type="button"
              onClick={() => exportCampaignComparisonCsv(campaignComparisons)}
              disabled={campaignComparisons.length === 0}
              className="w-full py-2 px-3 rounded-lg border border-slate-300 text-[#0F2942] text-xs font-medium hover:bg-slate-50 disabled:opacity-40 inline-flex items-center justify-center gap-2"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Comparison CSV</span>
            </button>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F2942]">
                <FileCode2 className="w-4 h-4 text-[#0D9488]" />
                <span>Full Analysis Results (JSON)</span>
              </div>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Complete machine-readable payload including regression coefficients, bootstrap distribution, and parallel-trends diagnostics.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                exportAnalysisResultsJson({
                  datasetName,
                  filters,
                  descriptive: descriptiveStats,
                  pairedTTest,
                  did: didResult,
                  bootstrap: bootstrapResult,
                  correlations,
                  parallelTrends,
                })
              }
              disabled={filteredData.length === 0}
              className="w-full py-2 px-3 rounded-lg border border-slate-300 text-[#0F2942] text-xs font-medium hover:bg-slate-50 disabled:opacity-40 inline-flex items-center justify-center gap-2"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Results JSON</span>
            </button>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F2942]">
                <FileCode2 className="w-4 h-4 text-[#0D9488]" />
                <span>SQL Scripts & Sample CSV</span>
              </div>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Download the MySQL DDL schema, 6 analytical SQL queries, Python requirements, and raw sample CSV.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <a
                href="/api/project/file?name=schema.sql"
                className="py-1.5 px-2 rounded border border-slate-200 text-center font-mono text-slate-700 hover:bg-slate-50"
              >
                schema.sql
              </a>
              <a
                href="/api/project/file?name=analytical_queries.sql"
                className="py-1.5 px-2 rounded border border-slate-200 text-center font-mono text-slate-700 hover:bg-slate-50"
              >
                queries.sql
              </a>
              <a
                href="/api/project/file?name=sample_campaign_data.csv"
                className="py-1.5 px-2 rounded border border-slate-200 text-center font-mono text-slate-700 hover:bg-slate-50"
              >
                sample.csv
              </a>
              <a
                href="/api/project/file?name=requirements.txt"
                className="py-1.5 px-2 rounded border border-slate-200 text-center font-mono text-slate-700 hover:bg-slate-50"
              >
                requirements.txt
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Analysis History Audit Log */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#0F2942]">Analysis History Log</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Persisted snapshots stored in Analysis_History (MySQL or Sample-Data Mode)
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {analysisHistory.length} snapshots
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="text-left px-4 py-3">ID</th>
                <th className="text-left px-4 py-3">Timestamp</th>
                <th className="text-left px-4 py-3">Dataset</th>
                <th className="text-left px-4 py-3">Campaign</th>
                <th className="text-right px-4 py-3">Stores</th>
                <th className="text-right px-4 py-3">DiD Estimate</th>
                <th className="text-right px-4 py-3">95% CI</th>
                <th className="text-right px-4 py-3">p-value</th>
                <th className="text-left px-4 py-3">Storage Mode</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {analysisHistory.map((h) => (
                <tr key={h.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 text-slate-800 font-medium">{h.id}</td>
                  <td className="px-4 py-2.5 text-slate-500">
                    {String(h.created_at).slice(0, 19).replace('T', ' ')}
                  </td>
                  <td className="px-4 py-2.5 font-sans text-slate-800">{h.dataset_name}</td>
                  <td className="px-4 py-2.5 font-sans text-slate-600">{h.campaign_filter}</td>
                  <td className="px-4 py-2.5 text-right text-slate-700">{h.n_stores}</td>
                  <td className="px-4 py-2.5 text-right font-semibold text-[#0D9488]">
                    {formatINR(Number(h.did_estimate), 2)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-600">
                    [{formatINR(Number(h.ci_lower), 1)}, {formatINR(Number(h.ci_upper), 1)}]
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-700">
                    {Number(h.did_p_value).toFixed(4)}
                  </td>
                  <td className="px-4 py-2.5 font-sans text-slate-600">{h.source_mode}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
