const OFFLINE_QUEUE_KEY = "dukaan_bol_offline_queue";
const LAST_SUMMARY_KEY = "dukaan_bol_last_summary"; // FIX: remembers last data for offline use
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
    // backup: use the entries list if the server did not send the date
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
  const res = await fetch(`/api/ledger/customers/${encodeURIComponent(name)}`);
  const data = await res.json();
  activeCustomer = data.customer;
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
function speak(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const lang = document.getElementById("langSelect")?.value || "hi,en";
  u.lang = lang.startsWith("te") ? "te-IN" : "hi-IN";
  window.speechSynthesis.speak(u);
}

function showNotice(msg) {
  const el = document.getElementById("homeNotice");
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
}

function changeLanguage() {
  showNotice("Language preference updated.");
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

  // NEW: customers list with search, sorting, days chip and Remind button
  const query = (document.getElementById("custSearch")?.value || "").toLowerCase();
  const shown = summaryData.customers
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

  // NEW: top 3 pending customers on Home
  const top = [...summaryData.customers]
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

  // NEW: show what the mic heard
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

    // NEW: remember the id so Undo can delete it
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
    lastSavedId = null; // NEW: offline entries cannot be undone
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
  const due = Math.round(activeCustomer.pending_balance || 0);
  const msg = `Namaste ${activeCustomer.name}, Dukaan Bol reminder: Aapka ₹${due} udhaar pending hai. Dhanyavaad.`;
  if (!confirm(`Send WhatsApp reminder?\n\n"${msg}"`)) return;
  const phone = (activeCustomer.phone || "").replace(/\D/g, "");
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

// --- Ask Anything & Daily Summary ---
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

  // NEW: sync pill on Home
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
  if (!confirm("Clear all transactions and customer balances?")) return;
  await fetch("/api/ledger/reset", { method: "POST" });
  localStorage.removeItem(OFFLINE_QUEUE_KEY);
  await refreshData();
  navigate("home");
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

  // NEW: a recording shorter than half a second has nothing to transcribe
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

    // NEW: show the real problem (wrong key, timeout, Wispr down...) instead of blaming the voice
    if (data.error_code || data.error) {
      navigate("home");
      showNotice(data.message || data.error);
      return;
    }

    if (!data.transcript) {
      speak("Awaz clear nahi aayi. Dobara boliye.");
      document.getElementById("listenSub").textContent = "Awaz clear nahi aayi. Dobara boliye.";
      return;
    }

    if (data.parsed && data.parsed.intent === "QUERY") {
      navigate("ask");
      askQuestion(data.transcript);
    } else if (data.parsed) {
      // NEW: pass the transcript so the "Aapne kaha" box can show it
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
refreshData();