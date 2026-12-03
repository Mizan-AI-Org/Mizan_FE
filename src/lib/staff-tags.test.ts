import { describe, expect, it } from "vitest";

import {
    departmentToStaffTag,
    IDENTITY_TAGS,
    normalizeStaffTags,
    withDepartmentTag,
} from "./staff-tags";

describe("normalizeStaffTags", () => {
    it("keeps only one gender tag, last wins", () => {
        expect(normalizeStaffTags(["MALE", "FEMALE", "KITCHEN"])).toEqual(["FEMALE", "KITCHEN"]);
    });

    it("drops unknown values", () => {
        expect(normalizeStaffTags(["FEMALE", "xyz", "kitchen"])).toEqual(["FEMALE", "KITCHEN"]);
    });
});

describe("departmentToStaffTag", () => {
    it("maps HR departments onto operational tags", () => {
        expect(departmentToStaffTag("Kitchen")).toBe("KITCHEN");
        expect(departmentToStaffTag("Front of House")).toBe("FRONT_OFFICE");
        expect(departmentToStaffTag("Bar")).toBe("SERVICE");
        expect(departmentToStaffTag("unknown")).toBeNull();
    });
});

describe("withDepartmentTag", () => {
    it("adds the department tag without dropping gender", () => {
        expect(withDepartmentTag(["FEMALE"], "Kitchen")).toEqual(["FEMALE", "KITCHEN"]);
        expect(IDENTITY_TAGS).toContain("FEMALE");
    });
});
