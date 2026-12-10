import type { Metadata } from "next";
import { resolvePage, type Params } from "@/lib/page";
import { pageMeta } from "@/lib/seo";
import styles from "./showcase.module.css";

const cover = "https://3laa.site/assets/printer-cover.jpg";
const footage = "https://3laa.site/assets/custom-printer.mp4";
const source = "https://3laa.site/portfolio/#printer";
const copy = {
 en: {
  tag:"BUILDX HUE / DIGITAL FABRICATION", headline:"Built from scratch.", sub:"A custom FDM 3D printer engineered and assembled by Alaa Saber Mohamed. Inspired by CR-10 architecture, built as an independent hardware project — not a modified commercial printer.",
  watch:"Watch the machine in action", discover:"Explore the engineering", photo:"Original build photograph", film:"Original footage · 27 sec · silent", filmTitle:"Engineering in motion.", filmText:"Watch real footage from the personal build log. The machine, its motion and its hardware are the story.",
  story:"From individual components to a machine.", storyText:"BuildX V1 brings mechanics, electrical wiring, motion control and firmware together. It demonstrates the practical engineering behind additive manufacturing and the process of turning components into a working system.",
  built:"Designed & built by", builder:"Alaa Saber Mohamed", role:"AI & robotics student · Founder of BuildX HUE", profile:"Visit the builder’s portfolio",
  tech:"Inside the machine", stepsTitle:"The build process", usesTitle:"What it makes possible", useText:"A platform for exploring digital fabrication, robotics prototypes, mechanical parts and iterative design. From a digital model to a physical object, it brings hands-on engineering into focus.",
  steps:[["01","Mechanical assembly","Build the frame and align the motion system."],["02","Electronics","Wire motors, sensors and control hardware."],["03","Firmware","Configure Marlin and tune motion parameters."],["04","Calibration & testing","Check movement and refine the printing process."]],
  specs:[["Architecture","CR-10 inspired"],["Technology","FDM / material extrusion"],["Firmware","Marlin"],["Construction","Custom, from scratch"]],
  parts:[["Frame","Structural support and axis alignment"],["Motion","Controlled movement along X, Y and Z"],["Toolhead","Filament extrusion and material deposition"],["Control","Electronics, sensors and Marlin firmware"]],
  notes:"Media: Alaa Saber’s original portfolio. Exact dimensions, speed and other quantitative specifications are not listed until verified for this specific build.", noVideo:"Open original footage", end:"Build. Innovate. Compete.", home:"Discover BuildX HUE"
 },
 ar: {
  tag:"BUILDX HUE / التصنيع الرقمي", headline:"صُنعت من الصفر.", sub:"طابعة ثلاثية الأبعاد صمّمها وجمّعها علاء صابر محمد من الصفر. تعتمد على هندسة مستوحاة من CR-10، كمشروع تصنيع مستقل وليس تعديلًا لطابعة تجارية.",
  watch:"شاهد الطابعة أثناء العمل", discover:"اكتشف هندسة الطابعة", photo:"صورة حقيقية من المشروع", film:"فيديو حقيقي · ٢٧ ثانية · بدون صوت", filmTitle:"الهندسة وهي بتتحرك.", filmText:"شاهد تسجيلًا حقيقيًا من مراحل بناء الطابعة في البورتفوليو الشخصي، لتتعرف على حركة الماكينة ومكوناتها.",
  story:"من مكونات منفصلة إلى ماكينة متكاملة.", storyText:"تجمع BuildX V1 بين التصميم الميكانيكي والتوصيلات الكهربائية وأنظمة التحكم في الحركة والبرمجيات المدمجة، لتجسّد الجانب العملي من هندسة التصنيع بالإضافة وتحويل المكونات إلى منظومة تعمل.",
  built:"تصميم وتصنيع", builder:"علاء صابر محمد", role:"طالب ذكاء اصطناعي وروبوتات · مؤسس BuildX HUE", profile:"زيارة البورتفوليو الشخصي",
  tech:"داخل الطابعة", stepsTitle:"رحلة التصنيع", usesTitle:"من الفكرة إلى الواقع", useText:"منصة لاستكشاف التصنيع الرقمي والنماذج الأولية للروبوتات والقطع الميكانيكية والتصميم التكراري؛ من الموديل الرقمي إلى جسم ملموس، في تجربة هندسية عملية.",
  steps:[["01","التجميع الميكانيكي","تجميع الهيكل وضبط محاذاة أنظمة الحركة."],["02","الإلكترونيات","توصيل المحركات والحساسات ودوائر التحكم."],["03","البرمجيات المدمجة","تهيئة Marlin وضبط معاملات الحركة."],["04","المعايرة والاختبار","اختبار الحركة وتحسين عملية الطباعة."]],
  specs:[["الهندسة","مستوحاة من CR-10"],["التقنية","FDM / بثق المواد"],["البرمجيات","Marlin"],["التصنيع","تصميم مستقل من الصفر"]],
  parts:[["الهيكل","الدعم الميكانيكي ومحاذاة المحاور"],["الحركة","التحكم في الحركة على محاور X وY وZ"],["رأس الطباعة","بثق الخامة وترسيبها"],["التحكم","الإلكترونيات والحساسات وبرمجيات Marlin"]],
  notes:"الوسائط من البورتفوليو الأصلي لعلاء صابر. لا تُذكر أبعاد أو سرعات رقمية قبل التحقق منها لهذه الطابعة بالتحديد.", noVideo:"فتح الفيديو الأصلي", end:"نبني. نبتكر. ننافس.", home:"اكتشف BuildX HUE"
 }
};
export async function generateMetadata({params}:Params):Promise<Metadata>{
 const {locale}=await resolvePage(params);
 return pageMeta({locale,path:"/buildx-v1",title:"BuildX V1 — Custom 3D Printer",description:copy[locale].sub});
}
export default async function BuildXV1({params}:Params){
 const {locale,href}=await resolvePage(params); const c=copy[locale];
 return <article className={styles.page}>
 <section className={styles.hero}>
  <div className={styles.heroText}><span className={styles.kicker}>{c.tag}</span>
   <h1 dir="ltr">BUILDX<span> V1.</span></h1><h2>{c.headline}</h2><p>{c.sub}</p>
   <div className={styles.actions}><a className={styles.primary} href="#v1-film">{c.watch} <span aria-hidden="true">▶</span></a><a className={styles.secondary} href="#v1-engineering">{c.discover} ↓</a></div>
   <div className={styles.micro}>CUSTOM HARDWARE / FDM / MARLIN</div>
  </div>
  <figure className={styles.heroPhoto}><div className={styles.photoFrame}>
   {/* eslint-disable-next-line @next/next/no-img-element */}
   <img src={cover} alt={c.photo} width={480} height={854} fetchPriority="high"/>
   <span className={styles.photoIndex}>V1 / 001</span></div><figcaption>{c.photo} <span>© Alaa Saber</span></figcaption></figure>
 </section>
 <div className={styles.specs}>{c.specs.map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>
 <section className={styles.section} id="v1-film"><div className={styles.sectionHeading}><span>01 / REAL FOOTAGE</span><h2>{c.filmTitle}</h2><p>{c.filmText}</p></div>
 <div className={styles.film}><video controls playsInline preload="metadata" poster={cover} aria-label={c.watch}><source src={footage} type="video/mp4"/><a href={footage}>{c.noVideo}</a></video><div className={styles.filmInfo}><span className={styles.dot}/>{c.film}<a href={footage} target="_blank" rel="noreferrer">{c.noVideo} ↗</a></div></div></section>
 <section className={styles.section} id="v1-engineering"><div className={styles.sectionHeading}><span>02 / ENGINEERING</span><h2>{c.story}</h2><p>{c.storyText}</p></div><div className={styles.inside}><figure className={styles.detailPhoto}>
 {/* eslint-disable-next-line @next/next/no-img-element */}
 <img src={cover} alt={c.photo} width={480} height={854} loading="lazy"/><figcaption>{locale==="ar"?"تفصيل مكبّر من الصورة الأصلية":"Detail crop from the original image"}</figcaption></figure><div className={styles.parts}><h3>{c.tech}</h3>{c.parts.map(([a,b],i)=><div key={a}><span>0{i+1}</span><div><h4>{a}</h4><p>{b}</p></div></div>)}</div></div></section>
 <section className={styles.section}><div className={styles.sectionHeading}><span>03 / BUILD LOG</span><h2>{c.stepsTitle}</h2></div><div className={styles.steps}>{c.steps.map(([n,t,d])=><article key={n}><b>{n}</b><h3>{t}</h3><p>{d}</p></article>)}</div></section>
 <section className={styles.use}><span>04 / APPLICATIONS</span><h2>{c.usesTitle}</h2><p>{c.useText}</p><div className={styles.chips}><span>ROBOTICS</span><span>PROTOTYPING</span><span>3D DESIGN</span></div></section>
 <section className={styles.creator}><div><span>05 / THE BUILDER</span><p>{c.built}</p><h2>{c.builder}</h2><p>{c.role}</p><a className={styles.secondary} href="https://3laa.site/" target="_blank" rel="noreferrer">{c.profile} ↗</a></div><div className={styles.signature} aria-hidden="true">AS<span>.</span></div></section>
 <p className={styles.notes}>{c.notes} <a href={source} target="_blank" rel="noreferrer">3laa.site ↗</a></p>
 <footer className={styles.end}><strong>{c.end}</strong><a href={href("/")}>{c.home} ↗</a></footer>
 </article>;
}
