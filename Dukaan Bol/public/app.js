const OFFLINE_QUEUE_KEY = "dukaan_bol_offline_queue";
const LAST_SUMMARY_KEY = "dukaan_bol_last_summary"; // FIX: remembers last data for offline use
const UI_LANG_KEY = "dukaan_bol_ui_lang";
const SPOKEN_LANG_KEY = "dukaan_bol_spoken_lang";
const REMINDERS_KEY = "dukaan_bol_reminders_v1";
const WA_CONFIG_KEY = "dukaan_bol_wa_config_v1";

let isSyncing = false; // FIX: stops two syncs running at the same time

let summaryData = {
  totalSales: 0, cash: 0, upi: 0, newUdhaar: 0,
  payments: 0, expenses: 0, pendingTotal: 0,
  customers: [], entries: []
};
let pendingDraft = null;
let activeCustomer = null;
let isEditMode = false;

// NEW: extra variables
let lastHeard = "";
let lastSavedId = null;
let activeUtterance = null; // prevents GC before speech finishes

// ==================== UI TRANSLATIONS ====================
const I18N = {
  hinglish: {
    subtitle: "Aapka Smart Shop Assistant",
    syncSaved: "☁️ Sab saved",
    greetingTitle: "Namaste! Aaj kya record karna hai?",
    greetingSub: "Sale, udhaar, expense, ya payment?",
    tapOrSpeak: "Tap or Speak",
    speakInLabel: "Speak in:",
    typeEntry: "Type Entry",
    askBtn: "Ask",
    todayDashboard: "Aaj ka Dashboard",
    viewAll: "View All",
    tileSale: "Sale",
    tileCash: "Cash",
    tileUpi: "UPI",
    tileUdhaar: "Udhaar",
    tileExpenses: "Expenses",
    topPendingTitle: "Sabse zyada baaki",
    seeAll: "Sab dekho ›",
    listeningTitle: "Listening...",
    listeningSub: "Kripya spasht roop se boliye",
    stopHint: "Tap microphone to finish & transcribe",
    retryBtn: "Awaz clear nahi aayi? Dobara boliye",
    confirmTitle: "Confirm Your Entry",
    lblCustomer: "Customer",
    lblItem: "Item",
    lblQty: "Quantity",
    lblAmount: "Amount",
    lblMode: "Payment Mode",
    lblEntryType: "Entry Type",
    optSale: "Sale",
    optUdhaar: "Udhaar (Credit)",
    optExpense: "Expense",
    optPayment: "Payment Received",
    heardPrefix: "Aapne kaha:",
    btnEdit: "Edit",
    btnYes: "Haan",
    savedTitle: "Entry Save Ho Gayi!",
    btnUndo: "↩️ Undo (galti se save hui?)",
    btnOkay: "Okay",
    custCreditTitle: "Customer Credit",
    btnAdd: "+ Add",
    searchPlaceholder: "🔍 Naam se dhundo",
    pendingLabel: "Pending",
    tabHistory: "History",
    tabDetails: "Details",
    lblWhatsapp: "Customer WhatsApp Number",
    btnSaveNumber: "Save Number",
    btnDraftWa: "Draft WhatsApp Reminder",
    btnRecordPayment: "Record Payment",
    summaryTitle: "Aaj ka Summary",
    todayTotalSales: "Aaj ki Total Bikri",
    lblNewUdhaar: "Naya Udhaar",
    lblPayments: "Payments",
    reportTitle: "Report",
    tabWeek: "Is Hafte",
    tabMonth: "Is Mahine",
    tabAll: "Sampoorna",
    subDailySales: "Din ke hisab se bikri",
    subTopSelling: "Sabse zyada bika",
    btnSpeakSummary: "Summary Sunao",
    askTitle: "Ask Anything",
    q1: "Aaj kitna bikri hua?",
    q2: "Kiske paise pending hain?",
    q3: "Aaj cash kitna aaya?",
    q4: "Aaj kitna kharcha hua?",
    q5: "Is hafte sabse zyada kya becha?",
    askPlaceholder: "Hindi, English, Hinglish ya apni bhasha mein poochein...",
    historyTitle: "History",
    summaryBtn: "Summary",
    moreTitle: "More",
    myStore: "My Store",
    menuLangWindowTitle: "Language Settings",
    menuLangWindowSub: "App UI & Voice Speaking Language",
    menuWaTitle: "WhatsApp Khata & Reminders",
    menuWaSub: "Send Pending Udhaar or Daily Summary",
    menuReminderTitle: "Payment & Shop Reminders",
    menuReminderSub: "Set due dates & follow-ups",
    menuBackupTitle: "Backup & Sync",
    menuBackupSub: "Offline Safe",
    menuAskTitle: "Ask Anything",
    menuAskSub: "Voice Business Insights",
    menuResetTitle: "Reset All Shop Data",
    menuResetSub: "Clear ledger, reminders & cache",
    navHome: "Home",
    navCustomers: "Customers",
    navHistory: "History",
    navMore: "More"
  },
  hi: {
    subtitle: "आपका स्मार्ट दुकान सहायक",
    syncSaved: "☁️ सब सेव है",
    greetingTitle: "नमस्ते! आज क्या रिकॉर्ड करना है?",
    greetingSub: "बिक्री, उधार, खर्च या पेमेंट?",
    tapOrSpeak: "टैप करें या बोलें",
    speakInLabel: "बोलें:",
    typeEntry: "लिखकर दर्ज करें",
    askBtn: "पूछें",
    todayDashboard: "आज का डैशबोर्ड",
    viewAll: "सभी देखें",
    tileSale: "बिक्री",
    tileCash: "कैश",
    tileUpi: "यूपीआई",
    tileUdhaar: "उधार",
    tileExpenses: "खर्च",
    topPendingTitle: "सबसे ज़्यादा बकाया",
    seeAll: "सब देखें ›",
    listeningTitle: "सुन रहे हैं...",
    listeningSub: "कृपया स्पष्ट रूप से बोलें",
    stopHint: "रोकने और लिखने के लिए माइक दबाएं",
    retryBtn: "आवाज़ साफ़ नहीं आई? दोबारा बोलें",
    confirmTitle: "एंट्री पक्की करें",
    lblCustomer: "ग्राहक",
    lblItem: "सामान",
    lblQty: "मात्रा",
    lblAmount: "रक़म",
    lblMode: "भुगतान तरीका",
    lblEntryType: "एंट्री प्रकार",
    optSale: "बिक्री",
    optUdhaar: "उधार",
    optExpense: "खर्च",
    optPayment: "पेमेंट मिला",
    heardPrefix: "आपने कहा:",
    btnEdit: "बदलें",
    btnYes: "हाँ",
    savedTitle: "एंट्री सेव हो गई!",
    btnUndo: "↩️ वापस लें (गलती से सेव हुई?)",
    btnOkay: "ठीक है",
    custCreditTitle: "ग्राहक खाता",
    btnAdd: "+ जोड़ें",
    searchPlaceholder: "🔍 नाम से खोजें",
    pendingLabel: "बकाया",
    tabHistory: "हिसाब",
    tabDetails: "विवरण",
    lblWhatsapp: "ग्राहक का व्हाट्सएप नंबर",
    btnSaveNumber: "नंबर सेव करें",
    btnDraftWa: "व्हाट्सएप रिमाइंडर भेजें",
    btnRecordPayment: "पेमेंट दर्ज करें",
    summaryTitle: "आज का हिसाब",
    todayTotalSales: "आज की कुल बिक्री",
    lblNewUdhaar: "नया उधार",
    lblPayments: "मिला पेमेंट",
    reportTitle: "रिपोर्ट",
    tabWeek: "इस हफ़्ते",
    tabMonth: "इस महीने",
    tabAll: "संपूर्ण",
    subDailySales: "दिन के हिसाब से बिक्री",
    subTopSelling: "सबसे ज़्यादा बिका",
    btnSpeakSummary: "हिसाब सुनाएं",
    askTitle: "कुछ भी पूछें",
    q1: "आज कितनी बिक्री हुई?",
    q2: "किसके पैसे बकाया हैं?",
    q3: "आज कैश कितना आया?",
    q4: "आज कितना खर्च हुआ?",
    q5: "इस हफ़्ते सबसे ज़्यादा क्या बिका?",
    askPlaceholder: "अपनी भाषा में सवाल पूछें...",
    historyTitle: "इतिहास",
    summaryBtn: "हिसाब",
    moreTitle: "अधिक",
    myStore: "मेरी दुकान",
    menuLangWindowTitle: "भाषा सेटिंग्स",
    menuLangWindowSub: "ऐप भाषा और बोलने की भाषा",
    menuWaTitle: "व्हाट्सएप खाता और रिमाइंडर",
    menuWaSub: "बकाया उधार या दिन का हिसाब भेजें",
    menuReminderTitle: "पेमेंट और दुकान रिमाइंडर",
    menuReminderSub: "तारीख और फ़ॉलो-अप सेट करें",
    menuBackupTitle: "बैकअप और सिंक",
    menuBackupSub: "ऑफ़लाइन सुरक्षित",
    menuAskTitle: "कुछ भी पूछें",
    menuAskSub: "आवाज़ से बिज़नेस जानकारी",
    menuResetTitle: "सारा डेटा रीसेट करें",
    menuResetSub: "खाता, रिमाइंडर और कैश साफ़ करें",
    navHome: "होम",
    navCustomers: "ग्राहक",
    navHistory: "हिसाब",
    navMore: "अधिक"
  },
  en: {
    subtitle: "Your Smart Shop Assistant",
    syncSaved: "☁️ All saved",
    greetingTitle: "Namaste! What should we record today?",
    greetingSub: "Sale, credit, expense, or payment?",
    tapOrSpeak: "Tap or Speak",
    speakInLabel: "Speak in:",
    typeEntry: "Type Entry",
    askBtn: "Ask",
    todayDashboard: "Today's Dashboard",
    viewAll: "View All",
    tileSale: "Sale",
    tileCash: "Cash",
    tileUpi: "UPI",
    tileUdhaar: "Credit",
    tileExpenses: "Expenses",
    topPendingTitle: "Highest Pending Dues",
    seeAll: "See all ›",
    listeningTitle: "Listening...",
    listeningSub: "Please speak clearly",
    stopHint: "Tap microphone to finish & transcribe",
    retryBtn: "Didn't catch that? Speak again",
    confirmTitle: "Confirm Your Entry",
    lblCustomer: "Customer",
    lblItem: "Item",
    lblQty: "Quantity",
    lblAmount: "Amount",
    lblMode: "Payment Mode",
    lblEntryType: "Entry Type",
    optSale: "Sale",
    optUdhaar: "Credit (Udhaar)",
    optExpense: "Expense",
    optPayment: "Payment Received",
    heardPrefix: "You said:",
    btnEdit: "Edit",
    btnYes: "Yes",
    savedTitle: "Entry Saved!",
    btnUndo: "↩️ Undo (saved by mistake?)",
    btnOkay: "Okay",
    custCreditTitle: "Customer Credit",
    btnAdd: "+ Add",
    searchPlaceholder: "🔍 Search by name",
    pendingLabel: "Pending",
    tabHistory: "History",
    tabDetails: "Details",
    lblWhatsapp: "Customer WhatsApp Number",
    btnSaveNumber: "Save Number",
    btnDraftWa: "Draft WhatsApp Reminder",
    btnRecordPayment: "Record Payment",
    summaryTitle: "Today's Summary",
    todayTotalSales: "Today's Total Sales",
    lblNewUdhaar: "New Credit",
    lblPayments: "Payments",
    reportTitle: "Report",
    tabWeek: "This Week",
    tabMonth: "This Month",
    tabAll: "All Time",
    subDailySales: "Daily sales breakdown",
    subTopSelling: "Top selling items",
    btnSpeakSummary: "Speak Summary",
    askTitle: "Ask Anything",
    q1: "What are today's total sales?",
    q2: "Who has pending payments?",
    q3: "How much cash came in today?",
    q4: "What are today's expenses?",
    q5: "What sold the most this week?",
    askPlaceholder: "Ask about sales, dues, cash, or expenses...",
    historyTitle: "History",
    summaryBtn: "Summary",
    moreTitle: "More",
    myStore: "My Store",
    menuLangWindowTitle: "Language Settings",
    menuLangWindowSub: "App Interface & Voice Language",
    menuWaTitle: "WhatsApp Khata & Reminders",
    menuWaSub: "Send Dues or Daily Summary",
    menuReminderTitle: "Payment & Shop Reminders",
    menuReminderSub: "Set due dates & follow-ups",
    menuBackupTitle: "Backup & Sync",
    menuBackupSub: "Offline Safe",
    menuAskTitle: "Ask Anything",
    menuAskSub: "Voice Business Insights",
    menuResetTitle: "Reset All Shop Data",
    menuResetSub: "Clear ledger, reminders & cache",
    navHome: "Home",
    navCustomers: "Customers",
    navHistory: "History",
    navMore: "More"
  }
};

