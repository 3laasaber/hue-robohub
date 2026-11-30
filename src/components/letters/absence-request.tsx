/**
 * «طلب رفع غياب»: a request to the faculty's vice dean to lift the absence for the days of a workshop,
 * an expo or an event, on the Faculty of AI & Informatics letterhead (HUE logo, the faculty seal, the
 * gold frame and the university's contacts), signed by the team's founder or their deputy.
 *  · for the organizing team: their names on the list, each one signs next to their name;
 *  · for the students: who was scanned present, with their university IDs (no signatures).
 * Each period (a day, or a run of days) has its own list: who came then.
 * For a workshop each day says the hours too («من الساعة … إلى الساعة …»). Official Arabic: kept out
 * of the app's translation (translate="no"); the sheet that fills it in is src/portal/trip-letter.tsx.
 */
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export type AbsenceKind = "workshop" | "expo" | "event";
export type AbsenceMode = "team" | "students";
/** A day (or a run of days), and for a workshop its hours ("HH:MM", 24h). */
export type AbsencePeriod = {
  from: string;
  to?: string;
  start?: string;
  end?: string;
  /** Which lecture periods, in words (e.g. «الفترة الثانية والثالثة والرابعة»). */
  note?: string;
};
export type Absence = {
  kind: AbsenceKind;
  periods: AbsencePeriod[];
  reason?: string;
  /** Who it's for: the organizing team (named, they sign) or the students (who were scanned present). */
  mode?: AbsenceMode;
  /** The organizing team, one per line: «الاسم» or «الاسم - الرقم الجامعي». */
  team?: string;
  /** The organizing team's own days (the team picks them); the students' are `periods`. */
  team_periods?: AbsencePeriod[];
};
/** Who the request goes to, and who signs it (the founder or their deputy). */
export type AbsenceTo = { title: string; name: string; role: string; signRole: string; signName: string };
export type AbsenceRow = { name: string; sid?: string };

const KIND_AR: Record<AbsenceKind, string> = { workshop: "ورشة العمل", expo: "المعرض", event: "فعالية" };

/** The organizing team's lines → names (and university IDs after a dash). */
export function teamRows(text?: string): AbsenceRow[] {
  return (text ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = /^(.*?)\s*[-–—|،,]\s*([\dA-Za-z٠-٩/.-]{4,})\s*$/.exec(l);
      return m ? { name: m[1].trim(), sid: m[2] } : { name: l };
    });
}

/** The reason paragraph, by what it was and who it's for (the team can rewrite it). */
export function absenceReason(kind: AbsenceKind, event: string, mode: AbsenceMode = "students") {
  const e = event.trim() ? ` «${event.trim()}»` : "";
  if (mode === "team")
    return `وذلك نظرًا لانشغالهم بأعمال تنظيم ${KIND_AR[kind]}${e} والإعداد والتجهيز لها، ومتابعة الطلاب والإشراف عليهم، بما يليق باسم الكلية والجامعة.`;
  if (kind === "workshop")
    return `وذلك نظرًا لحضورهم ورشة العمل${e} التي ينظمها مجتمع BuildX HUE بالكلية، والتي تهدف إلى تنمية المهارات العملية في مجالات الروبوتات والذكاء الاصطناعي.`;
  if (kind === "expo")
    return `وذلك نظرًا لمشاركتهم في المعرض${e} ضمن وفد مجتمع BuildX HUE، بما يليق باسم الكلية والجامعة.`;
  return `وذلك نظرًا لمشاركتهم في فعالية${e} مع مجتمع BuildX HUE بالكلية، بما يليق باسم الكلية والجامعة.`;
}

/** An ISO time → its day in Cairo (YYYY-MM-DD). */
export const cairoDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
/** Is this day inside the period? */
export const inPeriod = (day: string, p: AbsencePeriod) =>
  day >= p.from && day <= (p.to && p.to > p.from ? p.to : p.from);

/** 2026-11-06 → 06/11/2026 */
export const dmy = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split("-").reverse().join("/") : d);
function timeParts(t: string): [string, string] {
  const m = /^(\d{1,2}):(\d{2})/.exec(t);
  if (!m) return [t, ""];
  const h = Number(m[1]);
  return [`${h % 12 || 12}:${m[2]}`, h < 12 ? "صباحًا" : h < 15 ? "ظهرًا" : h < 18 ? "عصرًا" : "مساءً"];
}
/** 14:30 → «2:30 ظهرًا» */
export function arTime(t: string) {
  const [clock, part] = timeParts(t);
  return part ? `${clock} ${part}` : clock;
}
const dayAr = (d: string) =>
  new Intl.DateTimeFormat("ar-EG", { weekday: "long", timeZone: "Africa/Cairo" }).format(
    new Date(`${d}T12:00:00Z`),
  );

