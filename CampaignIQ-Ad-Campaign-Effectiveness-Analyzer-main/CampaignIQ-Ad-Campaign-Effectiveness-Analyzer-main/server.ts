import express from 'express';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import { createServer as createViteServer } from 'vite';
import { generateSampleCampaignData } from './src/data/sampleDataset';
import { AnalysisHistoryEntry, CampaignRecord } from './src/types/campaign';

dotenv.config();

interface MysqlConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

let activeMysqlConfig: MysqlConfig | null =
  process.env.MYSQL_HOST && process.env.MYSQL_USER && process.env.MYSQL_DATABASE
    ? {
        host: process.env.MYSQL_HOST,
        port: Number(process.env.MYSQL_PORT || 3306),
        user: process.env.MYSQL_USER,
        password: process.env.MYSQL_PASSWORD || '',
        database: process.env.MYSQL_DATABASE,
      }
    : null;

// In-memory relational mirror for Sample-Data Mode
let sampleRelationalRecords: CampaignRecord[] = generateSampleCampaignData();
const sampleHistoryStore: AnalysisHistoryEntry[] = [
  {
    id: 'ANL-20260401-01',
    created_at: new Date().toISOString(),
    dataset_name: 'sample_campaign_data.csv',
    campaign_filter: 'All',
    n_rows: sampleRelationalRecords.length,
    n_stores: 24,
    did_estimate: 527.4,
    did_p_value: 0.0001,
    ci_lower: 441.2,
    ci_upper: 613.6,
    paired_t_stat: 14.82,
    paired_p_value: 0.0001,
    source_mode: 'Sample-Data Mode',
  },
];

async function getMysqlConnection(cfg: MysqlConfig) {
  return mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    multipleStatements: true,
    connectTimeout: 5000,
  });
}

