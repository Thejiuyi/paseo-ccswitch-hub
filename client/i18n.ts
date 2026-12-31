import { defineTranslations, useTranslation } from "@getpaseo/plugin/client";

const en = {
  nav: {
    hubTitle: "CC-Switch Hub",
    cmdCodeBuddy: "CC-Switch Hub: CodeBuddy Accounts & Check-in",
  },
  common: {
    refresh: "Refresh",
    refreshing: "Refreshing...",
    cancel: "Cancel",
    close: "Close",
    none: "None",
    yes: "Yes",
    no: "No",
    active: "Active",
    enabled: "Enabled",
    disabled: "Disabled",
    readOnly: "Read-only",
    loading: "Loading...",
    saving: "Saving...",
    updating: "Updating...",
    switching: "Switching...",
    checking: "Checking...",
    rev: "rev {{rev}}",
    unknownError: "Unknown error",
  },
  status: {
    subtitle: "Local Bridge API v1 control plane (tokens remain server-side).",
    refreshA11y: "Refresh CC-Switch Hub",
    connected: "Connected",
    connectedWithHost: "Connected · {{host}}",
    disconnected: "Disconnected",
    error: "Error",
    checking: "Checking...",
    baseUrl: "Base URL",
    protocolAndRev: "Protocol & Rev",
    scopes: "Scopes",
    hostRegistration: "Host Registration",
    hostRegistered: "Registered (paseo)",
    hostNotRegistered: "Not registered",
    disconnectedHint:
      "Enable Local Bridge in CC-Switch settings and confirm ~/.cc-switch/bridge.json exists.",
    queryError: "Failed to query bridge status from the daemon.",
    loadingProviders: "Loading providers...",
    snapshotError: "Failed to load app snapshot from the daemon.",
    selectAppA11y: "Select {{app}}",
    modeAndRev: "{{mode}} · rev {{rev}}",
    reason_not_configured: "Bridge discovery file not found (~/.cc-switch/bridge.json).",
    reason_unreadable: "Bridge discovery file could not be read.",
    reason_invalid_json: "Bridge discovery file is not valid JSON.",
    reason_invalid_schema: "Bridge discovery file does not match protocol v1.",
    reason_incompatible_version: "Bridge service or protocol version is unsupported.",
    reason_invalid_base_url: "Bridge URL must be a loopback HTTP endpoint.",
    reason_stale_pid: "Bridge process is no longer running.",
    reason_unreachable: "Bridge health endpoint did not respond.",
    reason_unknown: "Bridge returned status: {{reason}}.",
  },
  mode: {
    direct: "Direct",
    route: "Route",
    stack: "Stack",
    additive: "Additive",
    unknown: "Unknown",
    additiveReadOnly: "Additive (read-only mode)",
    additiveOfficialSwitch: "Official Switch · Custom Models Coexist",
    switchModeA11y: "Switch {{app}} to {{mode}} mode",
    helpA11y: "Show connection mode guide",
    helpTitle: "Connection Modes",
    helpDirect:
      "Direct: writes the selected provider or official account directly to the client config.",
    helpRoute:
      "Route: forwards traffic through CC-Switch's local proxy so you can hot-switch providers.",
    helpStack:
      "Stack: aggregates models from multiple compatible providers behind the local proxy.",
    changedNotice: "Mode changed to {{mode}}.",
    changeError: "Failed to change mode.",
    noRoutableError:
      "Add a third-party routable provider before switching from an official account to Route or Stack mode.",
    selectRouteTitle: "Select route target for {{mode}} mode",
    selectRouteDesc:
      "The current direct provider cannot be routed through the local proxy. Choose an explicit routable provider to enter {{mode}} mode.",
    enterMode: "Enter {{mode}}",
  },
  provider: {
    kind_official_account: "Official",
    kind_official_native: "Official Native",
    kind_third_party: "3rd Party",
    empty: "No providers reported for {{app}}.",
    sectionAll: "Providers · {{count}}",
    sectionOfficialAccounts: "Official Accounts · {{count}}",
    sectionCoexistingModels: "Coexisting Custom Models (CC-Switch) · {{count}}",
    sectionDefault: "Default Provider",
    sectionInStack: "In Stack · {{count}}",
    sectionAvailable: "Available · {{count}}",
    badgeDirectActive: "In Use",
    badgeRouteTarget: "Routing",
    badgeStackDefault: "Current Default",
    badgeInStack: "In Stack",
    badgeInStackPublished: "In Stack · Published",
    actionSwitch: "Switch",
    actionActive: "In Use",
    actionSwitchA11y: "Switch to {{label}}",
    actionForce: "Force",
    actionForceFull: "Force switch",
    actionForceA11y: "Force switch to {{label}}",
    actionForceBusyA11y: "Force switch despite running sessions",
    actionSetRoute: "Set Route",
    actionRouted: "Routing",
    actionSetDefault: "Set Default",
    actionDefault: "Current Default",
    actionSetTargetA11y: "Set {{label}} as {{role}}",
    roleStackDefault: "default provider",
    roleRouteTarget: "route target",
    actionAddToStack: "Add to Stack",
    actionRemoveFromStack: "Remove",
    actionDefaultLocked: "Default (locked)",
    actionToggleStackAddA11y: "Add {{label}} to Stack",
    actionToggleStackRemoveA11y: "Remove {{label}} from Stack",
    defaultLockedHint:
      "Default provider cannot be removed. Set another provider as default first.",
    quota: "Quota",
    quotaLoading: "Quota...",
    quotaA11y: "Check cached quota",
    quotaPrefix: "Quota: {{summary}}",
    quotaUnavailable: "No cached quota available.",
    quotaError: "Failed to check cached quota.",
    switchedNotice: "Switched active provider to {{label}}.",
    switchError: "Failed to switch provider.",
    routeUpdatedConfigNotice: "Route target set to {{label}} (client config updated).",
    routeHotSwitchedNotice: "Route target hot-switched to {{label}}.",
    routeError: "Failed to update route target.",
    stackAddedNotice: "Added {{label}} to Stack.",
    stackRemovedNotice: "Removed {{label}} from Stack.",
    stackError: "Failed to update Stack membership.",
    stackNoticeTitle: "Stack Notice",
    staleClientsTitle: "Stale Client Config",
    staleClientsDesc:
      "Stack membership changed; reload idle sessions so the model picker refreshes.",
    blocked_OFFICIAL_BLOCKED_BY_PROXY:
      "Official account cannot be used in Route or Stack mode. Switch to Direct mode first.",
    blocked_CANNOT_ROUTE: "This provider cannot be routed through the local proxy.",
    blocked_REQUIRES_ROUTING:
      "This provider requires Route or Stack mode. Switch modes explicitly before using it.",
    blocked_PROTOCOL_MISMATCH:
      "Wire protocol does not match the active Stack default provider.",
    blocked_ACCOUNT_EXPIRED:
      "Refresh token has expired. Sign in again in CC-Switch before switching.",
    blocked_ACCOUNT_UNBOUND:
      "This official card is not bound to a managed account in CC-Switch.",
    blocked_ACCOUNT_MISSING:
      "The bound account was not found in CC-Switch's account store.",
    unpublished_cannotRoute: "Cannot be routed through local proxy",
    unpublished_wireProtocol: "Wire protocol differs from default Stack provider",
    unpublished_noModels: "No models listed for aggregation",
    stackNotice_routeOwnsCatalog:
      "The active default provider manages its own model catalog, so aggregated Stack models are not published.",
    stackNotice_officialModelsBundled:
      "Official model list could not be fetched; using bundled Codex catalog temporarily.",
    stackNotice_officialModelsUnavailable:
      "Official model list is temporarily unavailable; aggregated Stack models are hidden.",
    stackNotice_officialModelsOutdated:
      "Installed Codex version is too old for the fetched official model catalog.",
  },
  proxy: {
    title: "Local Proxy Service",
    listenUrl: "Listen URL",
    notRunning: "Not running",
    agyContract: "Antigravity Gateway Contract",
    agyMeta: "Placeholder: {{placeholder}} · Takeover: {{takeover}}",
    takeoverActive: "Active",
    takeoverInactive: "Inactive",
    appRowMeta: "{{mode}} · Takeover: {{takeover}}",
    appRowTarget: "Target: {{target}}",
  },
  dsh: {
    title: "DSH Profile & Plugin Isolation",
    subtitle:
      "Electron desktop profile is read-only. Sync only allowlisted plugins into CLI profiles.",
    notAdvertised:
      "The running CC-Switch Bridge does not currently advertise DSH endpoints (dsh_endpoints = false).",
    loading: "Loading DSH profiles and plugins...",
    profilesTitle: "Profiles",
    readOnlyTag: "{{owner}} (read-only)",
    missingDir: "Missing dir",
    acpCapable: "ACP capable",
    diverged: "Diverged",
    divergedCount: "Diverged ({{count}})",
    divergedProviders: "Diverged providers: {{list}}",
    target: "Target",
    inspect: "Inspect",
    inspectA11y: "Inspect plugins for {{name}}",
    switchA11y: "Switch to DSH profile {{name}}",
    switch: "Switch",
    missing: "Missing",
    newProfilePlaceholder: "New CLI profile name",
    createProfile: "Create profile",
    createProfileA11y: "Create CLI DSH profile",
    profileCreated: "Created CLI profile '{{name}}'.",
    profileSwitched: "Switched active DSH profile to '{{name}}'.",
    profileActionError: "Failed to execute DSH profile action.",
    alignmentTitle: "Profile Alignment",
    dryRunAlign: "Dry-run Align",
    dryRunAlignA11y: "Dry-run DSH profile alignment",
    alignProfiles: "Align Profiles",
    alignProfilesA11y: "Align DSH profiles",
    alignDryRunDone: "Dry-run complete: {{count}} profile(s) would update.",
    alignApplied: "Aligned {{count}} profile(s).",
    alignAlreadyDone: "All writable DSH profiles are already aligned.",
    alignError: "Failed to run DSH alignment.",
    alignPlanTitle: "Dry-run alignment plan",
    alignAppliedTitle: "Applied alignment",
    alignedProviders: "Aligned providers: {{list}}",
    updatedProfiles: "Updated profiles: {{list}}",
    skippedReadOnly: "Skipped read-only: {{list}}",
    pluginsTitle: "Plugins ({{source}} → {{target}})",
    syncSelected: "Sync Selected ({{count}})",
    syncing: "Syncing...",
    syncSelectedA11y: "Sync selected plugins",
    syncRequiresScope:
      "Plugin sync requires the \"plugins\" scope in CC-Switch Local Bridge settings.",
    noWritableProfile:
      "Create or select a writable CLI profile (e.g. 'acp') to inspect and sync plugins.",
    pluginsSynced: "Plugins synced to '{{profile}}'.",
    pluginsSyncError: "Failed to sync selected DSH plugins.",
    pluginMembership: "Desktop: {{desktop}} · Target: {{target}}",
    syncResultSummary:
      "Profile: {{profile}} · Added: {{added}} · Removed: {{removed}} · Skipped: {{skipped}}",
    class_synced: "Synced",
    class_syncable: "Syncable",
    class_optional: "Optional",
    class_ui_only_excluded: "UI-only (excluded)",
  },
  popover: {
    defaultSubtitle: "CC-Switch Local Bridge API v1",
    refreshA11y: "Refresh bridge data",
    closeA11y: "Close popover",
    unmapped: "This agent provider is not mapped to a CC-Switch app.",
    unavailableTitle: "Bridge unavailable",
    unavailableDesc: "Failed to query CC-Switch Bridge from the daemon.",
    dshTitle: "DSH Profiles & Plugins",
    dshLoading: "Loading DSH isolation status...",
    dshProfiles: "Profiles: {{count}} ({{active}})",
    dshNoneActive: "none active",
    dshPlugins: "Syncable plugins: {{syncable}} · Excluded: {{excluded}}",
    dshUnavailable: "DSH summary unavailable.",
    openFullHub: "Open Full Hub",
    openFullHubA11y: "Open Full CC-Switch Hub",
    pillOffline: "{{app}} · Offline",
    pillTitle: "CC-Switch Hub ({{app}})",
  },
  settings: {
    loadError: "Unable to load settings",
    retry: "Retry",
    invalidSettings: "Stored settings are invalid",
    reset: "Reset",
    sectionInterface: "Interface",
    showPillLabel: "Show composer pill",
    showPillHint: "Display the CC-Switch provider pill above mapped agent composers.",
    showProxyLabel: "Show proxy details",
    showProxyHint:
      "Include local proxy takeover status and gateway hints on the Hub screen.",
    sectionCoordination: "Coordination",
    autoReloadLabel: "Auto-reload sessions on switch",
    autoReloadHint:
      "Reload idle matching sessions after CC-Switch commits a provider, mode, route, or stack change. Running turns are deferred until completion.",
    agyEnvLabel: "Antigravity gateway env fallback",
    agyEnvHint:
      "Inject AGY_LLM_GATEWAY_URL and PROXY_MANAGED placeholder on session open only when Antigravity proxy takeover is active.",
  },
  codebuddy: {
    region_cn: "CN",
    region_intl: "INTL",
    region_ioa: "iOA",
    region_enterprise: "Enterprise",
    region_unknown: "Unknown",
    claimAll: "Claim All",
    claimAllCount: "Claim All ({{count}})",
    claimingAll: "Claiming...",
    claimAllNone: "No claimable accounts.",
    claimAllSummary:
      "Daily check-in complete: {{claimed}} claimed, {{already}} already claimed, {{failed}} failed.",
    rewardChecking: "Checking daily credits...",
    rewardClaimable: "+{{amount}} credits available",
    rewardClaimedToday: "Claimed today",
    rewardInactive: "Check-in event inactive",
    rewardClaimButton: "Claim {{amount}}",
    rewardClaiming: "Claiming...",
    rewardStreak: "Streak {{days}}d",
    rewardClaimedNotice: "Claimed {{amount}} credits for {{label}}.",
    rewardAlreadyNotice: "{{label}} already checked in today.",
    rewardFailedNotice: "Failed to claim credits for {{label}}.",
    rewardRetryA11y: "Refresh daily check-in status for {{label}}",
    rewardQuotaLabel: "Credits: {{summary}}",
  },
};

