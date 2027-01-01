import { SAMPLE_FEEDBACK, CHECK_PATH, CTA, HERO, SKILLS, TASKS } from "@/components/features/bandora/content";
import { SignupLink, estedad } from "@/components/features/bandora/bits";

export function BandoraHero({ onSignup }: { onSignup: () => void }) {
  return (
    <section id="top" data-screen-label="02 Hero" className="bd-landing-hero" style={{ padding: "88px 24px 96px" }}>
      <div className="bd-landing-hero-grid">
        <div className="bd-landing-hero-copy" data-reveal="1">
          <h1 style={{ fontFamily: estedad, fontWeight: 800, fontSize: "clamp(34px,4.6vw,56px)", lineHeight: 1.4, margin: "0 0 24px", color: "var(--landing-ink)", textWrap: "balance" }}>{HERO.title}</h1>
          <p style={{ margin: "0 0 36px", maxWidth: 520, color: "var(--landing-muted)", textWrap: "pretty" }}>{HERO.body}</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
            <SignupLink className="bd-solid-lift" style={{ borderRadius: 4, padding: "13px 30px" }} onOpen={onSignup}>شروع رایگان</SignupLink>
            <a href={CTA.philosophy} className="bd-outline-lift" style={{ borderRadius: 4, padding: "13px 28px" }}>بیشتر با بندورا آشنا شو</a>
          </div>
        </div>
        <div data-reveal="1" className="bd-hero-preview" aria-label="نمونهٔ داشبورد بندورا" style={{ border: "1px solid var(--landing-border)", borderRadius: 8, background: "var(--landing-paper)", overflow: "hidden", boxShadow: "0 18px 50px -28px color-mix(in srgb, var(--landing-ink) 35%, transparent)", minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "11px 14px", borderBottom: "1px solid var(--landing-border)", background: "var(--landing-secondary)" }}>
            <span style={{ width: 9, height: 9, borderRadius: "50%", background: "var(--landing-border)" }} />
            <span style={{ width: 9, height: 9, borderRadius: "50%", background: "var(--landing-border)" }} />
            <span style={{ width: 9, height: 9, borderRadius: "50%", background: "var(--landing-border)" }} />
            <div style={{ marginInlineStart: 10, flex: 1, maxWidth: 260, border: "1px solid var(--landing-border)", borderRadius: 4, background: "var(--landing-paper)", fontSize: 12, color: "var(--landing-muted)", padding: "0 10px" }}>داشبورد بندورا · نمایش نمونه</div>
          </div>
          <div style={{ padding: 18, display: "grid", gap: 16, fontSize: 13, lineHeight: 1.5, textAlign: "start" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%, 200px),1fr))", gap: 16 }}>
              <LevelCard />
              <PlanCard />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%, 200px),1fr))", gap: 16 }}>
              <SkillsCard />
              <FeedbackCard />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function LevelCard() {
  return (
    <div style={{ border: "1px solid var(--landing-border)", borderRadius: 6, padding: 14, background: "var(--landing-paper)" }}>
      <div style={{ font: "650 13px Vazirmatn,sans-serif", color: "var(--landing-primary)" }}>آشنایی با آزمون</div>
      <p style={{ margin: "8px 0 0", color: "var(--landing-muted)" }}>چند سؤال نمونه، بدون نمرهٔ تعیین‌سطح</p>
    </div>
  );
}

function PlanCard() {
  return (
    <div style={{ border: "1px solid var(--landing-border)", borderRadius: 6, padding: 14, background: "var(--landing-paper)" }}>
      <div style={{ font: "650 13px Vazirmatn,sans-serif", color: "var(--landing-primary)", marginBottom: 8 }}>برنامهٔ امروز</div>
      {TASKS.map((task) => (
        <div key={task.label} style={{ display: "flex", alignItems: "center", gap: 9, padding: "5px 0", borderTop: "1px solid var(--landing-secondary)" }}>
          <span style={{ width: 17, height: 17, borderRadius: "50%", display: "grid", placeItems: "center", flex: "none", border: `1px solid ${task.bc}`, background: task.bg, color: "var(--landing-paper)" }}>
            <svg width="10" height="10" viewBox="0 0 24 24" style={{ width: 10, height: 10, fill: "none", stroke: task.ic, strokeWidth: 3.2, strokeLinecap: "round", strokeLinejoin: "round" }}>
              <path d={CHECK_PATH} />
            </svg>
          </span>
          <span style={{ fontSize: 12, color: task.fg, textDecoration: task.td }}>{task.label}</span>
        </div>
      ))}
    </div>
  );
}

function SkillsCard() {
  return (
    <div style={{ border: "1px solid var(--landing-border)", borderRadius: 6, padding: 14, background: "var(--landing-paper)" }}>
      <div style={{ font: "650 13px Vazirmatn,sans-serif", color: "var(--landing-primary)", marginBottom: 10 }}>نتیجهٔ نمونهٔ تمرین</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 10 }}>
        {SKILLS.map((skill) => (
          <div key={skill.name} className="bd-hero-skill">
            <span className="bd-hero-skill__ring" aria-hidden="true">{skill.result ? "۶/۸" : "—"}</span>
            <span>{skill.name}<small>{skill.result ?? "ارزیابی نشده"}</small></span>
          </div>
        ))}
      </div>
    </div>
  );
}

function FeedbackCard() {
  return (
    <div style={{ border: "1px solid var(--landing-border)", borderRadius: 6, padding: 14, background: "var(--landing-secondary)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, font: "650 13px Vazirmatn,sans-serif", color: "var(--landing-primary)" }}>
        <svg width="14" height="14" viewBox="0 0 24 24" style={{ width: 14, height: 14, fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" }}>
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z M8 9h8 M8 13h5" />
        </svg>
        بازخورد تمرین
      </div>
      <div style={{ marginTop: 8, fontSize: 12, color: "var(--landing-ink)", direction: "rtl", textAlign: "right" }}>{SAMPLE_FEEDBACK}</div>
    </div>
  );
}
