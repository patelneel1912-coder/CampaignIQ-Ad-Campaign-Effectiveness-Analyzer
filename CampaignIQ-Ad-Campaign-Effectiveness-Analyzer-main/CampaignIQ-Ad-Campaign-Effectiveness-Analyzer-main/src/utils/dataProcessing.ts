import Papa from 'papaparse';
import {
  CampaignRecord,
  CleaningOptions,
  CleaningReport,
  DashboardFilters,
  DataQualitySummary,
  GroupType,
  PeriodType,
  RawCampaignRow,
  ValidationIssue,
} from '../types/campaign';

export const REQUIRED_COLUMNS = [
  'store_id',
  'region',
  'date',
  'group',
  'period',
  'campaign',
  'sales',
  'customers',
  'discount_pct',
] as const;

export function parseCsvFile(file: File): Promise<{ rows: RawCampaignRow[]; headers: string[] }> {
  return new Promise((resolve, reject) => {
    Papa.parse<RawCampaignRow>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim().toLowerCase(),
      complete: (results) => {
        if (results.errors && results.errors.length > 0 && results.data.length === 0) {
          reject(new Error(results.errors[0].message || 'Failed to parse CSV file.'));
          return;
        }
        const headers = results.meta.fields ? results.meta.fields.map((f) => f.trim().toLowerCase()) : [];
        resolve({ rows: results.data, headers });
      },
      error: (err) => reject(err),
    });
  });
}