const Num = ({ children }: { children: string }) => (
  <bdi dir="ltr" style={{ unicodeBidi: "isolate", whiteSpace: "nowrap" }}>
    {children}
  </bdi>
);
/** The clock in its own left-to-right run, the word after it in Arabic order. */
function Time({ t }: { t: string }) {
  const [clock, part] = timeParts(t);
  return (
    <>
      <Num>{clock}</Num>
      {part && ` ${part}`}
    </>
  );
}

/** One period in words: «يوم الخميس 06/11/2026 من الساعة 10:00 صباحًا إلى الساعة 2:00 ظهرًا». */
export function PeriodText({ p, hours }: { p: AbsencePeriod; hours: boolean }) {
  const range = !!p.to && p.to !== p.from;
  return (
    <>
      {range ? (
        <>
          من <Num>{dmy(p.from)}</Num> إلى <Num>{dmy(p.to!)}</Num>
        </>
      ) : (
        <>
          يوم {p.from ? dayAr(p.from) : ""} <Num>{dmy(p.from)}</Num>
        </>
      )}
      {hours && p.start && (
        <>
          {" "}
          من الساعة <Time t={p.start} />
          {p.end && (
            <>
              {" "}
              إلى الساعة <Time t={p.end} />
            </>
          )}
        </>
      )}
      {p.note?.trim() && <> ({p.note.trim()})</>}
    </>
  );
}

const GOLD = "#e3a92a";
const RED = "#a31515";
const NAVY = "#14213d";
const ORD = ["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة"];
const FONT = "'Cairo', 'Noto Kufi Arabic', 'Segoe UI', Tahoma, Arial, sans-serif";
const pageStyle: React.CSSProperties = {
  width: 794,
  height: 1123,
  boxSizing: "border-box",
  background: "#fff",
  color: NAVY,
  fontFamily: FONT,
  position: "relative",
  padding: "28px 40px",
};

/** The faculty letterhead, the gold frame and the university's contacts. */
function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div dir="rtl" lang="ar" translate="no" data-testid="absence-page" style={pageStyle}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <img
          src={`${BASE_PATH}/brand/faculty-ai-horus.jpg`}
          alt="Faculty of Artificial Intelligence, Horus University"
          style={{
            width: 112,
            height: 112,
            borderRadius: "50%",
            objectFit: "cover",
            border: `3px solid ${GOLD}`,
          }}
        />
        <div style={{ flex: 1, textAlign: "left", lineHeight: 1.5 }}>
          <div
            dir="ltr"
            style={{
              fontSize: 13.5,
              fontWeight: 700,
              color: "#2b3f8f",
              fontFamily: "Arial, Helvetica, sans-serif",
            }}
          >
            Faculty of Artificial Intelligence &amp; Informatics
          </div>
          <div style={{ fontSize: 14, fontWeight: 700 }}>كلية الذكاء الاصطناعي والمعلومات</div>
          <div style={{ height: 2, background: GOLD, marginTop: 6 }} />
        </div>
        <img
          src={`${BASE_PATH}/brand/hue-logo.png`}
          alt="Horus University – Egypt"
          style={{ width: 200, height: "auto" }}
        />
      </div>
      <div style={{ position: "absolute", top: 146, bottom: 60, right: 40, width: 2.5, background: GOLD }} />
      <div
        style={{ position: "absolute", bottom: 60, right: 40, left: 120, height: 2.5, background: GOLD }}
      />
      <div style={{ position: "absolute", top: 146, bottom: 230, left: 40, width: 2.5, background: GOLD }} />
      <div style={{ padding: "18px 36px 0 28px" }}>{children}</div>
      <div
        dir="ltr"
        style={{
          position: "absolute",
          left: 50,
          bottom: 72,
          fontSize: 12.5,
          fontWeight: 600,
          lineHeight: 1.7,
          fontFamily: "Arial, Helvetica, sans-serif",
          textAlign: "left",
        }}
      >
        <div>International Coastal Road, New Damietta City</div>
        <div>01144455581 - 0114445582 · 05739200</div>
        <div>www.horus.edu.eg · info@horus.edu.eg</div>
      </div>
    </div>
  );
}

