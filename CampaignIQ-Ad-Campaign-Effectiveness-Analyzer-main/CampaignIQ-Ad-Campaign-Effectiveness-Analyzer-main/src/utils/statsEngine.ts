import {
  BootstrapResult,
  CampaignRecord,
  CorrelationPair,
  DescriptiveStats,
  DiDResult,
  PairedTTestResult,
  ParallelTrendsResult,
  RegressionCoefficient,
} from '../types/campaign';

// ============================================================================
// Probability Distributions (Gamma, Regularized Incomplete Beta, Student-t)
// ============================================================================

function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm1 = z - 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) {
    x += p[i] / (zm1 + i);
  }
  const t = zm1 + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm1 + 0.5) * Math.log(t) - t + Math.log(x);
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 200;
  const EPS = 3e-14;
  const FPMIN = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1.0) < EPS) break;
  }
  return h;
}

function regularizedIncompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(a, b, x)) / a;
  }
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

export function studentTTwoTailedPValue(tStat: number, df: number): number {
  if (!Number.isFinite(tStat) || df <= 0) return 1;
  if (tStat === 0) return 1;
  const x = df / (df + tStat * tStat);
  return Math.min(1, Math.max(0, regularizedIncompleteBeta(x, df / 2, 0.5)));
}

export function studentTCriticalValue(df: number, alpha = 0.05): number {
  if (df <= 0) return 1.96;
  // Bisection on two-tailed p-value
  let lo = 0;
  let hi = 100;
  if (df === 1) hi = 2000;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const p = studentTTwoTailedPValue(mid, df);
    if (p > alpha) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) / 2;
}

// ============================================================================
// Descriptive Statistics
// ============================================================================

export function computeDescriptiveStats(values: number[], label: string): DescriptiveStats {
  const n = values.length;
  if (n === 0) {
    return {
      label,
      n: 0,
      mean: 0,
      median: 0,
      mode: 0,
      variance: 0,
      stdDev: 0,
      min: 0,
      max: 0,
      q1: 0,
      q3: 0,
    };
  }

  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;

  const quantile = (q: number) => {
    const pos = (sorted.length - 1) * q;
    const base = Math.floor(pos);
    const rest = pos - base;
    if (sorted[base + 1] !== undefined) {
      return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
    }
    return sorted[base];
  };

  const median = quantile(0.5);
  const q1 = quantile(0.25);
  const q3 = quantile(0.75);

  // Mode: bin continuous values to nearest integer (or $10 bucket for sparse continuous sales)
  const counts = new Map<number, number>();
  let modeVal = sorted[0];
  let maxFreq = 0;
  for (const v of values) {
    const rounded = Math.round(v);
    const freq = (counts.get(rounded) || 0) + 1;
    counts.set(rounded, freq);
    if (freq > maxFreq) {
      maxFreq = freq;
      modeVal = rounded;
    }
  }

  let sqDiffSum = 0;
  for (const v of values) {
    const d = v - mean;
    sqDiffSum += d * d;
  }
  const variance = n > 1 ? sqDiffSum / (n - 1) : 0;
  const stdDev = Math.sqrt(variance);

  return {
    label,
    n,
    mean,
    median,
    mode: modeVal,
    variance,
    stdDev,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    q1,
    q3,
  };
}

// ============================================================================
// Paired t-test (Store-level Treatment Before vs After)
// ============================================================================