function applyUiLanguage(langCode) {
  const code = I18N[langCode] ? langCode : "hinglish";
  const dict = I18N[code];
  const fallback = I18N.hinglish;

  document.querySelectorAll("[data-i18n]").forEach(el => {
    const key = el.getAttribute("data-i18n");
    if (dict[key] !== undefined) el.textContent = dict[key];
    else if (fallback[key] !== undefined) el.textContent = fallback[key];
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach(el => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (dict[key] !== undefined) el.placeholder = dict[key];
    else if (fallback[key] !== undefined) el.placeholder = fallback[key];
  });

  const uiSelect = document.getElementById("uiLangSelect");
  if (uiSelect) uiSelect.value = code;

  updateLanguageSummaryLabel();
}

function changeUiLanguage(langCode) {
  const chosen = langCode || document.getElementById("uiLangSelect")?.value || "hinglish";
  try { localStorage.setItem(UI_LANG_KEY, chosen); } catch {}
  applyUiLanguage(chosen);
  showNotice(`Interface language set to ${chosen.toUpperCase()}.`);
}

function changeSpokenLanguage(langVal) {
  const chosen = langVal || document.getElementById("langSelect")?.value || "hi,en";
  try { localStorage.setItem(SPOKEN_LANG_KEY, chosen); } catch {}
  const langSelect = document.getElementById("langSelect");
  const listenSelect = document.getElementById("listenLangSelect");
  if (langSelect) langSelect.value = chosen;
  if (listenSelect) listenSelect.value = chosen;
  updateLanguageSummaryLabel();
}

function syncSpokenLanguageFromListen() {
  const val = document.getElementById("listenLangSelect")?.value || "hi,en";
  changeSpokenLanguage(val);
}

function updateLanguageSummaryLabel() {
  const labelEl = document.getElementById("moreActiveLangLabel");
  if (!labelEl) return;
  const uiVal = document.getElementById("uiLangSelect")?.value || "hinglish";
  const speakText = document.getElementById("langSelect")?.selectedOptions?.[0]?.textContent || "Hindi";
  labelEl.textContent = `${uiVal.toUpperCase()} · ${speakText}`;
}

function initSavedLanguages() {
  let savedUi = "hinglish";
  let savedSpoken = "hi,en";
  try {
    savedUi = localStorage.getItem(UI_LANG_KEY) || "hinglish";
    savedSpoken = localStorage.getItem(SPOKEN_LANG_KEY) || "hi,en";
  } catch {}
  changeSpokenLanguage(savedSpoken);
  applyUiLanguage(savedUi);
}

// ==================== REMINDERS & WHATSAPP STATE ====================
function loadReminders() {
  try {
    const list = JSON.parse(localStorage.getItem(REMINDERS_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveReminders(list) {
  try { localStorage.setItem(REMINDERS_KEY, JSON.stringify(list)); } catch {}
  updateReminderBadge();
}

function updateReminderBadge() {
  const badge = document.getElementById("reminderBadgeCount");
  if (!badge) return;
  const openCount = loadReminders().filter(r => !r.done).length;
  badge.textContent = openCount ? `(${openCount} active)` : "";
}

function loadWaConfig() {
  try {
    const cfg = JSON.parse(localStorage.getItem(WA_CONFIG_KEY) || "null");
    return {
      shopName: cfg?.shopName || "Dukaan Bol Shop",
      defaultPhone: cfg?.defaultPhone || "",
      template: cfg?.template || "Namaste {name}, {shop} se yaad dilana tha ki aapka ₹{amount} udhaar pending hai. Kripya jaldi clear karein. Dhanyavaad!"
    };
  } catch {
    return {
      shopName: "Dukaan Bol Shop",
      defaultPhone: "",
      template: "Namaste {name}, {shop} se yaad dilana tha ki aapka ₹{amount} udhaar pending hai. Kripya jaldi clear karein. Dhanyavaad!"
    };
  }
}

function saveWaConfig(cfg) {
  try { localStorage.setItem(WA_CONFIG_KEY, JSON.stringify(cfg)); } catch {}
}

// ==================== SHARED MODAL POPUP ENGINE ====================
let modalEscapeHandler = null;

function openAppModal({ title, bodyHtml, footerHtml = "", onAfterRender = null }) {
  const backdrop = document.getElementById("appModalBackdrop");
  const titleEl = document.getElementById("appModalTitle");
  const bodyEl = document.getElementById("appModalBody");
  const footerEl = document.getElementById("appModalFooter");

  titleEl.textContent = title;
  bodyEl.innerHTML = bodyHtml;
  footerEl.innerHTML = footerHtml;
  footerEl.style.display = footerHtml ? "flex" : "none";

  backdrop.classList.add("open");
  if (typeof onAfterRender === "function") onAfterRender(bodyEl, footerEl);

  if (modalEscapeHandler) document.removeEventListener("keydown", modalEscapeHandler);
  modalEscapeHandler = (e) => {
    if (e.key === "Escape") closeAppModal();
  };
  document.addEventListener("keydown", modalEscapeHandler);
}

function closeAppModal() {
  const backdrop = document.getElementById("appModalBackdrop");
  backdrop.classList.remove("open");
  if (modalEscapeHandler) {
    document.removeEventListener("keydown", modalEscapeHandler);
    modalEscapeHandler = null;
  }
}

document.addEventListener("click", (e) => {
  const backdrop = document.getElementById("appModalBackdrop");
  if (e.target === backdrop) closeAppModal();
});

// ==================== MORE SUBSECTION WINDOWS ====================
function openLanguageModal() {
  const currentUi = document.getElementById("uiLangSelect")?.value || "hinglish";
  const currentSpoken = document.getElementById("langSelect")?.value || "hi,en";

  openAppModal({
    title: "🌐 Language Settings",
    bodyHtml: `
      <div class="m-field">
        <label for="mUiLang">App Interface Language (Buttons &amp; Screens)</label>
        <select id="mUiLang">
          <option value="hinglish" ${currentUi === "hinglish" ? "selected" : ""}>Hinglish</option>
          <option value="hi" ${currentUi === "hi" ? "selected" : ""}>हिंदी (Hindi)</option>
          <option value="en" ${currentUi === "en" ? "selected" : ""}>English</option>
        </select>
      </div>
      <div class="m-field">
        <label for="mSpokenLang">Voice Speaking Language (Mic &amp; TTS)</label>
        <select id="mSpokenLang">
          <option value="hi,en" ${currentSpoken === "hi,en" ? "selected" : ""}>Hindi (हिंदी)</option>
          <option value="hi,te,en" ${currentSpoken === "hi,te,en" ? "selected" : ""}>Hinglish / Mix</option>
          <option value="en,hi" ${currentSpoken === "en,hi" ? "selected" : ""}>English</option>
          <option value="te,en" ${currentSpoken === "te,en" ? "selected" : ""}>Telugu (తెలుగు)</option>
          <option value="bn,en" ${currentSpoken === "bn,en" ? "selected" : ""}>Bengali (বাংলা)</option>
          <option value="mr,en" ${currentSpoken === "mr,en" ? "selected" : ""}>Marathi (मराठी)</option>
          <option value="ta,en" ${currentSpoken === "ta,en" ? "selected" : ""}>Tamil (தமிழ்)</option>
          <option value="gu,en" ${currentSpoken === "gu,en" ? "selected" : ""}>Gujarati (ગુજરાતી)</option>
        </select>
      </div>
      <div class="m-feedback" id="mLangFeedback"></div>
    `,
    footerHtml: `
      <button type="button" class="btn-soft" onclick="closeAppModal()">Cancel</button>
      <button type="button" class="btn-primary" id="mSaveLangBtn">Save Language</button>
    `,
    onAfterRender: (bodyEl) => {
      bodyEl.querySelector("#mSaveLangBtn")?.addEventListener("click", () => {
        const nextUi = bodyEl.querySelector("#mUiLang").value;
        const nextSpoken = bodyEl.querySelector("#mSpokenLang").value;
        try {
          localStorage.setItem(UI_LANG_KEY, nextUi);
          localStorage.setItem(SPOKEN_LANG_KEY, nextSpoken);
        } catch {}
        changeSpokenLanguage(nextSpoken);
        applyUiLanguage(nextUi);
        speak("भाषा अपडेट हो गई है।");
        bodyEl.querySelector("#mLangFeedback").textContent = "Saved! App & voice language updated.";
        setTimeout(closeAppModal, 450);
      });
    }
  });
}

function openWhatsAppModal() {
  const cfg = loadWaConfig();
  const customersWithDue = (summaryData.customers || []).filter(c => (c.pending_balance || 0) > 0);

  const customerOptions = [
    `<option value="">-- Custom / General Message --</option>`,
    ...customersWithDue.map(c =>
      `<option value="${escapeHtml(c.name)}" data-phone="${escapeHtml(c.phone || "")}" data-due="${Number(c.pending_balance || 0)}">${escapeHtml(c.name)} (₹${Math.round(c.pending_balance || 0)} pending)</option>`
    )
  ].join("");

  const buildPreview = (bodyEl) => {
    const sel = bodyEl.querySelector("#mWaCustomer");
    const opt = sel.selectedOptions?.[0];
    const custName = sel.value || "Customer";
    const due = opt?.dataset?.due ? Math.round(Number(opt.dataset.due)) : Math.round(summaryData.pendingTotal || 0);
    const shop = bodyEl.querySelector("#mWaShop").value.trim() || "Dukaan Bol Shop";
    const rawTpl = bodyEl.querySelector("#mWaTemplate").value;
    const msg = rawTpl
      .replace(/\{name\}/gi, custName)
      .replace(/\{shop\}/gi, shop)
      .replace(/\{amount\}/gi, String(due));
    bodyEl.querySelector("#mWaPreview").value = msg;
    if (opt?.dataset?.phone) {
      bodyEl.querySelector("#mWaPhone").value = opt.dataset.phone;
    }
  };

  openAppModal({
    title: "💬 WhatsApp Khata & Reminders",
    bodyHtml: `
      <div class="m-field">
        <label for="mWaCustomer">Select Pending Customer (Optional)</label>
        <select id="mWaCustomer">${customerOptions}</select>
      </div>
      <div class="m-field">
        <label for="mWaPhone">WhatsApp Number (with country code)</label>
        <input id="mWaPhone" type="tel" placeholder="919876543210" value="${escapeHtml(cfg.defaultPhone)}" />
      </div>
      <div class="m-field">
        <label for="mWaShop">Shop Name</label>
        <input id="mWaShop" type="text" value="${escapeHtml(cfg.shopName)}" />
      </div>
      <div class="m-field">
        <label for="mWaTemplate">Reminder Template ({name}, {amount}, {shop})</label>
        <input id="mWaTemplate" type="text" value="${escapeHtml(cfg.template)}" />
      </div>
      <div class="m-field">
        <label for="mWaPreview">Message Preview</label>
        <textarea id="mWaPreview"></textarea>
      </div>
      <div class="m-feedback" id="mWaFeedback"></div>
    `,
    footerHtml: `
      <button type="button" class="btn-soft" id="mWaSaveOnly">Save</button>
      <button type="button" class="btn-primary" id="mWaSendBtn">Send WhatsApp</button>
    `,
    onAfterRender: (bodyEl) => {
      buildPreview(bodyEl);
      bodyEl.querySelector("#mWaCustomer").addEventListener("change", () => buildPreview(bodyEl));
      bodyEl.querySelector("#mWaShop").addEventListener("input", () => buildPreview(bodyEl));
      bodyEl.querySelector("#mWaTemplate").addEventListener("input", () => buildPreview(bodyEl));

      bodyEl.querySelector("#mWaSaveOnly").addEventListener("click", () => {
        saveWaConfig({
          shopName: bodyEl.querySelector("#mWaShop").value.trim() || "Dukaan Bol Shop",
          defaultPhone: bodyEl.querySelector("#mWaPhone").value.replace(/\D/g, ""),
          template: bodyEl.querySelector("#mWaTemplate").value
        });
        bodyEl.querySelector("#mWaFeedback").textContent = "WhatsApp settings saved.";
      });

      bodyEl.querySelector("#mWaSendBtn").addEventListener("click", () => {
        const phone = bodyEl.querySelector("#mWaPhone").value.replace(/\D/g, "");
        const text = bodyEl.querySelector("#mWaPreview").value.trim();
        if (!text) {
          bodyEl.querySelector("#mWaFeedback").className = "m-feedback error";
          bodyEl.querySelector("#mWaFeedback").textContent = "Please enter a message first.";
          return;
        }
        saveWaConfig({
          shopName: bodyEl.querySelector("#mWaShop").value.trim() || "Dukaan Bol Shop",
          defaultPhone: phone,
          template: bodyEl.querySelector("#mWaTemplate").value
        });
        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
        bodyEl.querySelector("#mWaFeedback").className = "m-feedback";
        bodyEl.querySelector("#mWaFeedback").textContent = "Opened WhatsApp message composer.";
      });
    }
  });
}

function openReminderModal() {
  const todayStr = new Date().toISOString().slice(0, 10);

  function renderList(bodyEl) {
    const reminders = loadReminders();
    const listEl = bodyEl.querySelector("#mReminderList");
    if (!reminders.length) {
      listEl.innerHTML = `<div class="empty-box">Abhi koi reminder set nahi hai.<br>Upar se naya payment ya shop reminder add karein.</div>`;
      return;
    }

    listEl.innerHTML = reminders.map(r => {
      const isDue = !r.done && r.dueDate && r.dueDate <= todayStr;
      return `
        <div class="m-reminder-item ${isDue ? "is-due" : ""} ${r.done ? "is-done" : ""}">
          <div>
            <strong>${escapeHtml(r.title)}</strong>
            <small>${r.dueDate ? `Due: ${escapeHtml(r.dueDate)}` : "No date"} ${r.amount ? `· ₹${escapeHtml(r.amount)}` : ""} ${isDue ? "· ⏰ Due!" : ""}</small>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;">
            <button type="button" class="m-mini-btn" data-toggle="${r.id}">${r.done ? "Reopen" : "Done"}</button>
            <button type="button" class="m-mini-btn danger" data-del="${r.id}">Del</button>
          </div>
        </div>
      `;
    }).join("");

    listEl.querySelectorAll("[data-toggle]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-toggle");
        const updated = loadReminders().map(item => item.id === id ? { ...item, done: !item.done } : item);
        saveReminders(updated);
        renderList(bodyEl);
      });
    });

    listEl.querySelectorAll("[data-del]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-del");
        const updated = loadReminders().filter(item => item.id !== id);
        saveReminders(updated);
        renderList(bodyEl);
      });
    });
  }

  openAppModal({
    title: "🔔 Payment & Shop Reminders",
    bodyHtml: `
      <div class="m-field">
        <label for="mRemTitle">Reminder Note / Customer</label>
        <input id="mRemTitle" type="text" placeholder="e.g. Sharma Uncle udhaar ya stock order" />
      </div>
      <div class="two-col">
        <div class="m-field">
          <label for="mRemAmount">Amount (₹)</label>
          <input id="mRemAmount" type="number" placeholder="500" />
        </div>
        <div class="m-field">
          <label for="mRemDate">Due Date</label>
          <input id="mRemDate" type="date" value="${todayStr}" />
        </div>
      </div>
      <button type="button" class="btn-primary full" id="mAddRemBtn">+ Add Reminder</button>
      <div class="m-feedback" id="mRemFeedback"></div>
      <div id="mReminderList" style="display:flex;flex-direction:column;gap:8px;margin-top:4px;"></div>
    `,
    footerHtml: `<button type="button" class="btn-soft" onclick="closeAppModal()">Close</button>`,
    onAfterRender: (bodyEl) => {
      renderList(bodyEl);
      bodyEl.querySelector("#mAddRemBtn").addEventListener("click", () => {
        const title = bodyEl.querySelector("#mRemTitle").value.trim();
        const amount = bodyEl.querySelector("#mRemAmount").value.trim();
        const dueDate = bodyEl.querySelector("#mRemDate").value;
        const fb = bodyEl.querySelector("#mRemFeedback");

        if (!title) {
          fb.className = "m-feedback error";
          fb.textContent = "Please enter a reminder note.";
          return;
        }

        const next = [{
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title,
          amount,
          dueDate,
          done: false
        }, ...loadReminders()];

        saveReminders(next);
        bodyEl.querySelector("#mRemTitle").value = "";
        bodyEl.querySelector("#mRemAmount").value = "";
        fb.className = "m-feedback";
        fb.textContent = "Reminder added.";
        renderList(bodyEl);
      });
    }
  });
}

