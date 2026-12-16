/**
 * Shared SQLite database schema and versioned migrations
 * for Swasthya Saathi Phone-Only Offline Mode.
 */

export const CURRENT_SCHEMA_VERSION = 3;

export interface SchemaMigration {
  version: number;
  name: string;
  statements: string[];
}

export const SCHEMA_MIGRATIONS: SchemaMigration[] = [
  {
    version: 1,
    name: 'initial_offline_schema',
    statements: [
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );`,

      `CREATE TABLE IF NOT EXISTS asha (
        asha_id TEXT PRIMARY KEY,
        asha_name TEXT NOT NULL,
        villages_json TEXT NOT NULL,
        households_count INTEGER NOT NULL,
        members_count INTEGER NOT NULL
      );`,

      `CREATE TABLE IF NOT EXISTS asha_credentials (
        asha_id TEXT PRIMARY KEY,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        hash_algorithm TEXT NOT NULL,
        iterations INTEGER NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        provisioned_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (asha_id) REFERENCES asha(asha_id) ON DELETE CASCADE
      );`,

      `CREATE TABLE IF NOT EXISTS household (
        household_id TEXT PRIMARY KEY,
        house_no TEXT NOT NULL,
        village TEXT NOT NULL,
        asha_id TEXT NOT NULL,
        head_member_id TEXT NOT NULL,
        head_name TEXT NOT NULL,
        members_count INTEGER NOT NULL,
        FOREIGN KEY (asha_id) REFERENCES asha(asha_id)
      );`,

      `CREATE INDEX IF NOT EXISTS idx_household_asha_village ON household(asha_id, village);`,

      `CREATE TABLE IF NOT EXISTS member (
        member_id TEXT PRIMARY KEY,
        household_id TEXT NOT NULL,
        village TEXT NOT NULL,
        asha_id TEXT NOT NULL,
        name TEXT NOT NULL,
        relation TEXT NOT NULL,
        sex TEXT NOT NULL,
        dob TEXT,
        age_days INTEGER,
        pregnant TEXT,
        lmp_date TEXT,
        edd TEXT,
        anc_visits_count INTEGER NOT NULL,
        last_anc_bp TEXT,
        last_hb_gdl REAL,
        td_booster_eligible TEXT,
        td_doses_json TEXT NOT NULL,
        place_of_delivery TEXT,
        birth_weight_kg REAL,
        hbnc_visits_done_json TEXT NOT NULL,
        child_vaccines_json TEXT NOT NULL,
        last_muac_cm REAL,
        last_muac_date TEXT,
        bilateral_pitting_oedema TEXT,
        ncd_condition TEXT,
        last_bp_check_date TEXT,
        last_bp_reading TEXT,
        last_sugar_check_date TEXT,
        last_rbs_mg_dl REAL,
        raw_json TEXT NOT NULL,
        FOREIGN KEY (household_id) REFERENCES household(household_id),
        FOREIGN KEY (asha_id) REFERENCES asha(asha_id)
      );`,

      `CREATE INDEX IF NOT EXISTS idx_member_household ON member(household_id);`,
      `CREATE INDEX IF NOT EXISTS idx_member_asha ON member(asha_id);`,

      `CREATE TABLE IF NOT EXISTS visit (
        visit_key TEXT PRIMARY KEY,
        member_id TEXT NOT NULL,
        member_name TEXT NOT NULL,
        household_id TEXT NOT NULL,
        house_no TEXT NOT NULL,
        village TEXT NOT NULL,
        asha_id TEXT NOT NULL,
        due_item TEXT NOT NULL,
        priority INTEGER NOT NULL CHECK (priority IN (1, 2, 3)),
        status TEXT NOT NULL CHECK (status IN ('overdue', 'due_today', 'due_this_week')),
        due_date TEXT,
        is_high_risk INTEGER NOT NULL,
        source_section TEXT NOT NULL,
        rule_id TEXT NOT NULL,
        UNIQUE(member_id, due_item),
        FOREIGN KEY (member_id) REFERENCES member(member_id),
        FOREIGN KEY (household_id) REFERENCES household(household_id),
        FOREIGN KEY (asha_id) REFERENCES asha(asha_id)
      );`,

      `CREATE INDEX IF NOT EXISTS idx_visit_asha_priority ON visit(asha_id, priority, village);`,
      `CREATE INDEX IF NOT EXISTS idx_visit_household ON visit(household_id);`,

      `CREATE TABLE IF NOT EXISTS visit_completion (
        completion_id TEXT PRIMARY KEY,
        visit_key TEXT NOT NULL UNIQUE,
        member_id TEXT NOT NULL,
        due_item TEXT NOT NULL,
        asha_id TEXT NOT NULL,
        completed_at TEXT NOT NULL,
        notes TEXT,
        UNIQUE(member_id, due_item),
        FOREIGN KEY (visit_key) REFERENCES visit(visit_key),
        FOREIGN KEY (member_id) REFERENCES member(member_id),
        FOREIGN KEY (asha_id) REFERENCES asha(asha_id)
      );`,

      `CREATE INDEX IF NOT EXISTS idx_visit_completion_asha ON visit_completion(asha_id);`,

      `CREATE TABLE IF NOT EXISTS alert_acknowledgement (
        alert_id TEXT PRIMARY KEY,
        asha_id TEXT NOT NULL,
        member_id TEXT,
        household_id TEXT,
        status TEXT NOT NULL CHECK (status IN ('open', 'acknowledged', 'referred', 'resolved')),
        source_section TEXT,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        severity TEXT NOT NULL,
        trigger_source TEXT NOT NULL,
        recommended_action TEXT,
        recorded_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        updated_by_asha_id TEXT NOT NULL
      );`,

      `CREATE INDEX IF NOT EXISTS idx_alert_ack_asha ON alert_acknowledgement(asha_id, status);`,

        `CREATE TABLE IF NOT EXISTS data_package_metadata (
        package_id TEXT PRIMARY KEY,
        package_version TEXT NOT NULL,
        schema_version INTEGER NOT NULL,
        reference_date TEXT NOT NULL,
        generated_at TEXT NOT NULL,
        imported_at TEXT NOT NULL,
        source_checksum TEXT NOT NULL,
        ashas_count INTEGER NOT NULL,
        households_count INTEGER NOT NULL,
        members_count INTEGER NOT NULL,
        visits_count INTEGER NOT NULL,
        vis_protocol_json TEXT NOT NULL
      );`,
    ],
  },
  {
    version: 2,
    name: 'dynamic_operational_date_recalc',
    statements: [
      `ALTER TABLE member ADD COLUMN raw_register_json TEXT;`,
      `ALTER TABLE data_package_metadata ADD COLUMN vis_markdown TEXT;`,
      `ALTER TABLE data_package_metadata ADD COLUMN last_evaluated_date TEXT;`,
    ],
  },
  {
    version: 3,
    name: 'offline_notes_and_sync_queue',
    statements: [
      `CREATE TABLE IF NOT EXISTS followup_note (
        note_id TEXT PRIMARY KEY,
        asha_id TEXT NOT NULL,
        household_id TEXT NOT NULL,
        member_id TEXT,
        note_text TEXT NOT NULL,
        note_language TEXT NOT NULL DEFAULT 'en',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (asha_id) REFERENCES asha(asha_id),
        FOREIGN KEY (household_id) REFERENCES household(household_id)
      );`,
      `CREATE INDEX IF NOT EXISTS idx_followup_note_hh ON followup_note(household_id, member_id);`,
      `CREATE INDEX IF NOT EXISTS idx_followup_note_asha ON followup_note(asha_id, created_at);`,
      `CREATE TABLE IF NOT EXISTS sync_queue (
        operation_id TEXT PRIMARY KEY,
        operation_type TEXT NOT NULL CHECK (operation_type IN ('visit_completion', 'alert_status_update', 'followup_note')),
        entity_key TEXT NOT NULL,
        asha_id TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending', 'syncing', 'synced', 'failed', 'conflict')),
        retry_count INTEGER NOT NULL DEFAULT 0,
        next_retry_at TEXT,
        last_error TEXT,
        conflict_detail TEXT,
        server_ack_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        synced_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_sync_queue_status ON sync_queue(status, next_retry_at);`,
      `CREATE INDEX IF NOT EXISTS idx_sync_queue_asha ON sync_queue(asha_id, status);`,
    ],
  },
];