export function computePairedTTest(data: CampaignRecord[]): PairedTTestResult {
  const treatmentRows = data.filter((r) => r.group === 'Treatment');
  const storeMap = new Map<
    string,
    { region: string; before: number[]; after: number[] }
  >();

  for (const r of treatmentRows) {
    let entry = storeMap.get(r.store_id);
    if (!entry) {
      entry = { region: r.region, before: [], after: [] };
      storeMap.set(r.store_id, entry);
    }
    if (r.period === 'Before') entry.before.push(r.sales);
    else entry.after.push(r.sales);
  }

  const storePairs: PairedTTestResult['storePairs'] = [];
  for (const [storeId, entry] of storeMap.entries()) {
    if (entry.before.length > 0 && entry.after.length > 0) {
      const beforeMean = entry.before.reduce((a, b) => a + b, 0) / entry.before.length;
      const afterMean = entry.after.reduce((a, b) => a + b, 0) / entry.after.length;
      storePairs.push({
        store_id: storeId,
        region: entry.region,
        beforeMean,
        afterMean,
        difference: afterMean - beforeMean,
        nBefore: entry.before.length,
        nAfter: entry.after.length,
      });
    }
  }

  storePairs.sort((a, b) => a.store_id.localeCompare(b.store_id));

  const nPairs = storePairs.length;
  const nullHypothesis = 'H0: mu_diff = 0 (No difference in mean daily sales before vs. after campaign among matched treatment stores)';
  const altHypothesis = 'H1: mu_diff != 0 (Mean daily sales changed significantly after campaign launch in treatment stores)';

  if (nPairs < 2) {
    return {
      nPairs,
      beforeMean: storePairs[0]?.beforeMean ?? 0,
      afterMean: storePairs[0]?.afterMean ?? 0,
      meanDifference: storePairs[0]?.difference ?? 0,
      stdDifference: 0,
      standardError: 0,
      tStatistic: 0,
      df: 0,
      pValue: 1,
      ciLower: 0,
      ciUpper: 0,
      cohensDz: 0,
      significant: false,
      storePairs,
      nullHypothesis,
      altHypothesis,
      interpretation: 'Insufficient matched treatment stores (minimum 2 stores with both Before and After records required).',
    };
  }

  const diffs = storePairs.map((p) => p.difference);
  const beforeMean = storePairs.reduce((a, p) => a + p.beforeMean, 0) / nPairs;
  const afterMean = storePairs.reduce((a, p) => a + p.afterMean, 0) / nPairs;
  const meanDifference = diffs.reduce((a, b) => a + b, 0) / nPairs;
  const varDiff =
    diffs.reduce((acc, d) => acc + (d - meanDifference) * (d - meanDifference), 0) / (nPairs - 1);
  const stdDifference = Math.sqrt(varDiff);
  const standardError = stdDifference / Math.sqrt(nPairs);
  const df = nPairs - 1;
  const tStatistic = standardError > 0 ? meanDifference / standardError : 0;
  const pValue = studentTTwoTailedPValue(tStatistic, df);
  const tCrit = studentTCriticalValue(df, 0.05);
  const ciLower = meanDifference - tCrit * standardError;
  const ciUpper = meanDifference + tCrit * standardError;
  const cohensDz = stdDifference > 0 ? meanDifference / stdDifference : 0;
  const significant = pValue < 0.05;

  const interpretation = significant
    ? `Statistically significant change (t(${df}) = ${tStatistic.toFixed(3)}, p = ${pValue < 0.0001 ? '< 0.0001' : pValue.toFixed(4)}). Treatment stores changed by ₹${meanDifference.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/day on average (95% CI: [₹${ciLower.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}, ₹${ciUpper.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}]). Note: A paired t-test alone captures both true campaign lift and any concurrent macro or seasonal shift.`
    : `No statistically significant before-after difference detected at alpha = 0.05 (t(${df}) = ${tStatistic.toFixed(3)}, p = ${pValue.toFixed(4)}).`;

  return {
    nPairs,
    beforeMean,
    afterMean,
    meanDifference,
    stdDifference,
    standardError,
    tStatistic,
    df,
    pValue,
    ciLower,
    ciUpper,
    cohensDz,
    significant,
    storePairs,
    nullHypothesis,
    altHypothesis,
    interpretation,
  };
}

// ============================================================================
// Linear Algebra & OLS with Store-Clustered Standard Errors (CR1)
// ============================================================================