const zhCN: typeof en = {
  nav: {
    hubTitle: "CC-Switch 协同中心",
    cmdCodeBuddy: "CC-Switch 协同中心：CodeBuddy 账号与签到",
  },
  common: {
    refresh: "刷新",
    refreshing: "刷新中...",
    cancel: "取消",
    close: "关闭",
    none: "无",
    yes: "是",
    no: "否",
    active: "使用中",
    enabled: "已启用",
    disabled: "未启用",
    readOnly: "只读",
    loading: "加载中...",
    saving: "保存中...",
    updating: "更新中...",
    switching: "切换中...",
    checking: "检查中...",
    rev: "版本 {{rev}}",
    unknownError: "未知错误",
  },
  status: {
    subtitle: "本机 Bridge API v1 控制面（令牌仅保存在服务端）。",
    refreshA11y: "刷新 CC-Switch 协同中心",
    connected: "已连接",
    connectedWithHost: "已连接 · {{host}}",
    disconnected: "未连接",
    error: "错误",
    checking: "检测中...",
    baseUrl: "服务地址",
    protocolAndRev: "协议与版本",
    scopes: "权限范围",
    hostRegistration: "宿主注册",
    hostRegistered: "已注册 (paseo)",
    hostNotRegistered: "未注册",
    disconnectedHint:
      "请在 CC-Switch 设置中启用本地 Bridge，并确认 ~/.cc-switch/bridge.json 已生成。",
    queryError: "无法从 Paseo 守护进程获取 Bridge 状态。",
    loadingProviders: "正在加载供应商...",
    snapshotError: "无法从守护进程加载应用快照。",
    selectAppA11y: "选择 {{app}}",
    modeAndRev: "{{mode}} · 版本 {{rev}}",
    reason_not_configured: "未找到 Bridge 发现文件（~/.cc-switch/bridge.json）。",
    reason_unreadable: "无法读取 Bridge 发现文件。",
    reason_invalid_json: "Bridge 发现文件不是有效的 JSON。",
    reason_invalid_schema: "Bridge 发现文件不符合 v1 协议格式。",
    reason_incompatible_version: "Bridge 服务身份或协议版本不受支持。",
    reason_invalid_base_url: "Bridge 地址必须是本机回环 HTTP 端点。",
    reason_stale_pid: "Bridge 进程已退出。",
    reason_unreachable: "Bridge 健康检查接口无响应。",
    reason_unknown: "Bridge 返回状态：{{reason}}。",
  },
  mode: {
    direct: "直连",
    route: "路由",
    stack: "聚合",
    additive: "共存",
    unknown: "未知",
    additiveReadOnly: "共存模式（只读）",
    additiveOfficialSwitch: "官方切号 · 自定义模型共存",
    switchModeA11y: "将 {{app}} 切换为{{mode}}模式",
    helpA11y: "查看连接模式说明",
    helpTitle: "连接模式说明",
    helpDirect: "直连：直接将所选供应商或官方账号写入客户端配置。",
    helpRoute: "路由：通过 CC-Switch 本地路由服务转发，支持热切换第三方供应商。",
    helpStack: "聚合：在本地路由服务后聚合多个兼容协议供应商的模型。",
    changedNotice: "已切换为{{mode}}模式。",
    changeError: "切换模式失败。",
    noRoutableError:
      "请先添加支持路由的第三方供应商，再从官方账号切换至路由或聚合模式。",
    selectRouteTitle: "请选择{{mode}}模式的默认路由供应商",
    selectRouteDesc:
      "当前直连供应商无法通过本地路由服务转发，请指定一个支持路由的供应商后再进入{{mode}}模式。",
    enterMode: "进入{{mode}}",
  },
  provider: {
    kind_official_account: "官方",
    kind_official_native: "官方原生",
    kind_third_party: "第三方",
    empty: "{{app}} 暂无可用供应商。",
    sectionAll: "供应商 · {{count}}",
    sectionOfficialAccounts: "官方账号 · {{count}}",
    sectionCoexistingModels: "共存自定义模型（由 CC-Switch 管理）· {{count}}",
    sectionDefault: "默认供应商",
    sectionInStack: "已加入聚合 · {{count}}",
    sectionAvailable: "可添加 · {{count}}",
    badgeDirectActive: "使用中",
    badgeRouteTarget: "路由中",
    badgeStackDefault: "当前默认",
    badgeInStack: "已聚合",
    badgeInStackPublished: "已聚合 · 已发布",
    actionSwitch: "切换",
    actionActive: "使用中",
    actionSwitchA11y: "切换到 {{label}}",
    actionForce: "强制切换",
    actionForceFull: "强制切换",
    actionForceA11y: "强制切换到 {{label}}",
    actionForceBusyA11y: "忽略运行中会话并强制切换",
    actionSetRoute: "设为路由",
    actionRouted: "路由中",
    actionSetDefault: "设为默认",
    actionDefault: "当前默认",
    actionSetTargetA11y: "将 {{label}} 设为{{role}}",
    roleStackDefault: "默认供应商",
    roleRouteTarget: "路由目标",
    actionAddToStack: "加入聚合",
    actionRemoveFromStack: "移出聚合",
    actionDefaultLocked: "当前默认",
    actionToggleStackAddA11y: "将 {{label}} 加入聚合",
    actionToggleStackRemoveA11y: "将 {{label}} 移出聚合",
    defaultLockedHint: "默认供应商不能移除，请先把别家设为默认。",
    quota: "额度",
    quotaLoading: "查询中...",
    quotaA11y: "查询缓存额度",
    quotaPrefix: "额度：{{summary}}",
    quotaUnavailable: "暂无缓存额度信息。",
    quotaError: "查询缓存额度失败。",
    switchedNotice: "已将当前供应商切换为 {{label}}。",
    switchError: "切换供应商失败。",
    routeUpdatedConfigNotice: "已将路由目标切换为 {{label}}（客户端配置已更新）。",
    routeHotSwitchedNotice: "已将路由目标热切换为 {{label}}。",
    routeError: "更新路由目标失败。",
    stackAddedNotice: "已将 {{label}} 加入聚合。",
    stackRemovedNotice: "已将 {{label}} 移出聚合。",
    stackError: "更新聚合成员失败。",
    stackNoticeTitle: "聚合提示",
    staleClientsTitle: "客户端配置待刷新",
    staleClientsDesc: "聚合成员已变更，请重载空闲会话以刷新模型列表。",
    blocked_OFFICIAL_BLOCKED_BY_PROXY:
      "官方账号无法在路由或聚合模式下使用，请先切回直连模式。",
    blocked_CANNOT_ROUTE: "该供应商无法通过本地路由服务转发。",
    blocked_REQUIRES_ROUTING:
      "该供应商需要路由或聚合模式，请先显式切换连接模式。",
    blocked_PROTOCOL_MISMATCH: "接口协议与当前聚合默认供应商不匹配。",
    blocked_ACCOUNT_EXPIRED: "登录凭据已过期，请先在 CC-Switch 重新登录后再切换。",
    blocked_ACCOUNT_UNBOUND: "该官方卡片尚未在 CC-Switch 绑定账号。",
    blocked_ACCOUNT_MISSING: "在 CC-Switch 账号库中未找到对应的绑定账号。",
    unpublished_cannotRoute: "无法通过本地路由服务转发",
    unpublished_wireProtocol: "接口协议与聚合默认供应商不同",
    unpublished_noModels: "未配置可用于聚合的模型",
    stackNotice_routeOwnsCatalog:
      "当前默认供应商自行管理模型目录，聚合模型暂不对外发布。",
    stackNotice_officialModelsBundled:
      "暂无法拉取官方模型列表，临时使用内置 Codex 目录。",
    stackNotice_officialModelsUnavailable:
      "官方模型列表暂不可用，聚合模型已临时隐藏。",
    stackNotice_officialModelsOutdated:
      "当前安装的 Codex 版本过旧，无法使用拉取到的官方模型目录。",
  },
  proxy: {
    title: "本地路由服务",
    listenUrl: "监听地址",
    notRunning: "未运行",
    agyContract: "Antigravity 网关契约",
    agyMeta: "占位密钥：{{placeholder}} · 接管状态：{{takeover}}",
    takeoverActive: "已接管",
    takeoverInactive: "未接管",
    appRowMeta: "{{mode}} · 接管：{{takeover}}",
    appRowTarget: "目标：{{target}}",
  },
  dsh: {
    title: "DSH 档案与插件隔离",
    subtitle: "Electron 桌面档案为只读；仅允许将白名单插件同步至 CLI 档案。",
    notAdvertised:
      "当前运行的 CC-Switch Bridge 未开启 DSH 接口（dsh_endpoints = false）。",
    loading: "正在加载 DSH 档案与插件...",
    profilesTitle: "档案列表",
    readOnlyTag: "{{owner}}（只读）",
    missingDir: "目录不存在",
    acpCapable: "支持 ACP",
    diverged: "已分叉",
    divergedCount: "已分叉 ({{count}})",
    divergedProviders: "分叉供应商：{{list}}",
    target: "当前目标",
    inspect: "查看插件",
    inspectA11y: "查看 {{name}} 的插件",
    switchA11y: "切换到 DSH 档案 {{name}}",
    switch: "切换",
    missing: "缺失",
    newProfilePlaceholder: "新 CLI 档案名称",
    createProfile: "创建档案",
    createProfileA11y: "创建 CLI DSH 档案",
    profileCreated: "已创建 CLI 档案“{{name}}”。",
    profileSwitched: "已切换当前 DSH 档案至“{{name}}”。",
    profileActionError: "执行 DSH 档案操作失败。",
    alignmentTitle: "档案对齐",
    dryRunAlign: "预检对齐",
    dryRunAlignA11y: "预检 DSH 档案对齐",
    alignProfiles: "执行对齐",
    alignProfilesA11y: "对齐 DSH 档案",
    alignDryRunDone: "预检完成：预计更新 {{count}} 个档案。",
    alignApplied: "已对齐 {{count}} 个档案。",
    alignAlreadyDone: "所有可写 DSH 档案均已对齐。",
    alignError: "执行 DSH 档案对齐失败。",
    alignPlanTitle: "对齐预检计划",
    alignAppliedTitle: "已完成对齐",
    alignedProviders: "已对齐供应商：{{list}}",
    updatedProfiles: "已更新档案：{{list}}",
    skippedReadOnly: "已跳过只读：{{list}}",
    pluginsTitle: "插件（{{source}} → {{target}}）",
    syncSelected: "同步所选 ({{count}})",
    syncing: "同步中...",
    syncSelectedA11y: "同步所选插件",
    syncRequiresScope:
      "同步插件需要在 CC-Switch 本地 Bridge 设置中授予“plugins”权限。",
    noWritableProfile:
      "请先创建或选择一个可写 CLI 档案（如 'acp'）以查看和同步插件。",
    pluginsSynced: "插件已同步至“{{profile}}”。",
    pluginsSyncError: "同步所选 DSH 插件失败。",
    pluginMembership: "桌面端：{{desktop}} · 目标：{{target}}",
    syncResultSummary:
      "档案：{{profile}} · 新增：{{added}} · 移除：{{removed}} · 跳过：{{skipped}}",
    class_synced: "已同步",
    class_syncable: "可同步",
    class_optional: "可选",
    class_ui_only_excluded: "仅限桌面 UI（已排除）",
  },
  popover: {
    defaultSubtitle: "CC-Switch 本地 Bridge API v1",
    refreshA11y: "刷新 Bridge 数据",
    closeA11y: "关闭弹窗",
    unmapped: "当前 Agent 提供商未映射到任何 CC-Switch 应用。",
    unavailableTitle: "Bridge 不可用",
    unavailableDesc: "无法从守护进程查询 CC-Switch Bridge。",
    dshTitle: "DSH 档案与插件",
    dshLoading: "正在加载 DSH 隔离状态...",
    dshProfiles: "档案：{{count}}（{{active}}）",
    dshNoneActive: "无激活档案",
    dshPlugins: "可同步插件：{{syncable}} · 已排除：{{excluded}}",
    dshUnavailable: "暂无法获取 DSH 摘要。",
    openFullHub: "打开完整协同中心",
    openFullHubA11y: "打开完整 CC-Switch 协同中心",
    pillOffline: "{{app}} · 离线",
    pillTitle: "CC-Switch 协同中心（{{app}}）",
  },
  settings: {
    loadError: "无法加载设置",
    retry: "重试",
    invalidSettings: "已保存的设置格式无效",
    reset: "重置",
    sectionInterface: "界面显示",
    showPillLabel: "显示输入框状态胶囊",
    showPillHint: "在已映射的 Agent 输入框上方显示 CC-Switch 供应商胶囊。",
    showProxyLabel: "显示本地路由详情",
    showProxyHint: "在协同中心页面显示本地路由服务接管状态与网关契约提示。",
    sectionCoordination: "协同行为",
    autoReloadLabel: "切换后自动重载空闲会话",
    autoReloadHint:
      "在 CC-Switch 提交供应商、模式、路由或聚合变更后，自动重载匹配的空闲会话；正在执行的回合将在结束后重载。",
    agyEnvLabel: "Antigravity 网关环境变量兜底",
    agyEnvHint:
      "仅当 Antigravity 处于本地路由接管状态时，在打开会话时注入 AGY_LLM_GATEWAY_URL 与 PROXY_MANAGED 占位密钥。",
  },
  codebuddy: {
    region_cn: "国内版",
    region_intl: "国际版",
    region_ioa: "iOA",
    region_enterprise: "企业版",
    region_unknown: "未知区域",
    claimAll: "一键领积分",
    claimAllCount: "一键领积分 ({{count}})",
    claimingAll: "领取中...",
    claimAllNone: "暂无可领取每日积分的账号。",
    claimAllSummary:
      "每日签到完成：新领取 {{claimed}} 个，已领过 {{already}} 个，失败 {{failed}} 个。",
    rewardChecking: "正在查询每日积分...",
    rewardClaimable: "可领 +{{amount}} 积分",
    rewardClaimedToday: "今日已领取",
    rewardInactive: "活动暂未开启",
    rewardClaimButton: "领取 {{amount}} 积分",
    rewardClaiming: "领取中...",
    rewardStreak: "连续 {{days}} 天",
    rewardClaimedNotice: "已为 {{label}} 领取 {{amount}} 积分。",
    rewardAlreadyNotice: "{{label}} 今天已签到。",
    rewardFailedNotice: "为 {{label}} 领取每日积分失败。",
    rewardRetryA11y: "刷新 {{label}} 的每日签到状态",
    rewardQuotaLabel: "额度：{{summary}}",
  },
};

