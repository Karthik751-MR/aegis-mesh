import { describe, it, expect } from "vitest";
import { compareIdentity, usable } from "./identity";
describe("Session identity v1", () => {
  it.each([
    ["Mouse", "computer mouse"],
    ["notebook", "writing notebook"],
    ["USB flash drive", "pen drive"],
    ["Black mouse", "mouse"],
    ["Calculator 2", "scientific calculator"],
  ])("compatible %s and %s", (a, b) =>
    expect(compareIdentity(a, b, "suggested")).toBe("Compatible category"),
  );
  it.each(["notebook", "mouse", "charger", "pen", "scissors"])(
    "calculator vs %s",
    (b) =>
      expect(compareIdentity("Calculator", b, "suggested")).toBe(
        "Possible identity conflict",
      ),
  );
  it("never concludes from uncertain evidence", () => {
    expect(compareIdentity("Calculator", "notebook", "uncertain")).toMatch(
      /Ambiguous/,
    );
    expect(compareIdentity("Mouse", "charger", "unknown")).toMatch(
      /Insufficient/,
    );
    expect(compareIdentity("Own label", "charger", "suggested")).toMatch(
      /Alternative/,
    );
    expect(compareIdentity("Pen", "pen", "suggested")).toMatch(/Exact/);
  });
  it("pauses names without mutating confirmed registrations", () => {
    const names = { 1: { name: "test", source: "User confirmed" as const } };
    expect(usable(names, [1])).toEqual({});
    expect(names[1].name).toBe("test");
  });
});