function invertMatrix(mat: number[][]): number[][] | null {
  const n = mat.length;
  const aug = mat.map((row, i) => [
    ...row,
    ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  ]);

  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(aug[k][i]) > Math.abs(aug[maxRow][i])) {
        maxRow = k;
      }
    }
    const tmp = aug[i];
    aug[i] = aug[maxRow];
    aug[maxRow] = tmp;

    const pivot = aug[i][i];
    if (Math.abs(pivot) < 1e-12) return null;

    for (let j = 0; j < 2 * n; j++) {
      aug[i][j] /= pivot;
    }

    for (let k = 0; k < n; k++) {
      if (k !== i) {
        const factor = aug[k][i];
        for (let j = 0; j < 2 * n; j++) {
          aug[k][j] -= factor * aug[i][j];
        }
      }
    }
  }

  return aug.map((row) => row.slice(n));
}

interface OlsClusterResult {
  beta: number[];
  seUnadjusted: number[];
  seClustered: number[];
  rSquared: number;
  adjustedRSquared: number;
  nClusters: number;
}

function fitOlsClustered(
  X: number[][],
  y: number[],
  clusterIds: string[]
): OlsClusterResult | null {
  const n = X.length;
  const k = X[0]?.length ?? 0;
  if (n <= k || k === 0) return null;

  // Compute X'X and X'y
  const XtX: number[][] = Array.from({ length: k }, () => Array(k).fill(0));
  const Xty: number[] = Array(k).fill(0);

  for (let i = 0; i < n; i++) {
    const xi = X[i];
    const yi = y[i];
    for (let a = 0; a < k; a++) {
      Xty[a] += xi[a] * yi;
      for (let b = a; b < k; b++) {
        XtX[a][b] += xi[a] * xi[b];
      }
    }
  }
  for (let a = 0; a < k; a++) {
    for (let b = 0; b < a; b++) {
      XtX[a][b] = XtX[b][a];
    }
  }

  const XtXInv = invertMatrix(XtX);
  if (!XtXInv) return null;

  const beta: number[] = Array(k).fill(0);
  for (let a = 0; a < k; a++) {
    let sum = 0;
    for (let b = 0; b < k; b++) sum += XtXInv[a][b] * Xty[b];
    beta[a] = sum;
  }

  // Residuals & R^2
  const yMean = y.reduce((a, b) => a + b, 0) / n;
  let rss = 0;
  let tss = 0;
  const residuals = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    let yHat = 0;
    for (let a = 0; a < k; a++) yHat += X[i][a] * beta[a];
    const u = y[i] - yHat;
    residuals[i] = u;
    rss += u * u;
    tss += (y[i] - yMean) * (y[i] - yMean);
  }

  const sigma2 = rss / (n - k);
  const rSquared = tss > 0 ? Math.max(0, 1 - rss / tss) : 0;
  const adjustedRSquared =
    n > k + 1 && tss > 0 ? 1 - (1 - rSquared) * ((n - 1) / (n - k)) : rSquared;

  const seUnadjusted = Array.from({ length: k }, (_, a) =>
    Math.sqrt(Math.max(0, sigma2 * XtXInv[a][a]))
  );

  // Cluster score vectors s_g = sum_{i in g} x_i * u_i
  const clusterScores = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    const cid = clusterIds[i];
    let s = clusterScores.get(cid);
    if (!s) {
      s = Array(k).fill(0);
      clusterScores.set(cid, s);
    }
    const u = residuals[i];
    const xi = X[i];
    for (let a = 0; a < k; a++) {
      s[a] += xi[a] * u;
    }
  }

  const G = clusterScores.size;
  if (G < 2) {
    return {
      beta,
      seUnadjusted,
      seClustered: seUnadjusted,
      rSquared,
      adjustedRSquared,
      nClusters: G,
    };
  }

  // Meat matrix M = sum_g s_g * s_g'
  const meat: number[][] = Array.from({ length: k }, () => Array(k).fill(0));
  for (const s of clusterScores.values()) {
    for (let a = 0; a < k; a++) {
      for (let b = a; b < k; b++) {
        meat[a][b] += s[a] * s[b];
      }
    }
  }
  for (let a = 0; a < k; a++) {
    for (let b = 0; b < a; b++) {
      meat[a][b] = meat[b][a];
    }
  }

  // CR1 finite-sample correction matching statsmodels cov_type='cluster'
  const correction = (G / (G - 1)) * ((n - 1) / (n - k));

  // V_cluster = correction * XtXInv * meat * XtXInv
  const temp: number[][] = Array.from({ length: k }, () => Array(k).fill(0));
  for (let a = 0; a < k; a++) {
    for (let b = 0; b < k; b++) {
      let sum = 0;
      for (let c = 0; c < k; c++) sum += XtXInv[a][c] * meat[c][b];
      temp[a][b] = sum;
    }
  }

  const seClustered: number[] = Array(k).fill(0);
  for (let a = 0; a < k; a++) {
    let diag = 0;
    for (let c = 0; c < k; c++) diag += temp[a][c] * XtXInv[c][a];
    seClustered[a] = Math.sqrt(Math.max(0, correction * diag));
  }

  return {
    beta,
    seUnadjusted,
    seClustered,
    rSquared,
    adjustedRSquared,
    nClusters: G,
  };
}

