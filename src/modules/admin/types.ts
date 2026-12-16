export type FieldType =
  | "text"
  | "slug"
  | "markdown"
  | "textarea"
  | "select"
  | "json"
  | "image"
  | "number"
  | "boolean"
  | "date";

export interface SelectOption {
  label: string;
  value: string;
  badgeTone?: "neutral" | "success" | "warning" | "danger" | "info";
}

export interface AdminColumnConfig {
  /** Exact column name in the Supabase Postgres table */
  key: string;
  /** Human-readable label shown in table headers and form fields */
  label: string;
  /** Field input/display type */
  type: FieldType;
  /** Show this column in the main DataTable */
  showInTable?: boolean;
  /** Allow editing this column in the Create/Edit drawer */
  editable?: boolean;
  /** Allow sorting by this column in the DataTable */
  sortable?: boolean;
  /** Mark as required in form validation */
  required?: boolean;
  /** Placeholder text for form inputs */
  placeholder?: string;
  /** Helper text shown under the form field */
  helperText?: string;
  /** Default value when creating a new record */
  defaultValue?: unknown;
  /** Options for 'select' fields */
  options?: SelectOption[];
  /** For 'slug' fields: automatically generate from another field (e.g. 'title') */
  slugFrom?: string;
}

export interface AdminTableConfig {
  /** Exact Supabase table name */
  name: string;
  /** Plural display name in sidebar and headers */
  label: string;
  /** Singular display name for buttons like "New Item" */
  singularLabel: string;
  /** Short description shown below the table title */
  description: string;
  /** Primary key column (default: 'id') */
  primaryKey?: string;
  /** Columns used for text search (ilike) */
  searchFields: string[];
  /** Column key used for status filter pills (e.g. 'status') */
  statusField?: string;
  /** Column key used for category filter dropdown (e.g. 'category') */
  categoryField?: string;
  /** Default sort order */
  defaultSort: {
    column: string;
    ascending: boolean;
  };
  /** Column definitions */
  columns: AdminColumnConfig[];
}

export interface IframePreset {
  label: string;
  url: string;
  description?: string;
}

export interface AdminConfig {
  siteName: string;
  brandSubtitle: string;
  storage: {
    enabled: boolean;
    bucket: string;
    maxFileSizeMB: number;
    acceptedTypes: string[];
  };
  auditLogs: {
    enabled: boolean;
    table: string;
  };
  iframePreview: {
    enabled: boolean;
    defaultUrl: string;
    presets: IframePreset[];
  };
  tables: AdminTableConfig[];
}

export type AdminRecord = Record<string, unknown> & {
  id: string;
  created_at?: string;
  updated_at?: string;
};

export interface AuditLogEntry {
  id: string;
  actor_id: string | null;
  actor_email: string;
  action: "create" | "update" | "delete" | "bulk_update" | "bulk_delete";
  table_name: string;
  record_id: string | null;
  summary: string;
  details: Record<string, unknown>;
  created_at: string;
}
