import { describe, expect, it } from "vitest";
import { practiceAccessCopy } from "./practice-access-copy.js";
import { setIsOpen } from "../server/services/entitlements.js";

describe("practice access copy", () => {
  it.each([
    [0, [false, false, false, false], "دسترسی به تمرین‌ها ندارد", "doesn’t include practice"],
    [1, [true, false, true, false], "بخش اول", "first part"],
    [2, [true, true, true, false], "بخش ۱ تا ۲", "parts 1–2"],
    [null, [true, true, true, true], "همهٔ تمرین‌های منتشرشده", "all published practice sets"],
  ])("describes maximum part %s in both languages", (cap, access, fa, en) => {
    const sets = [
      { part_no: 1, is_free: false },
      { part_no: 2, is_free: true },
      { part_no: null, is_free: true },
      { part_no: null, is_free: false },
    ];
    expect(sets.map((set) => setIsOpen(set, cap))).toEqual(access);
    const copy = practiceAccessCopy(cap);
    expect(copy.fa).toContain(fa);
    expect(copy.en).toContain(en);
  });
});