export const hubMessages = defineTranslations({
  resources: {
    en,
    zh: zhCN,
    "zh-CN": zhCN,
  },
});

export function useHubTranslation() {
  return useTranslation(hubMessages);
}

export type HubT = ReturnType<typeof useHubTranslation>["t"];

export function translateMode(t: HubT, mode?: string | null): string {
  switch (mode) {
    case "direct":
      return t("mode.direct");
    case "route":
      return t("mode.route");
    case "stack":
      return t("mode.stack");
    case "additive":
      return t("mode.additive");
    case null:
    case undefined:
    case "":
      return t("mode.unknown");
    default:
      return mode;
  }
}

export function translateProviderKind(t: HubT, kind: string): string {
  switch (kind) {
    case "official_account":
      return t("provider.kind_official_account");
    case "official_native":
      return t("provider.kind_official_native");
    case "third_party":
      return t("provider.kind_third_party");
    default:
      return kind;
  }
}

export function translateBlockedReason(t: HubT, reason?: string | null): string | null {
  if (!reason) return null;
  switch (reason) {
    case "OFFICIAL_BLOCKED_BY_PROXY":
      return t("provider.blocked_OFFICIAL_BLOCKED_BY_PROXY");
    case "CANNOT_ROUTE":
      return t("provider.blocked_CANNOT_ROUTE");
    case "REQUIRES_ROUTING":
      return t("provider.blocked_REQUIRES_ROUTING");
    case "PROTOCOL_MISMATCH":
      return t("provider.blocked_PROTOCOL_MISMATCH");
    case "ACCOUNT_EXPIRED":
      return t("provider.blocked_ACCOUNT_EXPIRED");
    case "ACCOUNT_UNBOUND":
      return t("provider.blocked_ACCOUNT_UNBOUND");
    case "ACCOUNT_MISSING":
      return t("provider.blocked_ACCOUNT_MISSING");
    default:
      return reason;
  }
}