function openBackupSyncModal() {
  const queue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]");
  openAppModal({
    title: "☁️ Backup & Offline Sync",
    bodyHtml: `
      <p style="font-size:0.86rem;line-height:1.45;color:var(--muted);">
        Offline recorded entries are queued locally and synced to the server automatically when online.
      </p>
      <div class="m-toggle">
        <span>Pending offline entries in queue</span>
        <strong id="mQueueCount">${queue.length}</strong>
      </div>
      <div class="m-feedback" id="mSyncFeedback"></div>
    `,
    footerHtml: `
      <button type="button" class="btn-soft" onclick="closeAppModal()">Close</button>
      <button type="button" class="btn-primary" id="mSyncNowBtn">Sync Now</button>
    `,
    onAfterRender: (bodyEl) => {
      bodyEl.querySelector("#mSyncNowBtn").addEventListener("click", async () => {
        const fb = bodyEl.querySelector("#mSyncFeedback");
        fb.textContent = "Syncing entries...";
        await syncOfflineQueue(true);
        const left = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]").length;
        bodyEl.querySelector("#mQueueCount").textContent = String(left);
        fb.textContent = left === 0 ? "All entries synced with server." : `${left} entries still pending.`;
      });
    }
  });
}

function openResetModal() {
  openAppModal({
    title: "⚠️ Reset All Shop Data",
    bodyHtml: `
      <p style="font-size:0.86rem;line-height:1.5;color:var(--text);">
        This will clear transactions and customer balances from the server ledger, plus local reminders and offline queue. Type <strong>RESET</strong> to confirm.
      </p>
      <div class="m-field">
        <label for="mResetInput">Type RESET</label>
        <input id="mResetInput" type="text" placeholder="RESET" autocomplete="off" />
      </div>
      <label class="m-toggle">
        <span>Also clear saved reminders &amp; cached summary</span>
        <input id="mResetLocalExtras" type="checkbox" checked />
      </label>
      <div class="m-feedback error" id="mResetFeedback"></div>
    `,
    footerHtml: `
      <button type="button" class="btn-soft" onclick="closeAppModal()">Cancel</button>
      <button type="button" class="btn-danger" id="mConfirmResetBtn">Reset Data</button>
    `,
    onAfterRender: (bodyEl) => {
      bodyEl.querySelector("#mConfirmResetBtn").addEventListener("click", async () => {
        const typed = bodyEl.querySelector("#mResetInput").value.trim();
        const fb = bodyEl.querySelector("#mResetFeedback");
        if (typed !== "RESET") {
          fb.textContent = 'Please type "RESET" in capital letters to proceed.';
          return;
        }

        const clearExtras = bodyEl.querySelector("#mResetLocalExtras").checked;
        try {
          await fetch("/api/ledger/reset", { method: "POST" });
        } catch {}

        localStorage.removeItem(OFFLINE_QUEUE_KEY);
        if (clearExtras) {
          localStorage.removeItem(LAST_SUMMARY_KEY);
          localStorage.removeItem(REMINDERS_KEY);
          updateReminderBadge();
        }

        await refreshData();
        closeAppModal();
        navigate("home");
        showNotice("All shop data has been reset.");
      });
    }
  });
}

