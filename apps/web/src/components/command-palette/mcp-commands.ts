/**
 * MCP (Model Context Protocol) commands for the command palette
 * Single command to access MCP settings - detailed setup is on that page
 */
import type { Command } from "./commands";

export const MCP_COMMANDS: Command[] = [
  {
    id: "mcp-settings",
    title: "AI 어시스턴트 연결 (MCP)",
    category: "settings",
    keywords: ["mcp", "ai", "agent", "cursor", "claude", "chatgpt", "connector", "oauth", "api", "setup", "integration", "연결", "에이전트", "연동"],
    icon: "Cpu",
    priority: 15,
    action: (ctx) => {
      ctx.navigate({ to: "/app/settings", search: { tab: "mcp" } });
      ctx.closeSearch();
    },
  },
];
