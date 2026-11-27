import Papa from 'papaparse';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  BootstrapResult,
  CampaignRecord,
  CorrelationPair,
  DashboardFilters,
  DescriptiveStats,
  DiDResult,
  PairedTTestResult,
  ParallelTrendsResult,
} from '../types/campaign';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportCleanedCsv(data: CampaignRecord[], filename = 'campaigniq_cleaned_data.csv') {
  const csv = Papa.unparse(data);
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
}

export function exportStatisticalSummaryCsv(
  descriptive: DescriptiveStats[],
  did: DiDResult,
  paired: PairedTTestResult,
  bootstrap: BootstrapResult
) {
  const rows: Array<Record<string, string | number>> = descriptive.map((d) => ({
    section: 'Descriptive Statistics',
    metric: d.label,
    n: d.n,
    value: Number(d.mean.toFixed(2)),
    secondary: `Median=${d.median.toFixed(2)}, SD=${d.stdDev.toFixed(2)}, Var=${d.variance.toFixed(2)}`,
  }));

  rows.push({
    section: 'Paired t-Test',
    metric: 'Treatment Before vs After Mean Diff',
    n: paired.nPairs,
    value: Number(paired.meanDifference.toFixed(4)),
    secondary: `t=${paired.tStatistic.toFixed(4)}, df=${paired.df}, p=${paired.pValue.toFixed(6)}, 95% CI=[${paired.ciLower.toFixed(2)}, ${paired.ciUpper.toFixed(2)}]`,
  });

  rows.push({
    section: 'Difference-in-Differences',
    metric: 'DiD Estimate (Clustered SE)',
    n: did.nObservations,
    value: Number(did.didEstimate.toFixed(4)),
    secondary: `SE=${did.clusteredSE.toFixed(4)}, t=${did.tStatistic.toFixed(4)}, df=${did.df}, p=${did.pValue.toFixed(6)}, 95% CI=[${did.ciLower.toFixed(2)}, ${did.ciUpper.toFixed(2)}]`,
  });

  rows.push({
    section: 'Covariate-Adjusted DiD',
    metric: 'DiD Controlling for Discount & Customers',
    n: did.nObservations,
    value: Number(did.adjustedDiDEstimate.toFixed(4)),
    secondary: `SE=${did.adjustedClusteredSE.toFixed(4)}, p=${did.adjustedPValue.toFixed(6)}, 95% CI=[${did.adjustedCiLower.toFixed(2)}, ${did.adjustedCiUpper.toFixed(2)}]`,
  });

  rows.push({
    section: 'Cluster Bootstrap',
    metric: `${bootstrap.iterations} Iterations (Seed ${bootstrap.seed})`,
    n: did.nClusters,
    value: Number(bootstrap.estimateMean.toFixed(4)),
    secondary: `Boot SE=${bootstrap.bootstrapSE.toFixed(4)}, 95% Percentile CI=[${bootstrap.ciLower.toFixed(2)}, ${bootstrap.ciUpper.toFixed(2)}]`,
  });

  const csv = Papa.unparse(rows);
  triggerDownload(
    new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
    'campaigniq_statistical_summary.csv'
  );
}

export interface CampaignComparisonRow {
  campaign: string;
  observations: number;
  stores: number;
  treatmentBefore: number;
  treatmentAfter: number;
  controlBefore: number;
  controlAfter: number;
  didEstimate: number;
  clusteredSE: number;
  pValue: number;
  ciLower: number;
  ciUpper: number;
  relativeLiftPct: number;
}

export function exportCampaignComparisonCsv(rows: CampaignComparisonRow[]) {
  const csv = Papa.unparse(rows);
  triggerDownload(
    new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
    'campaigniq_campaign_comparison.csv'
  );
}

export function exportAnalysisResultsJson(payload: {
  datasetName: string;
  filters: DashboardFilters;
  descriptive: DescriptiveStats[];
  pairedTTest: PairedTTestResult;
  did: DiDResult;
  bootstrap: BootstrapResult;
  correlations: CorrelationPair[];
  parallelTrends: ParallelTrendsResult;
}) {
  const json = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      ...payload,
    },
    null,
    2
  );
  triggerDownload(
    new Blob([json], { type: 'application/json;charset=utf-8;' }),
    'campaigniq_analysis_results.json'
  );
}

