import { CampaignRecord, SimulationOutput, SimulationParams } from '../types/campaign';
import { computeDiD } from './statsEngine';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalRandom(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

function simulateSinglePanel(params: SimulationParams, seedOffset = 0): CampaignRecord[] {
  const rng = mulberry32(params.seed + seedOffset * 7919);
  const records: CampaignRecord[] = [];
  const totalDays = params.preDays + params.postDays;
  const totalStores = params.nTreatmentStores + params.nControlStores;

  const storeEffects: number[] = [];
  for (let s = 0; s < totalStores; s++) {
    const isTreat = s < params.nTreatmentStores;
    // Slight baseline level difference between groups (handled by DiD!)
    storeEffects.push(normalRandom(rng) * 160 + (isTreat ? 110 : 0));
  }

  const baseDate = new Date('2026-01-01T00:00:00Z');
  for (let d = 0; d < totalDays; d++) {
    const dt = new Date(baseDate.getTime() + d * 86400000);
    const dateStr = dt.toISOString().slice(0, 10);
    const period = d < params.preDays ? 'Before' : 'After';
    const seasonality = Math.sin((2 * Math.PI * d) / 7) * params.seasonalityAmplitude;
    const macroShift = period === 'After' ? params.macroTrendShift : 0;

    for (let s = 0; s < totalStores; s++) {
      const isTreat = s < params.nTreatmentStores;
      const lift = isTreat && period === 'After' ? params.trueEffect : 0;
      const sales = Math.max(
        50,
        params.baselineSales +
          storeEffects[s] +
          seasonality +
          macroShift +
          lift +
          normalRandom(rng) * params.noiseStd
      );

      records.push({
        store_id: `SIM-${String(s + 1).padStart(3, '0')}`,
        region: 'Simulated',
        date: dateStr,
        group: isTreat ? 'Treatment' : 'Control',
        period,
        campaign: 'Simulated_Campaign',
        sales: Number(sales.toFixed(2)),
        customers: Math.max(10, Math.round(sales / 25)),
        discount_pct: 0,
      });
    }
  }

  return records;
}

export function runCampaignSimulation(params: SimulationParams): SimulationOutput {
  const records = simulateSinglePanel(params, 0);
  const did = computeDiD(records);

  // Build daily trajectory with counterfactual (what Treatment would have been without campaign)
  const byDate = new Map<string, { t: number[]; c: number[]; period: 'Before' | 'After' }>();
  for (const r of records) {
    let bucket = byDate.get(r.date);
    if (!bucket) {
      bucket = { t: [], c: [], period: r.period };
      byDate.set(r.date, bucket);
    }
    if (r.group === 'Treatment') bucket.t.push(r.sales);
    else bucket.c.push(r.sales);
  }

  const sortedDates = Array.from(byDate.keys()).sort();
  const baselineGap = did.treatmentBeforeMean - did.controlBeforeMean;

  const dailySeries = sortedDates.map((d, idx) => {
    const b = byDate.get(d)!;
    const tMean = b.t.reduce((a, x) => a + x, 0) / b.t.length;
    const cMean = b.c.reduce((a, x) => a + x, 0) / b.c.length;
    return {
      day: idx + 1,
      period: b.period,
      treatmentMean: tMean,
      controlMean: cMean,
      counterfactualTreatment: b.period === 'After' ? cMean + baselineGap : tMean,
    };
  });

  // 20-run Monte Carlo experiment validation (Theory vs Experiment)
  const monteCarloSummary: SimulationOutput['monteCarloSummary'] = [];
  let coveredCount = 0;
  const runs = 20;
  for (let run = 1; run <= runs; run++) {
    const runRecords = simulateSinglePanel(params, run);
    const runDid = computeDiD(runRecords);
    const covered =
      params.trueEffect >= runDid.ciLower && params.trueEffect <= runDid.ciUpper;
    if (covered) coveredCount++;
    monteCarloSummary.push({
      run,
      naiveEstimate: runDid.treatmentDiff,
      didEstimate: runDid.didEstimate,
      ciLower: runDid.ciLower,
      ciUpper: runDid.ciUpper,
      covered,
    });
  }

  return {
    params,
    trueEffect: params.trueEffect,
    naiveEstimate: did.treatmentDiff,
    naiveError: did.treatmentDiff - params.trueEffect,
    didEstimate: did.didEstimate,
    didClusteredSE: did.clusteredSE,
    didPValue: did.pValue,
    didCiLower: did.ciLower,
    didCiUpper: did.ciUpper,
    didError: did.didEstimate - params.trueEffect,
    ciCoversTrueEffect:
      params.trueEffect >= did.ciLower && params.trueEffect <= did.ciUpper,
    dailySeries,
    monteCarloSummary,
    empiricalCoverageRate: (coveredCount / runs) * 100,
  };
}
