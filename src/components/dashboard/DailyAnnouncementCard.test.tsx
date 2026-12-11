import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LanguageContext } from "@/contexts/LanguageContext";

vi.mock("@/lib/api", () => ({
  api: { getDailyAnnouncement: vi.fn(), saveDailyAnnouncement: vi.fn() },
}));

import { api } from "@/lib/api";
import { DailyAnnouncementCard } from "./DailyAnnouncementCard";

const mocked = api as unknown as Record<"getDailyAnnouncement" | "saveDailyAnnouncement", ReturnType<typeof vi.fn>>;
const t = (k: string) => k;

const renderCard = () =>
  render(
    <LanguageContext.Provider value={{ language: "en", setLanguage: () => {}, t, isRTL: false, isChanging: false }}>
      <DailyAnnouncementCard />
    </LanguageContext.Provider>,
  );

describe("DailyAnnouncementCard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocked.getDailyAnnouncement.mockResolvedValue({ text: "", date: null });
  });

  it("loads today's text, saves a new one, and offers Remove once saved", async () => {
    mocked.saveDailyAnnouncement.mockResolvedValue({ text: "Delivery at 14:00", date: "2026-12-11" });
    renderCard();
    const box = await screen.findByLabelText("announcements.daily.title");
    expect(screen.queryByText("announcements.daily.clear")).toBeNull();
    fireEvent.change(box, { target: { value: "Delivery at 14:00" } });
    fireEvent.click(screen.getByText("announcements.daily.save"));
    await waitFor(() => expect(mocked.saveDailyAnnouncement).toHaveBeenCalledWith("Delivery at 14:00"));
    expect(await screen.findByText("announcements.daily.clear")).toBeTruthy();
  });

  it("Remove clears it", async () => {
    mocked.getDailyAnnouncement.mockResolvedValue({ text: "Old", date: "2026-12-11" });
    mocked.saveDailyAnnouncement.mockResolvedValue({ text: "", date: null });
    renderCard();
    fireEvent.click(await screen.findByText("announcements.daily.clear"));
    await waitFor(() => expect(mocked.saveDailyAnnouncement).toHaveBeenCalledWith(""));
  });
});
