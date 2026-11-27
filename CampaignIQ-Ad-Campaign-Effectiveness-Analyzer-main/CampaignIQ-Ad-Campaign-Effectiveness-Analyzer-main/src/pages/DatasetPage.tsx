import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Play,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import { useCampaign } from '../context/CampaignContext';
import { REQUIRED_COLUMNS } from '../utils/dataProcessing';
import { formatINR } from '../utils/currency';

const SQL_QUERIES = [
  { id: 'group_period_summary', label: '1. Group × Period Summary' },
  { id: 'did_by_campaign', label: '2. DiD Lift by Campaign' },
  { id: 'regional_did', label: '3. Regional DiD Heterogeneity' },
  { id: 'store_paired_ranking', label: '4. Store Paired Difference Ranking' },
  { id: 'discount_confounding', label: '5. Discount Tier Confounding Check' },
  { id: 'history_audit', label: '6. Analysis History Audit Log' },
];

export const DatasetPage: React.FC = () => {
  const {
    datasetName,
    rawRows,
    cleanedData,
    qualitySummary,
    cleaningOptions,
    setCleaningOptions,
    cleaningReport,
    loadSampleDataset,
    loadMessyDemoDataset,
    uploadCsvDataset,
    applyCleaningPipeline,
    isLoadingData,
    dataError,
    dbStatus,
    refreshDbStatus,
  } = useCampaign();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [pageIdx, setPageIdx] = useState(0);
  const pageSize = 15;

  // MySQL connection state
  const [mysqlForm, setMysqlForm] = useState({
    host: 'localhost',
    port: '3306',
    user: 'root',
    password: '',
    database: 'campaigniq',
    initSchema: true,
  });
  const [dbFeedback, setDbFeedback] = useState<string | null>(null);
  const [dbBusy, setDbBusy] = useState(false);

  // SQL Query Runner state
  const [selectedQuery, setSelectedQuery] = useState(SQL_QUERIES[0].id);
  const [queryResult, setQueryResult] = useState<Array<Record<string, string | number>>>([]);
  const [queryMode, setQueryMode] = useState<string>('');
  const [queryBusy, setQueryBusy] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await uploadCsvDataset(file);
      setPageIdx(0);
      e.target.value = '';
    }
  };

  const filteredPreview = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return cleanedData;
    return cleanedData.filter(
      (r) =>
        r.store_id.toLowerCase().includes(q) ||
        r.region.toLowerCase().includes(q) ||
        r.campaign.toLowerCase().includes(q) ||
        r.group.toLowerCase().includes(q) ||
        r.date.includes(q)
    );
  }, [cleanedData, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredPreview.length / pageSize));
  const pagedRows = filteredPreview.slice(pageIdx * pageSize, (pageIdx + 1) * pageSize);

  const handleConnectMysql = async (e: React.FormEvent) => {
    e.preventDefault();
    setDbBusy(true);
    setDbFeedback(null);
    try {
      const res = await fetch('/api/db/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mysqlForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setDbFeedback(`Connection failed: ${data.error || 'Check credentials'}. Staying in Sample-Data Mode.`);
      } else {
        setDbFeedback(data.message);
      }
      await refreshDbStatus();
    } catch {
      setDbFeedback('Network error connecting to backend database endpoint.');
    } finally {
      setDbBusy(false);
    }
  };

  const handleSyncToDb = async () => {
    setDbBusy(true);
    setDbFeedback(null);
    try {
      const res = await fetch('/api/db/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ records: cleanedData }),
      });
      const data = await res.json();
      if (res.ok) {
        setDbFeedback(
          `Synced ${data.rowsSynced} rows (${data.storesSynced} stores, ${data.campaignsSynced} campaigns) to ${data.mode}.`
        );
      } else {
        setDbFeedback(data.error || 'Sync failed.');
      }
    } finally {
      setDbBusy(false);
    }
  };

  const handleRunSqlQuery = async () => {
    setQueryBusy(true);
    try {
      const res = await fetch('/api/db/run-query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queryId: selectedQuery, records: cleanedData }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.rows)) {
        setQueryResult(data.rows);
        setQueryMode(data.mode || dbStatus.mode);
      }
    } finally {
      setQueryBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload & Dataset Loader Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#0F2942]">Dataset Upload & Ingestion</h2>
            <p className="text-sm text-slate-600 mt-1">
              Upload a CSV file or switch between the built-in multi-campaign dataset and the messy demo fixture.
            </p>
            <div className="mt-2 text-xs text-slate-500 font-mono">
              Required schema: {REQUIRED_COLUMNS.join(', ')}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoadingData}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F2942] text-white text-xs font-medium hover:bg-[#163a5c] transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isLoadingData ? 'Parsing...' : 'Upload CSV'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                loadSampleDataset();
                setPageIdx(0);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Load Sample Dataset</span>
            </button>
            <button
              type="button"
              onClick={() => {
                loadMessyDemoDataset();
                setPageIdx(0);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-[#0D9488] hover:bg-teal-50/50 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Load Messy Demo (Test Cleaning)</span>
            </button>
          </div>
        </div>

        {dataError && (
          <div className="mt-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{dataError}</span>
          </div>
        )}
      </section>

      {/* Validation Summary & Reviewable Cleaning Pipeline */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-[#0F2942]">Data Quality Audit</h3>
            <span
              className={`text-xs font-medium flex items-center gap-1.5 ${
                qualitySummary.isValidSchema &&
                qualitySummary.duplicateCount === 0 &&
                qualitySummary.invalidValueCount === 0 &&
                qualitySummary.issues.length === 0
                  ? 'text-emerald-700'
                  : 'text-amber-700'
              }`}
            >
              {qualitySummary.issues.length === 0 ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" /> Clean Schema & Values
                </>
              ) : (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" /> {qualitySummary.issues.length} Issue(s) Detected
                </>
              )}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-slate-100 tabular-nums">
            <div>
              <div className="text-xs text-slate-500">Raw Rows</div>
              <div className="text-lg font-bold font-mono text-[#0F2942]">
                {qualitySummary.totalRows.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Valid Raw Rows</div>
              <div className="text-lg font-bold font-mono text-emerald-700">
                {qualitySummary.validRows.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Duplicates</div>
              <div className="text-lg font-bold font-mono text-amber-700">
                {qualitySummary.duplicateCount}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Invalid / Type</div>
              <div className="text-lg font-bold font-mono text-red-700">
                {qualitySummary.invalidValueCount}
              </div>
            </div>
          </div>

          <div className="mt-4">
            <div className="text-xs font-medium text-slate-600 mb-2">
              Missing Values by Column ({datasetName})
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
              {REQUIRED_COLUMNS.map((col) => {
                const cnt = qualitySummary.missingValuesByColumn[col] || 0;
                return (
                  <div
                    key={col}
                    className="flex items-center justify-between py-1.5 px-2.5 bg-slate-50 rounded border border-slate-100"
                  >
                    <span className="text-slate-700 truncate">{col}</span>
                    <span className={cnt > 0 ? 'text-red-600 font-semibold' : 'text-slate-500'}>
                      {cnt}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {qualitySummary.issues.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-100">
              <div className="text-xs font-medium text-slate-600 mb-2">
                Sample Validation Findings (Top 5)
              </div>
              <ul className="space-y-1.5 text-xs text-slate-700">
                {qualitySummary.issues.slice(0, 5).map((iss, idx) => (
                  <li key={idx} className="font-mono text-[11px] text-slate-600">
                    Row {iss.rowIndex} · {iss.column}: {iss.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Reviewable Cleaning Options */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#0F2942]">
              Reviewable Cleaning Controls
            </h3>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Configure how anomalies are handled before running statistical inference.
            </p>

            <div className="space-y-3 text-sm">
              <label className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 cursor-pointer">
                <span className="text-slate-700">Normalize group & period casing</span>
                <input
                  type="checkbox"
                  checked={cleaningOptions.normalizeLabels}
                  onChange={(e) =>
                    setCleaningOptions((p) => ({ ...p, normalizeLabels: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#0D9488]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 cursor-pointer">
                <span className="text-slate-700">
                  Deduplicate by (store_id, date, campaign)
                </span>
                <input
                  type="checkbox"
                  checked={cleaningOptions.dropDuplicates}
                  onChange={(e) =>
                    setCleaningOptions((p) => ({ ...p, dropDuplicates: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#0D9488]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 cursor-pointer">
                <span className="text-slate-700">Drop negative sales or customer rows</span>
                <input
                  type="checkbox"
                  checked={cleaningOptions.dropNegativeSalesOrCustomers}
                  onChange={(e) =>
                    setCleaningOptions((p) => ({
                      ...p,
                      dropNegativeSalesOrCustomers: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-[#0D9488]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 cursor-pointer">
                <span className="text-slate-700">Clamp discount_pct to [0, 100]</span>
                <input
                  type="checkbox"
                  checked={cleaningOptions.clampDiscounts}
                  onChange={(e) =>
                    setCleaningOptions((p) => ({ ...p, clampDiscounts: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#0D9488]"
                />
              </label>

              <div className="flex items-center justify-between gap-3 py-1.5">
                <span className="text-slate-700">Missing numeric values</span>
                <select
                  value={cleaningOptions.handleMissing}
                  onChange={(e) =>
                    setCleaningOptions((p) => ({
                      ...p,
                      handleMissing: e.target.value as 'drop' | 'impute_median',
                    }))
                  }
                  className="h-8 px-2.5 rounded-md border border-slate-200 text-xs text-slate-800 bg-white"
                >
                  <option value="impute_median">Impute column median</option>
                  <option value="drop">Drop incomplete rows</option>
                </select>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600 tabular-nums">
              {cleaningReport ? (
                <span>
                  Cleaned: <strong>{cleaningReport.cleanedCount}</strong> rows · Removed{' '}
                  {cleaningReport.duplicatesRemoved} dup, {cleaningReport.rowsDroppedMissingOrInvalid}{' '}
                  invalid · Imputed {cleaningReport.valuesImputed}
                </span>
              ) : (
                <span>Active cleaned rows: {cleanedData.length.toLocaleString()}</span>
              )}
            </div>
            <button
              type="button"
              onClick={applyCleaningPipeline}
              disabled={!qualitySummary.isValidSchema || rawRows.length === 0}
              className="px-4 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-medium hover:bg-[#0f766e] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              Apply Cleaning Rules
            </button>
          </div>
        </div>
      </section>

      {/* MySQL Relational Database & SQL Workbench */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <Database className="w-5 h-5 text-[#0F2942]" />
            <div>
              <h3 className="text-base font-semibold text-[#0F2942]">
                MySQL Relational Storage & SQL Query Workbench
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tables: Stores · Campaigns · Campaign_Stores · Sales · Analysis_History — Active Mode:{' '}
                <strong className={dbStatus.connected ? 'text-emerald-700' : 'text-[#0F2942]'}>
                  {dbStatus.mode}
                </strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSyncToDb}
            disabled={dbBusy || cleanedData.length === 0}
            className="px-4 py-2 rounded-lg bg-[#0F2942] text-white text-xs font-medium hover:bg-[#163a5c] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            Sync Cleaned Data to Tables
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-5">
          {/* MySQL Connection Form */}
          <form onSubmit={handleConnectMysql} className="space-y-3">
            <div className="text-xs font-semibold text-slate-700">
              Optional MySQL 8.0+ Connection
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="Host"
                value={mysqlForm.host}
                onChange={(e) => setMysqlForm((p) => ({ ...p, host: e.target.value }))}
                className="col-span-2 h-8 px-2.5 rounded border border-slate-200 text-xs"
              />
              <input
                type="text"
                placeholder="Port"
                value={mysqlForm.port}
                onChange={(e) => setMysqlForm((p) => ({ ...p, port: e.target.value }))}
                className="h-8 px-2.5 rounded border border-slate-200 text-xs font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="User"
                value={mysqlForm.user}
                onChange={(e) => setMysqlForm((p) => ({ ...p, user: e.target.value }))}
                className="h-8 px-2.5 rounded border border-slate-200 text-xs"
              />
              <input
                type="password"
                placeholder="Password"
                value={mysqlForm.password}
                onChange={(e) => setMysqlForm((p) => ({ ...p, password: e.target.value }))}
                className="h-8 px-2.5 rounded border border-slate-200 text-xs"
              />
            </div>
            <input
              type="text"
              placeholder="Database Name"
              value={mysqlForm.database}
              onChange={(e) => setMysqlForm((p) => ({ ...p, database: e.target.value }))}
              className="w-full h-8 px-2.5 rounded border border-slate-200 text-xs"
            />
            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={mysqlForm.initSchema}
                onChange={(e) => setMysqlForm((p) => ({ ...p, initSchema: e.target.checked }))}
                className="accent-[#0D9488]"
              />
              <span>Create schema tables if missing</span>
            </label>
            <button
              type="submit"
              disabled={dbBusy}
              className="w-full h-8 rounded-lg border border-slate-300 text-xs font-medium text-[#0F2942] hover:bg-slate-50 transition-colors"
            >
              {dbBusy ? 'Connecting...' : 'Connect & Initialize MySQL'}
            </button>
            {dbFeedback && (
              <p className="text-xs text-slate-600 leading-relaxed">{dbFeedback}</p>
            )}
          </form>

          {/* Analytical SQL Query Runner */}
          <div className="lg:col-span-2 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                <select
                  value={selectedQuery}
                  onChange={(e) => setSelectedQuery(e.target.value)}
                  className="h-9 flex-1 px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-800 bg-white"
                >
                  {SQL_QUERIES.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleRunSqlQuery}
                  disabled={queryBusy}
                  className="h-9 px-4 rounded-lg bg-[#0D9488] text-white text-xs font-medium hover:bg-[#0f766e] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{queryBusy ? 'Running...' : 'Run Analytical Query'}</span>
                </button>
              </div>
              {queryMode && (
                <span className="text-xs text-slate-500 font-mono">Executed via {queryMode}</span>
              )}
            </div>

            {queryResult.length > 0 ? (
              <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-[240px]">
                <table className="w-full text-xs font-mono tabular-nums">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      {Object.keys(queryResult[0]).map((col) => (
                        <th key={col} className="text-left px-3 py-2 font-medium whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {queryResult.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        {Object.values(row).map((val, cIdx) => (
                          <td key={cIdx} className="px-3 py-2 whitespace-nowrap text-slate-800">
                            {String(val)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 border border-dashed border-slate-200 rounded-lg text-center text-xs text-slate-500">
                Select an analytical query above and click <strong>Run Analytical Query</strong> to inspect relational results (works in both MySQL and Sample-Data Mode).
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Paginated Cleaned Data Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#0F2942]">Cleaned Dataset Preview</h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Showing {pagedRows.length} of {filteredPreview.length.toLocaleString()} cleaned records
            </p>
          </div>
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPageIdx(0);
              }}
              placeholder="Filter store, region, campaign..."
              className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="text-left px-4 py-2.5">Store ID</th>
                <th className="text-left px-4 py-2.5">Region</th>
                <th className="text-left px-4 py-2.5">Date</th>
                <th className="text-left px-4 py-2.5">Group</th>
                <th className="text-left px-4 py-2.5">Period</th>
                <th className="text-left px-4 py-2.5">Campaign</th>
                <th className="text-right px-4 py-2.5">Sales (₹)</th>
                <th className="text-right px-4 py-2.5">Customers</th>
                <th className="text-right px-4 py-2.5">Discount %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {pagedRows.map((r, i) => (
                <tr key={`${r.store_id}-${r.date}-${r.campaign}-${i}`} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2 text-slate-900 font-medium">{r.store_id}</td>
                  <td className="px-4 py-2 font-sans text-slate-700">{r.region}</td>
                  <td className="px-4 py-2 text-slate-700">{r.date}</td>
                  <td className="px-4 py-2 font-sans text-slate-700">{r.group}</td>
                  <td className="px-4 py-2 font-sans text-slate-700">{r.period}</td>
                  <td className="px-4 py-2 font-sans text-slate-700">{r.campaign}</td>
                  <td className="px-4 py-2 text-right text-[#0F2942] font-medium">
                    {formatINR(r.sales, 2)}
                  </td>
                  <td className="px-4 py-2 text-right text-slate-700">{r.customers}</td>
                  <td className="px-4 py-2 text-right text-slate-700">{r.discount_pct.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 tabular-nums">
          <span>
            Page {pageIdx + 1} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pageIdx === 0}
              onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
              className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pageIdx + 1 >= totalPages}
              onClick={() => setPageIdx((p) => Math.min(totalPages - 1, p + 1))}
              className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