export function exportPdfReport(params: {
  datasetName: string;
  filters: DashboardFilters;
  recordCount: number;
  storeCount: number;
  totalSales: number;
  descriptive: DescriptiveStats[];
  paired: PairedTTestResult;
  did: DiDResult;
  bootstrap: BootstrapResult;
  parallelTrends: ParallelTrendsResult;
  comparisonRows: CampaignComparisonRow[];
}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band (Navy #0F2942)
  doc.setFillColor(15, 41, 66);
  doc.rect(0, 0, pageWidth, 84, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('CampaignIQ — Ad Campaign Effectiveness Report', 40, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Dataset: ${params.datasetName}  |  Generated: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`,
    40,
    58
  );

  let y = 110;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('1. Scope, Filters & Executive Summary', 40, y);

  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const filterText = `Date Range: ${params.filters.startDate || 'All'} to ${params.filters.endDate || 'All'} | Campaign: ${params.filters.campaign} | Regions: ${params.filters.regions.join(', ') || 'All'} | Rows: ${params.recordCount.toLocaleString()} | Stores: ${params.storeCount}`;
  doc.text(doc.splitTextToSize(filterText, pageWidth - 80), 40, y);

  y += 30;
  autoTable(doc, {
    startY: y,
    head: [['Metric', 'Estimate', '95% Confidence Interval', 'p-value', 'Conclusion']],
    body: [
      [
        'DiD Impact (Clustered SE)',
        `Rs. ${params.did.didEstimate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / store-day (${params.did.relativeLiftPct.toFixed(2)}%)`,
        `[Rs. ${params.did.ciLower.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}, Rs. ${params.did.ciUpper.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}]`,
        params.did.pValue < 0.0001 ? '< 0.0001' : params.did.pValue.toFixed(4),
        params.did.significant ? 'Statistically Significant' : 'Not Significant',
      ],
      [
        'Covariate-Adjusted DiD',
        `Rs. ${params.did.adjustedDiDEstimate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / store-day`,
        `[Rs. ${params.did.adjustedCiLower.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}, Rs. ${params.did.adjustedCiUpper.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}]`,
        params.did.adjustedPValue < 0.0001 ? '< 0.0001' : params.did.adjustedPValue.toFixed(4),
        params.did.adjustedPValue < 0.05 ? 'Robust After Controls' : 'Attenuated After Controls',
      ],
      [
        'Paired t-test (Treatment Pre/Post)',
        `Rs. ${params.paired.meanDifference.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / store-day`,
        `[Rs. ${params.paired.ciLower.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}, Rs. ${params.paired.ciUpper.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}]`,
        params.paired.pValue < 0.0001 ? '< 0.0001' : params.paired.pValue.toFixed(4),
        params.paired.significant ? 'Significant Pre/Post Shift' : 'No Pre/Post Shift',
      ],
      [
        `Cluster Bootstrap (${params.bootstrap.iterations} iter.)`,
        `Rs. ${params.bootstrap.estimateMean.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (SE Rs. ${params.bootstrap.bootstrapSE.toFixed(2)})`,
        `[Rs. ${params.bootstrap.ciLower.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}, Rs. ${params.bootstrap.ciUpper.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}]`,
        'Percentile',
        'Non-parametric Check',
      ],
      [
        'Pre-Treatment Parallel Trends',
        `Slope Diff: Rs. ${params.parallelTrends.preTrendSlopeDiff.toFixed(3)}/day`,
        `SE: Rs. ${params.parallelTrends.preTrendSE.toFixed(3)}`,
        params.parallelTrends.preTrendPValue.toFixed(4),
        params.parallelTrends.parallelTrendsSupported ? 'Assumption Supported' : 'Potential Pre-Trend Drift',
      ],
    ],
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [15, 41, 66], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const afterExecY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Descriptive Statistics by Cohort & Period', 40, afterExecY);

  autoTable(doc, {
    startY: afterExecY + 10,
    head: [['Cohort', 'N', 'Mean (INR)', 'Median (INR)', 'Mode (INR)', 'Std Dev (INR)', 'Variance']],
    body: params.descriptive.map((d) => [
      d.label,
      d.n.toLocaleString('en-IN'),
      d.mean.toFixed(2),
      d.median.toFixed(2),
      d.mode.toFixed(0),
      d.stdDev.toFixed(2),
      d.variance.toFixed(1),
    ]),
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [13, 148, 136], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  if (params.comparisonRows.length > 0) {
    const afterDescY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('3. Campaign Comparison Matrix', 40, afterDescY);

    autoTable(doc, {
      startY: afterDescY + 10,
      head: [['Campaign', 'Obs', 'Stores', 'DiD Lift (INR)', '95% CI', 'p-value', 'Rel. Lift %']],
      body: params.comparisonRows.map((c) => [
        c.campaign,
        c.observations.toLocaleString('en-IN'),
        c.stores,
        `Rs. ${c.didEstimate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        `[Rs. ${c.ciLower.toFixed(1)}, Rs. ${c.ciUpper.toFixed(1)}]`,
        c.pValue < 0.0001 ? '< 0.0001' : c.pValue.toFixed(4),
        `${c.relativeLiftPct.toFixed(2)}%`,
      ]),
      styles: { fontSize: 8.5, cellPadding: 5 },
      headStyles: { fillColor: [15, 41, 66], textColor: 255 },
    });
  }

  doc.addPage();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('4. Statistical Assumptions, Methodology & Limitations', 40, 50);

  const notes = [
    'Parallel Trends Assumption: Difference-in-Differences assumes that in the absence of the advertising campaign, Treatment and Control stores would have experienced parallel average sales trajectories. Pre-treatment slope diagnostics should be inspected alongside domain context.',
    'Cluster-Robust Inference: Daily store observations exhibit positive serial correlation within each store. Standard errors are clustered at the store_id level using CR1 finite-sample corrections (df = G - 1) to prevent understated uncertainty and inflated false-positive rates.',
    'SUTVA (No Spillover): Estimates assume control stores are unaffected by treatment store campaigns (e.g., no geographic cannibalization or cross-market ad leakage).',
    'Confounding & Promotional Intensity: Promotional discounts and store traffic can correlate with both period and sales. Compare unadjusted DiD with the covariate-adjusted model controlling for discount_pct and customers.',
    'External Validity: Results apply to the observed store sample, time horizon, and selected filters; extrapolating to unrepresented regions or holiday regimes requires caution.',
  ];

  let noteY = 74;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  for (const item of notes) {
    const lines = doc.splitTextToSize(`• ${item}`, pageWidth - 80);
    doc.text(lines, 40, noteY);
    noteY += lines.length * 13 + 8;
  }

  doc.save('campaigniq_effectiveness_report.pdf');
}