/** The founder (or their deputy) signs every request. */
function FounderSign({ to, date }: { to: AbsenceTo; date: string }) {
  return (
    <div
      data-testid="absence-sign"
      style={{
        marginTop: 14,
        width: 300,
        textAlign: "center",
        fontSize: 18,
        fontWeight: 800,
        lineHeight: 2,
      }}
    >
      <div>{to.signRole || "مؤسس فريق BuildX HUE"}</div>
      <div style={{ fontSize: 15, fontWeight: 700 }}>أو من ينوب عنه</div>
      <div>{to.signName || "الاسم: ..............................."}</div>
      <div>التوقيع: ...............................</div>
      <div>
        بتاريخ: <Num>{dmy(date)}</Num>
      </div>
    </div>
  );
}

/** The vice dean signs the request (bottom right), next to the founder's signature (left). */
function ApproverSign({ to }: { to: AbsenceTo }) {
  return (
    <div
      data-testid="absence-approver"
      style={{ width: 300, textAlign: "center", fontSize: 18, fontWeight: 800, lineHeight: 2 }}
    >
      <div>{to.role}</div>
      <div>{to.name ? `أ.د/ ${to.name}` : "..............................."}</div>
      <div>التوقيع: ...............................</div>
    </div>
  );
}

/** The request itself: to the vice dean, the days (and hours), why, and both signatures. */
export function AbsenceLetterPage({
  to,
  a,
  event,
  counts,
  date,
}: {
  to: AbsenceTo;
  a: Absence;
  event: string;
  /** How many on each period's list (the periods with a day, in order). */
  counts: number[];
  /** The day it's written (YYYY-MM-DD). */
  date: string;
}) {
  const mode = a.mode ?? "students";
  const periods = a.periods.filter((p) => p.from);
  const hours = a.kind === "workshop";
  const p: React.CSSProperties = {
    fontSize: 19,
    lineHeight: 2,
    margin: 0,
    fontWeight: 600,
    textAlign: "justify",
  };
  const dotted: React.CSSProperties = { borderBottom: "1.5px dotted #6b7aa6" };
  const ev = event.trim() ? ` «${event.trim()}»` : "";
  const many = periods.length > 1;
  const lists = many ? "بالكشوف المرفقة (كشف لكل فترة)" : "بالكشف المرفق";
  const whom =
    mode === "team" ? (
      <>
        أعضاء فريق التنظيم بمجتمع BuildX HUE
        {!many && (
          <>
            ، وعددهم (<b>{counts[0] ?? 0}</b>)
          </>
        )}
        ، والموضحة أسماؤهم {lists}
      </>
    ) : many ? (
      <>
        الطلاب المشاركين في {KIND_AR[a.kind]}
        {ev} مع مجتمع BuildX HUE، والموضحة أسماؤهم {lists}
      </>
    ) : (
      <>
        عدد (<b>{counts[0] ?? 0}</b>) من الطلاب المشاركين في {KIND_AR[a.kind]}
        {ev} مع مجتمع BuildX HUE، والموضحة أسماؤهم {lists}
      </>
    );
  const range = periods.length === 1 && !!periods[0].to && periods[0].to !== periods[0].from;
  return (
    <Frame>
      <p
        style={{ fontSize: 24, fontWeight: 800, color: RED, margin: 0, textAlign: "center", lineHeight: 1.7 }}
      >
        {to.title} {to.name}
      </p>
      <p
        style={{ fontSize: 24, fontWeight: 800, color: RED, margin: 0, textAlign: "center", lineHeight: 1.7 }}
      >
        {to.role}
      </p>
      <p style={{ fontSize: 21, fontWeight: 800, textAlign: "center", margin: "6px 0 10px" }}>
        تحية طيبة وبعد،،،
      </p>
      {periods.length <= 1 ? (
        <p style={{ ...p, ...dotted }}>
          نتقدم إلى سيادتكم بطلب التكرم بالموافقة على رفع الغياب عن {whom}،{" "}
          {periods[0] ? <PeriodText p={periods[0]} hours={hours} /> : ""}.
        </p>
      ) : (
        <>
          <p style={{ ...p, ...dotted }}>
            نتقدم إلى سيادتكم بطلب التكرم بالموافقة على رفع الغياب عن {whom}، خلال الفترات التالية:
          </p>
          {periods.map((x, i) => (
            <p key={i} style={{ ...p, ...dotted, paddingRight: 18 }}>
              <span style={{ color: GOLD }}>■</span> الفترة {ORD[i] ?? i + 1}:{" "}
              <PeriodText p={x} hours={hours} /> (عددهم <b>{counts[i] ?? 0}</b>).
            </p>
          ))}
        </>
      )}
      <p style={{ ...p, ...dotted, marginTop: 6 }}>
        {a.reason?.trim() || absenceReason(a.kind, event, mode)}
      </p>
      <p style={{ ...p, ...dotted, marginTop: 6 }}>
        لذا نلتمس من سيادتكم التكرم بالموافقة على رفع الغياب عنهم{" "}
        {periods.length > 1 ? "خلال الفترات المذكورة" : range ? "خلال الفترة المذكورة" : "في هذا اليوم"}.
      </p>
      <p style={{ fontSize: 20, fontWeight: 800, textAlign: "center", margin: "14px 0 0" }}>
        وتفضلوا بقبول فائق الاحترام والتقدير.
      </p>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 16,
          marginTop: 14,
        }}
      >
        <ApproverSign to={to} />
        <FounderSign to={to} date={date} />
      </div>
      <p style={{ fontSize: 14, fontWeight: 700, margin: "10px 0 0", color: "#4b5563" }}>
        مرفق: {many ? `${periods.length} كشوف` : "كشف"} بأسماء {mode === "team" ? "فريق التنظيم" : "الطلاب"}.
      </p>
    </Frame>
  );
}

