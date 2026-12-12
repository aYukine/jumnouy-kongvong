// Khmer is the default. Khmer strings are short, natural drafts — NOT word-for-word
// translations — and must be reviewed by a native speaker before any real use.
// English must define exactly the same keys as Khmer (enforced by the type below).
const km = {
  tagline: "ជំនួយទាន់ពេលសម្រាប់គ្រួសារ",
  install: "ដំឡើង", close: "បិទ", back: "ត្រឡប់", loading: "កំពុងផ្ទុក", retry: "សាកម្ដងទៀត", error: "មានបញ្ហា",
  none: "គ្មានទិន្នន័យ", official: "ផ្លូវការ", suggestion: "ការណែនាំ", signout: "ចាកចេញ", cancel: "បោះបង់",
  theme: "ពណ៌", "pal.blue": "ខៀវ", "pal.violet": "ស្វាយ", "pal.rose": "ផ្កាឈូក",
  "install.manual": "បើកម៉ឺនុយកម្មវិធីរុករក រួចជ្រើស «ដំឡើង» ឬ «បន្ថែមទៅអេក្រង់ដើម»។ នៅលើ iPhone ចុចប៊ូតុងចែករំលែក។",
  "install.done": "បានដំឡើងរួច",

  "tab.home": "ទំព័រដើម", "tab.info": "ព័ត៌មាន", "tab.log": "កំណត់ត្រា", "tab.share": "ចែករំលែក",

  // gateway
  "role.citizen": "ប្រជាជន", "role.institution": "ស្ថាប័ន",
  "gw.citizen.why": "សម្រាប់ប្រជាពលរដ្ឋ៖ ស្កេនអត្តសញ្ញាណប័ណ្ណ ដើម្បីមើលព័ត៌មានខ្លួន និងបង្ហាញកូដ QR ឱ្យស្ថាប័នស្កេន។",
  "gw.institution.why": "សម្រាប់ស្ថាប័ន៖ ចូលជាមួយលេខកូដ ហើយស្កេន QR របស់ប្រជាជន ដើម្បីមើលព័ត៌មានតាមតួនាទី។",

  // citizen sign-in
  "login.citizen.line": "ស្កេនអត្តសញ្ញាណប័ណ្ណដើម្បីចូល",
  "id.scan": "ស្កេនអត្តសញ្ញាណប័ណ្ណ", "id.rescan": "ស្កេនម្ដងទៀត", signin: "ចូល",
  "id.why": "យើងអានទិន្នន័យពីប័ណ្ណ ហើយប្រៀបធៀបជាមួយទិន្នន័យរដ្ឋ មុនអនុញ្ញាតឱ្យចូល។ ប័ណ្ណដែលបាត់ ឬផុតកំណត់ មិនអាចចូលបានទេ។ ប័ណ្ណនៅទីនេះជាប័ណ្ណសាកល្បង។",
  "f.name": "ឈ្មោះ", "f.nid": "លេខអត្តសញ្ញាណ",
  "id.verified": "ត្រូវនឹងទិន្នន័យរដ្ឋ",
  "chk.name_en": "ឈ្មោះ EN", "chk.name_kh": "ឈ្មោះខ្មែរ", "chk.dob": "ថ្ងៃកំណើត", "chk.gender": "ភេទ", "chk.issued": "ថ្ងៃចេញប័ណ្ណ",

  // institution sign-in
  "login.inst.line": "ជ្រើសស្ថាប័ន រួចបញ្ចូលលេខកូដ", "inst.pass": "លេខកូដសម្ងាត់",
  "inst.why": "ស្ថាប័ននីមួយៗឃើញតែទិន្នន័យតាមតួនាទីរបស់ខ្លួន បន្ទាប់ពីស្កេន QR ប៉ុណ្ណោះ។",
  "kind.clinic": "សុខាភិបាល", "kind.nssf": "សន្តិសុខសង្គម", "kind.social": "សង្គមកិច្ច", "kind.planning": "ផែនការ", "kind.identity": "អត្រានុកូលដ្ឋាន",

  // institution home / scanner / result
  "scan.open": "បើកម៉ាស៊ីនស្កេន", "scan.open.line": "ស្កេន QR របស់ប្រជាជន", "scan.title": "ស្កេន",
  "scan.hint": "ដាក់កូដក្នុងស៊ុម", "scan.image": "រូបភាព", "scan.nocam": "មិនអាចបើកកាមេរ៉ា", "scan.noqr": "រកមិនឃើញកូដ", "scan.reading": "កំពុងអាន",
  "res.next": "ស្កេនបន្ត", "res.until": "ដល់ {t}",
  "res.why": "ទិន្នន័យនេះនៅក្នុងអង្គចងចាំតែប៉ុណ្ណោះ ហើយត្រូវលុបនៅពេលអ្នកបិទ ឬផុតពេលចូលមើល។ ប្រជាជនឃើញការស្កេននេះក្នុងកំណត់ត្រារបស់គាត់។",
  households: "គ្រួសារ", referrals: "បញ្ជូនបន្ត", payments: "ការបង់ប្រាក់",
  "ref.APPROVED": "បានអនុម័ត", "ref.REFERRED": "បានបញ្ជូន", "ref.PENDING_REVIEW": "រង់ចាំពិនិត្យ", "ref.CLOSED": "បិទ", "ref.REJECTED": "បដិសេធ",
  "pay.PAID": "បានបង់", "pay.PENDING": "រង់ចាំ", "pay.FAILED": "បរាជ័យ",
  "idstat.VERIFIED": "បានផ្ទៀងផ្ទាត់", "idstat.UNVERIFIED": "មិនទាន់ផ្ទៀងផ្ទាត់", "idstat.REVOKED": "លុបចោល",

  // citizen screens
  "qr.title": "កូដរបស់ខ្ញុំ", "qr.line": "បង្ហាញឱ្យស្ថាប័នស្កេន",
  "qr.why": "ស្ថាប័នស្កេនកូដនេះ ទើបឃើញតែអ្វីដែលអ្នកបានជ្រើស ក្នុងរយៈពេលរបស់កូដ។ កុំផ្ញើរូបថតកូដនេះឱ្យអ្នកដទៃ។",
  "info.line": "ការគាំពារ និងជំនួយដែលអាចបាន",
  "log.line": "អ្នកណាបានស្កេនខ្ញុំ", "log.open": "កំពុងចូលមើល", "log.end": "បញ្ចប់ការចូលមើល", "log.empty": "មិនទាន់មាន", "log.history": "ប្រវត្តិ",
  "log.why": "រាល់ការស្កេនត្រូវបានកត់ត្រា៖ ស្ថាប័នណា ក្រសួងណា ពេលណា។ អ្នកអាចបញ្ចប់ការចូលមើលបានគ្រប់ពេល។",
  denied: "បដិសេធ", times: "{n} ដង", ends: "ដល់ {t}",
  "f.coverage": "ការគាំពារ", "f.shock": "ការរងគ្រោះ", "f.identity": "អត្តសញ្ញាណ", "f.payment": "ការបង់ប្រាក់", locked: "មិនបានចែករំលែក",

  // sharing (the citizen chooses what a QR shows)
  "share.line": "ជ្រើសអ្វីដែលត្រូវបង្ហាញ រួចបង្កើត QR", "share.time": "រយៈពេល", "share.make": "បង្កើត QR", "share.pick": "ជ្រើសយ៉ាងហោចណាស់មួយ",
  "share.why": "QR នេះបង្ហាញតែអ្វីដែលអ្នកជ្រើស ហើយអស់សុពលភាពតាមពេលកំណត់។ ស្ថាប័នដំបូងដែលស្កេនវាគឺជាម្ចាស់ ស្ថាប័នផ្សេងប្រើមិនបាន។ ឈ្មោះរបស់អ្នកតែងតែបង្ហាញ។ អ្នកអាចបញ្ចប់បានគ្រប់ពេល។",
  mins: "{n} នាទី", hour1: "១ ម៉ោង",
  "qr.none": "មិនទាន់មាន QR", "qr.create": "បង្កើត QR", "qr.end": "បញ្ចប់", "qr.expired": "ផុតកំណត់", "qr.ended": "បានបញ្ចប់", "qr.left": "នៅសល់ {t}",
  "qr.waiting": "រង់ចាំស្កេន", "qr.scanned": "បានស្កេនដោយ", "qr.new": "QR ថ្មី",
  "res.left": "នៅសល់ {t}", "res.ended": "ការចូលមើលបានបញ្ចប់",

  // data vocabulary
  "prog.IDPOOR": "IDPoor", "prog.HEF": "HEF", "prog.NSSF": "NSSF", "prog.FAMILY_PACKAGE": "កញ្ចប់គ្រួសារ",
  "st.ELIGIBLE": "មានសិទ្ធិ", "st.PENDING": "រង់ចាំ", "st.EXPIRED": "ផុតកំណត់", "st.NOT_ELIGIBLE": "គ្មានសិទ្ធិ", "st.NONE": "គ្មាន", "st.UNKNOWN": "មិនដឹង",
  shocks: "ការរងគ្រោះ", "ev.FLOOD": "ទឹកជំនន់", "ev.JOB_LOSS": "បាត់ការងារ", "ev.RETURNEE": "ត្រឡប់មកវិញ", "ev.OTHER": "ផ្សេងៗ",
  idrisk: "អត្តសញ្ញាណ", "doc.LOST": "បាត់", "doc.EXPIRED": "ផុតកំណត់", "doc.REVOKED": "លុបចោល", "doc.VALID": "ត្រឹមត្រូវ",
  "doc.NATIONAL_ID": "អត្តសញ្ញាណប័ណ្ណ", "doc.PASSPORT": "លិខិតឆ្លងដែន", "doc.FAMILY_BOOK": "សៀវភៅគ្រួសារ", "doc.RESIDENCE_BOOK": "សៀវភៅស្នាក់នៅ",
  suggestions: "ការណែនាំ", "suggest.why": "ការណែនាំទាំងនេះមកពីច្បាប់សាកល្បងរបស់ជំនួយ មិនមែនការសម្រេចរបស់ក្រសួងទេ។ មានតែក្រសួងម្ចាស់កម្មវិធីប៉ុណ្ណោះដែលសម្រេចសិទ្ធិ។",
  "h.idpoor_review": "ពិនិត្យ IDPoor", "h.idpoor_review.why": "គ្រួសារទើបរងគ្រោះ តែមិនទាន់មាន IDPoor សកម្ម។ ក្រសួងផែនការអាចវាយតម្លៃឡើងវិញ។",
  "h.idpoor_followup": "តាមដាន IDPoor", "h.idpoor_followup.why": "ការវាយតម្លៃ IDPoor កំពុងរង់ចាំ។ សូមតាមដានជាមួយក្រសួងផែនការ។",
  "h.family_pkg": "កញ្ចប់គ្រួសារ", "h.family_pkg.why": "គ្រួសារទើបរងគ្រោះ តែមិនទាន់មានកញ្ចប់គ្រួសារសកម្ម។ សួរក្រសួងសង្គមកិច្ច។",
  "h.hef_link": "ភ្ជាប់ HEF", "h.hef_link.why": "គ្រួសារមាន IDPoor តែបុគ្គលនេះមិនទាន់មាន HEF។ សួរអំពីការចុះឈ្មោះ HEF។",
  "h.nssf_gap": "NSSF", "h.nssf_gap.why": "បាត់ការងារ ឬការបង់ NSSF មិនបានសម្រេច ហើយមិនទាន់មាន NSSF សកម្ម។",
  "h.delivery_gap": "ជំនួយយឺត", "h.delivery_gap.why": "មានការបញ្ជូនបន្តដែលបានអនុម័ត តែគ្មានការគាំពារសកម្មសោះ។ ជំនួយអាចមិនទាន់ដល់។",
  "h.id_fix": "អត្តសញ្ញាណ", "h.id_fix.why": "ឯកសារអត្តសញ្ញាណបាត់ ឬផុតកំណត់។ ដោះស្រាយមុន បើមិនដូច្នោះពាក្យស្នើអាចជាប់គាំង។",
  "lv.high": "ខ្ពស់", "lv.mid": "កណ្ដាល", "lv.low": "ទាប", priority: "អាទិភាព",
  "scoring.why": "ពិន្ទុរួមមាន៖ កម្មវិធីដែលខ្វះ អត្តសញ្ញាណមានបញ្ហា ការរងគ្រោះថ្មីៗ និងជំនួយដែលមិនទាន់ដល់។ ជាច្បាប់សាកល្បង។",

  // errors (by backend code)
  "err.card_invalid": "ប័ណ្ណមិនត្រឹមត្រូវ", "err.card_mismatch": "ទិន្នន័យមិនត្រូវនឹងទិន្នន័យរដ្ឋ",
  "err.id_lost": "ប័ណ្ណបាត់ សូមទាក់ទងការិយាល័យ", "err.id_expired": "ប័ណ្ណផុតកំណត់", "err.id_revoked": "ប័ណ្ណត្រូវបានលុបចោល",
  "err.throttled": "ព្យាយាមច្រើនពេក សូមរង់ចាំ", "err.bad_credentials": "លេខកូដមិនត្រឹមត្រូវ",
  "err.qr_invalid": "QR មិនត្រឹមត្រូវ ឬផុតកំណត់", "err.qr_used": "QR នេះត្រូវបានប្រើដោយស្ថាប័នផ្សេង", "err.not_shared": "ប្រជាជនមិនបានចែករំលែកទិន្នន័យនេះ",
} as const;