// ============================================================================
// Difference-in-Differences (Algebraic + OLS + Store-Clustered SE)
// ============================================================================

export function computeDiD(data: CampaignRecord[]): DiDResult {
  const tb: number[] = [];
  const ta: number[] = [];
  const cb: number[] = [];
  const ca: number[] = [];

  for (const r of data) {
    if (r.group === 'Treatment' && r.period === 'Before') tb.push(r.sales);
    else if (r.group === 'Treatment' && r.period === 'After') ta.push(r.sales);
    else if (r.group === 'Control' && r.period === 'Before') cb.push(r.sales);
    else if (r.group === 'Control' && r.period === 'After') ca.push(r.sales);
  }

  const mean = (arr: number[]) => (arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
  const treatmentBeforeMean = mean(tb);
  const treatmentAfterMean = mean(ta);
  const controlBeforeMean = mean(cb);
  const controlAfterMean = mean(ca);
  const treatmentDiff = treatmentAfterMean - treatmentBeforeMean;
  const controlDiff = controlAfterMean - controlBeforeMean;
  const algebraicDiD = treatmentDiff - controlDiff;

  const emptyResult: DiDResult = {
    nObservations: data.length,
    nClusters: new Set(data.map((r) => r.store_id)).size,
    treatmentBeforeMean,
    treatmentAfterMean,
    controlBeforeMean,
    controlAfterMean,
    treatmentDiff,
    controlDiff,
    didEstimate: algebraicDiD,
    clusteredSE: 0,
    unadjustedSE: 0,
    tStatistic: 0,
    df: 0,
    pValue: 1,
    ciLower: algebraicDiD,
    ciUpper: algebraicDiD,
    rSquared: 0,
    adjustedRSquared: 0,
    significant: false,
    relativeLiftPct: treatmentBeforeMean > 0 ? (algebraicDiD / treatmentBeforeMean) * 100 : 0,
    coefficients: [],
    adjustedDiDEstimate: algebraicDiD,
    adjustedClusteredSE: 0,
    adjustedPValue: 1,
    adjustedCiLower: algebraicDiD,
    adjustedCiUpper: algebraicDiD,
  };

  if (tb.length === 0 || ta.length === 0 || cb.length === 0 || ca.length === 0) {
    return emptyResult;
  }

  const X: number[][] = [];
  const XAdj: number[][] = [];
  const y: number[] = [];
  const clusters: string[] = [];

  for (const r of data) {
    const treat = r.group === 'Treatment' ? 1 : 0;
    const post = r.period === 'After' ? 1 : 0;
    const interact = treat * post;
    X.push([1, treat, post, interact]);
    XAdj.push([1, treat, post, interact, r.discount_pct, r.customers]);
    y.push(r.sales);
    clusters.push(r.store_id);
  }

  const ols = fitOlsClustered(X, y, clusters);
  if (!ols) return emptyResult;

  const df = Math.max(1, ols.nClusters - 1);
  const tCrit = studentTCriticalValue(df, 0.05);
  const terms = ['Intercept', 'Treatment', 'Post', 'Treatment × Post (DiD)'];

  const coefficients: RegressionCoefficient[] = terms.map((term, idx) => {
    const est = ols.beta[idx];
    const seC = ols.seClustered[idx];
    const tStat = seC > 0 ? est / seC : 0;
    const pVal = studentTTwoTailedPValue(tStat, df);
    return {
      term,
      estimate: est,
      seUnadjusted: ols.seUnadjusted[idx],
      seClustered: seC,
      tStatistic: tStat,
      pValue: pVal,
      ciLower: est - tCrit * seC,
      ciUpper: est + tCrit * seC,
    };
  });

  const didCoef = coefficients[3];

  // Adjusted DiD model (controlling for discount_pct and customers)
  const olsAdj = fitOlsClustered(XAdj, y, clusters);
  const adjEst = olsAdj ? olsAdj.beta[3] : didCoef.estimate;
  const adjSE = olsAdj ? olsAdj.seClustered[3] : didCoef.seClustered;
  const adjT = adjSE > 0 ? adjEst / adjSE : 0;
  const adjP = studentTTwoTailedPValue(adjT, df);

  return {
    nObservations: data.length,
    nClusters: ols.nClusters,
    treatmentBeforeMean,
    treatmentAfterMean,
    controlBeforeMean,
    controlAfterMean,
    treatmentDiff,
    controlDiff,
    didEstimate: didCoef.estimate,
    clusteredSE: didCoef.seClustered,
    unadjustedSE: didCoef.seUnadjusted,
    tStatistic: didCoef.tStatistic,
    df,
    pValue: didCoef.pValue,
    ciLower: didCoef.ciLower,
    ciUpper: didCoef.ciUpper,
    rSquared: ols.rSquared,
    adjustedRSquared: ols.adjustedRSquared,
    significant: didCoef.pValue < 0.05,
    relativeLiftPct: treatmentBeforeMean > 0 ? (didCoef.estimate / treatmentBeforeMean) * 100 : 0,
    coefficients,
    adjustedDiDEstimate: adjEst,
    adjustedClusteredSE: adjSE,
    adjustedPValue: adjP,
    adjustedCiLower: adjEst - tCrit * adjSE,
    adjustedCiUpper: adjEst + tCrit * adjSE,
  };
}

// ============================================================================
// Store-Cluster Block Bootstrap Confidence Intervals
// ============================================================================

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeBootstrapDiD(
  data: CampaignRecord[],
  iterations = 400,
  seed = 42
): BootstrapResult {
  const treatStores = new Map<string, { beforeSum: number; beforeN: number; afterSum: number; afterN: number }>();
  const ctrlStores = new Map<string, { beforeSum: number; beforeN: number; afterSum: number; afterN: number }>();

  for (const r of data) {
    const target = r.group === 'Treatment' ? treatStores : ctrlStores;
    let s = target.get(r.store_id);
    if (!s) {
      s = { beforeSum: 0, beforeN: 0, afterSum: 0, afterN: 0 };
      target.set(r.store_id, s);
    }
    if (r.period === 'Before') {
      s.beforeSum += r.sales;
      s.beforeN++;
    } else {
      s.afterSum += r.sales;
      s.afterN++;
    }
  }

  const tList = Array.from(treatStores.values());
  const cList = Array.from(ctrlStores.values());

  if (tList.length === 0 || cList.length === 0) {
    return {
      iterations: 0,
      seed,
      estimateMean: 0,
      bootstrapSE: 0,
      ciLower: 0,
      ciUpper: 0,
      distribution: [],
    };
  }

  const rng = createRng(seed);
  const dist: number[] = [];

  for (let b = 0; b < iterations; b++) {
    let tbSum = 0;
    let tbN = 0;
    let taSum = 0;
    let taN = 0;
    for (let i = 0; i < tList.length; i++) {
      const picked = tList[Math.floor(rng() * tList.length)];
      tbSum += picked.beforeSum;
      tbN += picked.beforeN;
      taSum += picked.afterSum;
      taN += picked.afterN;
    }

    let cbSum = 0;
    let cbN = 0;
    let caSum = 0;
    let caN = 0;
    for (let i = 0; i < cList.length; i++) {
      const picked = cList[Math.floor(rng() * cList.length)];
      cbSum += picked.beforeSum;
      cbN += picked.beforeN;
      caSum += picked.afterSum;
      caN += picked.afterN;
    }

    if (tbN > 0 && taN > 0 && cbN > 0 && caN > 0) {
      const did = taSum / taN - tbSum / tbN - (caSum / caN - cbSum / cbN);
      dist.push(did);
    }
  }

  if (dist.length === 0) {
    return {
      iterations: 0,
      seed,
      estimateMean: 0,
      bootstrapSE: 0,
      ciLower: 0,
      ciUpper: 0,
      distribution: [],
    };
  }

  const sorted = [...dist].sort((a, b) => a - b);
  const mean = dist.reduce((a, b) => a + b, 0) / dist.length;
  const varB = dist.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / Math.max(1, dist.length - 1);
  const lowerIdx = Math.floor(0.025 * (sorted.length - 1));
  const upperIdx = Math.ceil(0.975 * (sorted.length - 1));

  return {
    iterations: dist.length,
    seed,
    estimateMean: mean,
    bootstrapSE: Math.sqrt(varB),
    ciLower: sorted[lowerIdx],
    ciUpper: sorted[upperIdx],
    distribution: dist,
  };
}

// ============================================================================
// Correlation Analysis (Pearson r + p-value & Spearman rho)
// ============================================================================

function pearsonCorrelation(x: number[], y: number[]): { r: number; pValue: number } {
  const n = x.length;
  if (n < 3) return { r: 0, pValue: 1 };
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  if (denom === 0) return { r: 0, pValue: 1 };
  const r = Math.max(-1, Math.min(1, num / denom));
  if (Math.abs(r) >= 0.999999999) return { r, pValue: 0 };
  const t = r * Math.sqrt((n - 2) / (1 - r * r));
  const pValue = studentTTwoTailedPValue(t, n - 2);
  return { r, pValue };
}

function rankArray(arr: number[]): number[] {
  const indexed = arr.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(arr.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) j++;
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[indexed[k].i] = avgRank;
    i = j + 1;
  }
  return ranks;
}

