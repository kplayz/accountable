import { describe, expect, it } from "vitest";
import { money, moneyShort } from "./money";

describe("money", () => {
  it("shows whole dollars with the currency", () => {
    expect(money(125000)).toBe("$125,000");
    expect(money(0)).toBe("$0");
    expect(money(10500)).toBe("$10,500");
    expect(money(1842500)).toBe("$1,842,500");
  });
});

describe("moneyShort", () => {
  it("keeps small amounts whole", () => {
    expect(moneyShort(950)).toBe("$950");
    expect(moneyShort(0)).toBe("$0");
  });

  it("uses k for thousands", () => {
    expect(moneyShort(50000)).toBe("$50k");
    expect(moneyShort(1500)).toBe("$1.5k");
    expect(moneyShort(185000)).toBe("$185k");
  });

  it("uses M for millions", () => {
    expect(moneyShort(1200000)).toBe("$1.2M");
    expect(moneyShort(3845500)).toBe("$3.85M");
    expect(moneyShort(999600)).toBe("$1M");
  });
});