export type Key = keyof typeof km;
const en: Record<Key, string> = {
  tagline: "Timely help for families",
  install: "Install", close: "Close", back: "Back", loading: "Loading", retry: "Retry", error: "Error",
  none: "No data", official: "Official", suggestion: "Suggestion", signout: "Sign out", cancel: "Cancel",
  theme: "Colour", "pal.blue": "Blue", "pal.violet": "Violet", "pal.rose": "Rose",
  "install.manual": "Open the browser menu and choose “Install” or “Add to Home Screen”. On iPhone, tap Share.",
  "install.done": "Installed",

  "tab.home": "Home", "tab.info": "Info", "tab.log": "Log", "tab.share": "Share",

  "role.citizen": "Citizen", "role.institution": "Institution",
  "gw.citizen.why": "For citizens: scan your ID card to see your own information and show a QR code for institutions to scan.",
  "gw.institution.why": "For institutions: sign in with a code, then scan a citizen's QR to see the information your role needs.",

  "login.citizen.line": "Scan your ID card to sign in",
  "id.scan": "Scan ID card", "id.rescan": "Scan again", signin: "Sign in",
  "id.why": "We read the card's data and compare it with government records before letting you in. A lost or expired card cannot sign in. The cards here are demo cards.",
  "f.name": "Name", "f.nid": "ID number",
  "id.verified": "Matches government records",
  "chk.name_en": "Name EN", "chk.name_kh": "Name KH", "chk.dob": "Birth date", "chk.gender": "Sex", "chk.issued": "Issue date",

  "login.inst.line": "Pick your institution, then enter the code", "inst.pass": "Passcode",
  "inst.why": "Each institution sees only the data its role needs, and only after scanning a citizen's QR.",
  "kind.clinic": "Health", "kind.nssf": "NSSF", "kind.social": "Social", "kind.planning": "Planning", "kind.identity": "Registry",

  "scan.open": "Open scanner", "scan.open.line": "Scan a citizen's QR", "scan.title": "Scan",
  "scan.hint": "Put the code in the frame", "scan.image": "Image", "scan.nocam": "Camera unavailable", "scan.noqr": "No code found", "scan.reading": "Reading",
  "res.next": "Scan next", "res.until": "until {t}",
  "res.why": "This data is held in memory only and is dropped when you close it or the access window ends. The citizen sees this scan in their log.",
  households: "Households", referrals: "Referrals", payments: "Payments",
  "ref.APPROVED": "Approved", "ref.REFERRED": "Referred", "ref.PENDING_REVIEW": "In review", "ref.CLOSED": "Closed", "ref.REJECTED": "Rejected",
  "pay.PAID": "Paid", "pay.PENDING": "Pending", "pay.FAILED": "Failed",
  "idstat.VERIFIED": "Verified", "idstat.UNVERIFIED": "Unverified", "idstat.REVOKED": "Revoked",

  "qr.title": "My code", "qr.line": "Show it to an institution to scan",
  "qr.why": "An institution sees only what you picked, for as long as the QR lives, and only after scanning it. Never send a photo of it to anyone.",
  "info.line": "Your coverage and possible help",
  "log.line": "Who scanned me", "log.open": "Open now", "log.end": "End access", "log.empty": "Nothing yet", "log.history": "History",
  "log.why": "Every scan is recorded: which institution, which ministry, when. You can end access at any time.",
  denied: "Denied", times: "{n} calls", ends: "until {t}",
  "f.coverage": "Coverage", "f.shock": "Shocks", "f.identity": "ID", "f.payment": "Payments", locked: "Not shared",

  "share.line": "Choose what to show, then make a QR", "share.time": "Lifespan", "share.make": "Make QR", "share.pick": "Pick at least one",
  "share.why": "This QR shows only what you pick and dies at its lifespan. The first institution to scan it owns it; no other can use it. Your name is always shown. You can end it at any time.",
  mins: "{n} min", hour1: "1 hour",
  "qr.none": "No QR yet", "qr.create": "Make a QR", "qr.end": "End", "qr.expired": "Expired", "qr.ended": "Ended", "qr.left": "{t} left",
  "qr.waiting": "Waiting to be scanned", "qr.scanned": "Scanned by", "qr.new": "New QR",
  "res.left": "{t} left", "res.ended": "Access ended",
  "prog.IDPOOR": "IDPoor", "prog.HEF": "HEF", "prog.NSSF": "NSSF", "prog.FAMILY_PACKAGE": "Family Package",
  "st.ELIGIBLE": "Eligible", "st.PENDING": "Pending", "st.EXPIRED": "Expired", "st.NOT_ELIGIBLE": "Not eligible", "st.NONE": "None", "st.UNKNOWN": "Unknown",
  shocks: "Shocks", "ev.FLOOD": "Flood", "ev.JOB_LOSS": "Job loss", "ev.RETURNEE": "Returnee", "ev.OTHER": "Other",
  idrisk: "ID", "doc.LOST": "Lost", "doc.EXPIRED": "Expired", "doc.REVOKED": "Revoked", "doc.VALID": "Valid",
  "doc.NATIONAL_ID": "National ID", "doc.PASSPORT": "Passport", "doc.FAMILY_BOOK": "Family book", "doc.RESIDENCE_BOOK": "Residence book",
  suggestions: "Suggestions", "suggest.why": "These come from Jomnuy's demo rules, not a ministry decision. Only the programme's ministry decides eligibility.",
  "h.idpoor_review": "Review IDPoor", "h.idpoor_review.why": "Recently hit, but no active IDPoor. The Ministry of Planning can reassess.",
  "h.idpoor_followup": "Follow up IDPoor", "h.idpoor_followup.why": "An IDPoor assessment is pending. Follow up with the Ministry of Planning.",
  "h.family_pkg": "Family Package", "h.family_pkg.why": "Recently hit, with no active Family Package. Ask the Ministry of Social Affairs.",
  "h.hef_link": "Link HEF", "h.hef_link.why": "The household has IDPoor but this person has no HEF. Ask about HEF enrolment.",
  "h.nssf_gap": "NSSF", "h.nssf_gap.why": "Job loss or a missed NSSF payment, and no active NSSF.",
  "h.delivery_gap": "Late help", "h.delivery_gap.why": "A referral was approved, but there is no active coverage at all. Help may not have arrived.",
  "h.id_fix": "ID", "h.id_fix.why": "An ID document is lost or expired. Fix it first, or applications can stall.",
  "lv.high": "High", "lv.mid": "Mid", "lv.low": "Low", priority: "Priority",
  "scoring.why": "Score combines missing programmes, ID problems, recent shocks and help that has not arrived. Demo rules.",

  "err.card_invalid": "Card not valid", "err.card_mismatch": "Card data does not match government records",
  "err.id_lost": "Card reported lost. Please contact an office", "err.id_expired": "Card expired", "err.id_revoked": "Card was revoked",
  "err.throttled": "Too many attempts. Please wait", "err.bad_credentials": "Wrong passcode",
  "err.qr_invalid": "QR not valid or expired", "err.qr_used": "This QR belongs to another institution", "err.not_shared": "The citizen has not shared this data",
};

export const dict = { km: km as Record<Key, string>, en };
export type Lang = keyof typeof dict;
