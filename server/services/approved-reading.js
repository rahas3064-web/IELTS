/** Owner-approved, original Bandora reading exercise. Server only. */
export const readingSet = {
  id: "1c2bc120-6fb5-4dc8-9712-a2a6c713d841",
  passageId: "1c2bc120-6fb5-4dc8-9712-a2a6c713d842",
  titleFa: "درست، نادرست و ذکرنشده",
  titleEn: "Keeping Things in Use",
  type: "reading_tfng",
  minutes: 10,
  options: ["True", "False", "Not Given"],
};

export const paragraphs = [
  "At Brookfield Library, a repair workshop takes place on the first Saturday of each month. Visitors can bring a household item that needs fixing, and there is no charge for the volunteers' time. The library keeps a small supply of screws and buttons, but visitors must bring any special replacement parts themselves. Staff cannot promise that every item will be repaired.",
  "For the first six months, visitors arrived without booking. Long queues formed at the start of some sessions, so the library introduced a booking system. Of the twenty places at each workshop, twelve can now be reserved online. The remaining eight are kept for people who turn up on the day.",
  "When a visitor arrives, a volunteer asks what seems to be wrong with the item. Rather than immediately taking it away, the volunteer explains the likely problem and encourages the visitor to try simple repairs under supervision. Only qualified volunteers may work on electrical devices.",
  "In the most recent survey, most respondents said that learning how to maintain household items was as valuable as getting their own item repaired. The library has not yet decided whether to extend the workshop to a second venue.",
];

export const readingQuestions = [
  ["The workshop takes place every Saturday.", "False", "فقط اولین شنبهٔ ماه.", "The workshop is held only on the first Saturday of each month.", "At Brookfield Library, a repair workshop takes place on the first Saturday of each month."],
  ["Visitors must supply any special replacement parts they need.", "True", "قطعات خاص باید توسط مراجعه‌کننده تهیه شوند.", "Visitors must bring any special replacement parts themselves.", "The library keeps a small supply of screws and buttons, but visitors must bring any special replacement parts themselves."],
  ["The library buys its screws from local shops.", "Not Given", "محل خرید پیچ‌ها مشخص نیست.", "The passage says the library keeps screws, but gives no information about where it gets them.", null],
  ["When the workshop first opened, visitors did not have to book a place.", "True", "شش ماه اول رزرو لازم نبود.", "There was no booking requirement during the first six months.", "For the first six months, visitors arrived without booking."],
  ["All twenty places can be reserved online.", "False", "۱۲ جای آنلاین و ۸ جای حضوری.", "Only twelve places can be reserved online. Eight remain available on the day.", "Of the twenty places at each workshop, twelve can now be reserved online. The remaining eight are kept for people who turn up on the day."],
  ["Every volunteer is permitted to repair electrical devices.", "False", "تنها افراد واجد صلاحیت.", "Only qualified volunteers may work on electrical devices, so the claim about every volunteer contradicts the passage.", "Only qualified volunteers may work on electrical devices."],
  ["Volunteers must attend a training course before joining the workshop.", "Not Given", "شرط شرکت در دورهٔ آموزشی بیان نشده.", "The passage does not say whether volunteers must take a training course before joining.", null],
  ["Most survey respondents valued learning how to maintain items as much as having their own item repaired.", "True", "متن صریحاً برابری ارزش این دو مورد را بیان می‌کند.", "Most respondents explicitly valued learning how to maintain items as much as having their own item repaired.", "In the most recent survey, most respondents said that learning how to maintain household items was as valuable as getting their own item repaired."],
].map(([prompt, correct, explanationFa, explanationEn, evidence], index) => ({
  id: "1c2bc120-6fb5-4dc8-9712-a2a6c713d85" + (index + 1),
  prompt, correct, explanationFa, explanationEn, evidence,
  ...(index === 5 && {
    tipFa: "به واژه‌های محدودکننده مثل «فقط» و «همه» توجه کن.",
    tipEn: "Pay attention to limiting words such as “only” and “every”.",
  }),
}));