function isValidIsoDate(val: unknown): boolean {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const d = new Date(`${trimmed}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === trimmed;
}

function parseNumeric(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = typeof val === 'number' ? val : Number(String(val).trim());
  return Number.isFinite(num) ? num : null;
}

function normalizeGroup(val: unknown): GroupType | null {
  if (typeof val !== 'string') return null;
  const lower = val.trim().toLowerCase();
  if (lower === 'treatment' || lower === 'treat' || lower === 'test') return 'Treatment';
  if (lower === 'control' || lower === 'ctrl') return 'Control';
  return null;
}

function normalizePeriod(val: unknown): PeriodType | null {
  if (typeof val !== 'string') return null;
  const lower = val.trim().toLowerCase();
  if (lower === 'before' || lower === 'pre') return 'Before';
  if (lower === 'after' || lower === 'post') return 'After';
  return null;
}

export function validateDataset(rows: RawCampaignRow[], headers?: string[]): DataQualitySummary {
  const detectedHeaders =
    headers && headers.length > 0
      ? headers
      : rows.length > 0
        ? Object.keys(rows[0]).map((k) => k.trim().toLowerCase())
        : [];

  const missingColumns = REQUIRED_COLUMNS.filter((col) => !detectedHeaders.includes(col));
  const extraColumns = detectedHeaders.filter(
    (col) => !(REQUIRED_COLUMNS as readonly string[]).includes(col)
  );
  const isValidSchema = missingColumns.length === 0;

  const missingValuesByColumn: Record<string, number> = {};
  for (const col of REQUIRED_COLUMNS) {
    missingValuesByColumn[col] = 0;
  }

  const issues: ValidationIssue[] = [];
  const seenKeys = new Set<string>();
  let duplicateCount = 0;
  let invalidValueCount = 0;
  let validRows = 0;

  rows.forEach((raw, idx) => {
    let rowHasError = false;

    for (const col of REQUIRED_COLUMNS) {
      const val = (raw as Record<string, unknown>)[col];
      if (val === null || val === undefined || String(val).trim() === '') {
        missingValuesByColumn[col] = (missingValuesByColumn[col] || 0) + 1;
        rowHasError = true;
        if (issues.length < 150) {
          issues.push({
            rowIndex: idx + 1,
            column: col,
            issueType: 'missing',
            message: `Missing value in '${col}'`,
            rawValue: val,
          });
        }
      }
    }

    if (raw.date !== undefined && raw.date !== null && String(raw.date).trim() !== '' && !isValidIsoDate(String(raw.date))) {
      rowHasError = true;
      invalidValueCount++;
      if (issues.length < 150) {
        issues.push({
          rowIndex: idx + 1,
          column: 'date',
          issueType: 'type',
          message: 'Date must follow YYYY-MM-DD format',
          rawValue: raw.date,
        });
      }
    }

    const sales = parseNumeric(raw.sales);
    if (raw.sales !== null && raw.sales !== undefined && String(raw.sales).trim() !== '') {
      if (sales === null || sales < 0) {
        rowHasError = true;
        invalidValueCount++;
        if (issues.length < 150) {
          issues.push({
            rowIndex: idx + 1,
            column: 'sales',
            issueType: sales === null ? 'type' : 'invalid_value',
            message: sales === null ? 'Sales must be numeric' : 'Sales cannot be negative',
            rawValue: raw.sales,
          });
        }
      }
    }

    const customers = parseNumeric(raw.customers);
    if (raw.customers !== null && raw.customers !== undefined && String(raw.customers).trim() !== '') {
      if (customers === null || customers < 0) {
        rowHasError = true;
        invalidValueCount++;
        if (issues.length < 150) {
          issues.push({
            rowIndex: idx + 1,
            column: 'customers',
            issueType: customers === null ? 'type' : 'invalid_value',
            message: customers === null ? 'Customers must be numeric' : 'Customers cannot be negative',
            rawValue: raw.customers,
          });
        }
      }
    }

    const discount = parseNumeric(raw.discount_pct);
    if (raw.discount_pct !== null && raw.discount_pct !== undefined && String(raw.discount_pct).trim() !== '') {
      if (discount === null || discount < 0 || discount > 100) {
        rowHasError = true;
        invalidValueCount++;
        if (issues.length < 150) {
          issues.push({
            rowIndex: idx + 1,
            column: 'discount_pct',
            issueType: discount === null ? 'type' : 'invalid_value',
            message: discount === null ? 'Discount % must be numeric' : 'Discount % must be between 0 and 100',
            rawValue: raw.discount_pct,
          });
        }
      }
    }

    if (raw.group !== null && raw.group !== undefined && String(raw.group).trim() !== '') {
      const exactGroup = String(raw.group).trim();
      const normGroup = normalizeGroup(raw.group);
      if (!normGroup || exactGroup !== normGroup) {
        rowHasError = true;
        invalidValueCount++;
        if (issues.length < 150) {
          issues.push({
            rowIndex: idx + 1,
            column: 'group',
            issueType: 'invalid_value',
            message: normGroup
              ? `Non-standard casing '${exactGroup}' (expected '${normGroup}')`
              : `Invalid group '${exactGroup}' (expected Treatment or Control)`,
            rawValue: raw.group,
          });
        }
      }
    }

    if (raw.period !== null && raw.period !== undefined && String(raw.period).trim() !== '') {
      const exactPeriod = String(raw.period).trim();
      const normPeriod = normalizePeriod(raw.period);
      if (!normPeriod || exactPeriod !== normPeriod) {
        rowHasError = true;
        invalidValueCount++;
        if (issues.length < 150) {
          issues.push({
            rowIndex: idx + 1,
            column: 'period',
            issueType: 'invalid_value',
            message: normPeriod
              ? `Non-standard casing '${exactPeriod}' (expected '${normPeriod}')`
              : `Invalid period '${exactPeriod}' (expected Before or After)`,
            rawValue: raw.period,
          });
        }
      }
    }

    const key = `${String(raw.store_id ?? '').trim()}|${String(raw.date ?? '').trim()}|${String(raw.campaign ?? '').trim()}`;
    if (seenKeys.has(key)) {
      duplicateCount++;
      rowHasError = true;
      if (issues.length < 150) {
        issues.push({
          rowIndex: idx + 1,
          column: 'store_id, date, campaign',
          issueType: 'duplicate',
          message: `Duplicate record for ${key}`,
          rawValue: key,
        });
      }
    } else {
      seenKeys.add(key);
    }

    if (!rowHasError) validRows++;
  });

  return {
    totalRows: rows.length,
    validRows,
    missingColumns,
    extraColumns,
    missingValuesByColumn,
    duplicateCount,
    invalidValueCount,
    issues,
    isValidSchema,
  };
}

function medianOf(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function cleanDataset(
  rows: RawCampaignRow[],
  options: CleaningOptions
): { cleaned: CampaignRecord[]; report: CleaningReport } {
  const validSales: number[] = [];
  const validCustomers: number[] = [];
  const validDiscounts: number[] = [];

  for (const r of rows) {
    const s = parseNumeric(r.sales);
    const c = parseNumeric(r.customers);
    const d = parseNumeric(r.discount_pct);
    if (s !== null && s >= 0) validSales.push(s);
    if (c !== null && c >= 0) validCustomers.push(c);
    if (d !== null && d >= 0 && d <= 100) validDiscounts.push(d);
  }

  const medianSales = Number(medianOf(validSales).toFixed(2));
  const medianCustomers = Math.round(medianOf(validCustomers));
  const medianDiscount = Number(medianOf(validDiscounts).toFixed(1));

  const seenKeys = new Set<string>();
  const cleaned: CampaignRecord[] = [];

  let duplicatesRemoved = 0;
  let rowsDroppedMissingOrInvalid = 0;
  let valuesImputed = 0;
  let discountsClamped = 0;
  let labelsNormalized = 0;

  for (const raw of rows) {
    const storeId = String(raw.store_id ?? '').trim();
    let region = String(raw.region ?? '').trim();
    const date = String(raw.date ?? '').trim();
    const campaign = String(raw.campaign ?? '').trim() || 'Default_Campaign';

    if (!storeId || !isValidIsoDate(date)) {
      rowsDroppedMissingOrInvalid++;
      continue;
    }

    if (!region) {
      if (options.handleMissing === 'impute_median') {
        region = 'Unspecified';
        valuesImputed++;
      } else {
        rowsDroppedMissingOrInvalid++;
        continue;
      }
    }

    const rawGroupStr = String(raw.group ?? '').trim();
    const normGroup = normalizeGroup(rawGroupStr);
    let group: GroupType | null = null;
    if (normGroup) {
      if (rawGroupStr !== normGroup) {
        if (options.normalizeLabels) {
          group = normGroup;
          labelsNormalized++;
        } else {
          rowsDroppedMissingOrInvalid++;
          continue;
        }
      } else {
        group = normGroup;
      }
    } else {
      rowsDroppedMissingOrInvalid++;
      continue;
    }

    const rawPeriodStr = String(raw.period ?? '').trim();
    const normPeriod = normalizePeriod(rawPeriodStr);
    let period: PeriodType | null = null;
    if (normPeriod) {
      if (rawPeriodStr !== normPeriod) {
        if (options.normalizeLabels) {
          period = normPeriod;
          labelsNormalized++;
        } else {
          rowsDroppedMissingOrInvalid++;
          continue;
        }
      } else {
        period = normPeriod;
      }
    } else {
      rowsDroppedMissingOrInvalid++;
      continue;
    }

    let sales = parseNumeric(raw.sales);
    if (sales === null) {
      if (options.handleMissing === 'impute_median') {
        sales = medianSales;
        valuesImputed++;
      } else {
        rowsDroppedMissingOrInvalid++;
        continue;
      }
    } else if (sales < 0) {
      if (options.dropNegativeSalesOrCustomers) {
        rowsDroppedMissingOrInvalid++;
        continue;
      } else {
        sales = Math.abs(sales);
      }
    }

    let customers = parseNumeric(raw.customers);
    if (customers === null) {
      if (options.handleMissing === 'impute_median') {
        customers = medianCustomers;
        valuesImputed++;
      } else {
        rowsDroppedMissingOrInvalid++;
        continue;
      }
    } else if (customers < 0) {
      if (options.dropNegativeSalesOrCustomers) {
        rowsDroppedMissingOrInvalid++;
        continue;
      } else {
        customers = Math.abs(Math.round(customers));
      }
    } else {
      customers = Math.round(customers);
    }

    let discountPct = parseNumeric(raw.discount_pct);
    if (discountPct === null) {
      if (options.handleMissing === 'impute_median') {
        discountPct = medianDiscount;
        valuesImputed++;
      } else {
        rowsDroppedMissingOrInvalid++;
        continue;
      }
    } else if (discountPct < 0 || discountPct > 100) {
      if (options.clampDiscounts) {
        discountPct = Math.min(100, Math.max(0, discountPct));
        discountsClamped++;
      } else {
        rowsDroppedMissingOrInvalid++;
        continue;
      }
    }

    const key = `${storeId}|${date}|${campaign}`;
    if (seenKeys.has(key)) {
      if (options.dropDuplicates) {
        duplicatesRemoved++;
        continue;
      }
    } else {
      seenKeys.add(key);
    }

    cleaned.push({
      store_id: storeId,
      region,
      date,
      group,
      period,
      campaign,
      sales: Number(sales.toFixed(2)),
      customers,
      discount_pct: Number(discountPct.toFixed(2)),
    });
  }

  return {
    cleaned,
    report: {
      originalCount: rows.length,
      cleanedCount: cleaned.length,
      duplicatesRemoved,
      rowsDroppedMissingOrInvalid,
      valuesImputed,
      discountsClamped,
      labelsNormalized,
    },
  };
}

export function getFilterBounds(data: CampaignRecord[]): {
  minDate: string;
  maxDate: string;
  regions: string[];
  campaigns: string[];
} {
  if (data.length === 0) {
    return { minDate: '', maxDate: '', regions: [], campaigns: [] };
  }
  let minDate = data[0].date;
  let maxDate = data[0].date;
  const regionSet = new Set<string>();
  const campaignSet = new Set<string>();

  for (const r of data) {
    if (r.date < minDate) minDate = r.date;
    if (r.date > maxDate) maxDate = r.date;
    regionSet.add(r.region);
    campaignSet.add(r.campaign);
  }

  return {
    minDate,
    maxDate,
    regions: Array.from(regionSet).sort(),
    campaigns: Array.from(campaignSet).sort(),
  };
}

export function applyDashboardFilters(
  data: CampaignRecord[],
  filters: DashboardFilters
): CampaignRecord[] {
  return data.filter((r) => {
    if (filters.startDate && r.date < filters.startDate) return false;
    if (filters.endDate && r.date > filters.endDate) return false;
    if (filters.regions.length > 0 && !filters.regions.includes(r.region)) return false;
    if (filters.groups.length > 0 && !filters.groups.includes(r.group)) return false;
    if (filters.campaign !== 'All' && r.campaign !== filters.campaign) return false;
    return true;
  });
}