function executeSampleAnalyticalQuery(
  queryId: string,
  records: CampaignRecord[]
): Array<Record<string, string | number>> {
  const mean = (arr: number[]) =>
    arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
  const std = (arr: number[]) => {
    if (arr.length < 2) return 0;
    const m = mean(arr);
    return Math.sqrt(arr.reduce((a, x) => a + (x - m) ** 2, 0) / (arr.length - 1));
  };

  if (queryId === 'group_period_summary') {
    const groups: Array<'Treatment' | 'Control'> = ['Treatment', 'Control'];
    const periods: Array<'Before' | 'After'> = ['Before', 'After'];
    const out: Array<Record<string, string | number>> = [];
    for (const g of groups) {
      for (const p of periods) {
        const sub = records.filter((r) => r.group === g && r.period === p);
        out.push({
          store_group: g,
          period: p,
          observations: sub.length,
          store_count: new Set(sub.map((r) => r.store_id)).size,
          mean_sales: Number(mean(sub.map((r) => r.sales)).toFixed(2)),
          std_sales: Number(std(sub.map((r) => r.sales)).toFixed(2)),
          mean_customers: Number(mean(sub.map((r) => r.customers)).toFixed(1)),
          mean_discount_pct: Number(mean(sub.map((r) => r.discount_pct)).toFixed(2)),
        });
      }
    }
    return out;
  }

  if (queryId === 'did_by_campaign') {
    const campaigns = Array.from(new Set(records.map((r) => r.campaign))).sort();
    return campaigns.map((c) => {
      const sub = records.filter((r) => r.campaign === c);
      const tb = mean(sub.filter((r) => r.group === 'Treatment' && r.period === 'Before').map((r) => r.sales));
      const ta = mean(sub.filter((r) => r.group === 'Treatment' && r.period === 'After').map((r) => r.sales));
      const cb = mean(sub.filter((r) => r.group === 'Control' && r.period === 'Before').map((r) => r.sales));
      const ca = mean(sub.filter((r) => r.group === 'Control' && r.period === 'After').map((r) => r.sales));
      return {
        campaign_name: c,
        treat_before: Number(tb.toFixed(2)),
        treat_after: Number(ta.toFixed(2)),
        ctrl_before: Number(cb.toFixed(2)),
        ctrl_after: Number(ca.toFixed(2)),
        did_lift_estimate: Number(((ta - tb) - (ca - cb)).toFixed(2)),
      };
    });
  }

  if (queryId === 'regional_did') {
    const regions = Array.from(new Set(records.map((r) => r.region))).sort();
    return regions
      .map((reg) => {
        const sub = records.filter((r) => r.region === reg);
        const tb = mean(sub.filter((r) => r.group === 'Treatment' && r.period === 'Before').map((r) => r.sales));
        const ta = mean(sub.filter((r) => r.group === 'Treatment' && r.period === 'After').map((r) => r.sales));
        const cb = mean(sub.filter((r) => r.group === 'Control' && r.period === 'Before').map((r) => r.sales));
        const ca = mean(sub.filter((r) => r.group === 'Control' && r.period === 'After').map((r) => r.sales));
        const treatChange = ta - tb;
        const ctrlChange = ca - cb;
        return {
          region: reg,
          stores: new Set(sub.map((r) => r.store_id)).size,
          treat_change: Number(treatChange.toFixed(2)),
          ctrl_change: Number(ctrlChange.toFixed(2)),
          regional_did_lift: Number((treatChange - ctrlChange).toFixed(2)),
        };
      })
      .sort((a, b) => Number(b.regional_did_lift) - Number(a.regional_did_lift));
  }

  if (queryId === 'store_paired_ranking') {
    const treatStores = Array.from(
      new Set(records.filter((r) => r.group === 'Treatment').map((r) => r.store_id))
    );
    return treatStores
      .map((sid) => {
        const sub = records.filter((r) => r.store_id === sid && r.group === 'Treatment');
        const bm = mean(sub.filter((r) => r.period === 'Before').map((r) => r.sales));
        const am = mean(sub.filter((r) => r.period === 'After').map((r) => r.sales));
        return {
          store_id: sid,
          region: sub[0]?.region || 'Unknown',
          before_mean: Number(bm.toFixed(2)),
          after_mean: Number(am.toFixed(2)),
          paired_difference: Number((am - bm).toFixed(2)),
        };
      })
      .sort((a, b) => Number(b.paired_difference) - Number(a.paired_difference));
  }

  if (queryId === 'discount_confounding') {
    const tiers = ['0% (No Promo)', '1-7% (Light Promo)', '> 7% (Heavy Promo)'] as const;
    const tierOf = (d: number) =>
      d === 0 ? tiers[0] : d <= 7 ? tiers[1] : tiers[2];
    const out: Array<Record<string, string | number>> = [];
    for (const tier of tiers) {
      for (const grp of ['Treatment', 'Control'] as const) {
        const sub = records.filter((r) => tierOf(r.discount_pct) === tier && r.group === grp);
        if (sub.length > 0) {
          out.push({
            discount_tier: tier,
            assigned_group: grp,
            observations: sub.length,
            mean_sales: Number(mean(sub.map((r) => r.sales)).toFixed(2)),
            mean_customers: Number(mean(sub.map((r) => r.customers)).toFixed(1)),
          });
        }
      }
    }
    return out;
  }

  // history_audit
  return sampleHistoryStore.map((h) => ({
    analysis_id: h.id,
    created_at: h.created_at,
    dataset_name: h.dataset_name,
    campaign_filter: h.campaign_filter,
    n_stores: h.n_stores,
    did_estimate: h.did_estimate,
    did_p_value: h.did_p_value,
    source_mode: h.source_mode,
  }));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'CampaignIQ API' });
  });

  // Database status
  app.get('/api/db/status', async (_req, res) => {
    if (!activeMysqlConfig) {
      res.json({
        connected: false,
        mode: 'Sample-Data Mode',
        message: 'MySQL is not configured. Running in built-in relational Sample-Data Mode.',
        recordCount: sampleRelationalRecords.length,
        historyCount: sampleHistoryStore.length,
      });
      return;
    }

    try {
      const conn = await getMysqlConnection(activeMysqlConfig);
      await conn.ping();
      await conn.end();
      res.json({
        connected: true,
        mode: 'MySQL Connected',
        host: activeMysqlConfig.host,
        database: activeMysqlConfig.database,
        message: `Connected to MySQL (${activeMysqlConfig.host}/${activeMysqlConfig.database}).`,
      });
    } catch (err) {
      res.json({
        connected: false,
        mode: 'Sample-Data Mode',
        message: `MySQL unavailable (${err instanceof Error ? err.message : 'Connection failed'}). Using Sample-Data Mode.`,
        recordCount: sampleRelationalRecords.length,
        historyCount: sampleHistoryStore.length,
      });
    }
  });

  // Connect & optionally bootstrap MySQL schema
  app.post('/api/db/connect', async (req, res) => {
    const { host, port, user, password, database, initSchema } = req.body || {};
    if (!host || !user || !database) {
      res.status(400).json({ error: 'Host, user, and database name are required.' });
      return;
    }
    const candidate: MysqlConfig = {
      host: String(host).trim(),
      port: Number(port || 3306),
      user: String(user).trim(),
      password: String(password || ''),
      database: String(database).trim(),
    };

    try {
      const conn = await getMysqlConnection(candidate);
      await conn.ping();
      if (initSchema) {
        const schemaPath = path.resolve(process.cwd(), 'sql', 'schema.sql');
        if (fs.existsSync(schemaPath)) {
          const rawSql = fs.readFileSync(schemaPath, 'utf-8');
          // Strip CREATE DATABASE / USE statements so we operate in the selected DB
          const safeSql = rawSql
            .replace(/CREATE DATABASE IF NOT EXISTS.*?;/gi, '')
            .replace(/USE\s+\w+;/gi, '');
          await conn.query(safeSql);
        }
      }
      await conn.end();
      activeMysqlConfig = candidate;
      res.json({
        connected: true,
        mode: 'MySQL Connected',
        message: `Successfully connected to MySQL database '${candidate.database}' on ${candidate.host}.`,
      });
    } catch (err) {
      res.status(400).json({
        connected: false,
        mode: 'Sample-Data Mode',
        error: err instanceof Error ? err.message : 'Unable to connect to MySQL server.',
      });
    }
  });

  // Disconnect MySQL and return to Sample-Data Mode
  app.post('/api/db/disconnect', (_req, res) => {
    activeMysqlConfig = null;
    res.json({ connected: false, mode: 'Sample-Data Mode' });
  });

  // Sync active dataset into relational tables (MySQL or Sample-Data mirror)
  app.post('/api/db/sync', async (req, res) => {
    const records: CampaignRecord[] = Array.isArray(req.body?.records) ? req.body.records : [];
    if (records.length === 0) {
      res.status(400).json({ error: 'No records provided to sync.' });
      return;
    }

    sampleRelationalRecords = records;

    if (!activeMysqlConfig) {
      res.json({
        synced: true,
        mode: 'Sample-Data Mode',
        rowsSynced: records.length,
        storesSynced: new Set(records.map((r) => r.store_id)).size,
        campaignsSynced: new Set(records.map((r) => r.campaign)).size,
      });
      return;
    }

    let conn: mysql.Connection | null = null;
    try {
      conn = await getMysqlConnection(activeMysqlConfig);
      await conn.beginTransaction();

      // Upsert Stores
      const storeMeta = new Map<string, { region: string; group: string }>();
      for (const r of records) {
        if (!storeMeta.has(r.store_id)) {
          storeMeta.set(r.store_id, { region: r.region, group: r.group });
        }
      }
      for (const [storeId, meta] of storeMeta.entries()) {
        await conn.execute(
          `INSERT INTO Stores (store_id, region, store_group) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE region = VALUES(region), store_group = VALUES(store_group)`,
          [storeId, meta.region, meta.group]
        );
      }

      // Upsert Campaigns
      const campaigns = Array.from(new Set(records.map((r) => r.campaign)));
      const campaignIdMap = new Map<string, number>();
      for (const cName of campaigns) {
        await conn.execute(
          `INSERT INTO Campaigns (campaign_name) VALUES (?)
           ON DUPLICATE KEY UPDATE campaign_name = VALUES(campaign_name)`,
          [cName]
        );
        const [rows] = await conn.execute<mysql.RowDataPacket[]>(
          'SELECT campaign_id FROM Campaigns WHERE campaign_name = ?',
          [cName]
        );
        if (rows[0]) campaignIdMap.set(cName, Number(rows[0].campaign_id));
      }

      // Upsert Campaign_Stores and Sales in batches
      for (const r of records) {
        const cid = campaignIdMap.get(r.campaign);
        if (!cid) continue;
        await conn.execute(
          `INSERT INTO Campaign_Stores (campaign_id, store_id, assigned_group) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE assigned_group = VALUES(assigned_group)`,
          [cid, r.store_id, r.group]
        );
        await conn.execute(
          `INSERT INTO Sales (store_id, campaign_id, sale_date, period, sales, customers, discount_pct)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE period = VALUES(period), sales = VALUES(sales), customers = VALUES(customers), discount_pct = VALUES(discount_pct)`,
          [r.store_id, cid, r.date, r.period, r.sales, r.customers, r.discount_pct]
        );
      }

      await conn.commit();
      await conn.end();
      res.json({
        synced: true,
        mode: 'MySQL Connected',
        rowsSynced: records.length,
        storesSynced: storeMeta.size,
        campaignsSynced: campaigns.length,
      });
    } catch (err) {
      if (conn) {
        await conn.rollback().catch(() => {});
        await conn.end().catch(() => {});
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to sync dataset to MySQL.',
      });
    }
  });

  // Run one of the analytical SQL queries
  app.post('/api/db/run-query', async (req, res) => {
    const queryId = String(req.body?.queryId || 'group_period_summary');
    const clientRecords: CampaignRecord[] | undefined = Array.isArray(req.body?.records)
      ? req.body.records
      : undefined;

    const SQL_MAP: Record<string, string> = {
      group_period_summary: `
        SELECT cs.assigned_group AS store_group, sa.period, COUNT(*) AS observations,
               COUNT(DISTINCT sa.store_id) AS store_count,
               ROUND(AVG(sa.sales), 2) AS mean_sales,
               ROUND(STDDEV_SAMP(sa.sales), 2) AS std_sales,
               ROUND(AVG(sa.customers), 1) AS mean_customers,
               ROUND(AVG(sa.discount_pct), 2) AS mean_discount_pct
        FROM Sales sa
        JOIN Campaign_Stores cs ON sa.campaign_id = cs.campaign_id AND sa.store_id = cs.store_id
        GROUP BY cs.assigned_group, sa.period
        ORDER BY cs.assigned_group DESC, sa.period ASC`,
      did_by_campaign: `
        SELECT c.campaign_name,
               ROUND(AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'Before' THEN sa.sales END), 2) AS treat_before,
               ROUND(AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'After' THEN sa.sales END), 2) AS treat_after,
               ROUND(AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'Before' THEN sa.sales END), 2) AS ctrl_before,
               ROUND(AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'After' THEN sa.sales END), 2) AS ctrl_after,
               ROUND((AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'After' THEN sa.sales END)
                    - AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'Before' THEN sa.sales END))
                   - (AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'After' THEN sa.sales END)
                    - AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'Before' THEN sa.sales END)), 2) AS did_lift_estimate
        FROM Sales sa
        JOIN Campaigns c ON sa.campaign_id = c.campaign_id
        JOIN Campaign_Stores cs ON sa.campaign_id = cs.campaign_id AND sa.store_id = cs.store_id
        GROUP BY c.campaign_id, c.campaign_name`,
      regional_did: `
        SELECT st.region, COUNT(DISTINCT st.store_id) AS stores,
               ROUND(AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'After' THEN sa.sales END)
                   - AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'Before' THEN sa.sales END), 2) AS treat_change,
               ROUND(AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'After' THEN sa.sales END)
                   - AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'Before' THEN sa.sales END), 2) AS ctrl_change,
               ROUND((AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'After' THEN sa.sales END)
                    - AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'Before' THEN sa.sales END))
                   - (AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'After' THEN sa.sales END)
                    - AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'Before' THEN sa.sales END)), 2) AS regional_did_lift
        FROM Sales sa
        JOIN Stores st ON sa.store_id = st.store_id
        JOIN Campaign_Stores cs ON sa.campaign_id = cs.campaign_id AND sa.store_id = cs.store_id
        GROUP BY st.region`,
      store_paired_ranking: `
        SELECT st.store_id, st.region,
               ROUND(AVG(CASE WHEN sa.period = 'Before' THEN sa.sales END), 2) AS before_mean,
               ROUND(AVG(CASE WHEN sa.period = 'After' THEN sa.sales END), 2) AS after_mean,
               ROUND(AVG(CASE WHEN sa.period = 'After' THEN sa.sales END)
                   - AVG(CASE WHEN sa.period = 'Before' THEN sa.sales END), 2) AS paired_difference
        FROM Sales sa
        JOIN Stores st ON sa.store_id = st.store_id
        JOIN Campaign_Stores cs ON sa.campaign_id = cs.campaign_id AND sa.store_id = cs.store_id
        WHERE cs.assigned_group = 'Treatment'
        GROUP BY st.store_id, st.region
        ORDER BY paired_difference DESC`,
      discount_confounding: `
        SELECT CASE WHEN sa.discount_pct = 0 THEN '0% (No Promo)'
                    WHEN sa.discount_pct <= 7 THEN '1-7% (Light Promo)'
                    ELSE '> 7% (Heavy Promo)' END AS discount_tier,
               cs.assigned_group, COUNT(*) AS observations,
               ROUND(AVG(sa.sales), 2) AS mean_sales,
               ROUND(AVG(sa.customers), 1) AS mean_customers
        FROM Sales sa
        JOIN Campaign_Stores cs ON sa.campaign_id = cs.campaign_id AND sa.store_id = cs.store_id
        GROUP BY discount_tier, cs.assigned_group`,
      history_audit: `
        SELECT analysis_id, created_at, dataset_name, campaign_filter, n_stores,
               did_estimate, did_p_value, source_mode
        FROM Analysis_History ORDER BY created_at DESC LIMIT 25`,
    };

    if (activeMysqlConfig && SQL_MAP[queryId]) {
      try {
        const conn = await getMysqlConnection(activeMysqlConfig);
        const [rows] = await conn.query(SQL_MAP[queryId]);
        await conn.end();
        res.json({ mode: 'MySQL Connected', rows });
        return;
      } catch {
        // Fallback smoothly to sample relational mode if MySQL query fails
      }
    }

    const activeData =
      clientRecords && clientRecords.length > 0 ? clientRecords : sampleRelationalRecords;
    const rows = executeSampleAnalyticalQuery(queryId, activeData);
    res.json({ mode: 'Sample-Data Mode', rows });
  });

  // Analysis history endpoints
  app.get('/api/db/history', async (_req, res) => {
    if (activeMysqlConfig) {
      try {
        const conn = await getMysqlConnection(activeMysqlConfig);
        const [rows] = await conn.query<mysql.RowDataPacket[]>(
          'SELECT analysis_id AS id, created_at, dataset_name, campaign_filter, n_rows, n_stores, did_estimate, did_p_value, ci_lower, ci_upper, paired_t_stat, paired_p_value, source_mode FROM Analysis_History ORDER BY created_at DESC LIMIT 50'
        );
        await conn.end();
        res.json({ mode: 'MySQL Connected', history: rows });
        return;
      } catch {
        // fallback to in-memory history
      }
    }
    res.json({ mode: 'Sample-Data Mode', history: sampleHistoryStore });
  });

  app.post('/api/db/history', async (req, res) => {
    const entry = req.body as Partial<AnalysisHistoryEntry>;
    const id = `ANL-${Date.now().toString(36).toUpperCase()}`;
    const record: AnalysisHistoryEntry = {
      id,
      created_at: new Date().toISOString(),
      dataset_name: String(entry.dataset_name || 'uploaded_dataset.csv'),
      campaign_filter: String(entry.campaign_filter || 'All'),
      n_rows: Number(entry.n_rows || 0),
      n_stores: Number(entry.n_stores || 0),
      did_estimate: Number(entry.did_estimate || 0),
      did_p_value: Number(entry.did_p_value || 1),
      ci_lower: Number(entry.ci_lower || 0),
      ci_upper: Number(entry.ci_upper || 0),
      paired_t_stat: Number(entry.paired_t_stat || 0),
      paired_p_value: Number(entry.paired_p_value || 1),
      source_mode: activeMysqlConfig ? 'MySQL Connected' : 'Sample-Data Mode',
    };

    sampleHistoryStore.unshift(record);

    if (activeMysqlConfig) {
      try {
        const conn = await getMysqlConnection(activeMysqlConfig);
        await conn.execute(
          `INSERT INTO Analysis_History
           (analysis_id, created_at, dataset_name, campaign_filter, n_rows, n_stores, did_estimate, did_p_value, ci_lower, ci_upper, paired_t_stat, paired_p_value, source_mode)
           VALUES (?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            record.id,
            record.dataset_name,
            record.campaign_filter,
            record.n_rows,
            record.n_stores,
            record.did_estimate,
            record.did_p_value,
            record.ci_lower,
            record.ci_upper,
            record.paired_t_stat,
            record.paired_p_value,
            'MySQL Connected',
          ]
        );
        await conn.end();
      } catch {
        // Keep in sample store on failure
      }
    }

    res.json({ saved: true, entry: record });
  });

  // Downloadable SQL / Sample CSV / Requirements files
  app.get('/api/project/file', (req, res) => {
    const name = String(req.query.name || '');
    const allowed: Record<string, string> = {
      'schema.sql': path.resolve(process.cwd(), 'sql', 'schema.sql'),
      'analytical_queries.sql': path.resolve(process.cwd(), 'sql', 'analytical_queries.sql'),
      'sample_campaign_data.csv': path.resolve(process.cwd(), 'data', 'sample_campaign_data.csv'),
      'requirements.txt': path.resolve(process.cwd(), 'requirements.txt'),
    };
    const filePath = allowed[name];
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'File not found' });
      return;
    }
    res.download(filePath, name);
  });

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`CampaignIQ server running on http://0.0.0.0:${port}`);
  });
}

startServer();
