import { CaretDown, Check as CheckIcon } from "@/src/design-system/icons/phosphor";
import { FAQ_HEAD, FINAL_CTA, FREE_FEATURES, PREMIUM_FEATURES, PRICING_HEAD, faqView } from "@/components/features/bandora/content";
import { SignupLink, estedad } from "@/components/features/bandora/bits";

const premiumTerms = [
  { key: "monthly", term: "یک‌ماهه", amount: "۹۹۸٬۰۰۰" },
  { key: "quarterly", term: "سه‌ماهه", amount: "۱٬۸۹۷٬۰۰۰" },
] as const;

export function BandoraPricing({ onSignup }: { onSignup: () => void }) {
  return (
    <section id="pricing" data-screen-label="07 Pricing" style={{ padding: "112px 24px", borderTop: "1px solid var(--landing-border)" }}>
      <div style={{ maxWidth: 1000, margin: "0 auto" }}>
        <div data-reveal="1" style={{ maxWidth: 700, margin: "0 auto 64px", textAlign: "center" }}>
          <h2 style={{ fontFamily: estedad, fontWeight: 800, fontSize: "clamp(26px,3.2vw,38px)", lineHeight: 1.6, margin: 0, color: "var(--landing-ink)", textWrap: "balance" }}>{PRICING_HEAD.title}</h2>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,400px),1fr))", gap: 28, alignItems: "stretch" }}>
          <div data-reveal="1" style={{ border: "1px solid var(--landing-border)", borderRadius: 6, background: "var(--landing-paper)", padding: "44px 40px", display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: estedad, fontWeight: 800, fontSize: 34, color: "var(--landing-ink)", margin: "6px 0 28px", lineHeight: 1.4 }}>رایگان</div>
            <div style={{ height: 1, background: "var(--landing-border)", marginBottom: 24 }} />
            <ul style={{ listStyle: "none", margin: "0 0 36px", padding: 0, display: "grid", gap: 14, flex: 1 }}>
              {FREE_FEATURES.map((item) => (
                <li key={item} style={{ display: "flex", gap: 12, alignItems: "center", fontSize: 17, color: "var(--landing-ink)" }}>
                  <Check color="var(--landing-success)" />
                  {item}
                </li>
              ))}
            </ul>
            <SignupLink className="bd-outline" style={{ textAlign: "center", borderRadius: 4, padding: 13 }} onOpen={onSignup}>شروع رایگان</SignupLink>
          </div>
          <div data-reveal="1" className="bd-premium-card">
            <h3>اشتراک ویژه</h3>
            <div className="bd-premium-prices">
              {premiumTerms.map(({ key, term, amount }) => (
                <p key={key}><span>{term}</span><strong>{amount} <small>تومان</small></strong></p>
              ))}
            </div>
            <p className="bd-premium-benefit"><Check color="var(--landing-accent)" />{PREMIUM_FEATURES[0]}</p>
            <p className="bd-premium-status" id="bd-payment-status">پرداخت فعلاً فعال نیست.</p>
            <details className="bd-premium-selection">
              <summary className="bd-cream bd-premium-link" aria-describedby="bd-payment-status">خرید اشتراک</summary>
              <fieldset>
                <legend>پیش‌نمایش انتخاب مدت اشتراک</legend>
                {premiumTerms.map(({ key, term }) => (
                  <label key={key}><input type="radio" name="bd-premium-term" value={key} /> {term}</label>
                ))}
              </fieldset>
            </details>
          </div>
        </div>
      </div>
    </section>
  );
}

function Check({ color }: { color: string }) {
  return (
    <CheckIcon size={18} style={{ flex: "none", color }} />
  );
}

export function BandoraFaq({ open, onToggle }: { open: number; onToggle: (index: number) => void }) {
  return (
    <section id="faq" data-screen-label="08 FAQ" style={{ padding: "112px 24px", borderTop: "1px solid var(--landing-border)" }}>
      <div style={{ maxWidth: 820, margin: "0 auto" }}>
        <div data-reveal="1" style={{ textAlign: "center", marginBottom: 56 }}>
          <h2 style={{ fontFamily: estedad, fontWeight: 800, fontSize: "clamp(26px,3.2vw,38px)", lineHeight: 1.6, margin: 0, color: "var(--landing-ink)" }}>{FAQ_HEAD.title}</h2>
        </div>
        <div style={{ borderTop: "1px solid var(--landing-border)" }}>
          {faqView(open).map((item, index) => (
            <div key={item.q} style={{ borderBottom: "1px solid var(--landing-border)" }}>
              <button type="button" onClick={() => onToggle(index)} aria-expanded={item.open} aria-controls={"bd-faq-answer-" + index} style={{ all: "unset", boxSizing: "border-box", width: "100%", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20, padding: "24px 4px", fontFamily: estedad, fontWeight: 600, fontSize: 18, lineHeight: 1.7, color: "var(--landing-ink)" }}>
                <span>{item.q}</span>
                <CaretDown size={22} style={{ flex: "none", color: "var(--landing-primary)", transition: "transform .3s", transform: item.rot }} />
              </button>
              <div id={"bd-faq-answer-" + index} aria-hidden={!item.open} style={{ display: "grid", gridTemplateRows: item.rows, transition: "grid-template-rows .35s ease" }}>
                <div style={{ overflow: "hidden" }}>
                  <p style={{ margin: 0, padding: "0 4px 26px", color: "var(--landing-muted)", fontSize: 16, textWrap: "pretty" }}>{item.a}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function BandoraFinalCta({ onSignup }: { onSignup: () => void }) {
  return (
    <section data-screen-label="09 Final CTA" style={{ background: "var(--landing-ink)", color: "var(--landing-paper)", padding: "104px 24px", textAlign: "center" }}>
      <div data-reveal="1" style={{ maxWidth: 820, margin: "0 auto" }}>
        <div style={{ width: 56, height: 1, background: "var(--landing-accent)", margin: "0 auto 32px" }} />
        <h2 style={{ fontFamily: estedad, fontWeight: 800, fontSize: "clamp(28px,3.8vw,44px)", lineHeight: 1.6, margin: "0 0 40px", textWrap: "balance", color: "var(--landing-paper)" }}>{FINAL_CTA}</h2>
        <SignupLink className="bd-cream" style={{ display: "inline-block", borderRadius: 4, padding: "14px 38px" }} onOpen={onSignup}>شروع رایگان</SignupLink>
      </div>
    </section>
  );
}
