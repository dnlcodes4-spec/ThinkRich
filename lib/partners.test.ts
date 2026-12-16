import { describe, expect, it } from "vitest";
import { partnershipRequestSchema } from "./partners";

const base = {
  name: "Ada Okafor",
  organization: "Campaign for Lagos",
  email: "ada@example.com",
  message: "We would like to partner with the movement.",
};

describe("partnershipRequestSchema phone", () => {
  it("stays optional", () => {
    const r = partnershipRequestSchema.safeParse({ ...base, phone: "" });
    expect(r.success && r.data.phone).toBe(undefined);
  });

  it("normalises a valid Nigerian mobile number", () => {
    const r = partnershipRequestSchema.safeParse({ ...base, phone: "0803 123 4567" });
    expect(r.success && r.data.phone).toBe("+2348031234567");
  });

  it("rejects anything that is not a Nigerian mobile number", () => {
    for (const phone of ["12345", "+44 20 7946 0958", "call me"]) {
      expect(partnershipRequestSchema.safeParse({ ...base, phone }).success, phone).toBe(false);
    }
  });
});
