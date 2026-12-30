-- ==============================================================================
-- Pulse Dashboard - BigQuery Pre-aggregated Summary Tables
-- Dataset: pulse_summary
-- ==============================================================================

-- 1. Daily Active Users Summary
CREATE TABLE IF NOT EXISTS `pulse_summary.daily_active_users` (
  day DATE,
  platform STRING,
  app_version STRING,
  country STRING,
  users INT64,
  new_users INT64,
  sessions INT64
)
PARTITION BY day
CLUSTER BY platform, app_version;

-- Daily MERGE query for DAU
MERGE `pulse_summary.daily_active_users` T
USING (
  SELECT
    PARSE_DATE('%Y%m%d', event_date) as day,
    platform,
    app_info.version as app_version,
    geo.country as country,
    COUNT(DISTINCT user_pseudo_id) as users,
    COUNT(DISTINCT CASE WHEN event_name = 'first_open' THEN user_pseudo_id END) as new_users,
    COUNT(DISTINCT (SELECT value.int_value FROM UNNEST(event_params) WHERE key = 'ga_session_id')) as sessions
  FROM `analytics_*.events_*`
  WHERE _TABLE_SUFFIX = FORMAT_DATE('%Y%m%d', DATE_SUB(CURRENT_DATE(), INTERVAL 1 DAY))
  GROUP BY 1, 2, 3, 4
) S
ON T.day = S.day AND T.platform = S.platform AND T.app_version = S.app_version AND T.country = S.country
WHEN MATCHED THEN
  UPDATE SET users = S.users, new_users = S.new_users, sessions = S.sessions
WHEN NOT MATCHED THEN
  INSERT (day, platform, app_version, country, users, new_users, sessions)
  VALUES (S.day, S.platform, S.app_version, S.country, S.users, S.new_users, S.sessions);

-- 2. Daily Events Summary
CREATE TABLE IF NOT EXISTS `pulse_summary.daily_events` (
  day DATE,
  event_name STRING,
  screen STRING,
  events INT64,
  users INT64
)
PARTITION BY day
CLUSTER BY event_name;

-- 3. Daily Crashes Summary (Crashlytics)
CREATE TABLE IF NOT EXISTS `pulse_summary.daily_crashes` (
  day DATE,
  issue_id STRING,
  app_version STRING,
  error_type STRING,
  events INT64,
  installations INT64
)
PARTITION BY day
CLUSTER BY issue_id;
