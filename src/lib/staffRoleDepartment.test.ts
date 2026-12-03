import { describe, expect, it } from "vitest";

import { departmentForRole, profileRoleValue } from "./staffRoleDepartment";

describe("departmentForRole", () => {
  it("maps built-in role codes", () => {
    expect(departmentForRole("DISHWASHER")).toBe("Kitchen");
    expect(departmentForRole("WAITER")).toBe("Front of House");
    expect(departmentForRole("BARTENDER")).toBe("Bar");
    expect(departmentForRole("MANAGER")).toBe("Management");
  });

  it("infers a department from a custom title and never returns empty", () => {
    expect(departmentForRole("Pastry chef")).toBe("Kitchen");
    expect(departmentForRole("Hammam therapist")).toBe("Operations");
    expect(departmentForRole("")).toBe("Operations");
  });
});

describe("profileRoleValue", () => {
  it("prefers the custom title when one is stored", () => {
    expect(profileRoleValue({ role: "STAFF", custom_role_label: "Hammam therapist" })).toBe(
      "Hammam therapist",
    );
  });
});
