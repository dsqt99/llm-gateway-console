export type Role = "admin" | "operator" | "viewer";

export interface AuthUser {
  id: number;
  username: string;
  display_name: string;
  email: string;
  role: Role;
}

export interface GpuInfo {
  index: number;
  name: string;
  uuid: string;
  machine_id?: number;
  machine_name?: string;
  memory_total_mb: number;
  memory_used_mb: number;
  memory_free_mb: number;
  memory_percent: number;
  temperature_c: number;
  power_draw_w: number;
  power_limit_w: number;
  utilization_percent: number;
}

export interface LiveApiKeyNode {
  id: string;
  name: string;
  calls_15m: number;
  in_flight: number;
  failed_15m: number;
}

export interface LiveModelNode {
  id: string;
  name: string;
  calls_15m: number;
  in_flight: number;
  failed_15m: number;
}

export interface LiveMachineNode {
  id: number;
  name: string;
  host: string;
  machine_type: string;
  deployment_mode?: "offline" | "online";
  color: string;
  status: string;
  busy_slots: number;
  total_slots: number;
  waiting: number;
  in_flight: number;
  calls_15m: number;
  failed_15m: number;
  decode_tok_s: number;
  kv_cache_pct: number;
  probe_latency_ms?: number | null;
  loaded_models: string[];
  gpus: GpuInfo[];
  is_idle: boolean;
  is_offline?: boolean;
  is_virtual?: boolean;
  docker_status?: string;
  docker_exists?: boolean;
  notes?: string;
}

export interface LiveLink {
  source: string;
  target: string;
  machine_id?: number;
  calls_15m: number;
  in_flight: number;
  failed_15m: number;
  routing_mode: "direct" | "rule";
  rule_name: string;
  avg_latency_ms?: number;
}

export interface CallsPerMinuteBucket {
  minute: string;
  timestamp: string;
  total: number;
  by_machine: Record<string, number>;
}

export interface LiveSnapshot {
  window: "now" | "15m";
  summary: {
    in_flight: number;
    waiting: number;
    calls_per_min: number;
    failed_15m: number;
    litellm_healthy: boolean;
    updated_at: string;
  };
  api_keys: LiveApiKeyNode[];
  models: LiveModelNode[];
  machines: LiveMachineNode[];
  links_key_model: LiveLink[];
  links_model_machine: LiveLink[];
  calls_per_minute: {
    legend: { id: number; name: string; color: string }[];
    buckets: CallsPerMinuteBucket[];
  };
}

export interface RequestRecord {
  id: number;
  call_id: string;
  timestamp: string;
  api_key_alias: string;
  requested_model: string;
  resolved_model: string;
  machine_id: number | null;
  machine_name: string;
  api_base: string;
  routing_mode: string;
  routing_rule_name: string;
  status: string;
  status_code: number;
  latency_ms: number;
  ttft_ms: number | null;
  decode_tok_s: number | null;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  error_category: string;
  error_message: string;
  error_cause: string;
  suggested_action: string;
  messages_preview: string;
  response_preview: string;
}

export interface MachineRecord extends LiveMachineNode {
  metrics_url: string;
  health_url: string;
  gpu_metrics_url?: string;
  api_key_ref?: string;
  has_api_key?: boolean;
  docker_container: string;
  gpu_indices: number[];
  max_slots: number;
  enabled: boolean;
  created_at: string;
}

export interface UpstreamRecord {
  id: number;
  model_name: string;
  upstream_model: string;
  api_base: string;
  api_key_ref?: string;
  has_api_key?: boolean;
  machine_id: number | null;
  machine_name: string;
  machine_status: string;
  mode: string;
  max_parallel_requests: number;
  weight: number;
  priority: number;
  enabled: boolean;
  supports_vision: boolean;
  supports_tools: boolean;
  supports_reasoning: boolean;
  max_input_tokens: number | null;
  max_output_tokens: number | null;
}

export interface RoutingRuleRecord {
  id: number;
  name: string;
  match_model: string;
  strategy: string;
  targets: string[];
  fallback_chain: string[];
  priority: number;
  enabled: boolean;
  description: string;
  created_at: string;
}

export interface BenchmarkRecord {
  id: number;
  name: string;
  target_type: "litellm" | "machine";
  model_name: string;
  machine_id: number | null;
  machine_name: string;
  prompt_tokens: number;
  max_tokens: number;
  concurrency: number;
  num_requests: number;
  status: string;
  created_by: string;
  started_at: string;
  finished_at: string | null;
  avg_ttft_ms: number | null;
  p95_ttft_ms: number | null;
  avg_decode_tok_s: number | null;
  agg_tok_s: number | null;
  avg_latency_ms: number | null;
  success_count: number;
  error_count: number;
  results: {
    ok: boolean;
    status_code: number;
    latency_ms: number;
    ttft_ms: number | null;
    decode_tok_s: number | null;
    completion_tokens: number;
    error: string | null;
  }[];
}

export interface ApiKeyRecord {
  id: number;
  name: string;
  key_prefix: string;
  allowed_models: string[];
  rpm_limit: number | null;
  tpm_limit: number | null;
  active: boolean;
  created_by: string;
  created_at: string;
  last_used_at: string | null;
  total_calls: number;
}

export interface UserRecord {
  id: number;
  username: string;
  display_name: string;
  email: string;
  role: Role;
  active: boolean;
  created_at: string;
  last_login_at: string | null;
}

export interface AuditLogRecord {
  id: number;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  target_type: string;
  target_id: string;
  ip_address: string;
  details_json: string;
}

export type NavPageId =
  | "overview"
  | "performance"
  | "usage"
  | "live"
  | "routing-rules"
  | "requests"
  | "upstreams"
  | "machines"
  | "benchmarks"
  | "api-keys"
  | "connect"
  | "users"
  | "audit-log"
  | "account"
  | "settings";
