/**
 * Database types mirroring supabase/migrations. Hand-maintained because the Supabase CLI
 * (`supabase gen types typescript --local`) needs Docker; regenerate and replace when available.
 */
import type { JobStatus } from "./job";
import type { StemFormat, StemKind } from "./stem";

type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type ProfileRow = {
  id: string;
  display_name: string | null;
  plan: "free" | "pro";
  credits: number;
  monthly_quota_reset_at: string | null;
  created_at: string;
  updated_at: string;
};
export type JobRow = {
  id: string;
  user_id: string;
  status: JobStatus;
  stage_progress: number;
  options: Json;
  input_path: string;
  input_meta: Json | null;
  error_code: string | null;
  error_message: string | null;
  credits_charged: number;
  bpm: number | null;
  musical_key: string | null;
  modal_call_id: string | null;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  finished_at: string | null;
  expires_at: string | null;
};
export type StemRow = {
  id: string;
  job_id: string;
  kind: StemKind;
  storage_path: string;
  format: StemFormat;
  duration_s: number | null;
  peaks_path: string | null;
  created_at: string;
};
export type LedgerRow = {
  id: string;
  user_id: string;
  delta: number;
  reason: "signup" | "purchase" | "job" | "refund" | "subscription";
  ref: string | null;
  created_at: string;
};
export type PaymentRow = {
  id: string;
  user_id: string;
  provider: string;
  provider_ref: string;
  amount_cents: number;
  currency: "ZAR";
  product: string;
  status: "pending" | "succeeded" | "failed" | "refunded";
  raw: Json | null;
  created_at: string;
  updated_at: string;
};
export type ShareLinkRow = {
  id: string;
  job_id: string;
  slug: string;
  expires_at: string;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<ProfileRow, Pick<ProfileRow, "id"> & Partial<ProfileRow>>;
      jobs: Table<JobRow, Pick<JobRow, "user_id" | "input_path"> & Partial<JobRow>>;
      stems: Table<
        StemRow,
        Pick<StemRow, "job_id" | "kind" | "storage_path" | "format"> & Partial<StemRow>
      >;
      credit_ledger: Table<
        LedgerRow,
        Pick<LedgerRow, "user_id" | "delta" | "reason"> & Partial<LedgerRow>
      >;
      payments: Table<
        PaymentRow,
        Pick<PaymentRow, "user_id" | "provider" | "provider_ref" | "amount_cents" | "product"> &
          Partial<PaymentRow>
      >;
      share_links: Table<
        ShareLinkRow,
        Pick<ShareLinkRow, "job_id" | "slug" | "expires_at"> & Partial<ShareLinkRow>
      >;
    };
    Views: Record<string, never>;
    Functions: {
      create_job_and_debit: {
        Args: { p_options: Json; p_input_path: string; p_cost: number };
        Returns: string;
      };
      refund_job: { Args: { p_job_id: string }; Returns: boolean };
      grant_credits: {
        Args: { p_user_id: string; p_amount: number; p_reason: string; p_ref: string };
        Returns: undefined;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
