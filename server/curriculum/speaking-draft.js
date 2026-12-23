export const PILOT_CURRICULUM = "bandora.ielts";
export const PILOT_STATION = "station.speaking.foundation.entry";
const bi = (fa, en) => ({ fa, en });
const step = (id, activities) => ({ id, activities });
const choice = (id, prompt, options, correctOptionId, feedback) => ({
  id, kind: "choice", required: true, prompt, options, correctOptionId, feedback,
});
const option = (id, fa, en) => ({ id, label: bi(fa, en) });
const activity = (id, kind, prompt, fields = {}) => ({ id, kind, required: true, prompt, ...fields });
const audio = (id, transcript) => ({ id, kind: "audio", mime: null, checksum: null, transcript });

export const speakingDraft = {
  schemaVersion: 1,
  lessonKey: "lesson.speaking.part1.fluency-foundations",
  contentVersion: 1,
  skill: "speaking",
  ieltsPart: 1,
  examTypes: ["academic", "general"],
  instructionalBandRange: { min: 5, max: 5.5 },
  durationMinutes: { min: 15, max: 20 },
  locales: ["fa", "en"],
  title: bi("روان‌تر صحبت کن", "Find Your Flow"),
  rubricVersion: 1,
  completionPolicyVersion: 1,
  objectives: [
    bi("مکث طبیعی را از شروع دوبارهٔ تکراری تشخیص بده.", "Distinguish a natural pause from repeated restarts."),
    bi("بعد از مکث، همان فکر را با واژه‌های ساده ادامه بده.", "Continue the same thought in simpler words after a pause."),
    bi("دو ضبط را مقایسه کن و یک اقدام برای دفعهٔ بعد انتخاب کن.", "Compare two recordings and choose one action for next time."),
  ],
  assets: [
    audio("a01_question", bi("معمولاً وقت استراحت ناهار را چطور می‌گذرانی؟", "How do you usually spend your lunch break?")),
    audio("a02_restarts", bi("معمولاً… معمولاً می‌روم… معمولاً برای یک پیاده‌روی کوتاه بیرون می‌روم. قبل از برگشتن سر کار ذهنم آرام‌تر می‌شود.", "I usually… I usually go… I usually go outside for a short walk. It helps me clear my head before I get back to work.")),
    audio("a03_pause", bi("معمولاً برای یک پیاده‌روی کوتاه بیرون می‌روم. [مکث کوتاه] قبل از برگشتن سر کار ذهنم آرام‌تر می‌شود.", "I usually go outside for a short walk. [brief pause] It helps me clear my head before I get back to work.")),
    audio("a04_repair", bi("آخر هفته‌ها به جایی می‌روم که… [مکث کوتاه] درخت‌های زیادی دارد. آرام است و می‌توانم از خانه پیاده بروم.", "At weekends, I go somewhere with… [brief pause] somewhere with a lot of trees. It’s quiet, and I can walk there from home.")),
    audio("a05_paraphrase", bi("معمولاً با… [مکث کوتاه] با اتوبوسی می‌روم که از محلهٔ ما به مرکز شهر می‌رود. نزدیک محل کار پیاده می‌شوم.", "I usually take the… [brief pause] the bus that goes from my neighbourhood to the city centre. I get off near work.")),
  ],
  steps: [
    step("s01_learn", ["l01_compare", "l02_notice"]),
    step("s02_guided", ["g01_pause_continue", "g02_repair", "g03_rephrase"]),
    step("s03_first", ["r01_first"]),
    step("s04_review", ["f01_review"]),
    step("s05_repeat", ["r02_repeat"]),
    step("s06_compare", ["c01_compare"]),
    step("s07_transfer", ["x01_transfer"]),
  ],
  instruction: bi(
    "روان صحبت کردن یعنی شنونده بتواند فکر تو را دنبال کند. بین دو فکر کمی مکث کن. اگر وسط جمله گیر کردی، همان فکر را با چند کلمهٔ ساده‌تر ادامه بده. اگر کلمه‌ای یادت نیامد، بگو آن چیز چیست یا چه کاری انجام می‌دهد. لازم نیست جمله را از اول بگویی یا برای جبران مکث تندتر حرف بزنی.",
    "Speak so the listener can follow your thought. Take a short pause between ideas. If you get stuck mid-sentence, keep the same idea and use simpler words. When a word doesn’t come to mind, describe what the thing is or what it does. Give yourself time to continue at your usual pace.",
  ),
  activities: [
    { ...choice("l01_compare", bi("کدام پاسخ همان حرف را بدون چند بار برگشت به اول جمله می‌گوید؟", "Which answer gives the same information with fewer restarts?"),
      [option("a02", "نمونهٔ اول", "First example"), option("a03", "نمونهٔ دوم", "Second example")], "a03",
      bi("مکث کوتاه بعد از یک فکر کامل آمده است.", "The short pause comes after a complete idea.")), assetIds: ["a01_question", "a02_restarts", "a03_pause"] },
    { ...choice("l02_notice", bi("گویندهٔ نمونهٔ آخر وقتی واژه یادش نیامد چه کرد؟", "What did the last speaker do when a word didn’t come to mind?"),
      [option("describe", "با کلمات ساده توضیح داد", "Described it in simpler words"), option("restart", "از اول جواب داد", "Restarted the whole answer"), option("speed_up", "سرعتش را بیشتر کرد", "Spoke faster")],
      "describe", bi("توضیح مسیر اتوبوس همان فکر را جلو برد.", "Describing the bus route kept the same idea moving.")), assetIds: ["a04_repair", "a05_paraphrase"] },
    activity("g01_pause_continue", "guided", bi("با صدای بلند بگو: On Saturdays, I usually visit a friend. یک مکث کوتاه کن و با یک جمله بگو بعدش چه کار می‌کنید. با سرعت عادی ادامه بده.", "Say “On Saturdays, I usually visit a friend” aloud. Pause briefly, then add what you do together. Keep your usual pace."),
      { example: "We make tea and talk about our week." }),
    activity("g02_repair", "guided", bi("از «I like going to places that…» شروع کن. عمداً مکث کن و همان فکر را با توصیفی ساده ادامه بده.", "Start with “I like going to places that…” Pause on purpose, then continue the same thought with a simple description."),
      { example: "…places where I can sit outside.", check: {
        prompt: bi("بعد از مکث چه کار می‌کنی؟", "What will you do after a pause?"),
        options: [option("continue", "همان فکر را ادامه می‌دهم", "Continue the same thought"), option("restart", "از اول شروع می‌کنم", "Start over"), option("rush", "تندتر حرف می‌زنم", "Speak faster")],
        correctOptionId: "continue",
      } }),
    activity("g03_rephrase", "guided", bi("فرض کن واژهٔ kettle یادت نیامده. در یک جمله بگو این وسیله چه کار می‌کند. بعد جمله را به جواب خودت وصل کن.", "Imagine you can’t remember the word kettle. Describe what it does in one sentence, then carry on with your answer."),
      { example: "I use something that boils water. Then I make tea." }),
    activity("r01_first", "recording", bi("به انگلیسی و با سرعت معمول خودت جواب بده. اگر گیر کردی، همان فکر را ساده‌تر ادامه بده.", "Answer in English at your usual pace. If you get stuck, continue the same idea in simpler words."), { questionId: "q01" }),
    activity("f01_review", "review", bi("صدای اول را گوش کن. یک جا پیدا کن که فکر را خوب ادامه دادی یا دوست داری جور دیگری ادامه بدهی.", "Listen to your first recording. Find a moment where you carried on clearly, or where you’d like to try a different approach.")),
    activity("r02_repeat", "recording", bi("این بار فقط همان یک تغییر را امتحان کن.", "Answer the same question again. Try just the one change you chose."), { questionId: "q01" }),
    activity("c01_compare", "reflection", bi("هر دو پاسخ را گوش کن. بعد از مکث، ادامه دادن چطور بود؟", "Listen to both answers. How did it feel to continue after a pause?"), {
      options: [option("easier", "آسان‌تر", "Easier"), option("similar", "تقریباً مثل قبل", "About the same"), option("harder", "سخت‌تر", "Harder"), option("unsure", "مطمئن نیستم", "Not sure")],
    }),
    activity("x01_transfer", "transfer", bi("این‌بار همان راهکار را روی سؤال تازه امتحان کن.", "Try the same strategy on a new question."), { required: false, questionId: "q02" }),
  ],
  actions: [
    option("pause_then_continue", "مکث می‌کنم و از همان فکر ادامه می‌دهم", "I’ll pause and carry on with the same thought"),
    option("describe_word", "واژه را با کلمات ساده توضیح می‌دهم", "I’ll describe the word in simpler language"),
    option("keep_natural_pace", "با سرعت معمولم ادامه می‌دهم", "I’ll keep my usual pace"),
  ],
  questions: [
    { id: "q01", prompt: bi("بعد از یک روز شلوغ، وقتی به خانه می‌رسی معمولاً چه کار می‌کنی؟", "What do you usually do when you get home after a busy day?") },
    { id: "q02", prompt: bi("وقتی کمی آرامش می‌خواهی، دوست داری کجا بروی؟", "Where do you like to go when you want some quiet time?") },
  ],
};
