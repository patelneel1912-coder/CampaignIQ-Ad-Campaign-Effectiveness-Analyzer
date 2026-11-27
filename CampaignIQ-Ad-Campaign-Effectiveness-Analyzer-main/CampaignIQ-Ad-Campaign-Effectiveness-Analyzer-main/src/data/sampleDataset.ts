import { CampaignRecord, GroupType, PeriodType, RawCampaignRow } from '../types/campaign';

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

const REGIONS = ['North', 'South', 'East', 'West'] as const;
const REGION_OFFSETS: Record<string, number> = {
  North: 260,
  South: -140,
  East: 120,
  West: -60,
};

interface CampaignConfig {
  name: string;
  startDate: string;
  preDays: number;
  postDays: number;
  trueLift: number;
  macroDrift: number;
  seed: number;
}

const CAMPAIGN_CONFIGS: CampaignConfig[] = [
  {
    name: 'Spring_Brand_Lift',
    startDate: '2026-02-02',
    preDays: 28,
    postDays: 28,
    trueLift: 435,
    macroDrift: 185,
    seed: 202601,
  },
  {
    name: 'Summer_Omnichannel_Push',
    startDate: '2026-04-06',
    preDays: 28,
    postDays: 28,
    trueLift: 620,
    macroDrift: 240,
    seed: 202602,
  },
];

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function getDayOfWeek(isoDate: string): number {
  return new Date(`${isoDate}T00:00:00Z`).getUTCDay(); // 0=Sun..6=Sat
}

export function generateSampleCampaignData(): CampaignRecord[] {
  const records: CampaignRecord[] = [];
  const totalStores = 24;

  for (const cfg of CAMPAIGN_CONFIGS) {
    const rng = mulberry32(cfg.seed);
    const storeEffects: Record<string, number> = {};
    const storeRegions: Record<string, string> = {};
    const storeGroups: Record<string, GroupType> = {};

    for (let s = 1; s <= totalStores; s++) {
      const storeId = `STR-${String(s).padStart(3, '0')}`;
      const region = REGIONS[(s - 1) % REGIONS.length];
      // Alternating assignment balanced across regions
      const group: GroupType = Math.floor((s - 1) / REGIONS.length) % 2 === 0 ? 'Treatment' : 'Control';
      storeRegions[storeId] = region;
      storeGroups[storeId] = group;
      storeEffects[storeId] = normalRandom(rng) * 190 + (group === 'Treatment' ? 95 : 0);
    }

    const totalDays = cfg.preDays + cfg.postDays;
    for (let dayIdx = 0; dayIdx < totalDays; dayIdx++) {
      const dateStr = addDays(cfg.startDate, dayIdx);
      const period: PeriodType = dayIdx < cfg.preDays ? 'Before' : 'After';
      const dow = getDayOfWeek(dateStr);
      // Weekend uplift + subtle midweek pattern
      const weekdayFactor =
        dow === 5 ? 320 : dow === 6 ? 510 : dow === 0 ? 410 : dow === 1 ? -140 : 0;
      const smoothSeasonality = Math.sin((2 * Math.PI * dayIdx) / 14) * 95;
      const macroEffect = period === 'After' ? cfg.macroDrift : 0;

      for (let s = 1; s <= totalStores; s++) {
        const storeId = `STR-${String(s).padStart(3, '0')}`;
        const region = storeRegions[storeId];
        const group = storeGroups[storeId];
        const regionBias = REGION_OFFSETS[region];

        // Occasional promotional discount (slightly correlated with sales)
        const promoRoll = rng();
        const discountPct =
          promoRoll > 0.72
            ? Number((5 + rng() * 15).toFixed(1))
            : promoRoll > 0.48
              ? Number((2 + rng() * 5).toFixed(1))
              : 0;

        // Regional heterogeneity in lift for richer campaign comparison
        const regionLiftMultiplier =
          region === 'North' ? 1.15 : region === 'East' ? 1.05 : region === 'West' ? 0.92 : 0.85;
        const treatmentLift =
          group === 'Treatment' && period === 'After' ? cfg.trueLift * regionLiftMultiplier : 0;

        const baseSales = 3400 + regionBias + storeEffects[storeId];
        const discountBoost = discountPct * 18.5;
        const noise = normalRandom(rng) * 185;

        const sales = Math.max(
          800,
          Number((baseSales + weekdayFactor + smoothSeasonality + macroEffect + discountBoost + treatmentLift + noise).toFixed(2))
        );

        // Customers scale naturally with sales + discount + noise
        const avgBasket = 24.5 - discountPct * 0.12 + normalRandom(rng) * 1.1;
        const customers = Math.max(25, Math.round(sales / Math.max(12, avgBasket)));

        records.push({
          store_id: storeId,
          region,
          date: dateStr,
          group,
          period,
          campaign: cfg.name,
          sales,
          customers,
          discount_pct: discountPct,
        });
      }
    }
  }

  return records;
}

/**
 * Generates a synthetic dataset with intentional quality defects (missing values,
 * duplicates, negative sales, out-of-range discounts, casing drift) so users can
 * test the Dataset Management validation and reviewable cleaning pipeline.
 */
export function generateMessyDemoRows(): RawCampaignRow[] {
  const clean = generateSampleCampaignData().slice(0, 360);
  const raw: RawCampaignRow[] = clean.map((r) => ({ ...r }));

  // Inject duplicate rows
  raw.push({ ...clean[12] });
  raw.push({ ...clean[44] });
  raw.push({ ...clean[88] });

  // Inject missing values
  raw[5].sales = null;
  raw[19].customers = '';
  raw[33].discount_pct = null;
  raw[71].region = '';

  // Inject negative/invalid values
  raw[14].sales = -420.5;
  raw[28].customers = -12;
  raw[52].discount_pct = 135;

  // Inject inconsistent casing
  raw[9].group = 'treatment';
  raw[10].period = 'after';
  raw[21].group = 'CONTROL';

  return raw;
}