export function translateUnpublishedReason(t: HubT, reason?: string | null): string | null {
  if (!reason) return null;
  switch (reason) {
    case "cannotRoute":
      return t("provider.unpublished_cannotRoute");
    case "wireProtocol":
      return t("provider.unpublished_wireProtocol");
    case "noModels":
      return t("provider.unpublished_noModels");
    default:
      return reason;
  }
}

export function translateStackNotice(t: HubT, notice?: string | null): string | null {
  if (!notice) return null;
  switch (notice) {
    case "routeOwnsCatalog":
      return t("provider.stackNotice_routeOwnsCatalog");
    case "officialModelsBundled":
      return t("provider.stackNotice_officialModelsBundled");
    case "officialModelsUnavailable":
      return t("provider.stackNotice_officialModelsUnavailable");
    case "officialModelsOutdated":
      return t("provider.stackNotice_officialModelsOutdated");
    default:
      return notice;
  }
}

export function translateDisconnectReason(t: HubT, reason?: string | null): string | null {
  if (!reason) return null;
  switch (reason) {
    case "not_configured":
      return t("status.reason_not_configured");
    case "unreadable":
      return t("status.reason_unreadable");
    case "invalid_json":
      return t("status.reason_invalid_json");
    case "invalid_schema":
      return t("status.reason_invalid_schema");
    case "incompatible_version":
      return t("status.reason_incompatible_version");
    case "invalid_base_url":
      return t("status.reason_invalid_base_url");
    case "stale_pid":
      return t("status.reason_stale_pid");
    case "unreachable":
      return t("status.reason_unreachable");
    default:
      return t("status.reason_unknown", { reason });
  }
}

export function translatePluginClass(t: HubT, classification: string): string {
  switch (classification) {
    case "synced":
      return t("dsh.class_synced");
    case "syncable":
      return t("dsh.class_syncable");
    case "optional":
      return t("dsh.class_optional");
    case "ui_only_excluded":
      return t("dsh.class_ui_only_excluded");
    default:
      return classification;
  }
}