// --- NEW helper functions ---
// FIX: escape text before putting it inside HTML (stops broken screens and script injection)
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// FIX: safe name for use inside onclick="fn('...')"
function esc(name) {
  return escapeHtml(String(name).replace(/\\/g, "\\\\").replace(/'/g, "\\'"));
}

// FIX: database dates look like "2026-11-29 14:03:05" (UTC). Safari cannot read that,
// so we turn it into "2026-11-29T14:03:05Z" first.
function parseDbDate(value) {
  if (!value) return null;
  const text = String(value);
  const d = new Date(text.includes("T") ? text : text.replace(" ", "T") + "Z");
  return isNaN(d.getTime()) ? null : d;
}

// Days since the oldest UNPAID udhaar (the server works this out, oldest udhaar is cleared first)
function daysPending(name) {
  const customer = (summaryData.customers || []).find(c => c.name === name);
  let since = customer ? parseDbDate(customer.oldest_pending_at) : null;

  if (!since) {
    const list = (summaryData.entries || []).filter(
      e => e.customer_name === name && e.entry_type === "UDHAAR" && e.status === "Pending"
    );
    if (!list.length) return null;
    const dates = list.map(e => parseDbDate(e.created_at)).filter(Boolean);
    if (!dates.length) return null;
    since = new Date(Math.min(...dates.map(d => d.getTime())));
  }
  return Math.max(0, Math.floor((Date.now() - since.getTime()) / 86400000));
}

function daysChip(name) {
  const d = daysPending(name);
  if (d === null) return "";
  const cls = d > 14 ? "d-late" : d > 7 ? "d-mid" : "d-ok";
  return `<span class="days ${cls}">${d} din se baaki</span>`;
}

async function remindFromList(event, name) {
  event.stopPropagation();
  try {
    const res = await fetch(`/api/ledger/customers/${encodeURIComponent(name)}`);
    const data = await res.json();
    activeCustomer = data.customer;
  } catch {
    const found = (summaryData.customers || []).find(c => c.name === name);
    activeCustomer = found || { name, pending_balance: 0, phone: "" };
  }
  draftWhatsAppReminder();
}

async function undoLastEntry() {
  if (!lastSavedId) {
    navigate("home");
    showNotice("Undo sirf online entries ke liye hai.");
    return;
  }
  await fetch(`/api/ledger/entries/${lastSavedId}`, { method: "DELETE" });
  lastSavedId = null;
  navigate("home");
  showNotice("Entry undo ho gayi.");
}

// --- Speech Synthesis (TTS) ---
const LOCALE_MAP = {
  hi: "hi-IN",
  en: "en-IN",
  te: "te-IN",
  bn: "bn-IN",
  mr: "mr-IN",
  ta: "ta-IN",
  gu: "gu-IN"
};

const HINGLISH_TO_HINDI = [
  [/\bnamaste\b/gi, "नमस्ते"],
  [/\baaj\b/gi, "आज"],
  [/\bkal\b/gi, "कल"],
  [/\bki\b/gi, "की"],
  [/\bka\b/gi, "का"],
  [/\bke\b/gi, "के"],
  [/\bko\b/gi, "को"],
  [/\bse\b/gi, "से"],
  [/\bmein\b|\bme\b/gi, "में"],
  [/\bhain?\b/gi, "है"],
  [/\bhain\b/gi, "हैं"],
  [/\btha\b/gi, "था"],
  [/\bthi\b/gi, "थी"],
  [/\btotal\b/gi, "कुल"],
  [/\bbikri\b/gi, "बिक्री"],
  [/\bcash\b/gi, "कैश"],
  [/\bupi\b/gi, "यूपीआई"],
  [/\bnaya\b/gi, "नया"],
  [/\budhaar\b|\budhar\b/gi, "उधार"],
  [/\bkharcha\b|\bkharch\b/gi, "खर्च"],
  [/\baur\b/gi, "और"],
  [/\bpending\b|\bbaaki\b|\bbaki\b/gi, "बकाया"],
  [/\bpayment\b/gi, "पेमेंट"],
  [/\breceived\b|\bmila\b/gi, "मिला"],
  [/\bentry\b/gi, "एंट्री"],
  [/\bsave\b/gi, "सेव"],
  [/\bho gayi\b/gi, "हो गई"],
  [/\bsahi hai\b/gi, "सही है"],
  [/\bkis\b/gi, "किस"],
  [/\bcustomer\b/gi, "ग्राहक"],
  [/\bdiya\b|\bdiye\b/gi, "दिया"],
  [/\bedit\b/gi, "बदलें"],
  [/\bkarke\b/gi, "करके"],
  [/\bnaam\b/gi, "नाम"],
  [/\bdaalein\b|\bdaalen\b/gi, "डालें"],
  [/\bitem\b/gi, "सामान"],
  [/\bquantity\b/gi, "मात्रा"],
  [/\bundo\b/gi, "वापस"],
  [/\bbhasha\b/gi, "भाषा"],
  [/\bupdate\b/gi, "अपडेट"],
  [/\bho gayi hai\b/gi, "हो गई है"],
  [/\bawaz\b/gi, "आवाज़"],
  [/\bclear\b/gi, "साफ़"],
  [/\bnahi\b|\bnahin\b/gi, "नहीं"],
  [/\baayi\b/gi, "आई"],
  [/\bdobara\b/gi, "दोबारा"],
  [/\bboliye\b/gi, "बोलें"],
  [/\brupaye\b|\brupee\b|\brupees\b/gi, "रुपये"]
];

function formatHindiSpeech(text) {
  let out = String(text || "")
    .replace(/₹\s*(\d+(?:,\d+)*(?:\.\d+)?)/g, "$1 रुपये")
    .replace(/₹/g, " रुपये ")
    .replace(/·/g, "। ")
    .replace(/\s+/g, " ")
    .trim();

  const selected = (document.getElementById("langSelect")?.value || "hi,en").split(",")[0].trim().toLowerCase();
  const hasDevanagari = /[\u0900-\u097F]/.test(out);
  if (!hasDevanagari && (selected === "hi" || selected === "en")) {
    for (const [pattern, replacement] of HINGLISH_TO_HINDI) {
      out = out.replace(pattern, replacement);
    }
  }
  return out;
}

function resolveTtsLocale(text = "") {
  if (/[\u0900-\u097F]/.test(text)) return "hi-IN";
  if (/[\u0C00-\u0C7F]/.test(text)) return "te-IN";
  if (/[\u0980-\u09FF]/.test(text)) return "bn-IN";
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta-IN";
  if (/[\u0A80-\u0AFF]/.test(text)) return "gu-IN";
  const selected = (document.getElementById("langSelect")?.value || "hi,en").split(",")[0].trim().toLowerCase();
  return LOCALE_MAP[selected] || "hi-IN";
}

function pickBestVoice(targetLocale) {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  if (!voices.length) return null;
  const lowerTarget = targetLocale.toLowerCase();
  const baseLang = lowerTarget.split("-")[0];

  return (
    voices.find(v => v.lang.toLowerCase() === lowerTarget) ||
    voices.find(v => v.lang.toLowerCase().startsWith(baseLang + "-")) ||
    voices.find(v => v.lang.toLowerCase().includes("hi")) ||
    voices.find(v => v.lang.toLowerCase().includes("en-in")) ||
    voices[0]
  );
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  const spokenText = formatHindiSpeech(text);
  if (!spokenText) return;

  const startSpeaking = () => {
    const locale = resolveTtsLocale(spokenText);
    const u = new SpeechSynthesisUtterance(spokenText);
    u.lang = locale;
    u.rate = 0.94;
    u.pitch = 1.0;

    const voice = pickBestVoice(locale);
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    }

    activeUtterance = u;
    u.onend = () => {
      if (activeUtterance === u) activeUtterance = null;
    };
    u.onerror = () => {
      if (activeUtterance === u) activeUtterance = null;
    };

    try {
      window.speechSynthesis.resume();
    } catch {}
    window.speechSynthesis.speak(u);
  };

  if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
    window.speechSynthesis.cancel();
    setTimeout(startSpeaking, 70);
  } else {
    startSpeaking();
  }
}

