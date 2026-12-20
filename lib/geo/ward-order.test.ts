import { describe, it, expect } from "vitest";
import { sortWards } from "./ward-order";

const sorted = (...names: string[]) => sortWards(names.map((name) => ({ name }))).map((w) => w.name);

describe("sortWards", () => {
  it("sorts digits by value (Ibadan South-West)", () => {
    expect(sorted("Ward 10 SW8 II", "Ward 2 SW 1", "Ward 1 C2", "Ward 11 SW9 (I)")).toEqual([
      "Ward 1 C2",
      "Ward 2 SW 1",
      "Ward 10 SW8 II",
      "Ward 11 SW9 (I)",
    ]);
  });

  it("sorts Roman numerals by value (Ibadan North)", () => {
    expect(sorted("Ward IX, N6B Part I", "Ward V, N5B", "Ward X, N6B Part II", "Ward IV, N5A", "Ward VIII, N6A Part III")).toEqual([
      "Ward IV, N5A",
      "Ward V, N5B",
      "Ward VIII, N6A Part III",
      "Ward IX, N6B Part I",
      "Ward X, N6B Part II",
    ]);
  });

  it("sorts spelled-out numbers by value (Calabar South)", () => {
    expect(sorted("Eight (8)", "Eleven (11)", "One (1)", "Two (2)")).toEqual(["One (1)", "Two (2)", "Eight (8)", "Eleven (11)"]);
  });

  it("keeps place names alphabetical and does not mistake a word for a numeral", () => {
    expect(sorted("Vom", "Nimo II", "Ikeja", "Nimo I", "Abba", "Ivo")).toEqual(["Abba", "Ikeja", "Ivo", "Nimo I", "Nimo II", "Vom"]);
  });

  it("keeps a quoted letter as a letter (Irewole, Orolu, Ado-Ekiti)", () => {
    expect(sorted("Ikire 'J'", "Ikire 'I'", "Ikire 'A'", "Ikire 'H'")).toEqual(["Ikire 'A'", "Ikire 'H'", "Ikire 'I'", "Ikire 'J'"]);
  });

  it("sorts a number word in brackets by value (Port Harcourt)", () => {
    expect(sorted("Rumuwoji (Three)", "Rumuwoji (Two)", "Rumuwoji (One)")).toEqual([
      "Rumuwoji (One)",
      "Rumuwoji (Two)",
      "Rumuwoji (Three)",
    ]);
  });

  it("does not change the list it is given", () => {
    const wards = [{ name: "Ward 10" }, { name: "Ward 2" }];
    sortWards(wards);
    expect(wards[0].name).toBe("Ward 10");
  });
});
