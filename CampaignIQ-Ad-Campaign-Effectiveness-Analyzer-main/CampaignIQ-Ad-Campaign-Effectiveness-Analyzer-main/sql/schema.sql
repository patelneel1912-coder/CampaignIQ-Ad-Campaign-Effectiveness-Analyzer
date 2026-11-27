-- CampaignIQ Relational Database Schema (MySQL 8.0+)
-- Entities: Stores, Campaigns, Campaign_Stores, Sales, Analysis_History

CREATE DATABASE IF NOT EXISTS campaigniq;
USE campaigniq;

CREATE TABLE IF NOT EXISTS Stores (
    store_id VARCHAR(32) NOT NULL,
    region VARCHAR(64) NOT NULL,
    store_group ENUM('Treatment', 'Control') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (store_id),
    INDEX idx_stores_region (region),
    INDEX idx_stores_group (store_group)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Campaigns (
    campaign_id INT AUTO_INCREMENT,
    campaign_name VARCHAR(128) NOT NULL UNIQUE,
    start_date DATE NULL,
    end_date DATE NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (campaign_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Campaign_Stores (
    campaign_id INT NOT NULL,
    store_id VARCHAR(32) NOT NULL,
    assigned_group ENUM('Treatment', 'Control') NOT NULL,
    PRIMARY KEY (campaign_id, store_id),
    CONSTRAINT fk_cs_campaign FOREIGN KEY (campaign_id)
        REFERENCES Campaigns(campaign_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_cs_store FOREIGN KEY (store_id)
        REFERENCES Stores(store_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Sales (
    sale_id BIGINT AUTO_INCREMENT,
    store_id VARCHAR(32) NOT NULL,
    campaign_id INT NOT NULL,
    sale_date DATE NOT NULL,
    period ENUM('Before', 'After') NOT NULL,
    sales DECIMAL(12, 2) NOT NULL,
    customers INT NOT NULL,
    discount_pct DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    PRIMARY KEY (sale_id),
    UNIQUE KEY uq_sales_store_date_campaign (store_id, sale_date, campaign_id),
    INDEX idx_sales_date (sale_date),
    INDEX idx_sales_period (period),
    CONSTRAINT fk_sales_store FOREIGN KEY (store_id)
        REFERENCES Stores(store_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_sales_campaign FOREIGN KEY (campaign_id)
        REFERENCES Campaigns(campaign_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Analysis_History (
    analysis_id VARCHAR(64) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    dataset_name VARCHAR(128) NOT NULL,
    campaign_filter VARCHAR(128) NOT NULL,
    n_rows INT NOT NULL,
    n_stores INT NOT NULL,
    did_estimate DECIMAL(12, 4) NOT NULL,
    did_p_value DECIMAL(10, 6) NOT NULL,
    ci_lower DECIMAL(12, 4) NOT NULL,
    ci_upper DECIMAL(12, 4) NOT NULL,
    paired_t_stat DECIMAL(10, 4) NOT NULL,
    paired_p_value DECIMAL(10, 6) NOT NULL,
    source_mode VARCHAR(32) NOT NULL DEFAULT 'MySQL Connected',
    PRIMARY KEY (analysis_id),
    INDEX idx_history_created (created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
