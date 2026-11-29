/**
 * «طلب رفع غياب»: a personal request to the faculty's vice dean to lift the absence for the days of a
 * workshop, an expo or an event, on the Faculty of AI & Informatics letterhead (HUE logo, the faculty
 * seal, the gold frame and the university's contacts). One page per person, signed with their name.
 * For a workshop each day says the hours too («من الساعة … إلى الساعة …»). Official Arabic: kept out
 * of the app's translation (translate="no"); the sheet that fills it in is src/portal/trip-letter.tsx.
 */
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export type AbsenceKind = "workshop" | "expo" | "event";
/** A day (or a run of days), and for a workshop its hours ("HH:MM", 24h). */
export type AbsencePeriod = { from: string; to?: string; start?: string; end?: string };
export type Absence = {
  kind: AbsenceKind;
  periods: AbsencePeriod[];
  reason?: string;
  who?: "each" | "one";
  name?: string;
  phone?: string;
  /** University ID, for a request in one typed name. */
  sid?: string;
};

/** The reason paragraph, by what it was (the team can rewrite it). */
export function absenceReason(kind: AbsenceKind, event: string) {
  const e = event.trim() ? ` «${event.trim()}»` : "";
  if (kind === "workshop")
    return `وذلك نظرًا لحضوري ورشة العمل${e} التي ينظمها مجتمع BuildX HUE بالكلية، والتي تهدف إلى تنمية المهارات العملية في مجالات الروبوتات والذكاء الاصطناعي.`;
  if (kind === "expo")
    return `وذلك نظرًا لانشغالي بأعمال الإعداد والتجهيز للمشاركة في المعرض${e}، والتي تتطلب متابعة وتنظيم الفرق، وتجهيز المشروعات، والإشراف على الطلاب، وإعداد الأوراق اللازمة للمشاركة، بما يليق باسم الكلية والجامعة.`;
  return `وذلك نظرًا لمشاركتي في فعالية${e} مع مجتمع BuildX HUE بالكلية، بما يليق باسم الكلية والجامعة.`;
}

/** 2026-11-06 → 06/11/2026 */
export const dmy = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split("-").reverse().join("/") : d);
/** 14:30 → «2:30 مساءً» */
export function arTime(t: string) {
  const [clock, part] = timeParts(t);
  return part ? `${clock} ${part}` : clock;
}
function timeParts(t: string): [string, string] {
  const m = /^(\d{1,2}):(\d{2})/.exec(t);
  if (!m) return [t, ""];
  const h = Number(m[1]);
  return [`${h % 12 || 12}:${m[2]}`, h < 12 ? "صباحًا" : h < 17 ? "ظهرًا" : "مساءً"];
}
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
const dayAr = (d: string) =>
  new Intl.DateTimeFormat("ar-EG", { weekday: "long", timeZone: "Africa/Cairo" }).format(
    new Date(`${d}T12:00:00Z`),
  );
const localPhone = (p?: string | null) => (p && /^\+20(1\d{9})$/.test(p) ? `0${p.slice(3)}` : (p ?? ""));

const Num = ({ children }: { children: string }) => (
  <bdi dir="ltr" style={{ unicodeBidi: "isolate", whiteSpace: "nowrap" }}>
    {children}
  </bdi>
);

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
    </>
  );
}

const GOLD = "#e3a92a";
const RED = "#a31515";
const NAVY = "#14213d";
const ORD = ["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة"];