if ("speechSynthesis" in window && typeof window.speechSynthesis.addEventListener === "function") {
  window.speechSynthesis.addEventListener("voiceschanged", () => {
    window.speechSynthesis.getVoices();
  });
}

function showNotice(msg) {
  const el = document.getElementById("homeNotice");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 5000);
}

// --- Navigation ---
function navigate(screenId) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById(`screen-${screenId}`).classList.add("active");

  const hideNav = ["listening", "confirm", "saved"].includes(screenId);
  document.getElementById("bottomNav").style.display = hideNav ? "none" : "flex";

  document.querySelectorAll(".nav-item").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.screen === screenId);
  });

  if (["home", "customers", "history", "summary", "more"].includes(screenId)) {
    refreshData();
  }
  if (screenId === "summary") loadReport(currentReportRange);
}

function changeLanguage() {
  openLanguageModal();
}

// --- Fetch Data from Backend ---
async function refreshData() {
  try {
    const res = await fetch("/api/ledger/summary");
    if (!res.ok) throw new Error("Server error");
    summaryData = await res.json();
    try { localStorage.setItem(LAST_SUMMARY_KEY, JSON.stringify(summaryData)); } catch {}
    renderAllViews();
  } catch {
    // FIX: show the last saved data instead of an empty screen
    try {
      const cached = JSON.parse(localStorage.getItem(LAST_SUMMARY_KEY) || "null");
      if (cached) {
        summaryData = cached;
        renderAllViews();
      }
    } catch {}
    showNotice("Offline mode: purana data dikh raha hai. New entries save hongi aur baad mein sync hongi.");
  }
  updateOfflineBadge();
  updateReminderBadge();
}