export const ABSENCE_ROWS = 20;

/** A period's list: the team's names to sign next to, or the students who were scanned present that day. */
export function AbsenceListPage({
  to,
  a,
  event,
  period,
  periodNo,
  rows,
  from,
  pageNo,
  pages,
  last,
  date,
}: {
  to: AbsenceTo;
  a: Absence;
  event: string;
  /** The period this list is for (and its place, when there are several). */
  period?: AbsencePeriod;
  periodNo?: number;
  /** This page's lines. */
  rows: AbsenceRow[];
  /** How many came before this page (for the numbers). */
  from: number;
  pageNo: number;
  pages: number;
  last: boolean;
  date: string;
}) {
  const team = (a.mode ?? "students") === "team";
  const cell: React.CSSProperties = {
    border: "1.5px solid #34406b",
    padding: "0 10px",
    height: 34,
    fontSize: 16,
  };
  const head: React.CSSProperties = { ...cell, background: "#eef1fa", fontWeight: 800, textAlign: "center" };
  return (
    <Frame>
      <p style={{ fontSize: 21, fontWeight: 800, textAlign: "center", margin: "0 0 4px" }}>
        كشف بأسماء {team ? "فريق التنظيم" : "الطلاب المشاركين"}
      </p>
      <p style={{ fontSize: 16, fontWeight: 700, textAlign: "center", margin: "0 0 10px" }}>
        {KIND_AR[a.kind]} «{event.trim()}»{pages > 1 ? ` · صفحة ${pageNo} من ${pages}` : ""}
      </p>
      {period?.from && (
        <p style={{ fontSize: 16, fontWeight: 700, textAlign: "center", margin: "0 0 10px", color: RED }}>
          {periodNo != null ? `الفترة ${ORD[periodNo] ?? periodNo + 1}: ` : ""}
          <PeriodText p={period} hours={a.kind === "workshop"} />
        </p>
      )}
      <table
        style={{ width: "100%", borderCollapse: "collapse", fontWeight: 600 }}
        data-testid="absence-list"
      >
        <thead>
          <tr>
            <th style={{ ...head, width: 46 }}>م</th>
            <th style={head}>الاسم</th>
            <th style={{ ...head, width: 170 }}>الرقم الجامعي</th>
            {team && <th style={{ ...head, width: 150 }}>التوقيع</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td style={{ ...cell, textAlign: "center" }}>{from + i + 1}</td>
              <td style={cell}>{r.name}</td>
              <td style={{ ...cell, textAlign: "center" }}>{r.sid ? <Num>{r.sid}</Num> : ""}</td>
              {team && <td style={cell} />}
            </tr>
          ))}
        </tbody>
      </table>
      {last && <FounderSign to={to} date={date} />}
    </Frame>
  );
}
