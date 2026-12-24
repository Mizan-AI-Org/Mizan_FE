import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const hidden = { user_email: "salma@secret.ma", email: "salma@secret.ma", phone: "212600000071" };
const page = (row: object) => () => Promise.resolve({ count: 1, page: 1, page_size: 25, results: [{ ...hidden, ...row }] });
const who = { user_name: "Salma Idrissi", restaurant_name: "Zaza", channel: "whatsapp", created_at: "2026-12-24T10:00:00Z" };
vi.mock("@/lib/platformApi", () => ({
  platformApi: {
    users: page({ id: "u", first_name: "Salma", last_name: "Idrissi", role: "WAITER", is_active: true, restaurant: "z", restaurant_name: "Zaza" }),
    agentConversations: page({ ...who, conversation_id: "c", user_id: "u", restaurant_id: "z", turn_count: 1, success_count: 1, fail_count: 0, last_at: who.created_at }),
    agentTurns: page({ ...who, id: "t", user: "u", restaurant: "z", input_text: "hi", execution_success: true }),
    briefings: page({ id: "b", kind: "morning", kind_label: "Morning briefing", status: "sent", body: "", restaurant_id: "z", restaurant_name: "Zaza", recipients: [] }),
    agencies: page({ id: "g", name: "Fixers", ownerName: "salma@secret.ma", linkedCount: 1, openJobs: 0 }),
  },
}));

const LISTS = {
  People: () => import("@/pages/platform-admin/UsersPage"), Chats: () => import("@/pages/platform-admin/ConversationsPage"),
  Answers: () => import("@/pages/platform-admin/AgentTurnsPage"), Briefings: () => import("@/pages/platform-admin/BriefingsPage"),
  Agencies: () => import("@/pages/platform-admin/AgenciesPage"),
};

describe("people in lists", () => {
  it.each(Object.entries(LISTS))("%s shows no email and no phone number", async (name, load) => {
    const { default: Page } = await load();
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}><MemoryRouter><Page /></MemoryRouter></QueryClientProvider>,
    );
    await screen.findByText(name === "Agencies" ? "Fixers" : "Zaza");
    expect(container.innerHTML).not.toMatch(/secret\.ma|212600000071/);
    if (["People", "Chats", "Answers"].includes(name)) {
      expect(screen.getByRole("link", { name: "Salma Idrissi" }).getAttribute("href")).toBe("/admin/users/u");
      expect(screen.getByRole("link", { name: "Zaza" }).getAttribute("href")).toBe("/admin/tenants/z");
    }
  });
});
