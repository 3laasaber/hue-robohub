import { describe, expect, it } from "vitest";
import { isIdQuestion } from "./id-question";

describe("isIdQuestion", () => {
  it("finds the ID question however it's worded", () => {
    for (const l of [
      "الرقم الجامعي",
      "ال ID ",
      "الايدي ",
      "الآيدي",
      "ID",
      "id",
      "رقم جامعي",
      "كود الطالب",
      "ال ID بتاعك",
    ])
      expect(isIdQuestion(l), l).toBe(true);
    expect(isIdQuestion("x", "Student ID")).toBe(true);
  });
  it("leaves other questions alone", () => {
    for (const l of [
      "الاسم بالكامل",
      "رقم الموبايل (واتساب)",
      "السنة الدراسية",
      "اليوم االلي حضرته",
      "Video",
      "الإيميل",
      "رقم عضوية BuildX",
    ])
      expect(isIdQuestion(l), l).toBe(false);
    expect(isIdQuestion("x", "Hidden")).toBe(false);
  });
});