export function AbsenceRequestPage({
  to,
  a,
  event,
  name,
  phone,
  sid,
  date,
}: {
  to: { title: string; name: string; role: string };
  a: Absence;
  event: string;
  name: string;
  phone?: string | null;
  /** Their university ID. */
  sid?: string | null;
  /** The day it's written (YYYY-MM-DD). */
  date: string;
}) {
  const periods = a.periods.filter((p) => p.from);
  const hours = a.kind === "workshop";
  const p: React.CSSProperties = {
    fontSize: 20,
    lineHeight: 2,
    margin: 0,
    fontWeight: 600,
    textAlign: "justify",
  };
  const dotted: React.CSSProperties = { borderBottom: "1.5px dotted #6b7aa6" };
  return (
    <div
      dir="rtl"
      lang="ar"
      translate="no"
      data-testid="absence-page"
      style={{
        width: 794,
        height: 1123,
        boxSizing: "border-box",
        background: "#fff",
        color: NAVY,
        fontFamily: "'Cairo', 'Noto Kufi Arabic', 'Segoe UI', Tahoma, Arial, sans-serif",
        position: "relative",
        padding: "28px 40px 28px",
      }}
    >
      {/* Letterhead: the faculty seal and name (right), the gold rule, the university logo (left). */}
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <img
          src={`${BASE_PATH}/brand/faculty-ai-horus.jpg`}
          alt="Faculty of Artificial Intelligence, Horus University"
          style={{
            width: 118,
            height: 118,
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
          style={{ width: 210, height: "auto" }}
        />
      </div>

      {/* The gold frame down the right side and along the bottom. */}
      <div style={{ position: "absolute", top: 150, bottom: 60, right: 40, width: 2.5, background: GOLD }} />
      <div
        style={{ position: "absolute", bottom: 60, right: 40, left: 120, height: 2.5, background: GOLD }}
      />
      <div style={{ position: "absolute", top: 150, bottom: 250, left: 40, width: 2.5, background: GOLD }} />

      <div style={{ padding: "24px 40px 0 30px" }}>
        <p
          style={{
            fontSize: 25,
            fontWeight: 800,
            color: RED,
            margin: 0,
            textAlign: "center",
            lineHeight: 1.7,
          }}
        >
          {to.title} {to.name}
        </p>
        <p
          style={{
            fontSize: 25,
            fontWeight: 800,
            color: RED,
            margin: 0,
            textAlign: "center",
            lineHeight: 1.7,
          }}
        >
          {to.role}
        </p>
        <p style={{ fontSize: 22, fontWeight: 800, textAlign: "center", margin: "8px 0 14px" }}>
          تحية طيبة وبعد،،،
        </p>

        {periods.length <= 1 ? (
          <p style={{ ...p, ...dotted }}>
            أتقدم إلى سيادتكم بطلب التكرم بالموافقة على رفع الغياب عني{" "}
            {periods[0] ? <PeriodText p={periods[0]} hours={hours} /> : ""}.
          </p>
        ) : (
          <>
            <p style={{ ...p, ...dotted }}>
              أتقدم إلى سيادتكم بطلب التكرم بالموافقة على رفع الغياب عني خلال الفترات التالية:
            </p>
            {periods.map((x, i) => (
              <p key={i} style={{ ...p, ...dotted, paddingRight: 18 }}>
                <span style={{ color: GOLD }}>■</span> الفترة {ORD[i] ?? i + 1}:{" "}
                <PeriodText p={x} hours={hours} />.
              </p>
            ))}
          </>
        )}
        <p style={{ ...p, ...dotted, marginTop: 6 }}>{a.reason?.trim() || absenceReason(a.kind, event)}</p>
        <p style={{ ...p, ...dotted, marginTop: 6 }}>
          لذا ألتمس من سيادتكم التكرم بالموافقة على قبول عذري ورفع الغياب{" "}
          {periods.length > 1
            ? "خلال الفترات المذكورة"
            : periods[0]?.to && periods[0].to !== periods[0].from
              ? "خلال الفترة المذكورة"
              : "عن هذا اليوم"}
          .
        </p>
        <p style={{ fontSize: 21, fontWeight: 800, textAlign: "center", margin: "16px 0 10px" }}>
          وتفضلوا بقبول فائق الاحترام والتقدير.
        </p>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ ...dotted, height: 30 }} />
        ))}

        <div style={{ marginTop: 26, fontSize: 21, fontWeight: 800, lineHeight: 2 }}>
          <div>مقدمه لسيادتكم:</div>
          <div data-testid="absence-name">{name}</div>
          <div>
            الرقم الجامعي: <Num>{sid?.trim() || "..............................."}</Num>
          </div>
          <div>
            بتاريخ: <Num>{dmy(date)}</Num>
          </div>
          <div>
            ت: <Num>{localPhone(phone) || "..............................."}</Num>
          </div>
        </div>
      </div>

      {/* The university's contacts, as on its letterhead. */}
      <div
        dir="ltr"
        style={{
          position: "absolute",
          left: 50,
          bottom: 76,
          fontSize: 13,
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
