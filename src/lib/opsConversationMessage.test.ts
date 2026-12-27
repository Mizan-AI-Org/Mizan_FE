import { describe, expect, it } from "vitest";
import { plainInput, plainMessage } from "@/lib/opsConversationMessage";

describe("codes in chats", () => {
  it("say what the person did", () => {
    expect(["[flow 00b5c1]", "[location 33.57,-7.58]", "[location received]", "[photo received]", "[voice note received]", "[document: menu.pdf]", "[flow step sent]"].map(plainMessage))
      .toEqual(["Filled in a form", "Shared their location", "Shared their location", "Sent a photo", "Sent a voice message", "Sent a document: menu.pdf", "Sent the next step"]);
    expect(plainMessage("Bonjour\n[template morning_briefing]")).toBe("Bonjour\nSent a ready-made message: morning briefing");
  });
  it("leave ordinary words alone, brackets included", () => {
    for (const words of ["Bonjour", "Table [12] please", "[flow] is my word here"]) expect(plainMessage(words)).toBe(words);
  });
  it("fit a photo on one line", () => {
    expect(plainInput("[photo received]\nAppears to be: invoice\nSummary: Milk, 240 MAD\nmediaId: 991")).toBe("Sent a photo: Milk, 240 MAD");
    expect(plainInput("")).toBe("Nothing typed");
  });
});
