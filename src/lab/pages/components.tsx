"use client";
/** Searchable bilingual catalog, driven by the same definitions as the circuit editor. */
import { useMemo, useState } from "react";
import { PartSheet, SupportBadge } from "../circuit/panels";
import { CATEGORIES, PARTS, type PartDef } from "../circuit/parts";
import { PartArt } from "../circuit/render";
import { useLang } from "../i18n";
import { Button, Input, Modal, Select } from "../ui";

function Art({ def }: { def: PartDef }) {
  const b = def.box;
  return (
    <svg viewBox={`${b.x - 6} ${b.y - 6} ${b.w + 12} ${b.h + 12}`} className="h-32 w-full" aria-hidden>
      <PartArt p={{ id: def.type, type: def.type, x: 0, y: 0, rot: 0, props: { ...def.defaults } }} />
    </svg>
  );
}

export function ComponentsPage() {
  const { t, l } = useLang();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("all");
  const [support, setSupport] = useState("all");
  const [selected, setSelected] = useState<PartDef | null>(null);
  const [mode, setMode] = useState<"docs" | "pinout">("docs");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return PARTS.filter((p) =>
      (category === "all" || p.category === category) &&
      (support === "all" || p.support === support) &&
      (!s || `${p.type} ${p.name.en} ${p.name.ar} ${p.keywords ?? ""}`.toLowerCase().includes(s))
    );
  }, [q, category, support]);
  return (
    <div className="grid gap-6">
      <header className="grid gap-2">
        <p className="text-xs font-semibold tracking-widest text-cyan uppercase">BuildX Lab / {l({ en: "Library", ar: "المكتبة" })}</p>
        <h1 className="font-display text-3xl font-bold">{t("navComponents")}</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-mist">{l({ en: "Explore every available part, check its pins and see exactly what the simulator supports.", ar: "استكشف كل المكونات المتاحة واعرف أطرافها ووظائفها وإمكانيات المحاكاة لكل قطعة." })}</p>
        <p className="text-sm text-fog" aria-live="polite">{list.length} / {PARTS.length} {l({ en: "components", ar: "مكوّن" })}</p>
      </header>
      <div className="grid gap-3 rounded-2xl border border-rim bg-deep p-4 sm:grid-cols-3">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={l({ en: "Search components…", ar: "ابحث عن مكوّن…" })} aria-label={t("search")} />
        <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label={l({ en: "Category", ar: "الفئة" })}>
          <option value="all">{l({ en: "All categories", ar: "كل الفئات" })}</option>
          {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{l(c.label)}</option>)}
        </Select>
        <Select value={support} onChange={(e) => setSupport(e.target.value)} aria-label={l({ en: "Simulation support", ar: "دعم المحاكاة" })}>
          <option value="all">{l({ en: "All support levels", ar: "كل مستويات الدعم" })}</option>
          <option value="sim">{t("simulated")}</option>
          <option value="partial">{t("partial")}</option>
          <option value="visual">{t("visualOnly")}</option>
        </Select>
      </div>
      {!list.length && <div className="grid justify-items-center gap-3 rounded-xl border border-rim p-8 text-center text-mist">
        <p>{l({ en: "No matching components.", ar: "لا توجد مكونات مطابقة." })}</p>
        <Button onClick={() => { setQ(""); setCategory("all"); setSupport("all"); }}>{l({ en: "Clear filters", ar: "مسح الفلاتر" })}</Button>
      </div>}
      {CATEGORIES.map((c) => {
        const items = list.filter((p) => p.category === c.key);
        if (!items.length) return null;
        return (
          <section key={c.key}>
            <h2 className="mb-3 flex items-center gap-3 text-sm font-semibold tracking-wide text-fog uppercase">{l(c.label)} <span className="font-mono">{items.length}</span></h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {items.map((p) => (
                <article key={p.type} className="flex min-w-0 flex-col rounded-2xl border border-rim bg-deep p-3">
                  <div className="grid h-40 place-items-center rounded-xl bg-[#e8edf4] p-3">
                    <Art def={p} />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold leading-snug text-frost">{l(p.name)}</h3>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <SupportBadge support={p.support} />
                    <span className="text-xs text-fog">{p.pins(p.defaults).length} {l({ en: "pins", ar: "طرف" })}</span>
                  </div>
                  {p.note && <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-mist">{l(p.note)}</p>}
                  <div className="mt-auto flex flex-wrap gap-2 pt-4">
                    <button type="button" className="rounded-lg border border-rim px-2.5 py-1.5 text-xs text-cyan hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-cyan" onClick={() => { setMode("docs"); setSelected(p); }}>{l({ en: "Details", ar: "التفاصيل" })}</button>
                    <button type="button" className="rounded-lg border border-rim px-2.5 py-1.5 text-xs text-cyan hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-cyan" onClick={() => { setMode("pinout"); setSelected(p); }}>{l({ en: "Pinout", ar: "الأطراف" })}</button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        );
      })}
      {selected && <Modal open title={l(selected.name)} onClose={() => setSelected(null)}>
        <PartSheet type={selected.type} mode={mode} />
      </Modal>}
    </div>
  );
}
