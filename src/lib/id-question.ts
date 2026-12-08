/**
 * Is this form question the student's university ID? Forms word it many ways: «الرقم الجامعي»,
 * «كود الطالب», «ال ID», «الايدي», «ID», «Student ID»…
 */
const AR =
  /(الرقم\s*الجامعي|رقم\s*جامعي|الكود\s*الجامعي|كود\s*الطالب|(^|\s|ال)[اآإأ]?ي\s*دي(\s|$)|(^|\s|ال)\s*id(\s|$))/i;
const EN = /(university\s*id|student\s*id|(^|\s)id(\s|$))/i;

export function isIdQuestion(labelAr: string, labelEn?: string | null): boolean {
  return AR.test(labelAr.trim()) || EN.test((labelEn ?? "").trim());
}
