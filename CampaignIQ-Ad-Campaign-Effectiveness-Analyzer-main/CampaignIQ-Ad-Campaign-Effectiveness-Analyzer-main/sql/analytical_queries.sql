-- CampaignIQ Analytical SQL Queries

-- Query 1: Group-by-Period Mean Sales, Customers & Discount Summary
SELECT
    cs.assigned_group AS store_group,
    sa.period,
    COUNT(*) AS observations,
    COUNT(DISTINCT sa.store_id) AS store_count,
    ROUND(AVG(sa.sales), 2) AS mean_sales,
    ROUND(STDDEV_SAMP(sa.sales), 2) AS std_sales,
    ROUND(AVG(sa.customers), 1) AS mean_customers,
    ROUND(AVG(sa.discount_pct), 2) AS mean_discount_pct
FROM Sales sa
JOIN Campaign_Stores cs
    ON sa.campaign_id = cs.campaign_id AND sa.store_id = cs.store_id
GROUP BY cs.assigned_group, sa.period
ORDER BY cs.assigned_group DESC, sa.period ASC;

-- Query 2: SQL Difference-in-Differences (DiD) Lift Calculation by Campaign
SELECT
    c.campaign_name,
    ROUND(AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'Before' THEN sa.sales END), 2) AS treat_before,
    ROUND(AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'After' THEN sa.sales END), 2) AS treat_after,
    ROUND(AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'Before' THEN sa.sales END), 2) AS ctrl_before,
    ROUND(AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'After' THEN sa.sales END), 2) AS ctrl_after,
    ROUND(
        (AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'After' THEN sa.sales END)
       - AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'Before' THEN sa.sales END))
      - (AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'After' THEN sa.sales END)
       - AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'Before' THEN sa.sales END)),
        2
    ) AS did_lift_estimate
FROM Sales sa
JOIN Campaigns c ON sa.campaign_id = c.campaign_id
JOIN Campaign_Stores cs ON sa.campaign_id = cs.campaign_id AND sa.store_id = cs.store_id
GROUP BY c.campaign_id, c.campaign_name
ORDER BY did_lift_estimate DESC;

-- Query 3: Regional DiD Heterogeneity Breakdown
SELECT
    st.region,
    COUNT(DISTINCT st.store_id) AS stores,
    ROUND(AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'After' THEN sa.sales END)
        - AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'Before' THEN sa.sales END), 2) AS treat_change,
    ROUND(AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'After' THEN sa.sales END)
        - AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'Before' THEN sa.sales END), 2) AS ctrl_change,
    ROUND(
        (AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'After' THEN sa.sales END)
       - AVG(CASE WHEN cs.assigned_group = 'Treatment' AND sa.period = 'Before' THEN sa.sales END))
      - (AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'After' THEN sa.sales END)
       - AVG(CASE WHEN cs.assigned_group = 'Control' AND sa.period = 'Before' THEN sa.sales END)),
        2
    ) AS regional_did_lift
FROM Sales sa
JOIN Stores st ON sa.store_id = st.store_id
JOIN Campaign_Stores cs ON sa.campaign_id = cs.campaign_id AND sa.store_id = cs.store_id
GROUP BY st.region
ORDER BY regional_did_lift DESC;

-- Query 4: Store-Level Paired Before-vs-After Ranking (Treatment Group)
SELECT
    st.store_id,
    st.region,
    ROUND(AVG(CASE WHEN sa.period = 'Before' THEN sa.sales END), 2) AS before_mean,
    ROUND(AVG(CASE WHEN sa.period = 'After' THEN sa.sales END), 2) AS after_mean,
    ROUND(
        AVG(CASE WHEN sa.period = 'After' THEN sa.sales END)
      - AVG(CASE WHEN sa.period = 'Before' THEN sa.sales END),
        2
    ) AS paired_difference
FROM Sales sa
JOIN Stores st ON sa.store_id = st.store_id
JOIN Campaign_Stores cs ON sa.campaign_id = cs.campaign_id AND sa.store_id = cs.store_id
WHERE cs.assigned_group = 'Treatment'
GROUP BY st.store_id, st.region
ORDER BY paired_difference DESC;

-- Query 5: Promotional Discount Confounding Check
SELECT
    CASE
        WHEN sa.discount_pct = 0 THEN '0% (No Promo)'
        WHEN sa.discount_pct <= 7 THEN '1-7% (Light Promo)'
        ELSE '> 7% (Heavy Promo)'
    END AS discount_tier,
    cs.assigned_group,
    COUNT(*) AS observations,
    ROUND(AVG(sa.sales), 2) AS mean_sales,
    ROUND(AVG(sa.customers), 1) AS mean_customers
FROM Sales sa
JOIN Campaign_Stores cs ON sa.campaign_id = cs.campaign_id AND sa.store_id = cs.store_id
GROUP BY discount_tier, cs.assigned_group
ORDER BY discount_tier, cs.assigned_group DESC;

-- Query 6: Recent Analysis Audit Log
SELECT
    analysis_id,
    created_at,
    dataset_name,
    campaign_filter,
    n_stores,
    did_estimate,
    did_p_value,
    ci_lower,
    ci_upper,
    source_mode
FROM Analysis_History
ORDER BY created_at DESC
LIMIT 25;
