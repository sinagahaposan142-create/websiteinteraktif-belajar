import { GamificationEventType } from "@belajargratis/database";
import { z } from "zod";

/** Leaderboard scopes: class/school (spatial) x weekly/monthly/all-time (temporal). */
export const LEADERBOARD_SCOPES = ["class", "school"] as const;
export const LEADERBOARD_PERIODS = ["weekly", "monthly", "all-time"] as const;

export const leaderboardQuerySchema = z
  .object({
    classId: z.string().uuid("A valid class id is required").optional(),
    period: z.enum(LEADERBOARD_PERIODS).optional().default("all-time"),
    scope: z.enum(LEADERBOARD_SCOPES).optional().default("school"),
  })
  .refine((value) => value.scope !== "class" || value.classId !== undefined, {
    message: "A classId is required for a class-scoped leaderboard",
    path: ["classId"],
  });

export const updateXpRuleSchema = z.object({
  coins: z.coerce.number().int().min(0).max(100000).optional(),
  enabled: z.boolean().optional(),
  eventType: z.enum(GamificationEventType),
  xp: z.coerce.number().int().min(0).max(100000).optional(),
});

export const toggleClassLeaderboardSchema = z.object({
  enabled: z.boolean(),
});

export type LeaderboardQueryInput = z.infer<typeof leaderboardQuerySchema>;
export type ToggleClassLeaderboardInput = z.infer<typeof toggleClassLeaderboardSchema>;
export type UpdateXpRuleInput = z.infer<typeof updateXpRuleSchema>;
