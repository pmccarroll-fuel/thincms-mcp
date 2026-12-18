import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ThinCMSClient } from "../client.js";
import { formatResult, siteAwareTool } from "../helpers.js";

const windowShape = {
  period: z.enum(["7d", "30d", "90d"]).optional().describe("Days ending today (site-local). Default 7d. Ignored when start and end are given."),
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("First day, YYYY-MM-DD (site-local). Use with end; at most 366 days."),
  end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Last day, YYYY-MM-DD (site-local), inclusive. Clamped to today."),
};

function windowQuery(p: { period?: string; start?: string; end?: string }): string {
  if (p.start || p.end) return `?start=${encodeURIComponent(p.start ?? "")}&end=${encodeURIComponent(p.end ?? "")}`;
  return p.period ? `?period=${p.period}` : "";
}

export function registerReportTools(server: McpServer, client: ThinCMSClient) {
  siteAwareTool(server, client,
    "thincms_marketing_report",
    "Marketing report for a window of site-local days (Insights > Marketing Report): summary metrics with the previous period of the same length and % change (visitors, pageViews, siteChanges, subscribers, formCompletions, leadMagnetRequests, campaignsSent, handovers); visitors.days (daily views/visitors), annotations, topPages and referrers; changes.items (one row per page/post/template/navigation/block/collection/course item changed: title, edits, created/deleted, lastAt, by) plus releases published and byDay counts; marketing.days (daily subscribers/form completions/lead magnet requests), byForm, byLeadMagnet, and lists of new subscribers (awaitingConfirmation = double opt-in not yet confirmed), form submissions (name, email, source page, leadMagnet) and campaigns sent; handovers (chat take-a-message requests). Lists hold the latest 200 with `total` giving the full count. Sections you lack view access to (content, marketing, chat) are omitted. Use it to answer \"how did the site do this week and what did we change?\"",
    windowShape,
    async (params) => formatResult(await client.get(`/report${windowQuery(params)}`)),
  );

  siteAwareTool(server, client,
    "thincms_send_marketing_report",
    "Email the marketing report for a window to yourself (the signed-in user only), built with your own access. Needs a user session (hosted MCP), not an API key. To email other people on a schedule, use thincms_update_report_settings.",
    windowShape,
    async (params) => formatResult(await client.post(`/report/send-test${windowQuery(params)}`, {})),
  );

  siteAwareTool(server, client,
    "thincms_get_report_settings",
    "Get the marketing report email schedule: schedule (off|daily|weekly|monthly), weekday (0=Sunday, weekly only), time (HH:mm, site-local), timezone, lastSentAt, recipientUserIds, and members (each with canReceive = has access to at least one report section). Daily emails cover yesterday, weekly the 7 days ending yesterday, monthly the previous calendar month (sent on the 1st). Needs analytics manage.",
    {},
    async () => formatResult(await client.get(`/report/settings`)),
  );

  siteAwareTool(server, client,
    "thincms_update_report_settings",
    "Set the marketing report email schedule and recipients. All fields optional; recipientUserIds replaces the list (ids must be members of the site — get them from thincms_get_report_settings). Each recipient's copy only includes sections their own access allows. Needs analytics manage.",
    {
      schedule: z.enum(["off", "daily", "weekly", "monthly"]).optional(),
      weekday: z.number().int().min(0).max(6).optional().describe("Weekly only: 0=Sunday … 6=Saturday"),
      time: z.string().regex(/^\d{2}:\d{2}$/).optional().describe("HH:mm, 24-hour, site-local"),
      recipientUserIds: z.array(z.string()).optional().describe("Users who receive the email (replaces the list)"),
    },
    async (params) => formatResult(await client.put(`/report/settings`, params)),
  );
}
