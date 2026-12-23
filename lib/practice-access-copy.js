/** Describe the existing entitlement cap in both supported locales. @param {number | null} maxPart */
export function practiceAccessCopy(maxPart) {
  if (maxPart === null) {
    return {
      fa: "همهٔ تمرین‌های منتشرشده در دسترس توست.",
      en: "Your plan includes all published practice sets.",
    };
  }
  if (maxPart === 0) {
    return {
      fa: "طرح فعلی‌ات دسترسی به تمرین‌ها ندارد.",
      en: "Your current plan doesn’t include practice sets.",
    };
  }
  if (maxPart === 1) {
    return {
      fa: "تمرین‌های بخش اول هر مهارت و تمرین‌های رایگانِ بدون شماره در دسترس‌اند.",
      en: "You can practise the first part of each skill and use any free unnumbered sets.",
    };
  }
  const faMax = new Intl.NumberFormat("fa-IR").format(maxPart);
  return {
    fa: `تمرین‌های بخش ۱ تا ${faMax} در هر مهارت و تمرین‌های رایگانِ بدون شماره در دسترس‌اند.`,
    en: `You can practise parts 1–${maxPart} of each skill and use any free unnumbered sets.`,
  };
}
