import React, { createContext, useContext, useState } from "react";

export type Locale = "en" | "vi";
export type ThemeMode = "light" | "dark";

export function readPrefCookie(name: string): string {
  const parts = document.cookie.split(";");
  for (const p of parts) {
    const t = p.trim();
    if (t.startsWith(`${name}=`)) {
      return decodeURIComponent(t.slice(name.length + 1));
    }
  }
  return "";
}

export function writePrefCookie(name: string, val: string): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(val)}; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
}

const DICT = {
  en: {
    brandTitle: "Router",
    brandSubtitle: "admin console",
    streamLive: "Stream live",
    polling: "Polling",
    signOut: "Sign out",
    quickSearch: "Quick jump",
    lightMode: "Light",
    darkMode: "Dark",
    nav_overview: "Overview",
    nav_performance: "Performance",
    nav_usage: "Usage",
    nav_live: "Live map",
    nav_routing_rules: "Routing rules",
    nav_requests: "Requests",
    nav_upstreams: "Upstreams",
    nav_machines: "Machines",
    nav_benchmarks: "Benchmarks",
    nav_api_keys: "API keys",
    nav_connect: "Connect",
    nav_users: "Users & roles",
    nav_audit_log: "Audit log",
    nav_account: "Account",
    nav_settings: "Settings",
    navGroupObserve: "Observe",
    navGroupTraffic: "Traffic",
    navGroupInfra: "Infrastructure",
    navGroupSystem: "Access & System",
    skipToContent: "Skip to content",
    cmdNavigate: "navigate",
    cmdOpen: "open",
    cmdClose: "close",
    allSystemsNominal: "All systems nominal",
    currentPassword: "Current password",
    newPassword: "New password (min 8 chars)",

    // Common
    cancel: "Cancel",
    close: "Close",
    save: "Save",
    delete: "Delete",
    remove: "Remove",
    create: "Create",
    confirm: "Confirm",
    search: "Search",
    filter: "Filter",
    refresh: "Refresh",
    copy: "Copy",
    copied: "Copied",
    done: "Done",
    dismiss: "Dismiss",
    prev: "Prev",
    next: "Next",
    enabled: "Enabled",
    disabled: "Disabled",
    status: "Status",
    actions: "Actions",
    model: "Model",
    machine: "Machine",
    calls: "Calls",
    tokens: "Tokens",
    latency: "Latency",
    errors: "Errors",

    // Login
    loginTitle: "Router Admin Console",
    loginSubtitle: "LiteLLM + vLLM Multi-Machine Monitor",
    username: "Username",
    password: "Password",
    signIn: "Sign in",
    signingIn: "Signing in...",

    // Command Palette
    cmdPlaceholder: "Jump to page, machine, model, or action...",
    cmdPages: "Pages",
    cmdMachines: "Machines",
    cmdModels: "Models",
    cmdActions: "Quick Actions",
    cmdToggleTheme: "Toggle Light / Dark theme",
    cmdToggleLang: "Switch language (English / Vietnamese)",
    cmdNoMatch: "No matching destinations found.",

    // Live Map
    liveTitle: "Live map",
    liveSubtitle: "Where each request is going right now",
    sendTestCall: "Send test call",
    liveRouting: "Live routing",
    liveBadge: "Live",
    nowWindow: "Now",
    last15mWindow: "Last 15 min",
    inFlight: "in flight",
    waiting: "waiting",
    callsPerMin: "calls/min",
    failed15m: "failed, 15 min",
    colApiKeys: "API KEYS",
    colModels: "MODELS",
    colMachines: "MACHINES · BUSIEST FIRST",
    colPolicies: "ACTIVE ROUTING POLICIES",
    slots: "slots",
    decode: "decode",
    failedIn15m: "failed in 15 min",
    idle: "Idle",
    offlineLabel: "Offline",
    show: "Show",
    hide: "Hide",
    legendDirect: "Asked for by name",
    legendRule: "Sent by a routing rule",
    legendFailed: "Failed share, at the end",
    legendBusy: "Busy slot",
    legendFree: "Free slot",
    legendHintNow: "Ribbon width: requests in flight now. Hover a ribbon, or click a box for details.",
    legendHint15m: "Ribbon width: requests in last 15 min. Hover a ribbon, or click a box for details.",
    callsPerMinuteTitle: "Calls per minute, by machine",
    min30Ago: "30 min ago",
    min15Ago: "15 min ago",
    nowLabel: "now",
    apiKeyDetails: "API Key Details",
    modelDetails: "Model Details",
    machineTelemetry: "Machine Telemetry",
    sendLiveCallTitle: "Send Live Gateway Call",
    apiKeyAlias: "API Key Alias",
    prompt: "Prompt",
    sending: "Sending...",
    sendCall: "Send Call",
    loadedModels: "Loaded Models",
    attachedGpus: "Attached GPUs",

    // Overview
    overviewTitle: "Overview",
    overviewSubtitle: "Cluster-wide health, GPU capacity, and LiteLLM gateway status",
    openLiveMap: "Open Live map",
    inFlightQueue: "In flight / Queue",
    requests24h: "24h Requests",
    decodeSpeed: "Decode Speed",
    errorRate15m: "Error Rate (15m)",
    healthyMachines: "Healthy Machines",
    gpuVramUsed: "GPU VRAM Used",
    activeLlmMachines: "Active LLM Machines",
    localGpuRack: "Local GPU Rack",
    recentErrors: "Recent Gateway Errors",
    noRecentErrors: "No recent errors logged.",
    clusterVramGauge: "Cluster VRAM Allocation",
    trafficPulse: "Traffic & Throughput Pulse",

    // Performance
    perfTitle: "Performance",
    perfSubtitle: "TTFT, end-to-end latency percentiles, decode throughput, and KV cache pressure",
    totalCalls: "Total Calls",
    p50Latency: "P50 Latency",
    p95Latency: "P95 Latency",
    avgTtft: "Avg TTFT",
    avgDecode: "Avg Decode",
    byModel: "By Model",
    byMachine: "By Machine",
    kvCachePressure: "KV Cache & Latency Pressure",

    // Usage
    usageTitle: "Usage",
    usageSubtitle: "Token consumption and request volume across API keys, models, and machines",
    exportCsv: "Export CSV",
    promptTokens: "Prompt Tokens",
    completionTokens: "Completion Tokens",
    totalTokens: "Total Tokens",
    promptVsCompletion: "Prompt vs Completion Tokens",
    byApiKey: "By API Key",

    // Routing Rules
    routingTitle: "Routing rules",
    routingSubtitle: "Define model-to-machine policies, load-balancing strategies, and fallbacks",
    syncToLitellm: "Sync to LiteLLM",
    newRule: "New rule",
    ruleName: "Rule Name",
    matchModel: "Match Model",
    strategy: "Strategy",
    targetsFallbacks: "Targets & Fallbacks",
    priority: "Priority",

    // Requests
    requestsTitle: "Requests",
    requestsSubtitle: "Live gateway request trace & LiteLLM audit log explorer",
    allStatuses: "All statuses",
    success: "Success",
    error: "Error",

    // Upstreams
    upstreamsTitle: "Upstreams",
    upstreamsSubtitle: "LiteLLM model mappings, upstream endpoints, and capabilities",
    syncConfig: "Sync litellm_config.yaml",
    addUpstream: "Add upstream",

    // Machines
    machinesTitle: "Machines",
    machinesSubtitle: "Local GPU inference nodes and remote LLM workers",
    addRemoteMachine: "Add remote machine",

    // Benchmarks
    benchTitle: "Benchmarks",
    benchSubtitle: "Live streaming TTFT, decode tok/s, and aggregate throughput tests via LiteLLM",
    runBenchmark: "Run benchmark",
    decodeComparison: "Decode Speed Comparison (tok/s)",

    // API Keys
    keysTitle: "API keys",
    keysSubtitle: "Issue scoped virtual keys per application (synced securely as SHA-256 hashes)",
    createApiKey: "Create API key",
    editApiKey: "Edit API key",
    keyAliasHint: "2–64 chars: letters, numbers, -, _, .",
    modelAccess: "Model access",
    allModels: "All models (*)",
    selectedModelsOnly: "Restrict models",
    selectAll: "Select all",
    clearAll: "Clear",
    addCustomModelPlaceholder: "Add custom model alias...",
    add: "Add",
    rateLimits: "Rate limits",
    rpmLimitLabel: "Requests / min (RPM)",
    tpmLimitLabel: "Tokens / min (TPM)",
    unlimited: "Unlimited",
    rateLimitHint: "Leave blank for unlimited throughput.",
    selectAtLeastOneModel: "Select at least one model or switch to All models.",
    keyPrefix: "Key prefix",
    noKeysYet: "No virtual keys issued yet.",
    saveKeyOnce: "Save this key now — it will not be shown again:",
    saving: "Saving...",

    // Connect
    connectTitle: "Connect",
    connectSubtitle: "Client SDK snippets and live LiteLLM gateway verification",
    liveProbeTitle: "Live Gateway Probe",
    sendTestProbe: "Send Test Probe",

    // Users
    usersTitle: "Users & roles",
    usersSubtitle: "RBAC access control (admin, operator, viewer)",
    addUser: "Add user",

    // Audit Log
    auditTitle: "Audit log",
    auditSubtitle: "Immutable record of configuration edits, container actions, and auth events",

    // Account
    accountTitle: "Account",
    accountSubtitle: "Your profile, password security, and active browser sessions",
    changePassword: "Change Password",
    activeSessions: "Active Sessions",
    revokeOthers: "Revoke all other sessions",

    // Settings
    settingsTitle: "Settings",
    settingsSubtitle: "Alert thresholds, request log retention, and live runtime environment",
    saveSettings: "Save Settings",
    alertsSection: "Alerts & Thresholds",
    retentionSection: "Log Retention & Storage",
    retentionDaysLabel: "Request log retention (days)",
    errorRateThreshold: "Error rate alert threshold (%)",
    vramThreshold: "VRAM alert threshold (%)",
    pruneNow: "Prune old logs now",
    pruning: "Pruning...",
    prunedResult: "Deleted old requests",
    storageUsage: "Stored requests",
    runtimeSectionTitle: "Runtime & Security",
    runtimeEnvHint: "Endpoints and local integrations are managed via .env and Docker Compose overlays (read-only here).",
    remoteOnly: "Remote-only",
    configured: "Configured",
    notSet: "Not set",
    settingsSaved: "Settings saved.",

    // Multi-provider UI
    editUpstream: "Edit upstream",
    providerPreset: "Provider preset",
    apiKeyRefLabel: "API Key / Env reference",
    apiKeyRefHint: "Use os.environ/VAR_NAME (recommended) to avoid storing plaintext keys in config.",
    optionalForCloud: "Optional for native cloud providers",
    capabilitiesLabel: "Capabilities",
    cloudManaged: "Cloud API",
    keyConfigured: "Key set",
    disableMachine: "Disable machine",
    enableMachine: "Enable machine",
    showDisabled: "Show disabled",
    hideDisabled: "Hide disabled",
    containerMissing: "Container missing",
    disabledMachines: "Disabled",
    editMachine: "Edit machine",
    addMachine: "Add machine",
    modeOffline: "Self-hosted (Offline)",
    modeOnline: "Cloud API (Online)",
    filterAll: "All",
    gpuMetricsUrlLabel: "Remote GPU Metrics URL",
    gpuMetricsUrlHint: "Optional DCGM Exporter (:9400/metrics) or nvidia_gpu_exporter (:9835/metrics) endpoint.",
    advancedTelemetry: "Advanced telemetry endpoints",
    healthUrlOverride: "Health URL override",
    metricsUrlOverride: "Inference Metrics URL override",
    importModels: "Import models",
    modelsImported: "Imported models to Upstreams",
    gpuRackTitle: "GPU Telemetry",
    noGpusConnected: "No GPU metrics connected (pure cloud or remote HTTP mode).",
  },
  vi: {
    brandTitle: "Router",
    brandSubtitle: "bảng điều khiển",
    streamLive: "Luồng trực tiếp",
    polling: "Cập nhật định kỳ",
    signOut: "Đăng xuất",
    quickSearch: "Tìm nhanh",
    lightMode: "Sáng",
    darkMode: "Tối",
    nav_overview: "Tổng quan",
    nav_performance: "Hiệu năng",
    nav_usage: "Lưu lượng & Token",
    nav_live: "Bản đồ trực tiếp",
    nav_routing_rules: "Luật định tuyến",
    nav_requests: "Lịch sử request",
    nav_upstreams: "Upstreams",
    nav_machines: "Máy chủ GPU",
    nav_benchmarks: "Đo hiệu năng",
    nav_api_keys: "Khóa API",
    nav_connect: "Kết nối SDK",
    nav_users: "Người dùng & Quyền",
    nav_audit_log: "Nhật ký quản trị",
    nav_account: "Tài khoản",
    nav_settings: "Cài đặt",
    navGroupObserve: "Giám sát",
    navGroupTraffic: "Lưu lượng",
    navGroupInfra: "Hạ tầng",
    navGroupSystem: "Quản trị",
    skipToContent: "Bỏ qua đến nội dung",
    cmdNavigate: "di chuyển",
    cmdOpen: "mở",
    cmdClose: "đóng",
    allSystemsNominal: "Hệ thống hoạt động ổn định",
    currentPassword: "Mật khẩu hiện tại",
    newPassword: "Mật khẩu mới (tối thiểu 8 ký tự)",

    // Common
    cancel: "Hủy",
    close: "Đóng",
    save: "Lưu",
    delete: "Xóa",
    remove: "Gỡ bỏ",
    create: "Tạo mới",
    confirm: "Xác nhận",
    search: "Tìm kiếm",
    filter: "Lọc",
    refresh: "Làm mới",
    copy: "Sao chép",
    copied: "Đã chép",
    done: "Xong",
    dismiss: "Ẩn",
    prev: "Trước",
    next: "Sau",
    enabled: "Đang bật",
    disabled: "Đang tắt",
    status: "Trạng thái",
    actions: "Thao tác",
    model: "Mô hình",
    machine: "Máy chủ",
    calls: "Lượt gọi",
    tokens: "Token",
    latency: "Độ trễ",
    errors: "Lỗi",

    // Login
    loginTitle: "Router Admin Console",
    loginSubtitle: "Giám sát LiteLLM Gateway & Cụm GPU vLLM",
    username: "Tên đăng nhập",
    password: "Mật khẩu",
    signIn: "Đăng nhập",
    signingIn: "Đang đăng nhập...",

    // Command Palette
    cmdPlaceholder: "Nhảy nhanh tới trang, máy chủ, mô hình hoặc thao tác...",
    cmdPages: "Trang chức năng",
    cmdMachines: "Máy chủ GPU",
    cmdModels: "Mô hình",
    cmdActions: "Thao tác nhanh",
    cmdToggleTheme: "Chuyển giao diện Sáng / Tối",
    cmdToggleLang: "Đổi ngôn ngữ (Tiếng Việt / English)",
    cmdNoMatch: "Không tìm thấy kết quả phù hợp.",

    // Live Map
    liveTitle: "Bản đồ trực tiếp",
    liveSubtitle: "Theo dõi luồng request đi tới từng mô hình và máy chủ theo thời gian thực",
    sendTestCall: "Gửi thử request",
    liveRouting: "Định tuyến trực tiếp",
    liveBadge: "Trực tiếp",
    nowWindow: "Hiện tại",
    last15mWindow: "15 phút qua",
    inFlight: "đang chạy",
    waiting: "đang chờ",
    callsPerMin: "lượt/phút",
    failed15m: "lỗi, 15 phút",
    colApiKeys: "KHÓA API",
    colModels: "MÔ HÌNH",
    colMachines: "MÁY CHỦ · BẬN NHẤT TRƯỚC",
    colPolicies: "LUẬT ĐỊNH TUYẾN ĐANG CHẠY",
    slots: "slot",
    decode: "sinh token",
    failedIn15m: "lỗi trong 15 phút",
    idle: "Đang rảnh",
    offlineLabel: "Đang tắt",
    show: "Hiện",
    hide: "Ẩn",
    legendDirect: "Gọi trực tiếp theo tên",
    legendRule: "Đi qua luật định tuyến",
    legendFailed: "Tỷ lệ lỗi ở đầu cuối",
    legendBusy: "Slot đang bận",
    legendFree: "Slot trống",
    legendHintNow: "Độ dày dải: số request đang chạy. Rê chuột vào dải hoặc bấm vào hộp để xem chi tiết.",
    legendHint15m: "Độ dày dải: số request trong 15 phút qua. Rê chuột vào dải hoặc bấm vào hộp để xem chi tiết.",
    callsPerMinuteTitle: "Số lượt gọi mỗi phút theo máy chủ",
    min30Ago: "30 phút trước",
    min15Ago: "15 phút trước",
    nowLabel: "hiện tại",
    apiKeyDetails: "Chi tiết Khóa API",
    modelDetails: "Chi tiết Mô hình",
    machineTelemetry: "Thông số Máy chủ",
    sendLiveCallTitle: "Gửi thử Request qua Gateway",
    apiKeyAlias: "Tên Khóa API (Alias)",
    prompt: "Nội dung Prompt",
    sending: "Đang gửi...",
    sendCall: "Gửi Request",
    loadedModels: "Mô hình đang nạp",
    attachedGpus: "GPU gắn kèm",

    // Overview
    overviewTitle: "Tổng quan",
    overviewSubtitle: "Sức khỏe toàn cụm, tài nguyên GPU và trạng thái cổng LiteLLM",
    openLiveMap: "Mở Bản đồ trực tiếp",
    inFlightQueue: "Đang chạy / Hàng đợi",
    requests24h: "Request 24 giờ",
    decodeSpeed: "Tốc độ sinh token",
    errorRate15m: "Tỷ lệ lỗi (15p)",
    healthyMachines: "Máy khỏe mạnh",
    gpuVramUsed: "VRAM GPU đã dùng",
    activeLlmMachines: "Các máy chủ LLM đang hoạt động",
    localGpuRack: "Cụm GPU nội bộ",
    recentErrors: "Lỗi Gateway gần đây",
    noRecentErrors: "Chưa ghi nhận lỗi nào gần đây.",
    clusterVramGauge: "Mức phân bổ VRAM cụm",
    trafficPulse: "Nhịp độ lưu lượng 30 phút",

    // Performance
    perfTitle: "Hiệu năng",
    perfSubtitle: "TTFT, phân vị độ trễ P50/P95/P99, tốc độ sinh token và áp lực KV cache",
    totalCalls: "Tổng lượt gọi",
    p50Latency: "Độ trễ P50",
    p95Latency: "Độ trễ P95",
    avgTtft: "TTFT trung bình",
    avgDecode: "Decode trung bình",
    byModel: "Theo Mô hình",
    byMachine: "Theo Máy chủ",
    kvCachePressure: "Áp lực KV Cache & Độ trễ P95",

    // Usage
    usageTitle: "Lưu lượng & Token",
    usageSubtitle: "Thống kê lượng token tiêu thụ và request theo khóa API, mô hình, máy chủ",
    exportCsv: "Xuất CSV",
    promptTokens: "Token đầu vào",
    completionTokens: "Token sinh ra",
    totalTokens: "Tổng Token",
    promptVsCompletion: "So sánh Token đầu vào và Token sinh ra",
    byApiKey: "Theo Khóa API",

    // Routing Rules
    routingTitle: "Luật định tuyến",
    routingSubtitle: "Cấu hình chính sách chọn máy chủ, cân bằng tải và fallback",
    syncToLitellm: "Đồng bộ LiteLLM",
    newRule: "Tạo luật mới",
    ruleName: "Tên luật",
    matchModel: "Khớp mô hình",
    strategy: "Chiến lược",
    targetsFallbacks: "Máy đích & Fallback",
    priority: "Độ ưu tiên",

    // Requests
    requestsTitle: "Lịch sử request",
    requestsSubtitle: "Theo dõi chi tiết từng request và audit log của LiteLLM",
    allStatuses: "Tất cả trạng thái",
    success: "Thành công",
    error: "Lỗi",

    // Upstreams
    upstreamsTitle: "Upstreams",
    upstreamsSubtitle: "Ánh xạ model LiteLLM, endpoint nguồn và năng lực mô hình",
    syncConfig: "Đồng bộ litellm_config.yaml",
    addUpstream: "Thêm upstream",

    // Machines
    machinesTitle: "Máy chủ GPU",
    machinesSubtitle: "Các node GPU nội bộ và worker LLM từ xa",
    addRemoteMachine: "Thêm máy từ xa",

    // Benchmarks
    benchTitle: "Đo hiệu năng",
    benchSubtitle: "Chạy kiểm thử streaming đo TTFT, decode tok/s và thông lượng qua LiteLLM",
    runBenchmark: "Chạy benchmark",
    decodeComparison: "So sánh tốc độ Decode (tok/s)",

    // API Keys
    keysTitle: "Khóa API",
    keysSubtitle: "Cấp khóa ảo phân quyền theo ứng dụng (đồng bộ an toàn bằng mã băm SHA-256)",
    createApiKey: "Tạo khóa API",
    editApiKey: "Chỉnh sửa khóa API",
    keyAliasHint: "2–64 ký tự: chữ, số, dấu -, _, .",
    modelAccess: "Phạm vi mô hình",
    allModels: "Tất cả mô hình (*)",
    selectedModelsOnly: "Chọn mô hình cụ thể",
    selectAll: "Chọn tất cả",
    clearAll: "Bỏ chọn",
    addCustomModelPlaceholder: "Thêm tên mô hình tùy chỉnh...",
    add: "Thêm",
    rateLimits: "Giới hạn lưu lượng",
    rpmLimitLabel: "Giới hạn request / phút (RPM)",
    tpmLimitLabel: "Giới hạn token / phút (TPM)",
    unlimited: "Không giới hạn",
    rateLimitHint: "Để trống nếu không giới hạn.",
    selectAtLeastOneModel: "Hãy chọn ít nhất 1 mô hình hoặc chuyển sang Tất cả mô hình.",
    keyPrefix: "Tiền tố khóa",
    noKeysYet: "Chưa có khóa API ảo nào.",
    saveKeyOnce: "Lưu khóa ngay bây giờ — khóa chỉ hiển thị một lần duy nhất:",
    saving: "Đang lưu...",

    // Connect
    connectTitle: "Kết nối SDK",
    connectSubtitle: "Mẫu code tích hợp Client SDK và kiểm thử trực tiếp cổng LiteLLM",
    liveProbeTitle: "Kiểm thử trực tiếp cổng Gateway",
    sendTestProbe: "Gửi kiểm thử",

    // Users
    usersTitle: "Người dùng & Quyền",
    usersSubtitle: "Phân quyền RBAC (admin, operator, viewer)",
    addUser: "Thêm tài khoản",

    // Audit Log
    auditTitle: "Nhật ký quản trị",
    auditSubtitle: "Lịch sử thay đổi cấu hình, thao tác container và sự kiện xác thực",

    // Account
    accountTitle: "Tài khoản",
    accountSubtitle: "Thông tin hồ sơ, đổi mật khẩu và quản lý phiên đăng nhập",
    changePassword: "Đổi mật khẩu",
    activeSessions: "Phiên đang hoạt động",
    revokeOthers: "Thu hồi các phiên khác",

    // Settings
    settingsTitle: "Cài đặt",
    settingsSubtitle: "Ngưỡng cảnh báo, chính sách lưu trữ log và cấu hình runtime đang chạy",
    saveSettings: "Lưu cài đặt",
    alertsSection: "Ngưỡng cảnh báo",
    retentionSection: "Lưu trữ log & Dung lượng",
    retentionDaysLabel: "Số ngày lưu request log",
    errorRateThreshold: "Ngưỡng cảnh báo tỷ lệ lỗi (%)",
    vramThreshold: "Ngưỡng cảnh báo VRAM (%)",
    pruneNow: "Dọn log cũ ngay",
    pruning: "Đang dọn...",
    prunedResult: "Đã xóa request cũ",
    storageUsage: "Request đang lưu",
    runtimeSectionTitle: "Runtime & Bảo mật",
    runtimeEnvHint: "Địa chỉ cổng và cờ tích hợp local được quản lý qua .env và Docker Compose overlay (chỉ đọc tại đây).",
    remoteOnly: "Chỉ Remote",
    configured: "Đã cấu hình",
    notSet: "Chưa đặt",
    settingsSaved: "Đã lưu cài đặt.",

    // Multi-provider UI
    editUpstream: "Sửa upstream",
    providerPreset: "Loại provider",
    apiKeyRefLabel: "API Key / Biến môi trường",
    apiKeyRefHint: "Khuyến nghị dùng os.environ/TEN_BIEN để không lưu khóa trực tiếp trong file cấu hình.",
    optionalForCloud: "Không bắt buộc với cloud provider mặc định",
    capabilitiesLabel: "Khả năng hỗ trợ",
    cloudManaged: "Cloud API",
    keyConfigured: "Đã đặt key",
    disableMachine: "Tắt máy khỏi giám sát",
    enableMachine: "Bật lại giám sát",
    showDisabled: "Hiện máy đã tắt",
    hideDisabled: "Ẩn máy đã tắt",
    containerMissing: "Không có container",
    disabledMachines: "Đã tắt",
    editMachine: "Sửa máy chủ",
    addMachine: "Thêm máy chủ",
    modeOffline: "Tự host (Offline)",
    modeOnline: "Cloud API (Online)",
    filterAll: "Tất cả",
    gpuMetricsUrlLabel: "URL GPU Metrics từ xa",
    gpuMetricsUrlHint: "Tùy chọn: DCGM Exporter (:9400/metrics) hoặc nvidia_gpu_exporter (:9835/metrics).",
    advancedTelemetry: "Cấu hình endpoint telemetry nâng cao",
    healthUrlOverride: "Ghi đè Health URL",
    metricsUrlOverride: "Ghi đè Inference Metrics URL",
    importModels: "Nhập model vào Upstreams",
    modelsImported: "Đã nhập model vào Upstreams",
    gpuRackTitle: "Giám sát GPU",
    noGpusConnected: "Chưa kết nối dữ liệu GPU (đang chạy chế độ cloud / remote HTTP).",
  },
} as const;

export type I18nKey = keyof typeof DICT.en;

interface I18nContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  toggleLocale: () => void;
  t: (key: I18nKey) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<Locale>(() => {
    const saved = readPrefCookie("gw_lang");
    return saved === "en" || saved === "vi" ? saved : "vi";
  });

  const setLocale = (loc: Locale) => {
    setLocaleState(loc);
    writePrefCookie("gw_lang", loc);
  };

  const toggleLocale = () => {
    setLocale(locale === "vi" ? "en" : "vi");
  };

  const t = (key: I18nKey): string => DICT[locale][key] || DICT.en[key] || String(key);

  return (
    <I18nContext.Provider value={{ locale, setLocale, toggleLocale, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used inside I18nProvider");
  }
  return ctx;
}