function renderAllViews() {
  const fmt = n => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;

  document.getElementById("dSales").textContent = fmt(summaryData.totalSales);
  document.getElementById("dCash").textContent = fmt(summaryData.cash);
  document.getElementById("dUpi").textContent = fmt(summaryData.upi);
  document.getElementById("dUdhaar").textContent = fmt(summaryData.pendingTotal);
  document.getElementById("dExpenses").textContent = fmt(summaryData.expenses);

  document.getElementById("sTotalSales").textContent = fmt(summaryData.totalSales);
  document.getElementById("sCash").textContent = fmt(summaryData.cash);
  document.getElementById("sUpi").textContent = fmt(summaryData.upi);
  document.getElementById("sUdhaar").textContent = fmt(summaryData.newUdhaar);
  document.getElementById("sPayments").textContent = fmt(summaryData.payments);
  document.getElementById("sExpenses").textContent = fmt(summaryData.expenses);
  document.getElementById("sPending").textContent = fmt(summaryData.pendingTotal);

  const query = (document.getElementById("custSearch")?.value || "").toLowerCase();
  const shown = (summaryData.customers || [])
    .filter(c => c.name.toLowerCase().includes(query))
    .sort((a, b) => b.pending_balance - a.pending_balance);

  const cList = document.getElementById("customersListView");
  if (!shown.length) {
    cList.innerHTML = `<div class="empty-box">No customers found.<br>Record an Udhaar entry to see customers here.</div>`;
  } else {
    cList.innerHTML = shown.map(c => `
      <div class="list-card" onclick="openCustomerDetail('${esc(c.name)}')">
        <div>
          <strong>${escapeHtml(c.name)}</strong>
          <small>${c.pending_balance > 0 ? "Pending balance" : "All cleared"}</small>
          ${c.pending_balance > 0 ? daysChip(c.name) : ""}
        </div>
        <div style="text-align:right">
          <strong style="color:${c.pending_balance > 0 ? "var(--danger)" : "var(--green-dark)"}">${fmt(c.pending_balance)}</strong><br>
          ${c.pending_balance > 0
            ? `<button class="remind-btn" onclick="remindFromList(event, '${esc(c.name)}')">💬 Remind</button>`
            : `<span class="badge paid">Paid</span>`}
        </div>
      </div>
    `).join("");
  }

  const top = [...(summaryData.customers || [])]
    .filter(c => c.pending_balance > 0)
    .sort((a, b) => b.pending_balance - a.pending_balance)
    .slice(0, 3);
  document.getElementById("topUdhaarList").innerHTML = top.length
    ? top.map(c => `
        <div class="list-card" onclick="openCustomerDetail('${esc(c.name)}')">
          <div><strong>${escapeHtml(c.name)}</strong>${daysChip(c.name)}</div>
          <div style="text-align:right">
            <strong style="color:var(--danger)">${fmt(c.pending_balance)}</strong><br>
            <button class="remind-btn" onclick="remindFromList(event, '${esc(c.name)}')">💬 Remind</button>
          </div>
        </div>`).join("")
    : `<div class="empty-box">Abhi koi udhaar baaki nahi. 🎉</div>`;

  const hList = document.getElementById("historyListView");
  if (!summaryData.entries.length) {
    hList.innerHTML = `<div class="empty-box">No entries recorded yet.<br>Tap the mic on Home to record your first entry.</div>`;
  } else {
    hList.innerHTML = summaryData.entries.map(e => `
      <div class="list-card">
        <div>
          <strong>${escapeHtml(e.customer_name)}</strong>
          <small>${escapeHtml(e.item)} (${escapeHtml(e.quantity)}) · ${escapeHtml(e.payment_mode)}</small>
        </div>
        <div style="text-align:right">
          <strong>${fmt(e.amount)}</strong><br>
          <span class="badge ${e.status === "Pending" ? "pending" : "paid"}">${escapeHtml(e.entry_type)}</span>
          <button class="del-btn" aria-label="Delete" onclick="deleteEntry(${e.id})">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
      </div>
    `).join("");
  }
}

