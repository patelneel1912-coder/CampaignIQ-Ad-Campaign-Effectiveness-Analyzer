import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { generateMessyDemoRows, generateSampleCampaignData } from '../data/sampleDataset';
import {
  AnalysisHistoryEntry,
  BootstrapResult,
  CampaignRecord,
  CleaningOptions,
  CleaningReport,
  CorrelationPair,
  DashboardFilters,
  DataQualitySummary,
  DescriptiveStats,
  DiDResult,
  PairedTTestResult,
  ParallelTrendsResult,
  RawCampaignRow,
} from '../types/campaign';
import {
  applyDashboardFilters,
  cleanDataset,
  getFilterBounds,
  parseCsvFile,
  validateDataset,
} from '../utils/dataProcessing';
import { CampaignComparisonRow } from '../utils/exportUtils';
import {
  computeBootstrapDiD,
  computeCorrelationMatrix,
  computeDescriptiveStats,
  computeDiD,
  computePairedTTest,
  computeParallelTrends,
} from '../utils/statsEngine';

interface DbStatus {
  connected: boolean;
  mode: 'Sample-Data Mode' | 'MySQL Connected';
  message: string;
  host?: string;
  database?: string;
}

interface CampaignContextValue {
  datasetName: string;
  rawRows: RawCampaignRow[];
  cleanedData: CampaignRecord[];
  filteredData: CampaignRecord[];
  qualitySummary: DataQualitySummary;
  cleaningOptions: CleaningOptions;
  setCleaningOptions: React.Dispatch<React.SetStateAction<CleaningOptions>>;
  cleaningReport: CleaningReport | null;
  filters: DashboardFilters;
  setFilters: React.Dispatch<React.SetStateAction<DashboardFilters>>;
  filterBounds: {
    minDate: string;
    maxDate: string;
    regions: string[];
    campaigns: string[];
  };
  resetFilters: () => void;
  loadSampleDataset: () => void;
  loadMessyDemoDataset: () => void;
  uploadCsvDataset: (file: File) => Promise<void>;
  applyCleaningPipeline: () => void;
  isLoadingData: boolean;
  dataError: string | null;
  descriptiveStats: DescriptiveStats[];
  pairedTTest: PairedTTestResult;
  didResult: DiDResult;
  bootstrapResult: BootstrapResult;
  bootstrapIterations: number;
  setBootstrapIterations: (n: number) => void;
  bootstrapSeed: number;
  setBootstrapSeed: (s: number) => void;
  correlations: CorrelationPair[];
  parallelTrends: ParallelTrendsResult;
  campaignComparisons: CampaignComparisonRow[];
  dbStatus: DbStatus;
  refreshDbStatus: () => Promise<void>;
  analysisHistory: AnalysisHistoryEntry[];
  saveAnalysisSnapshot: () => Promise<void>;
  isSavingHistory: boolean;
}

const CampaignContext = createContext<CampaignContextValue | null>(null);

const DEFAULT_CLEANING_OPTIONS: CleaningOptions = {
  normalizeLabels: true,
  dropDuplicates: true,
  handleMissing: 'impute_median',
  clampDiscounts: true,
  dropNegativeSalesOrCustomers: true,
};

