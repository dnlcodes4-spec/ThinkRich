import { describe, expect, it } from "vitest";
import { everyoneHref, personQuery, placeLine, splitMatch, teamSearchOr, voterSearchOr } from "./person-search";
import { initials } from "./initials";

describe("person search", () => {
  it("needs two characters after cleaning", () => {
    expect(personQuery("a")).toBeNull();
    expect(personQuery("  a  ")).toBeNull();
    expect(personQuery(undefined)).toBeNull();
    expect(personQuery(" Ade ")).toBe("Ade");
  });

  it("searches voters by name and membership number only", () => {
    const or = voterSearchOr("Ade")!;
    expect(or).toContain("full_name");
    expect(or).toContain("membership_number");
    for (const hidden of ["nin", "vin", "email", "phone"]) expect(or).not.toContain(`${hidden}.`);
    expect(teamSearchOr("Ade")).toContain("full_name");
  });

  it("marks the matching part, keeping the name's own capitals", () => {
    expect(splitMatch("Folake Adeyeye", "adey")).toEqual(["Folake ", "Adey", "eye"]);
    expect(splitMatch("TWM-LA", "zzz")).toEqual(["TWM-LA", "", ""]);
  });

  it("skips places that are not on record", () => {
    expect(placeLine("Oregun", null, "Lagos")).toBe("Oregun, Lagos");
  });

  it("escapes the words in the full-list link", () => {
    expect(everyoneHref("Ade & Bola")).toBe("/app/members?q=Ade+%26+Bola");
  });
});

it("takes first and last initials", () => {
  expect(["Amina Yusuf", "musa", "Ada Chi Obi", " ", "Ọlá Ṣadé"].map(initials)).toEqual(["AY", "M", "AO", "?", "ỌṢ"]);
});
