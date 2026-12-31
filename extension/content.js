// ওয়েব পেজে ঢুকে ফর্মের ঘর চেনে ও পূরণ করে। কখনো সাবমিট করে না।
(() => {
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
  const norm = (s) => clean(String(s)).toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]/g, "");
  const CONTROLS = "input, select, textarea";
  const SKIP_TYPES = ["hidden", "submit", "button", "reset", "image", "password", "search"];

  const SECTIONS = [
    ["present", /present address|mailing address|বর্তমান ঠিকানা/i],
    ["permanent", /permanent address|স্থায়ী ঠিকানা/i],
    ["ssc", /\bssc\b|s\.s\.c|secondary school certificate/i],
    ["hsc", /\bhsc\b|h\.s\.c|higher secondary/i],
    ["mas", /\bmasters?\b|post.?graduat/i],
    ["gra", /\bgraduation\b|bachelor|honou?rs/i],
    ["other", /professional (degree|qualification)|additional information|job experience|verification code/i],
  ];
  const NAME_SECTIONS = [
    ["present", /(^|_)(present|pre|mailing)(_|$)/],
    ["permanent", /(^|_)(permanent|per|perm)(_|$)/],
    ["ssc", /(^|_)ssc(_|$)/],
    ["hsc", /(^|_)hsc(_|$)/],
    ["gra", /(^|_)(gra|grad|graduation|hons)(_|$)/],
    ["mas", /(^|_)(mas|masters|msc)(_|$)/],
  ];

  const attrKey = (el) =>
    [el.name, el.id]
      .join(" ")
      .replace(/([a-z])([A-Z])/g, "$1_$2")
      .toLowerCase()
      .replace(/[\[\]\-.]+/g, "_");

  // ঘরের পাশের লেখা (label) বের করা
  function labelOf(el) {
    const isChoice = el.type === "radio" || el.type === "checkbox";
    if (!isChoice) {
      const direct = el.labels && el.labels[0];
      if (direct && clean(direct.textContent)) {
        const copy = direct.cloneNode(true);
        copy.querySelectorAll(CONTROLS).forEach((n) => n.remove());
        if (clean(copy.textContent)) return clean(copy.textContent);
      }
    }
    let node = el;
    for (let depth = 0; depth < 4 && node && node !== document.body; depth++) {
      for (let prev = node.previousElementSibling; prev; prev = prev.previousElementSibling) {
        const hasControl = prev.matches(CONTROLS) || prev.querySelector(CONTROLS);
        const radiosOnly = hasControl && [prev, ...prev.querySelectorAll(CONTROLS)].every((i) => !i.matches(CONTROLS) || i.type === "radio");
        if (radiosOnly && !isChoice) continue;
        if (hasControl) {
          const sameGroup = isChoice && [...prev.querySelectorAll("input"), prev].some((i) => i.name === el.name);
          if (sameGroup) continue;
          break;
        }
        const text = clean(prev.textContent);
        if (isChoice && prev.tagName === "LABEL" && prev.htmlFor) continue;
        if (!isChoice && /^(yes|no)$/i.test(text)) continue;
        if (text && text !== ":" && text !== "*" && text.length < 120) return text;
      }
      node = node.parentElement;
    }
    return clean(el.getAttribute("aria-label") || el.placeholder || el.title);
  }

  // সেকশনের শিরোনাম ও পর্দায় তার অবস্থান (পাশাপাশি দুই কলাম হলেও ঠিক থাকে)
  function headings() {
    const found = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node; (node = walker.nextNode()); ) {
      const text = clean(node.textContent);
      if (!text || text.length > 80 || /same as/i.test(text)) continue;
      if (node.parentElement.closest("select, script, style, textarea")) continue;
      const hit = SECTIONS.find(([, re]) => re.test(text));
      if (!hit) continue;
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      if (box.width) found.push({ section: hit[0], top: box.top, left: box.left });
    }
    return found;
  }

  function sectionOf(el, heads) {
    const key = attrKey(el);
    const byName = NAME_SECTIONS.find(([, re]) => key.split(" ").some((part) => re.test(part)));
    if (byName) return byName[0];
    let box = el.getBoundingClientRect();
    if (!box.width) box = el.parentElement.getBoundingClientRect();
    const middle = box.left + box.width / 2;
    const above = heads.filter((h) => h.top <= box.top + 5 && h.left <= middle);
    above.sort((x, y) => (Math.abs(x.top - y.top) > 8 ? y.top - x.top : y.left - x.left));
    return above[0]?.section ?? null;
  }

  // Day/Month/Year তিনটা আলাদা ড্রপডাউন কিনা
  function inDateOfBirth(el) {
    let node = el.parentElement;
    for (let depth = 0; depth < 4 && node; depth++, node = node.parentElement) {
      if (node.querySelectorAll(CONTROLS).length > 3) return false;
      if (/date of birth|জন্ম ?তারিখ/i.test(node.textContent)) return true;
    }
    return false;
  }

  // [কোন তথ্য, name/id এর ধরন, label এর ধরন]
  const ADDRESS_FIELDS = [
    ["careof", /care_?of|c_o/, /care ?of|c\/o/i],
    ["village", /vill|road|house/, /vill|road|house|গ্রাম/i],
    ["district", /dist|zilla/, /district|জেলা/i],
    ["upazila", /upazill?a|upozill?a|thana|(^|_)ps(_|\s|$)/, /upazill?a|thana|p\.s|উপজেলা/i],
    ["postcode", /post_?code|zip/, /post ?code|zip|পোস্ট ?কোড/i],
    ["post", /post_?office|(^|_)post(_|\s|$)|(^|_)po(_|\s|$)/, /post ?office|ডাকঘর/i],
  ];
  const EDU_FIELDS = [
    ["result_type", /result_?type/, /result type/i],
    ["duration", /duration/, /duration/i],
    ["year", /year/, /year|সাল/i],
    ["reg", /(^|_)reg(_|\s|$|istration|no)/, /\breg(istration)?\b/i],
    ["roll", /roll/, /roll|রোল/i],
    ["board", /board|institut|univ/, /board|university|institut/i],
    ["group", /group|subject|(^|_)sub(_|\s|$)/, /group|subject|major/i],
    ["result", /result|gpa|cgpa/, /result|gpa/i],
    ["exam", /exam|degree/, /exam|degree/i],
  ];
  const PERSONAL_FIELDS = [
    ["exam_centre", /cent(er|re)/, /exam cent(er|re)|পরীক্ষা কেন্দ্র/i],
    ["address_bn", /address_?(bn|bangla)/, /যোগাযোগের ঠিকানা/],
    ["freedom_fighter", /freedom|(^|_)ff(_|\s|$)/, /freedom fighter|মুক্তিযোদ্ধা/i],
    ["ethnic", /ethnic|tribal/, /ethnic|ক্ষুদ্র নৃ/i],
    ["handicapped", /handicap|disab/, /handicap|disab|প্রতিবন্ধী/i],
    ["spouse", /spouse/, /spouse|স্বামী|স্ত্রী/i],
    ["father", /father|fname_f/, /father|পিতা/i],
    ["mother", /mother/, /mother|মাতা/i],
    ["dob", /dob|birth_?date|date_?of_?birth/, /date of birth|জন্ম ?তারিখ/i],
    ["breg", /breg|birth_?reg|birth_?cert|(^|_)brn?(_|\s|$)/, /birth (registration|certificate)|জন্ম নিবন্ধন/i],
    ["nid", /(^|_)nid|national_?id/, /national ?id|\bnid\b|জাতীয় পরিচয়/i],
    ["passport", /passport/, /passport|পাসপোর্ট/i],
    ["nationality", /nationality/, /nationality|জাতীয়তা/i],
    ["religion", /religion/, /religion|ধর্ম/i],
    ["gender", /gender|(^|_)sex/, /gender|\bsex\b|লিঙ্গ/i],
    ["marital", /marital/, /marital|বৈবাহিক/i],
    ["mobile", /mobile|phone|contact/, /mobile|phone|মোবাইল/i],
    ["email", /e_?mail/, /e-?mail|ইমেইল/i],
    ["quota", /quota/, /quota|কোটা/i],
    ["dep_status", /dep(art(ment(al)?)?)?_?(status|candidate)|^dep(_|\s)/, /departmental/i],
    ["name", /(^|\s)(applicant_?)?name(_bn|_bangla)?(\s|$)|applicant_?name/, /applicant['’]?s? name|candidate['’]?s? name|^name\b|আবেদনকারীর নাম|প্রার্থীর নাম/i],
  ];

  function keyFor(el, label, section) {
    const key = attrKey(el);
    const inAddress = section === "present" || section === "permanent";
    const isEdu = ["ssc", "hsc", "gra", "mas"].includes(section);

    if (/cent(er|re)/i.test(label) && /exam/i.test(label)) return "exam_centre";
    if (el.tagName === "SELECT" && !isEdu && inDateOfBirth(el)) return "dob";

    const scoped = inAddress ? ADDRESS_FIELDS : isEdu ? EDU_FIELDS : null;
    if (scoped) {
      const hit = scoped.find(([, re]) => re.test(key)) || scoped.find(([, , re]) => re.test(label));
      if (hit) return `${section}_${hit[0]}`;
    }
    const hit = PERSONAL_FIELDS.find(([, re]) => re.test(key)) || PERSONAL_FIELDS.find(([, , re]) => re.test(label));
    if (!hit) return null;
    let field = hit[0];
    const bangla = /(_bn|bangla)(_|\s|$)|_bn$/.test(key) || /bangla|বাংলা|পিতার|মাতার|আবেদনকারীর|প্রার্থীর/i.test(label);
    if (bangla && ["name", "father", "mother"].includes(field)) field += "_bn";
    return field;
  }

  // বানান বা লেখার ভিন্নতার জন্য বিকল্প
  const ALIASES = {
    bangladeshtechnicaleducationboardbteb: ["technical", "bteb", "bangladeshtechnicaleducationboard"],
    madrasah: ["madrasha", "bangladeshmadrasaheducationboard", "madrasa"],
    diplomainengineering: ["diplomaineng", "diploma"],
    bscengineering: ["bscengg", "bscineng", "bscinengineering"],
    civiltechnology: ["civil", "civilengineering"],
    civilengineering: ["civil"],
    none: ["notapplicable", "nonquota", "nonfreedomfighter", "no"],
    notapplicable: ["nonquota", "none", "no", "notapplicable"],
    gpaoutof5: ["gpaoutof500", "gpa5", "gpain5", "gpacgpainscale5"],
    gpaoutof4: ["gpaoutof400", "gpa4", "gpain4", "gpacgpainscale4"],
    cgpaoutof4: ["cgpaoutof400", "cgpa4", "gpaoutof4", "cgpain4", "gpacgpainscale4"],
    cgpaoutof5: ["gpaoutof5", "gpacgpainscale5"],
    male: ["m"],
    islam: ["muslim"],
  };

  function findOption(options, wanted) {
    // "Civil [303]" এর কোড বাদ দিয়ে মেলানো
    const items = options.map((o) => ({ option: o, value: o.value, text: o.text.replace(/\[\d+\]/g, "") }));
    return matchOption(items, wanted)?.option;
  }

  function matchOption(items, wanted) {
    const want = norm(wanted);
    const wants = [want, ...(ALIASES[want] || [])];
    for (const w of wants) {
      const exact = items.find((o) => norm(o.text) === w || norm(o.value) === w);
      if (exact) return exact;
    }
    if (/^\d+$/.test(want)) {
      return items.find((o) => /^\s*\d+/.test(o.text) && parseInt(o.text, 10) === Number(want));
    }
    if (want.length >= 4) {
      const partial = items.filter((o) => {
        const t = norm(o.text);
        return t.length >= 4 && (t.startsWith(want) || want.startsWith(t));
      });
      if (partial.length === 1) return partial[0];
    }
    return null;
  }

  function fire(el) {
    for (const type of ["input", "change", "blur"]) el.dispatchEvent(new Event(type, { bubbles: true }));
  }

  function setValue(el, value) {
    const proto = el.tagName === "SELECT" ? HTMLSelectElement : el.tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(el, value);
    fire(el);
  }

  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function dobValue(el, iso) {
    const [y, m, d] = iso.split("-");
    if (el.tagName === "SELECT") {
      const count = [...el.options].filter((o) => o.value !== "" && !/^\s*(-|select|day|month|year)/i.test(o.text)).length;
      if (count === 12) return [MONTHS[m - 1], MONTHS[m - 1].slice(0, 3), m, String(+m)];
      if (count >= 28 && count <= 31) return [d, String(+d)];
      return [y];
    }
    if (el.type === "date") return [iso];
    const format = (el.placeholder || el.dataset.dateFormat || "").toLowerCase();
    if (format.startsWith("y")) return [iso];
    const sep = format.includes("/") ? "/" : "-";
    return [[d, m, y].join(sep)];
  }

  // ফিরিয়ে দেয়: "filled" | "same" | "failed"
  function fillControl(el, key, value, type) {
    if (el.tagName === "SELECT") {
      const items = [...el.options].filter((o) => o.value !== "" && !/^\s*(-|select)/i.test(o.text));
      let wanted = [value];
      // "Result" ড্রপডাউনে থাকে GPA-র স্কেল, সংখ্যা নয়
      if (/_result$/.test(key) && items.some((o) => /gpa|division/i.test(o.text))) wanted = [type];
      if (key === "dob") wanted = dobValue(el, value);
      // NID/Passport আছে কিনা — Yes/No ঘর
      const yesNo = ["nid", "breg", "passport"].includes(key) && items.some((o) => /^yes$/i.test(o.text.trim()));
      if (yesNo) wanted = [value ? "Yes" : "No"];
      let option = null;
      for (const w of wanted) if ((option = findOption(items, w))) break;
      if (!option) return "failed";
      if (el.value === option.value) return "same";
      setValue(el, option.value);
      return "filled";
    }
    const text = key === "dob" ? dobValue(el, value)[0] : value;
    if (el.value === text) return "same";
    setValue(el, text);
    return "filled";
  }

  function fillChoice(el, key, value) {
    const own = clean(el.labels?.[0]?.textContent || el.nextSibling?.textContent || "");
    const items = [{ text: own, value: el.value }];
    let wanted = value;
    if (["nid", "breg", "passport"].includes(key) && /^(yes|no)$/i.test(own)) wanted = value ? "Yes" : "No";
    if (!findOption(items, wanted)) return "other";
    if (el.checked) return "same";
    el.click();
    return "filled";
  }

  function fillFile(el, profile, label) {
    const hint = `${attrKey(el)} ${label}`.toLowerCase();
    const key = /sign|স্বাক্ষর/.test(hint) ? "signature" : /photo|picture|image|(^|_)pic|ছবি/.test(hint) ? "photo" : null;
    if (!key || !profile[key]) return null;
    if (el.files.length) return { key, state: "same" };
    const bytes = Uint8Array.from(atob(profile[key].split(",")[1]), (c) => c.charCodeAt(0));
    const data = new DataTransfer();
    data.items.add(new File([bytes], `${key}.jpg`, { type: "image/jpeg" }));
    el.files = data.files;
    fire(el);
    return { key, state: "filled" };
  }

  function pass(profile, done, failed) {
    const heads = headings();
    let changes = 0;
    for (const el of document.querySelectorAll(CONTROLS)) {
      if (SKIP_TYPES.includes(el.type) || el.disabled) continue;
      const textBox = el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && !["radio", "checkbox", "file"].includes(el.type));
      const hidden = el.getClientRects().length === 0 ||
        (textBox && !el.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
      if (hidden && el.type !== "file" && el.tagName !== "SELECT") continue;
      const label = labelOf(el);
      if (/captcha|validation code|security code|verification code/i.test(`${attrKey(el)} ${label}`)) continue;

      // "Other" বেছে নিলে তবেই পাশের বাড়তি ঘর; কোটার বিবরণ আপনি নিজে লিখবেন
      if (/_details(_|\s|$)/.test(attrKey(el))) continue;
      const base = el.name.replace(/^other_|_other$/, "");
      if (base !== el.name) {
        const main = document.getElementsByName(base)[0];
        if (!/^others?$/i.test(main?.options?.[main.selectedIndex]?.text.trim() ?? "")) continue;
      }

      let key, state;
      if (el.type === "file") {
        const result = fillFile(el, profile, label);
        if (!result) continue;
        ({ key, state } = result);
      } else {
        key = keyFor(el, label, sectionOf(el, heads));
        if (!key || !profile[key.replace(/^confirm_/, "")] && !(["breg", "passport"].includes(key) && profile.name)) continue;
        const value = profile[key] || "";
        if (el.type === "radio") state = fillChoice(el, key, value);
        else if (el.type === "checkbox") continue; // ঘোষণা ইত্যাদিতে আপনি নিজে টিক দেবেন
        else if (!value && el.tagName !== "SELECT") continue;
        else state = fillControl(el, key, value, profile[`${key}_type`]);
      }
      if (state === "other") continue;
      if (state === "failed") {
        failed.set(el, `${label || key}: "${profile[key]}" অপশনে পাওয়া যায়নি`);
        el.style.outline = "3px solid #e67e22";
      } else {
        failed.delete(el);
        done.add(el);
        el.style.outline = "3px solid #27ae60";
        if (state === "filled") changes++;
      }
    }
    return changes;
  }

  async function fill(profile) {
    const done = new Set();
    const failed = new Map();
    let quiet = 0;
    // কিছু ঘর (যেমন উপজেলা) আগের ঘর পূরণের পরে আসে, তাই কয়েকবার চেষ্টা
    for (let i = 0; i < 12 && quiet < 3; i++) {
      quiet = pass(profile, done, failed) ? 0 : quiet + 1;
      await new Promise((r) => setTimeout(r, 500));
    }
    return { filled: done.size, problems: [...failed.values()] };
  }

  // ফর্মের গঠন (আপনার লেখা কোনো তথ্য ছাড়া) — না মিললে ঠিক করার জন্য
  function inspect() {
    const heads = headings();
    return [...document.querySelectorAll(CONTROLS)]
      .filter((el) => !["hidden", "password"].includes(el.type))
      .map((el) => {
        const label = labelOf(el);
        const section = sectionOf(el, heads);
        return {
          tag: el.tagName.toLowerCase(),
          type: el.type,
          name: el.name,
          id: el.id,
          label,
          section,
          matched: el.type === "file" ? null : keyFor(el, label, section),
          options: el.tagName === "SELECT" ? [...el.options].map((o) => o.text.trim()) : undefined,
        };
      });
  }

  window.JobFiller = { fill, inspect };
})();