export const CampaignProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialData = useMemo(() => generateSampleCampaignData(), []);

  const [datasetName, setDatasetName] = useState<string>('sample_campaign_data.csv');
  const [rawRows, setRawRows] = useState<RawCampaignRow[]>(initialData);
  const [cleanedData, setCleanedData] = useState<CampaignRecord[]>(initialData);
  const [cleaningOptions, setCleaningOptions] = useState<CleaningOptions>(DEFAULT_CLEANING_OPTIONS);
  const [cleaningReport, setCleaningReport] = useState<CleaningReport | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [bootstrapIterations, setBootstrapIterations] = useState<number>(400);
  const [bootstrapSeed, setBootstrapSeed] = useState<number>(42);

  const filterBounds = useMemo(() => getFilterBounds(cleanedData), [cleanedData]);

  const [filters, setFilters] = useState<DashboardFilters>(() => {
    const b = getFilterBounds(initialData);
    return {
      startDate: b.minDate,
      endDate: b.maxDate,
      regions: b.regions,
      groups: ['Treatment', 'Control'],
      campaign: 'All',
    };
  });

  const [dbStatus, setDbStatus] = useState<DbStatus>({
    connected: false,
    mode: 'Sample-Data Mode',
    message: 'Running in built-in relational Sample-Data Mode.',
  });
  const [analysisHistory, setAnalysisHistory] = useState<AnalysisHistoryEntry[]>([]);
  const [isSavingHistory, setIsSavingHistory] = useState(false);

  const refreshDbStatus = useCallback(async () => {
    try {
      const [statusRes, histRes] = await Promise.all([
        fetch('/api/db/status'),
        fetch('/api/db/history'),
      ]);
      if (statusRes.ok) {
        const s = await statusRes.json();
        setDbStatus({
          connected: Boolean(s.connected),
          mode: s.mode || 'Sample-Data Mode',
          message: s.message || '',
          host: s.host,
          database: s.database,
        });
      }
      if (histRes.ok) {
        const h = await histRes.json();
        if (Array.isArray(h.history)) {
          setAnalysisHistory(h.history);
        }
      }
    } catch {
      // Keep graceful offline/sample state
    }
  }, []);

  useEffect(() => {
    refreshDbStatus();
  }, [refreshDbStatus]);

  const qualitySummary = useMemo(() => validateDataset(rawRows), [rawRows]);

  const resetFiltersToBounds = useCallback((records: CampaignRecord[]) => {
    const b = getFilterBounds(records);
    setFilters({
      startDate: b.minDate,
      endDate: b.maxDate,
      regions: b.regions,
      groups: ['Treatment', 'Control'],
      campaign: 'All',
    });
  }, []);

  const resetFilters = useCallback(() => {
    resetFiltersToBounds(cleanedData);
  }, [cleanedData, resetFiltersToBounds]);

  const loadSampleDataset = useCallback(() => {
    setIsLoadingData(true);
    setDataError(null);
    const sample = generateSampleCampaignData();
    setDatasetName('sample_campaign_data.csv');
    setRawRows(sample);
    setCleanedData(sample);
    setCleaningReport(null);
    resetFiltersToBounds(sample);
    setIsLoadingData(false);
  }, [resetFiltersToBounds]);

  const loadMessyDemoDataset = useCallback(() => {
    setIsLoadingData(true);
    setDataError(null);
    const messy = generateMessyDemoRows();
    setDatasetName('messy_demo_campaign_data.csv');
    setRawRows(messy);
    const { cleaned, report } = cleanDataset(messy, cleaningOptions);
    setCleanedData(cleaned);
    setCleaningReport(report);
    resetFiltersToBounds(cleaned);
    setIsLoadingData(false);
  }, [cleaningOptions, resetFiltersToBounds]);

  const uploadCsvDataset = useCallback(
    async (file: File) => {
      setIsLoadingData(true);
      setDataError(null);
      try {
        const { rows, headers } = await parseCsvFile(file);
        const validation = validateDataset(rows, headers);
        if (!validation.isValidSchema) {
          setDataError(
            `Missing required columns: ${validation.missingColumns.join(', ')}. Required: store_id, region, date, group, period, campaign, sales, customers, discount_pct.`
          );
          setRawRows(rows);
          setIsLoadingData(false);
          return;
        }
        setDatasetName(file.name);
        setRawRows(rows);
        const { cleaned, report } = cleanDataset(rows, cleaningOptions);
        if (cleaned.length === 0) {
          setDataError('No valid rows remained after validation. Review cleaning options or inspect CSV values.');
        }
        setCleanedData(cleaned);
        setCleaningReport(report);
        resetFiltersToBounds(cleaned);
      } catch (err) {
        setDataError(err instanceof Error ? err.message : 'Unable to parse CSV file.');
      } finally {
        setIsLoadingData(false);
      }
    },
    [cleaningOptions, resetFiltersToBounds]
  );

  const applyCleaningPipeline = useCallback(() => {
    setDataError(null);
    const { cleaned, report } = cleanDataset(rawRows, cleaningOptions);
    setCleanedData(cleaned);
    setCleaningReport(report);
    resetFiltersToBounds(cleaned);
  }, [rawRows, cleaningOptions, resetFiltersToBounds]);

  const filteredData = useMemo(
    () => applyDashboardFilters(cleanedData, filters),
    [cleanedData, filters]
  );

  const descriptiveStats = useMemo(() => {
    return [
      computeDescriptiveStats(
        filteredData.map((r) => r.sales),
        'All Filtered Sales'
      ),
      computeDescriptiveStats(
        filteredData.filter((r) => r.group === 'Treatment' && r.period === 'Before').map((r) => r.sales),
        'Treatment · Before'
      ),
      computeDescriptiveStats(
        filteredData.filter((r) => r.group === 'Treatment' && r.period === 'After').map((r) => r.sales),
        'Treatment · After'
      ),
      computeDescriptiveStats(
        filteredData.filter((r) => r.group === 'Control' && r.period === 'Before').map((r) => r.sales),
        'Control · Before'
      ),
      computeDescriptiveStats(
        filteredData.filter((r) => r.group === 'Control' && r.period === 'After').map((r) => r.sales),
        'Control · After'
      ),
    ];
  }, [filteredData]);

  const pairedTTest = useMemo(() => computePairedTTest(filteredData), [filteredData]);
  const didResult = useMemo(() => computeDiD(filteredData), [filteredData]);
  const bootstrapResult = useMemo(
    () => computeBootstrapDiD(filteredData, bootstrapIterations, bootstrapSeed),
    [filteredData, bootstrapIterations, bootstrapSeed]
  );
  const correlations = useMemo(() => computeCorrelationMatrix(filteredData), [filteredData]);
  const parallelTrends = useMemo(() => computeParallelTrends(filteredData), [filteredData]);

  const campaignComparisons = useMemo<CampaignComparisonRow[]>(() => {
    const baseData = applyDashboardFilters(cleanedData, {
      ...filters,
      campaign: 'All',
    });
    const names = Array.from(new Set(baseData.map((r) => r.campaign))).sort();
    return names.map((name) => {
      const sub = baseData.filter((r) => r.campaign === name);
      const res = computeDiD(sub);
      return {
        campaign: name,
        observations: res.nObservations,
        stores: res.nClusters,
        treatmentBefore: res.treatmentBeforeMean,
        treatmentAfter: res.treatmentAfterMean,
        controlBefore: res.controlBeforeMean,
        controlAfter: res.controlAfterMean,
        didEstimate: res.didEstimate,
        clusteredSE: res.clusteredSE,
        pValue: res.pValue,
        ciLower: res.ciLower,
        ciUpper: res.ciUpper,
        relativeLiftPct: res.relativeLiftPct,
      };
    });
  }, [cleanedData, filters]);

  const saveAnalysisSnapshot = useCallback(async () => {
    setIsSavingHistory(true);
    try {
      const res = await fetch('/api/db/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dataset_name: datasetName,
          campaign_filter: filters.campaign,
          n_rows: filteredData.length,
          n_stores: new Set(filteredData.map((r) => r.store_id)).size,
          did_estimate: Number(didResult.didEstimate.toFixed(4)),
          did_p_value: Number(didResult.pValue.toFixed(6)),
          ci_lower: Number(didResult.ciLower.toFixed(4)),
          ci_upper: Number(didResult.ciUpper.toFixed(4)),
          paired_t_stat: Number(pairedTTest.tStatistic.toFixed(4)),
          paired_p_value: Number(pairedTTest.pValue.toFixed(6)),
        }),
      });
      if (res.ok) {
        await refreshDbStatus();
      }
    } finally {
      setIsSavingHistory(false);
    }
  }, [datasetName, filters.campaign, filteredData, didResult, pairedTTest, refreshDbStatus]);

  const value: CampaignContextValue = {
    datasetName,
    rawRows,
    cleanedData,
    filteredData,
    qualitySummary,
    cleaningOptions,
    setCleaningOptions,
    cleaningReport,
    filters,
    setFilters,
    filterBounds,
    resetFilters,
    loadSampleDataset,
    loadMessyDemoDataset,
    uploadCsvDataset,
    applyCleaningPipeline,
    isLoadingData,
    dataError,
    descriptiveStats,
    pairedTTest,
    didResult,
    bootstrapResult,
    bootstrapIterations,
    setBootstrapIterations,
    bootstrapSeed,
    setBootstrapSeed,
    correlations,
    parallelTrends,
    campaignComparisons,
    dbStatus,
    refreshDbStatus,
    analysisHistory,
    saveAnalysisSnapshot,
    isSavingHistory,
  };

  return <CampaignContext.Provider value={value}>{children}</CampaignContext.Provider>;
};

export function useCampaign(): CampaignContextValue {
  const ctx = useContext(CampaignContext);
  if (!ctx) throw new Error('useCampaign must be used inside CampaignProvider');
  return ctx;
}
