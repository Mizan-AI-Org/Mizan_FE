import { describe, expect, it } from "vitest";
import { checklistLabel, displayPersonName, roleLabel } from "./displayText";

const t = (key: string) =>
  ({
    "roles.RECEPTIONIST": "Réceptionniste",
    "checklists.builtin.restaurant_opening": "Ouverture du restaurant",
  }[key] || key);

describe("display text", () => {
  it("capitalises an all-caps name and translates known roles and checklists", () => {
    expect(displayPersonName("OUSSAMA FDIL")).toBe("Oussama Fdil");
    expect(displayPersonName("Oussama Fdil")).toBe("Oussama Fdil");
    expect(roleLabel("RECEPTIONIST", t)).toBe("Réceptionniste");
    expect(checklistLabel("Restaurant Opening", t)).toBe("Ouverture du restaurant");
    expect(checklistLabel("My custom list", t)).toBe("My custom list");
  });
});
