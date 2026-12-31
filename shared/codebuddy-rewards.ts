import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const RewardEditionSchema = z.enum(["cn", "intl"]);

export const RewardStatusSchema = z.object({
  edition: RewardEditionSchema,
  activityName: z.string().nullable(),
  themeName: z.string().nullable(),
  active: z.boolean(),
  todayCheckedIn: z.boolean(),
  dailyCredit: z.number().nonnegative(),
  todayCredit: z.number().nonnegative(),
  streakDays: z.number().int().nonnegative(),
  cumulativeDays: z.number().int().nonnegative(),
  totalCredits: z.number().nullable(),
  startTime: z.string().nullable(),
  endTime: z.string().nullable(),
  claimButtonText: z.string().nullable(),
});

export const RewardStatusResultSchema = z.object({
  ok: z.boolean(),
  status: RewardStatusSchema.optional(),
  error: z.string().optional(),
});

export const RewardClaimResultSchema = z.object({
  ok: z.boolean(),
  claimed: z.boolean().optional(),
  alreadyCheckedIn: z.boolean().optional(),
  credit: z.number().optional(),
  dailyCredit: z.number().optional(),
  bonusCredit: z.number().optional(),
  streakDays: z.number().optional(),
  cumulativeDays: z.number().optional(),
  message: z.string().optional(),
  error: z.string().optional(),
});

export const bridgeCodebuddyRewardStatusRpc = defineRpc({
  name: "bridge.codebuddy.rewards.status",
  permissions: ["daemon.read"],
  input: z.object({ edition: RewardEditionSchema, accountKey: z.string().optional() }),
  output: RewardStatusResultSchema,
});

export const bridgeCodebuddyRewardClaimRpc = defineRpc({
  name: "bridge.codebuddy.rewards.claim",
  permissions: ["daemon.manage"],
  input: z.object({ edition: RewardEditionSchema, accountKey: z.string().optional() }),
  output: RewardClaimResultSchema,
});

export type RewardEdition = z.infer<typeof RewardEditionSchema>;
export type RewardStatus = z.infer<typeof RewardStatusSchema>;
export type RewardStatusResult = z.infer<typeof RewardStatusResultSchema>;
export type RewardClaimResult = z.infer<typeof RewardClaimResultSchema>;

export type CodeBuddyRegion = "cn" | "intl" | "ioa" | "enterprise" | "unknown";

const IOA_DOMAINS = [
  "tencent.sso.copilot.tencent.com",
  "tencent.sso.copilot-staging.tencent.com",
  "tencent.sso.codebuddy.cn",
  "tencent.staging-sso.codebuddy.cn",
] as const;

const INTERNAL_DOMAINS = [
  "copilot.tencent.com",
  "staging-copilot.tencent.com",
  "www.codebuddy.cn",
  "staging.codebuddy.cn",
  "www.workbuddy.cn",
  "staging.workbuddy.cn",
  "test*.workbuddy.cn",
  "test*.codebuddy.cn",
] as const;

const EXTERNAL_DOMAINS = [
  "www.codebuddy.ai",
  "staging-codebuddy.tencent.com",
  "www.workbuddy.ai",
] as const;

const CLOUD_HOSTED_DOMAINS = [
  "*.sso.copilot.tencent.com",
  "*.sso.copilot-staging.tencent.com",
  "*.copilot.qq.com",
  "*.copilot-staging.qq.com",
  "*.sso.codebuddy.cn",
  "*.staging-sso.codebuddy.cn",
] as const;

function extractHostname(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const withScheme = trimmed.includes("://") ? trimmed : `https://${trimmed}`;
    return new URL(withScheme).hostname.toLowerCase();
  } catch {
    return trimmed.toLowerCase().split("/")[0]?.split(":")[0] ?? trimmed.toLowerCase();
  }
}

function matchDomainPattern(patterns: readonly string[], hostname: string): boolean {
  if (!hostname) return false;
  const target = hostname.toLowerCase();
  for (const pattern of patterns) {
    const lower = pattern.toLowerCase();
    if (lower === target) return true;
    if (!lower.includes("*")) continue;
    const escaped = lower.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^.]*");
    if (new RegExp(`^${escaped}$`).test(target)) return true;
  }
  return false;
}

export function resolveCodeBuddyRegion(domain?: string | null): CodeBuddyRegion {
  if (!domain) return "unknown";
  const host = extractHostname(domain);
  if (!host) return "unknown";
  if (matchDomainPattern(IOA_DOMAINS, host)) return "ioa";
  if (matchDomainPattern(INTERNAL_DOMAINS, host)) return "cn";
  if (matchDomainPattern(EXTERNAL_DOMAINS, host)) return "intl";
  if (matchDomainPattern(CLOUD_HOSTED_DOMAINS, host)) return "enterprise";
  if (host.includes(".sso.") || host.includes("enterprise")) return "enterprise";
  return "unknown";
}

export function rewardEditionForDomain(domain?: string | null): RewardEdition | null {
  const region = resolveCodeBuddyRegion(domain);
  if (region === "cn") return "cn";
  if (region === "intl") return "intl";
  return null;
}