// --- Confirm / Manual Entry Flow ---
function openConfirmScreen(draft, startInEdit = false, heard) {
  pendingDraft = draft;

  if (heard !== undefined) lastHeard = heard;
  document.getElementById("heardBox").style.display = lastHeard ? "block" : "none";
  document.getElementById("heardText").textContent = `"${lastHeard}"`;

  isEditMode = startInEdit;

  document.getElementById("cCustomer").textContent = draft.customer_name || "Walk-in Customer";
  document.getElementById("cItem").textContent = draft.item || "General Item";
  document.getElementById("cQty").textContent = draft.quantity || "1 unit";
  document.getElementById("cAmount").textContent = `₹${draft.amount || 0}`;
  document.getElementById("cMode").textContent = draft.payment_mode || "Cash";

  document.getElementById("eType").value = draft.entry_type || "SALE";
  document.getElementById("eCustomer").value = draft.customer_name || "";
  document.getElementById("eItem").value = draft.item || "";
  document.getElementById("eQty").value = draft.quantity || "1 unit";
  document.getElementById("eAmount").value = draft.amount || "";
  document.getElementById("eMode").value = draft.payment_mode || "Cash";

  document.getElementById("confirmReadonly").style.display = isEditMode ? "none" : "block";
  document.getElementById("confirmEditForm").style.display = isEditMode ? "flex" : "none";
  document.querySelector("#editToggleBtn span").textContent = isEditMode ? "Preview" : "Edit";

  const promptText = draft.missing_field === "customer_name"
    ? "Kis customer ko udhaar diya? Edit karke naam daalein."
    : `${draft.customer_name || "Customer"} ko ${draft.quantity} ${draft.item || "item"}, ${draft.amount || 0} rupaye ${draft.payment_mode}. Sahi hai?`;

  document.getElementById("confirmSpeechText").textContent = `"${promptText}"`;
  navigate("confirm");
  speak(promptText);
}

function openManualEntry(defaultType = "SALE") {
  openConfirmScreen({
    entry_type: defaultType,
    customer_name: "",
    item: "",
    quantity: "1 unit",
    amount: "",
    payment_mode: defaultType === "UDHAAR" ? "Udhaar" : "Cash"
  }, true, "");
}

function toggleConfirmEdit() {
  isEditMode = !isEditMode;
  if (!isEditMode) {
    pendingDraft = {
      entry_type: document.getElementById("eType").value,
      customer_name: document.getElementById("eCustomer").value.trim() || "Walk-in Customer",
      item: document.getElementById("eItem").value.trim() || "General Item",
      quantity: document.getElementById("eQty").value.trim() || "1 unit",
      amount: parseFloat(document.getElementById("eAmount").value) || 0,
      payment_mode: document.getElementById("eMode").value
    };
    openConfirmScreen(pendingDraft, false);
  } else {
    document.getElementById("confirmReadonly").style.display = "none";
    document.getElementById("confirmEditForm").style.display = "flex";
    document.querySelector("#editToggleBtn span").textContent = "Preview";
  }
}

async function submitConfirmedEntry() {
  const payload = isEditMode ? {
    entry_type: document.getElementById("eType").value,
    customer_name: document.getElementById("eCustomer").value.trim() || "Walk-in Customer",
    item: document.getElementById("eItem").value.trim() || "General Item",
    quantity: document.getElementById("eQty").value.trim() || "1 unit",
    amount: parseFloat(document.getElementById("eAmount").value) || 0,
    payment_mode: document.getElementById("eMode").value
  } : pendingDraft;

  if (!payload.amount || payload.amount <= 0) {
    alert("Please enter a valid amount greater than 0.");
    if (!isEditMode) toggleConfirmEdit();
    return;
  }

  try {
    const res = await fetch("/api/ledger/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error("Save failed");
    const saved = await res.json();

    lastSavedId = saved.id || null;

    const msg = saved.entry_type === "UDHAAR"
      ? `${saved.customer_name} ka ₹${saved.pending_balance} pending hai.`
      : saved.entry_type === "PAYMENT"
        ? `${saved.customer_name} ka ₹${saved.amount} payment received. Pending ab ₹${saved.pending_balance} hai.`
        : `₹${saved.amount} ${saved.payment_mode} ${saved.entry_type.toLowerCase()} save ho gayi.`;

    document.getElementById("savedMessage").textContent = `"${msg}"`;
    navigate("saved");
    speak(`Entry save ho gayi. ${msg}`);
  } catch {
    lastSavedId = null;
    const queue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]");
    queue.push(payload);
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
    document.getElementById("savedMessage").textContent = `"Saved offline. Will auto-sync when internet returns."`;
    navigate("saved");
  }
}

async function deleteEntry(id) {
  if (!confirm("Delete this entry?")) return;
  await fetch(`/api/ledger/entries/${id}`, { method: "DELETE" });
  refreshData();
}

// --- Customer Detail & WhatsApp Reminder ---
async function openCustomerDetail(name) {
  const res = await fetch(`/api/ledger/customers/${encodeURIComponent(name)}`);
  const data = await res.json();
  activeCustomer = data.customer;

  document.getElementById("cdName").textContent = activeCustomer.name;
  document.getElementById("cdPending").textContent = `₹${Math.round(activeCustomer.pending_balance || 0)}`;
  document.getElementById("cdPhoneDisplay").textContent = activeCustomer.phone || "Add phone in Details";
  document.getElementById("cdPhoneInput").value = activeCustomer.phone || "";

  const hBox = document.getElementById("cdHistoryList");
  hBox.innerHTML = data.history.length
    ? data.history.map(h => `
        <div class="list-card">
          <div>
            <strong>${escapeHtml(h.item)} - ${escapeHtml(h.quantity)}</strong>
            <small>${h.created_at.slice(0, 10)}</small>
          </div>
          <div style="text-align:right">
            <strong>₹${h.amount}</strong><br>
            <span class="badge ${h.status === "Pending" ? "pending" : "paid"}">${h.status}</span>
          </div>
        </div>
      `).join("")
    : `<div class="empty-box">No transactions yet.</div>`;

  navigate("customer-detail");
}

function toggleCustTab(tab, btn) {
  document.querySelectorAll(".sub-tab").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  document.getElementById("cdHistoryList").style.display = tab === "history" ? "block" : "none";
  document.getElementById("cdDetailsBox").style.display = tab === "details" ? "block" : "none";
}

async function saveCustomerPhone() {
  const phone = document.getElementById("cdPhoneInput").value.trim();
  await fetch(`/api/ledger/customers/${encodeURIComponent(activeCustomer.name)}/phone`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone })
  });
  activeCustomer.phone = phone;
  document.getElementById("cdPhoneDisplay").textContent = phone || "No phone saved";
  alert("Phone number saved.");
}

function draftWhatsAppReminder() {
  const cfg = loadWaConfig();
  const due = Math.round(activeCustomer?.pending_balance || 0);
  const name = activeCustomer?.name || "Customer";
  const msg = cfg.template
    .replace(/\{name\}/gi, name)
    .replace(/\{shop\}/gi, cfg.shopName || "Dukaan Bol Shop")
    .replace(/\{amount\}/gi, String(due));
  if (!confirm(`Send WhatsApp reminder?\n\n"${msg}"`)) return;
  const phone = (activeCustomer?.phone || cfg.defaultPhone || "").replace(/\D/g, "");
  window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, "_blank");
}

function openRecordPayment() {
  openConfirmScreen({
    entry_type: "PAYMENT",
    customer_name: activeCustomer.name,
    item: "Udhaar Payment",
    quantity: "1",
    amount: activeCustomer.pending_balance || "",
    payment_mode: "Cash"
  }, true, "");
}

// --- Weekly / Monthly / All-time Report ---
let currentReportRange = "week";