export function computeCorrelationMatrix(data: CampaignRecord[]): CorrelationPair[] {
  const sales = data.map((r) => r.sales);
  const customers = data.map((r) => r.customers);
  const discounts = data.map((r) => r.discount_pct);
  const treatFlag = data.map((r) => (r.group === 'Treatment' ? 1 : 0));

  const vars: Array<{ name: string; values: number[] }> = [
    { name: 'Sales (₹)', values: sales },
    { name: 'Customers', values: customers },
    { name: 'Discount (%)', values: discounts },
    { name: 'Treatment Indicator', values: treatFlag },
  ];

  const pairs: CorrelationPair[] = [];
  for (let i = 0; i < vars.length; i++) {
    for (let j = i + 1; j < vars.length; j++) {
      const p = pearsonCorrelation(vars[i].values, vars[j].values);
      const sp = pearsonCorrelation(rankArray(vars[i].values), rankArray(vars[j].values));
      pairs.push({
        varA: vars[i].name,
        varB: vars[j].name,
        pearsonR: p.r,
        pValue: p.pValue,
        spearmanRho: sp.r,
      });
    }
  }
  return pairs;
}

// ============================================================================
// Parallel-Trends Diagnostics & Seasonality Decomposition
// ============================================================================

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function computeParallelTrends(data: CampaignRecord[]): ParallelTrendsResult {
  const byDate = new Map<
    string,
    { period: 'Before' | 'After'; tVals: number[]; cVals: number[] }
  >();

  for (const r of data) {
    let bucket = byDate.get(r.date);
    if (!bucket) {
      bucket = { period: r.period, tVals: [], cVals: [] };
      byDate.set(r.date, bucket);
    }
    if (r.group === 'Treatment') bucket.tVals.push(r.sales);
    else bucket.cVals.push(r.sales);
  }

  const sortedDates = Array.from(byDate.keys()).sort();
  const dailySeries = sortedDates.map((date) => {
    const b = byDate.get(date)!;
    const tMean = b.tVals.length > 0 ? b.tVals.reduce((a, x) => a + x, 0) / b.tVals.length : 0;
    const cMean = b.cVals.length > 0 ? b.cVals.reduce((a, x) => a + x, 0) / b.cVals.length : 0;
    const tVar =
      b.tVals.length > 1
        ? b.tVals.reduce((a, x) => a + (x - tMean) ** 2, 0) / (b.tVals.length - 1)
        : 0;
    const cVar =
      b.cVals.length > 1
        ? b.cVals.reduce((a, x) => a + (x - cMean) ** 2, 0) / (b.cVals.length - 1)
        : 0;
    return {
      date,
      period: b.period,
      treatmentMean: tMean,
      controlMean: cMean,
      treatmentSE: b.tVals.length > 0 ? Math.sqrt(tVar / b.tVals.length) : 0,
      controlSE: b.cVals.length > 0 ? Math.sqrt(cVar / b.cVals.length) : 0,
    };
  });

  // Pre-period linear trend interaction test:
  // Y_it = a0 + a1*Treat_i + a2*t + a3*(Treat_i * t) + e_it (restricted to Before period)
  const beforeRows = data.filter((r) => r.period === 'Before');
  const uniqueBeforeDates = Array.from(new Set(beforeRows.map((r) => r.date))).sort();
  const dateIndexMap = new Map(uniqueBeforeDates.map((d, idx) => [d, idx]));

  let preTrendSlopeDiff = 0;
  let preTrendSE = 0;
  let preTrendTStat = 0;
  let preTrendPValue = 1;

  if (uniqueBeforeDates.length >= 3) {
    const X: number[][] = [];
    const y: number[] = [];
    const clusters: string[] = [];
    for (const r of beforeRows) {
      const tIdx = dateIndexMap.get(r.date) ?? 0;
      const treat = r.group === 'Treatment' ? 1 : 0;
      X.push([1, treat, tIdx, treat * tIdx]);
      y.push(r.sales);
      clusters.push(r.store_id);
    }
    const ols = fitOlsClustered(X, y, clusters);
    if (ols) {
      preTrendSlopeDiff = ols.beta[3];
      preTrendSE = ols.seClustered[3];
      const df = Math.max(1, ols.nClusters - 1);
      preTrendTStat = preTrendSE > 0 ? preTrendSlopeDiff / preTrendSE : 0;
      preTrendPValue = studentTTwoTailedPValue(preTrendTStat, df);
    }
  }

  // Day-of-week seasonality decomposition
  const dowBuckets = Array.from({ length: 7 }, () => ({
    tVals: [] as number[],
    cVals: [] as number[],
    allVals: [] as number[],
  }));

  for (const r of data) {
    const dow = new Date(`${r.date}T00:00:00Z`).getUTCDay();
    dowBuckets[dow].allVals.push(r.sales);
    if (r.group === 'Treatment') dowBuckets[dow].tVals.push(r.sales);
    else dowBuckets[dow].cVals.push(r.sales);
  }

  const grandMean =
    data.length > 0 ? data.reduce((a, r) => a + r.sales, 0) / data.length : 1;

  // Order Mon..Sun for business readability
  const order = [1, 2, 3, 4, 5, 6, 0];
  const seasonalityByWeekday = order.map((dowIdx) => {
    const b = dowBuckets[dowIdx];
    const tMean = b.tVals.length > 0 ? b.tVals.reduce((a, x) => a + x, 0) / b.tVals.length : 0;
    const cMean = b.cVals.length > 0 ? b.cVals.reduce((a, x) => a + x, 0) / b.cVals.length : 0;
    const allMean =
      b.allVals.length > 0 ? b.allVals.reduce((a, x) => a + x, 0) / b.allVals.length : 0;
    return {
      weekday: WEEKDAYS[dowIdx],
      weekdayIndex: dowIdx,
      treatmentMean: tMean,
      controlMean: cMean,
      overallIndex: grandMean > 0 ? (allMean / grandMean) * 100 : 100,
    };
  });

  return {
    preTrendSlopeDiff,
    preTrendSE,
    preTrendTStat,
    preTrendPValue,
    parallelTrendsSupported: preTrendPValue >= 0.05,
    dailySeries,
    seasonalityByWeekday,
  };
}
