export type GroupType = 'Treatment' | 'Control';
export type PeriodType = 'Before' | 'After';

export interface CampaignRecord {
  store_id: string;
  region: string;
  date: string; // YYYY-MM-DD
  group: GroupType;
  period: PeriodType;
  campaign: string;
  sales: number;
  customers: number;
  discount_pct: number;
}

export interface RawCampaignRow {
  store_id?: string | number | null;
  region?: string | null;
  date?: string | null;
  group?: string | null;
  period?: string | null;
  campaign?: string | null;
  sales?: string | number | null;
  customers?: string | number | null;
  discount_pct?: string | number | null;
}

export interface ValidationIssue {
  rowIndex: number;
  column: string;
  issueType: 'missing' | 'type' | 'invalid_value' | 'duplicate';
  message: string;
  rawValue: unknown;
}

export interface DataQualitySummary {
  totalRows: number;
  validRows: number;
  missingColumns: string[];
  extraColumns: string[];
  missingValuesByColumn: Record<string, number>;
  duplicateCount: number;
  invalidValueCount: number;
  issues: ValidationIssue[];
  isValidSchema: boolean;
}

export interface CleaningOptions {
  normalizeLabels: boolean;
  dropDuplicates: boolean;
  handleMissing: 'drop' | 'impute_median';
  clampDiscounts: boolean;
  dropNegativeSalesOrCustomers: boolean;
}

export interface CleaningReport {
  originalCount: number;
  cleanedCount: number;
  duplicatesRemoved: number;
  rowsDroppedMissingOrInvalid: number;
  valuesImputed: number;
  discountsClamped: number;
  labelsNormalized: number;
}

export interface DashboardFilters {
  startDate: string;
  endDate: string;
  regions: string[];
  groups: GroupType[];
  campaign: string; // 'All' or specific campaign name
}

export interface DescriptiveStats {
  label: string;
  n: number;
  mean: number;
  median: number;
  mode: number;
  variance: number;
  stdDev: number;
  min: number;
  max: number;
  q1: number;
  q3: number;
}

export interface PairedTTestResult {
  nPairs: number;
  beforeMean: number;
  afterMean: number;
  meanDifference: number;
  stdDifference: number;
  standardError: number;
  tStatistic: number;
  df: number;
  pValue: number;
  ciLower: number;
  ciUpper: number;
  cohensDz: number;
  significant: boolean;
  storePairs: Array<{
    store_id: string;
    region: string;
    beforeMean: number;
    afterMean: number;
    difference: number;
    nBefore: number;
    nAfter: number;
  }>;
  nullHypothesis: string;
  altHypothesis: string;
  interpretation: string;
}

export interface RegressionCoefficient {
  term: string;
  estimate: number;
  seUnadjusted: number;
  seClustered: number;
  tStatistic: number;
  pValue: number;
  ciLower: number;
  ciUpper: number;
}

export interface DiDResult {
  nObservations: number;
  nClusters: number;
  treatmentBeforeMean: number;
  treatmentAfterMean: number;
  controlBeforeMean: number;
  controlAfterMean: number;
  treatmentDiff: number;
  controlDiff: number;
  didEstimate: number;
  clusteredSE: number;
  unadjustedSE: number;
  tStatistic: number;
  df: number;
  pValue: number;
  ciLower: number;
  ciUpper: number;
  rSquared: number;
  adjustedRSquared: number;
  significant: boolean;
  relativeLiftPct: number;
  coefficients: RegressionCoefficient[];
  adjustedDiDEstimate: number;
  adjustedClusteredSE: number;
  adjustedPValue: number;
  adjustedCiLower: number;
  adjustedCiUpper: number;
}

export interface BootstrapResult {
  iterations: number;
  seed: number;
  estimateMean: number;
  bootstrapSE: number;
  ciLower: number;
  ciUpper: number;
  distribution: number[];
}

export interface CorrelationPair {
  varA: string;
  varB: string;
  pearsonR: number;
  pValue: number;
  spearmanRho: number;
}

export interface ParallelTrendsResult {
  preTrendSlopeDiff: number;
  preTrendSE: number;
  preTrendTStat: number;
  preTrendPValue: number;
  parallelTrendsSupported: boolean;
  dailySeries: Array<{
    date: string;
    period: PeriodType;
    treatmentMean: number;
    controlMean: number;
    treatmentSE: number;
    controlSE: number;
  }>;
  seasonalityByWeekday: Array<{
    weekday: string;
    weekdayIndex: number;
    treatmentMean: number;
    controlMean: number;
    overallIndex: number;
  }>;
}

export interface SimulationParams {
  seed: number;
  trueEffect: number;
  nTreatmentStores: number;
  nControlStores: number;
  preDays: number;
  postDays: number;
  noiseStd: number;
  seasonalityAmplitude: number;
  macroTrendShift: number;
  baselineSales: number;
}

export interface SimulationOutput {
  params: SimulationParams;
  trueEffect: number;
  naiveEstimate: number;
  naiveError: number;
  didEstimate: number;
  didClusteredSE: number;
  didPValue: number;
  didCiLower: number;
  didCiUpper: number;
  didError: number;
  ciCoversTrueEffect: boolean;
  dailySeries: Array<{
    day: number;
    period: PeriodType;
    treatmentMean: number;
    controlMean: number;
    counterfactualTreatment: number;
  }>;
  monteCarloSummary: Array<{
    run: number;
    naiveEstimate: number;
    didEstimate: number;
    ciLower: number;
    ciUpper: number;
    covered: boolean;
  }>;
  empiricalCoverageRate: number;
}

export interface AnalysisHistoryEntry {
  id: string;
  created_at: string;
  dataset_name: string;
  campaign_filter: string;
  n_rows: number;
  n_stores: number;
  did_estimate: number;
  did_p_value: number;
  ci_lower: number;
  ci_upper: number;
  paired_t_stat: number;
  paired_p_value: number;
  source_mode: 'Sample-Data Mode' | 'MySQL Connected';
}

export type PageId =
  | 'overview'
  | 'dataset'
  | 'eda'
  | 'statistics'
  | 'comparison'
  | 'simulator'
  | 'reports'
  | 'about';