async function loadReport(range) {
  currentReportRange = range || "week";
  document.querySelectorAll(".report-tab").forEach(b =>
    b.classList.toggle("active", b.dataset.range === currentReportRange));

  const money = n => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
  const row = (name, value) => `<div class="report-row"><span>${escapeHtml(name)}</span><strong>${escapeHtml(value)}</strong></div>`;
  const rows = document.getElementById("rRows");

  try {
    const res = await fetch(`/api/ledger/report?range=${encodeURIComponent(currentReportRange)}`);
    if (!res.ok) throw new Error("report failed");
    const r = await res.json();

    document.getElementById("rLabel").textContent = r.label;
    rows.innerHTML =
      row("Total Bikri", money(r.totalSales)) + row("Cash", money(r.cash)) + row("UPI", money(r.upi)) +
      row("Naya Udhaar", money(r.newUdhaar)) + row("Udhaar Wapas Mila", money(r.payments)) +
      row("Kharcha", money(r.expenses)) + row("Abhi Total Pending", money(r.pendingTotal));

    document.getElementById("rDays").innerHTML = r.days.length
      ? r.days.map(d => row(new Date(d.day + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", weekday: "short" }), money(d.sales))).join("")
      : `<p class="report-empty">Is samay mein koi entry nahi hai.</p>`;

    document.getElementById("rItems").innerHTML = r.topItems.length
      ? r.topItems.map(i => row(i.item, `${i.times} baar · ${money(i.amount)}`)).join("")
      : `<p class="report-empty">Abhi koi sale record nahi hai.</p>`;
  } catch {
    rows.innerHTML = `<p class="report-empty">Report abhi nahi mil paayi. Server chal raha hai ya nahi check karein.</p>`;
  }
}

// --- Ask Anything & Daily Summary ---
const PRESET_QUESTIONS = {
  q1: "Aaj kitna bikri hua?",
  q2: "Kiske paise pending hain?",
  q3: "Aaj cash kitna aaya?",
  q4: "Aaj kitna kharcha hua?",
  q5: "Is hafte sabse zyada kya becha?"
};

function askPresetQuestion(key) {
  const q = PRESET_QUESTIONS[key];
  if (q) askQuestion(q);
}

async function askQuestion(question) {
  const res = await fetch("/api/ledger/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question })
  });
  const data = await res.json();
  const box = document.getElementById("askAnswerBox");
  box.style.display = "block";
  box.textContent = data.answer;
  speak(data.answer);
}

function askCustomQuestion() {
  const q = document.getElementById("customQuestion").value.trim();
  if (q) askQuestion(q);
}

function speakDailySummary() {
  const s = summaryData;
  const msg = `Aaj ki total bikri ₹${s.totalSales} hai. Cash ₹${s.cash}, UPI ₹${s.upi}, naya udhaar ₹${s.newUdhaar}, kharcha ₹${s.expenses}, aur total pending ₹${s.pendingTotal} hai.`;
  speak(msg);
  alert(msg);
}

// --- Offline Queue Sync ---
function updateOfflineBadge() {
  const q = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]");
  const el = document.getElementById("offlineCount");
  if (el) el.textContent = q.length ? `(${q.length} pending)` : "";

  const pill = document.getElementById("syncPill");
  if (pill) pill.textContent = q.length ? `⏳ ${q.length} sync pending` : "☁️ Sab saved";
}

// FIX: keep entries that failed, never send the same entry twice
async function syncOfflineQueue(silent = false) {
  if (isSyncing) return;
  const q = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]");
  if (!q.length) {
    if (silent !== true) alert("All entries are already synced.");
    return;
  }
  isSyncing = true;
  const failed = [];
  for (const item of q) {
    try {
      const res = await fetch("/api/ledger/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item)
      });
      if (!res.ok) failed.push(item);
    } catch {
      failed.push(item);
    }
  }
  if (failed.length) localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(failed));
  else localStorage.removeItem(OFFLINE_QUEUE_KEY);
  isSyncing = false;
  await refreshData();
  if (silent !== true) {
    alert(failed.length
      ? `${q.length - failed.length} entries synced, ${failed.length} abhi baaki hain.`
      : "Offline entries synced successfully.");
  }
}

async function resetAllData() {
  openResetModal();
}

// --- Wispr Flow 16kHz WAV Recording + Live Waveform Visualizer ---
let audioCtx, mediaStream, processor, sourceNode, analyser, rafId, chunks = [];

function startWaveVisualizer() {
  const bars = document.querySelectorAll("#waveBars span");
  const dataArray = new Uint8Array(analyser.frequencyBinCount);
  bars.forEach(b => (b.style.animation = "none"));

  function tick() {
    analyser.getByteFrequencyData(dataArray);
    bars.forEach((bar, i) => {
      const val = dataArray[i * 3] || 0;
      const h = Math.max(8, Math.min(42, Math.round((val / 255) * 42)));
      bar.style.height = `${h}px`;
    });
    rafId = requestAnimationFrame(tick);
  }
  tick();
}

async function startVoiceFlow() {
  navigate("listening");
  document.getElementById("listenSub").textContent = "Kripya spasht roop se boliye";
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    sourceNode = audioCtx.createMediaStreamSource(mediaStream);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    processor = audioCtx.createScriptProcessor(4096, 1, 1);
    chunks = [];
    processor.onaudioprocess = e => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    sourceNode.connect(analyser);
    sourceNode.connect(processor);
    processor.connect(audioCtx.destination);
    startWaveVisualizer();
  } catch {
    navigate("home");
    showNotice("Microphone permission denied. Use Type Entry instead.");
  }
}

function cleanupAudio() {
  if (rafId) cancelAnimationFrame(rafId);
  try { processor?.disconnect(); sourceNode?.disconnect(); } catch {}
  mediaStream?.getTracks().forEach(t => t.stop());
  if (audioCtx && audioCtx.state !== "closed") audioCtx.close();
}

function cancelVoiceFlow() {
  cleanupAudio();
  navigate("home");
}

function restartVoiceFlow() {
  cleanupAudio();
  startVoiceFlow();
}

async function stopVoiceFlow() {
  const inRate = audioCtx ? audioCtx.sampleRate : 44100;
  cleanupAudio();

  const seconds = chunks.reduce((sum, b) => sum + b.length, 0) / inRate;
  if (seconds < 0.5) {
    document.getElementById("listenSub").textContent = "Recording bahut chhoti thi. Dobara boliye.";
    return;
  }

  document.getElementById("listenSub").textContent = "Transcribing with Wispr Flow...";

  try {
    const audioBase64 = encodeWavBase64(chunks, inRate, 16000);
    const langs = (document.getElementById("langSelect").value || "hi,en").split(",");
    const res = await fetch("/api/voice/transcribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audio: audioBase64,
        languages: langs,
        dictionary_context: ["udhaar", "rupaye", "chawal", "aata", ...summaryData.customers.map(c => c.name)]
      })
    });

    const data = await res.json();

    if (data.key_not_set) {
      navigate("home");
      showNotice(data.message);
      return;
    }

    if (data.error_code || data.error) {
      navigate("home");
      showNotice(data.message || data.error);
      return;
    }

    if (!data.transcript) {
      speak("आवाज़ साफ़ नहीं आई। दोबारा बोलें।");
      document.getElementById("listenSub").textContent = "Awaz clear nahi aayi. Dobara boliye.";
      return;
    }

    if (data.parsed && data.parsed.intent === "QUERY") {
      navigate("ask");
      askQuestion(data.transcript);
    } else if (data.parsed) {
      openConfirmScreen(data.parsed, Boolean(data.parsed.missing_field), data.transcript);
    }
  } catch (err) {
    navigate("home");
    showNotice(`Voice error: ${err.message}`);
  }
}

function encodeWavBase64(buffers, inRate, outRate) {
  const total = buffers.reduce((s, b) => s + b.length, 0);
  const merged = new Float32Array(total);
  let off = 0;
  for (const b of buffers) { merged.set(b, off); off += b.length; }

  const ratio = inRate / outRate;
  const len = Math.max(1, Math.round(merged.length / ratio));
  const pcm = new Int16Array(len);
  for (let i = 0; i < len; i++) {
    const s = Math.max(-1, Math.min(1, merged[Math.min(Math.floor(i * ratio), merged.length - 1)] || 0));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }

  const buf = new ArrayBuffer(44 + pcm.length * 2);
  const v = new DataView(buf);
  const str = (p, s) => { for (let i = 0; i < s.length; i++) v.setUint8(p + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, outRate, true); v.setUint32(28, outRate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, pcm[i], true);

  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

window.addEventListener("online", () => syncOfflineQueue(true));
initSavedLanguages();
updateReminderBadge();
refreshData();