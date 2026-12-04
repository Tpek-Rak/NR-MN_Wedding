import gsap from "gsap";
import Lenis from "lenis";
import { weddingData } from "./data/wedding.js";
import { i18n, toKhmerDigits } from "./data/i18n.js";
import { renderDivider, renderNameLockup } from "./assets/ornaments.js";
import { createEnvelope } from "./envelope.js";
import { renderCover } from "./cover.js";
import { setMusicActive, getMusicActive, playWaterDropSound } from "./audio.js";

let currentLang = "km";
let lenis = null;
const DRAFT_STORAGE_KEY = "khmer_wedding_live_draft_v1";
const defaultWeddingData = JSON.parse(JSON.stringify(weddingData));

function loadSavedDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved.couple) Object.assign(weddingData.couple, saved.couple);
    if (saved.families) Object.assign(weddingData.families, saved.families);
    if (saved.lunar) Object.assign(weddingData.lunar, saved.lunar);
    if (saved.solarDate) Object.assign(weddingData.solarDate, saved.solarDate);
    if (saved.venue) Object.assign(weddingData.venue, saved.venue);
    if (saved.gift?.accounts?.[0] && weddingData.gift?.accounts?.[0]) {
      Object.assign(weddingData.gift.accounts[0], saved.gift.accounts[0]);
    }
    if (saved.photos) {
      weddingData.photos = { ...(weddingData.photos || {}), ...saved.photos };
    }
  } catch {
    // Ignore malformed draft
  }
}

// Initialize when DOM is ready
document.addEventListener("DOMContentLoaded", () => {
  loadSavedDraft();

  // 1. Inject Decorative Dividers
  const divElements = [
    "words-div",
    "couple-div",
    "prog-div",
    "story-div",
    "venue-div",
    "gift-div"
  ];
  divElements.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = renderDivider();
  });

  // 2. Render Finale Name Logo
  const finaleLogo = document.getElementById("finale-logo");
  if (finaleLogo) {
    finaleLogo.innerHTML = renderNameLockup(
      weddingData.couple.groom.shortKm,
      weddingData.couple.bride.shortKm,
      "lk-finale",
      true
    );
  }

  // 3. Render Programme Timeline
  renderProgramme();

  // 4. Render Love Story
  renderStory();

  // 5. Mount 3D Envelope
  const envMount = document.getElementById("env-mount");
  if (envMount) {
    createEnvelope(envMount, weddingData, onEnvelopeOpened);
  }

  // 6. Setup Audio & Language Toggles
  setupHudControls();

  // 7. Start Live Countdown
  startCountdown();

  // 8. Setup Interactive Pond Canvas
  setupPondCanvas();

  // 9. Setup Action Buttons (Calendar .ics, Copy Account, Share)
  setupActionButtons();

  // 10. Apply Guest Personalization from URL
  applyGuestPersonalization();

  // 11. Setup Visual Editor Modal
  setupEditorModal();

  // 12. Sync Wedding Data (texts & photos) and Initial Translations
  syncWeddingDataToDOM();
  updateTranslations();
});

// Callback when Envelope finishes opening
function onEnvelopeOpened() {
  document.body.classList.remove("is-locked");
  const hud = document.getElementById("hud");
  if (hud) hud.classList.add("is-visible");

  // Mount & Animate Cover
  const coverMount = document.getElementById("cover-mount");
  if (coverMount) {
    renderCover(coverMount, weddingData);
  }

  // Init Lenis smooth scroll on non-reduced motion devices
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true
    });

    function raf(time) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }
    requestAnimationFrame(raf);
  }

  // Scroll detection for HUD background
  window.addEventListener("scroll", () => {
    if (hud) {
      if (window.scrollY > 80) {
        hud.classList.add("is-scrolled");
      } else {
        hud.classList.remove("is-scrolled");
      }
    }
  });
}

// Render Programme Timeline Items
function renderProgramme() {
  const container = document.getElementById("programme-list");
  if (!container) return;

  const prog = weddingData.programme[0];
  const itemsHtml = prog.rows.map((item, idx) => `
    <div class="programme-item" data-idx="${idx}">
      <div class="programme-node">${idx + 1}</div>
      <div class="programme-content">
        <div class="programme-time">
          <span>${item.t}</span>
          <span style="font-size:0.85em; opacity:0.85;">${currentLang === "km" ? item.pkm : item.pen}</span>
        </div>
        <div class="programme-desc">
          ${currentLang === "km" ? item.km : item.en}
        </div>
      </div>
    </div>
  `).join("");

  // Keep thread markup, append items
  const thread = container.querySelector(".programme-thread");
  container.innerHTML = "";
  if (thread) container.appendChild(thread);
  const wrapper = document.createElement("div");
  wrapper.innerHTML = itemsHtml;
  while (wrapper.firstChild) {
    container.appendChild(wrapper.firstChild);
  }
}

// Render Story Strip
function renderStory() {
  const container = document.getElementById("story-strip");
  if (!container) return;

  container.innerHTML = weddingData.story.map((item) => `
    <div class="story-card">
      <div class="story-date">
        ${currentLang === "km" ? item.dateKm || "២០២៧" : item.dateEn || "2027"}
      </div>
      <h3 class="story-title">
        ${currentLang === "km" ? item.tKm : item.tEn}
      </h3>
      <p class="story-caption">
        ${currentLang === "km" ? item.captionKm : item.captionEn}
      </p>
    </div>
  `).join("");
}

// Live Countdown Timer
function startCountdown() {
  const targetDate = new Date(weddingData.date).getTime();

  function update() {
    const now = new Date().getTime();
    const diff = targetDate - now;

    if (diff <= 0) {
      document.getElementById("c-days").textContent = currentLang === "km" ? "០" : "0";
      document.getElementById("c-hours").textContent = currentLang === "km" ? "០" : "0";
      document.getElementById("c-mins").textContent = currentLang === "km" ? "០" : "0";
      document.getElementById("c-secs").textContent = currentLang === "km" ? "០" : "0";
      return;
    }

    const d = Math.floor(diff / (1000 * 60 * 60 * 24));
    const h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const s = Math.floor((diff % (1000 * 60)) / 1000);

    const formatVal = (v) => currentLang === "km" ? toKhmerDigits(v) : String(v);

    const elD = document.getElementById("c-days");
    const elH = document.getElementById("c-hours");
    const elM = document.getElementById("c-mins");
    const elS = document.getElementById("c-secs");

    if (elD) elD.textContent = formatVal(d);
    if (elH) elH.textContent = formatVal(h);
    if (elM) elM.textContent = formatVal(m);
    if (elS) elS.textContent = formatVal(s);
  }

  update();
  setInterval(update, 1000);
}

// Interactive Water Ripple & Lotus Pond Canvas
function setupPondCanvas() {
  const card = document.getElementById("pond-card");
  const canvas = document.getElementById("pond-canvas");
  if (!card || !canvas) return;

  const ctx = canvas.getContext("2d");
  let ripples = [];
  let lotuses = [];

  function resize() {
    canvas.width = card.offsetWidth;
    canvas.height = card.offsetHeight;
  }
  resize();
  window.addEventListener("resize", resize);

  function addRipple(x, y) {
    ripples.push({ x, y, r: 5, maxR: Math.max(canvas.width, canvas.height) * 0.45, opacity: 0.85 });
    // Add floating lotus lantern
    lotuses.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 0.4,
      vy: -0.35 - Math.random() * 0.25,
      scale: 0.2,
      targetScale: 0.85 + Math.random() * 0.3,
      alpha: 0,
      glow: 0.9
    });
    playWaterDropSound();
  }

  card.addEventListener("pointerdown", (e) => {
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    addRipple(x, y);
  });

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Update ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rip = ripples[i];
      rip.r += 2.5;
      rip.opacity *= 0.965;

      ctx.beginPath();
      ctx.arc(rip.x, rip.y, rip.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 241, 198, ${rip.opacity})`;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      if (rip.opacity < 0.01 || rip.r >= rip.maxR) {
        ripples.splice(i, 1);
      }
    }

    // Update floating lotuses
    for (let i = lotuses.length - 1; i >= 0; i--) {
      const lot = lotuses[i];
      lot.x += lot.vx;
      lot.y += lot.vy;
      lot.scale += (lot.targetScale - lot.scale) * 0.08;
      if (lot.alpha < 1) lot.alpha += 0.05;

      ctx.save();
      ctx.translate(lot.x, lot.y);
      ctx.scale(lot.scale, lot.scale);
      ctx.globalAlpha = lot.alpha;

      // Lotus candle glow
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 36);
      grad.addColorStop(0, "rgba(255, 220, 120, 0.95)");
      grad.addColorStop(0.4, "rgba(255, 160, 40, 0.45)");
      grad.addColorStop(1, "rgba(255, 120, 0, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 36, 0, Math.PI * 2);
      ctx.fill();

      // Golden candle flame
      ctx.fillStyle = "#fff5e0";
      ctx.beginPath();
      ctx.ellipse(0, -2, 3.5, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Lotus petals
      ctx.strokeStyle = "rgba(217, 177, 90, 0.85)";
      ctx.lineWidth = 1.4;
      for (let p = 0; p < 8; p++) {
        const ang = (p / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(ang) * 11, Math.sin(ang) * 7 + 4, 4, 7, ang, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();

      if (lot.y < -50) {
        lotuses.splice(i, 1);
      }
    }

    requestAnimationFrame(draw);
  }
  draw();
}

// Setup Top HUD Controls (Language & Music)
function setupHudControls() {
  const langBtn = document.getElementById("lang-toggle");
  const musicBtn = document.getElementById("music-toggle");

  if (langBtn) {
    langBtn.addEventListener("click", () => {
      currentLang = currentLang === "km" ? "en" : "km";
      document.body.dataset.lang = currentLang;
      updateTranslations();
      renderProgramme();
      renderStory();
    });
  }

  if (musicBtn) {
    musicBtn.addEventListener("click", async () => {
      const active = !getMusicActive();
      await setMusicActive(active, weddingData.music);
      musicBtn.classList.toggle("is-playing", active);
      musicBtn.setAttribute("aria-pressed", String(active));
    });
  }
}

// Translate all [data-t] elements
function updateTranslations() {
  const dict = i18n[currentLang] || i18n.km;
  document.querySelectorAll("[data-t]").forEach((el) => {
    const key = el.dataset.t;
    if (dict[key]) {
      el.textContent = dict[key];
    }
  });

  const langLabel = document.querySelector(".lang-label");
  if (langLabel) {
    langLabel.textContent = currentLang === "km" ? "ខ្មែរ / EN" : "EN / ខ្មែរ";
  }
}

// Action Buttons: Toast, Copy Account, Save Calendar .ics, Share
function setupActionButtons() {
  const khrBtn = document.getElementById("copy-khr-btn");
  if (khrBtn) {
    khrBtn.addEventListener("click", () => {
      const acc = weddingData.gift.accounts[0].khrAccount.replace(/\s+/g, "");
      navigator.clipboard.writeText(acc).then(() => {
        showToast(currentLang === "km" ? `បានចម្លងលេខគណនី KHR (${weddingData.gift.accounts[0].khrAccount})!` : `KHR account copied (${acc})!`);
      });
    });
  }

  const usdBtn = document.getElementById("copy-usd-btn");
  if (usdBtn) {
    usdBtn.addEventListener("click", () => {
      const acc = weddingData.gift.accounts[0].usdAccount.replace(/\s+/g, "");
      navigator.clipboard.writeText(acc).then(() => {
        showToast(currentLang === "km" ? `បានចម្លងលេខគណនី USD (${weddingData.gift.accounts[0].usdAccount})!` : `USD account copied (${acc})!`);
      });
    });
  }

  const icsBtn = document.getElementById("ics-btn");
  if (icsBtn) {
    icsBtn.addEventListener("click", downloadIcsFile);
  }

  // Social sharing links
  const shareUrl = encodeURIComponent(window.location.href);
  const shareTitle = encodeURIComponent(
    currentLang === "km"
      ? "សិរីសួស្តីអាពាហ៍ពិពាហ៍ · ហុង សុគន្ធនរៈ & ឈុយ សុគន្ធមិនា"
      : "Wedding Invitation · Hong Sokunnorak & Chhuy Sokunminea"
  );

  const tgBtn = document.getElementById("share-tg");
  if (tgBtn) tgBtn.href = `https://t.me/share/url?url=${shareUrl}&text=${shareTitle}`;

  const msBtn = document.getElementById("share-ms");
  if (msBtn) msBtn.href = `fb-messenger://share/?link=${shareUrl}`;

  const fbBtn = document.getElementById("share-fb");
  if (fbBtn) fbBtn.href = `https://www.facebook.com/sharer/sharer.php?u=${shareUrl}`;

  const copyLinkBtn = document.getElementById("share-copy");
  if (copyLinkBtn) {
    copyLinkBtn.addEventListener("click", () => {
      navigator.clipboard.writeText(window.location.href).then(() => {
        showToast(currentLang === "km" ? "បានចម្លងតំណភ្ជាប់ធៀបរួចរាល់!" : "Invitation link copied!");
      });
    });
  }
}

// --------------------------------------------------------------------------
// Guest Personalization via URL query params (?to=... or ?guest=...)
// --------------------------------------------------------------------------
let personalizedGuest = "";

function applyGuestPersonalization() {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("to") || params.get("guest") || params.get("name") || params.get("n");

  if (raw) {
    try {
      personalizedGuest = decodeURIComponent(raw.replace(/\+/g, " ")).trim();
    } catch {
      personalizedGuest = raw.trim();
    }
  }

  const fallback = currentLang === "km" ? "ភ្ញៀវកិត្តិយសដ៏ខ្ពង់ខ្ពស់" : "Our Honoured Guests";
  const displayGuest = personalizedGuest || fallback;

  // 1. Envelope Gate
  const gateGuestEl = document.getElementById("guest-name-gate");
  if (gateGuestEl) {
    gateGuestEl.textContent = displayGuest;
  }

  // 2. Envelope Card
  const cardGuestEl = document.getElementById("card-guest-name");
  if (cardGuestEl) {
    cardGuestEl.textContent = displayGuest;
  }

  // 3. Words Chapter
  const wordsGuestEl = document.getElementById("guest-name-words");
  if (wordsGuestEl) {
    wordsGuestEl.textContent = displayGuest;
  }

  // 4. Update Document Title
  if (personalizedGuest) {
    document.title = `សិរីសួស្តីអាពាហ៍ពិពាហ៍ · ហុង សុគន្ធនរៈ & ឈុយ សុគន្ធមិនា (ជូនចំពោះ ${personalizedGuest})`;
  }
}

// --------------------------------------------------------------------------
// Sync Wedding Data (Texts + Photos) to DOM
// --------------------------------------------------------------------------
function syncWeddingDataToDOM() {
  const photos = weddingData.photos || {};

  // Gate Background
  const gateMobSrc = document.getElementById("gate-bg-mobile-src");
  const gateDeskImg = document.getElementById("gate-bg-desktop-img");
  if (gateMobSrc) {
    const mob = photos.gateBgMobile || "/img/words-1280.webp";
    gateMobSrc.srcset = mob === "/img/words-1280.webp"
      ? "/img/words-640.webp 640w, /img/words-1280.webp 1280w"
      : mob;
  }
  if (gateDeskImg) {
    const desk = photos.gateBgDesktop || "/img/cozy-1280.webp";
    gateDeskImg.src = desk;
    gateDeskImg.srcset = desk === "/img/cozy-1280.webp" ? "/img/cozy-1280.webp 1280w" : desk;
  }

  // Cover Background (if already mounted)
  const coverMobSrc = document.getElementById("cover-bg-mobile-src");
  const coverDeskImg = document.getElementById("cover-bg-desktop-img");
  if (coverMobSrc) {
    const mob = photos.coverBgMobile || "/img/hero-m-1280.webp";
    coverMobSrc.srcset = mob === "/img/hero-m-1280.webp"
      ? "/img/hero-m-640.webp 640w, /img/hero-m-1280.webp 1280w"
      : mob;
  }
  if (coverDeskImg) {
    const desk = photos.coverBgDesktop || "/img/hero-1280.webp";
    coverDeskImg.src = desk;
    coverDeskImg.srcset = desk === "/img/hero-1280.webp" ? "/img/hero-1280.webp 1280w" : desk;
  }

  // Chapter Photos
  const setImgSrc = (id, src) => {
    const el = document.getElementById(id);
    if (el && src) el.src = src;
  };
  setImgSrc("photo-words-arch", photos.wordsArch);
  setImgSrc("photo-groom", photos.groom);
  setImgSrc("photo-bride", photos.bride);
  setImgSrc("photo-pond", photos.pond);
  setImgSrc("photo-qr-aba", photos.qrCode);

  const dlQrBtn = document.getElementById("download-qr-btn");
  if (dlQrBtn && photos.qrCode) {
    dlQrBtn.href = photos.qrCode;
  }

  // Couple & Parents Texts
  const gf = weddingData.families.groom.father.km;
  const gm = weddingData.families.groom.mother.km;
  const bf = weddingData.families.bride.father.km;
  const bm = weddingData.families.bride.mother.km;
  const groomParentsHtml = `${gf}<br />និង${gm}`;
  const brideParentsHtml = `${bf}<br />និង${bm}`;

  const wgp = document.getElementById("words-groom-parents");
  const wbp = document.getElementById("words-bride-parents");
  const cgp = document.getElementById("couple-groom-parents");
  const cbp = document.getElementById("couple-bride-parents");
  if (wgp) wgp.innerHTML = groomParentsHtml;
  if (wbp) wbp.innerHTML = brideParentsHtml;
  if (cgp) cgp.innerHTML = groomParentsHtml;
  if (cbp) cbp.innerHTML = brideParentsHtml;

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el && val !== undefined) el.textContent = val;
  };
  setText("couple-groom-km", weddingData.couple.groom.km);
  setText("couple-groom-en", weddingData.couple.groom.en);
  setText("couple-bride-km", weddingData.couple.bride.km);
  setText("couple-bride-en", weddingData.couple.bride.en);
  setText("pond-couple-names", `${weddingData.couple.groom.km} & ${weddingData.couple.bride.km}`);

  // Venue Name & Map sync
  if (weddingData.venue?.name?.km) {
    i18n.km.venueName = weddingData.venue.name.km;
  }
  const mapLinkEl = document.getElementById("venue-map-link");
  if (mapLinkEl && weddingData.venue?.mapsDirectUrl) {
    mapLinkEl.href = weddingData.venue.mapsDirectUrl;
  }
  const mapIframeEl = document.getElementById("venue-map-iframe");
  if (mapIframeEl && weddingData.venue?.mapsUrl) {
    mapIframeEl.src = weddingData.venue.mapsUrl;
  }

  // Gift Account details
  const acc = weddingData.gift?.accounts?.[0];
  if (acc) {
    setText("gift-acc-name", acc.name);
    setText("gift-khr-num", acc.khrAccount);
    setText("gift-usd-num", acc.usdAccount);
  }
}

function saveDraftToStorage() {
  try {
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({
      couple: weddingData.couple,
      families: weddingData.families,
      lunar: weddingData.lunar,
      solarDate: weddingData.solarDate,
      venue: weddingData.venue,
      gift: weddingData.gift,
      photos: weddingData.photos
    }));
  } catch {
    showToast("រូបភាពមានទំហំធំពេកសម្រាប់រក្សាទុកក្នុង Browser (បានអនុវត្តលើអេក្រង់)");
  }
}

function compressImageFile(file, maxDim = 1280) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        const webp = canvas.toDataURL("image/webp", 0.86);
        resolve(webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", 0.86));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function escapeAttr(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// --------------------------------------------------------------------------
// Visual Text & Photo Editor Modal
// --------------------------------------------------------------------------
const PHOTO_SLOTS = [
  { key: "coverBgDesktop", label: "រូបភាពគម្របធំ - កុំព្យូទ័រ (Cover Desktop)", maxDim: 1400 },
  { key: "coverBgMobile", label: "រូបភាពគម្របធំ - ទូរស័ព្ទ (Cover Mobile)", maxDim: 1200 },
  { key: "gateBgDesktop", label: "រូបភាពស្រោមសំបុត្រ - កុំព្យូទ័រ (Gate Desktop)", maxDim: 1400 },
  { key: "gateBgMobile", label: "រូបភាពស្រោមសំបុត្រ - ទូរស័ព្ទ (Gate Mobile)", maxDim: 1200 },
  { key: "wordsArch", label: "រូបភាពស៊ុមកោង - សេចក្តីអញ្ជើញ (Words Arch)", maxDim: 900 },
  { key: "groom", label: "រូបភាពកូនកំលោះ (Groom Portrait)", maxDim: 900 },
  { key: "bride", label: "រូបភាពកូនក្រមុំ (Bride Portrait)", maxDim: 900 },
  { key: "pond", label: "រូបភាពស្រះផ្កាឈូក (Candlelight Pond)", maxDim: 1280 },
  { key: "qrCode", label: "រូបភាព ABA KHQR (Gift QR Card)", maxDim: 900 }
];

function setupEditorModal() {
  const openBtn = document.getElementById("open-editor-btn");
  const params = new URLSearchParams(window.location.search);
  const autoOpen = params.get("edit") === "1" || params.get("editor") === "true";

  const photos = weddingData.photos || {};

  // Create Editor Modal DOM
  const modal = document.createElement("div");
  modal.id = "editor-modal";
  modal.className = "editor-modal";
  modal.innerHTML = `
    <div class="editor-backdrop"></div>
    <div class="editor-panel" role="dialog" aria-labelledby="editor-title">
      <div class="editor-header">
        <h3 id="editor-title">🛠️ កែសម្រួលអត្ថបទ & រូបភាព (Live Editor)</h3>
        <button class="editor-close" type="button" aria-label="Close Editor">&times;</button>
      </div>
      <p class="editor-hint">
        អ្នកអាចកែប្រែអត្ថបទ និងផ្លាស់ប្តូររូបភាពដោយផ្ទាល់លើអេក្រង់។ ដើម្បីរក្សាទុកជាអចិន្ត្រៃយ៍លើគេហទំព័រ សូមចុច "ទាញយក wedding.js" រួចជំនួសឯកសារ <code>src/data/wedding.js</code>។
      </p>

      <div class="editor-tabs" role="tablist">
        <button type="button" class="editor-tab is-active" data-ed-tab="text" role="tab" aria-selected="true">
          📝 អត្ថបទ &amp; ព័ត៌មាន (Text)
        </button>
        <button type="button" class="editor-tab" data-ed-tab="photos" role="tab" aria-selected="false">
          🖼️ រូបភាព (Photos)
        </button>
      </div>

      <form id="editor-form" class="editor-form">
        <!-- TAB 1: TEXT & INFO -->
        <div class="editor-tab-pane is-active" data-ed-pane="text">
          <div class="editor-section">
            <h4>👤 ព័ត៌មានកូនកំលោះ &amp; កូនក្រមុំ</h4>
            <div class="ed-grid">
              <label>
                <span>ឈ្មោះកូនកំលោះ (ខ្មែរ)</span>
                <input type="text" id="ed-groom-km" value="${escapeAttr(weddingData.couple.groom.km)}" />
              </label>
              <label>
                <span>Groom Name (English)</span>
                <input type="text" id="ed-groom-en" value="${escapeAttr(weddingData.couple.groom.en)}" />
              </label>
              <label>
                <span>ឈ្មោះកូនក្រមុំ (ខ្មែរ)</span>
                <input type="text" id="ed-bride-km" value="${escapeAttr(weddingData.couple.bride.km)}" />
              </label>
              <label>
                <span>Bride Name (English)</span>
                <input type="text" id="ed-bride-en" value="${escapeAttr(weddingData.couple.bride.en)}" />
              </label>
            </div>
          </div>

          <div class="editor-section">
            <h4>👨‍👩‍👧‍👦 មាតាបិតាទាំងសងខាង</h4>
            <div class="ed-grid">
              <label>
                <span>ឪពុកកូនកំលោះ</span>
                <input type="text" id="ed-gf" value="${escapeAttr(weddingData.families.groom.father.km)}" />
              </label>
              <label>
                <span>ម្តាយកូនកំលោះ</span>
                <input type="text" id="ed-gm" value="${escapeAttr(weddingData.families.groom.mother.km)}" />
              </label>
              <label>
                <span>ឪពុកកូនក្រមុំ</span>
                <input type="text" id="ed-bf" value="${escapeAttr(weddingData.families.bride.father.km)}" />
              </label>
              <label>
                <span>ម្តាយកូនក្រមុំ</span>
                <input type="text" id="ed-bm" value="${escapeAttr(weddingData.families.bride.mother.km)}" />
              </label>
            </div>
          </div>

          <div class="editor-section">
            <h4>📅 កាលបរិច្ឆេទ &amp; ទីតាំង</h4>
            <div class="ed-grid">
              <label style="grid-column: 1 / -1;">
                <span>កាលបរិច្ឆេទពុទ្ធសករាជ (Lunar)</span>
                <input type="text" id="ed-lunar" value="${escapeAttr(weddingData.lunar.km)}" />
              </label>
              <label>
                <span>កាលបរិច្ឆេទសូរិយគតិ (Solar)</span>
                <input type="text" id="ed-solar" value="${escapeAttr(weddingData.solarDate.km)}" />
              </label>
              <label>
                <span>ឈ្មោះទីតាំង / អាគារ</span>
                <input type="text" id="ed-venue" value="${escapeAttr(weddingData.venue.name.km)}" />
              </label>
              <label style="grid-column: 1 / -1;">
                <span>តំណភ្ជាប់ Google Maps (Map Link)</span>
                <input type="url" id="ed-map-link" value="${escapeAttr(weddingData.venue.mapsDirectUrl)}" />
              </label>
            </div>
          </div>

          <div class="editor-section">
            <h4>💳 គណនី ABA KHQR</h4>
            <div class="ed-grid">
              <label>
                <span>ឈ្មោះម្ចាស់គណនី</span>
                <input type="text" id="ed-acc-name" value="${escapeAttr(weddingData.gift.accounts[0].name)}" />
              </label>
              <label>
                <span>លេខគណនី KHR (៛)</span>
                <input type="text" id="ed-khr" value="${escapeAttr(weddingData.gift.accounts[0].khrAccount)}" />
              </label>
              <label>
                <span>លេខគណនី USD ($)</span>
                <input type="text" id="ed-usd" value="${escapeAttr(weddingData.gift.accounts[0].usdAccount)}" />
              </label>
            </div>
          </div>
        </div>

        <!-- TAB 2: PHOTOS -->
        <div class="editor-tab-pane" data-ed-pane="photos">
          <div class="editor-section">
            <h4>🖼️ ផ្លាស់ប្តូររូបភាពលើធៀប (Upload ឬ បញ្ចូល URL)</h4>
            <div class="ed-photos-grid">
              ${PHOTO_SLOTS.map((slot) => {
                const currentVal = photos[slot.key] || "";
                return `
                  <div class="ed-photo-card" data-photo-key="${slot.key}">
                    <div class="ed-photo-preview-wrap">
                      <img src="${escapeAttr(currentVal)}" alt="${escapeAttr(slot.label)}" class="ed-photo-thumb" id="ed-thumb-${slot.key}" />
                    </div>
                    <div class="ed-photo-meta">
                      <div class="ed-photo-title">${slot.label}</div>
                      <div class="ed-photo-controls">
                        <label class="btn btn--secondary ed-upload-btn">
                          📁 ជ្រើសរូបភាព
                          <input type="file" accept="image/*" class="ed-file-input" data-photo-key="${slot.key}" hidden />
                        </label>
                        <button type="button" class="btn btn--secondary ed-reset-photo-btn" data-photo-key="${slot.key}" title="ត្រឡប់ទៅរូបដើម">
                          ↺ ដើម
                        </button>
                      </div>
                      <input type="text" class="ed-photo-url" id="ed-photo-url-${slot.key}" data-photo-key="${slot.key}" value="${escapeAttr(currentVal)}" placeholder="/img/... ឬ https://..." />
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        </div>

        <div class="editor-actions">
          <button type="submit" class="btn btn--primary">
            ✨ អនុវត្ត &amp; មើលផ្ទាល់ (Apply Live)
          </button>
          <button type="button" id="download-config-btn" class="btn btn--secondary">
            📥 ទាញយក wedding.js
          </button>
          <button type="button" id="copy-config-btn" class="btn btn--secondary">
            📋 ចម្លងកូដ wedding.js
          </button>
          <button type="button" id="reset-all-btn" class="btn btn--secondary">
            🔄 ត្រឡប់ទៅដើម
          </button>
          <a href="/guest-links.html" class="btn btn--secondary" target="_blank">
            📑 បញ្ជីភ្ញៀវ (Guest Links)
          </a>
        </div>
      </form>
    </div>
  `;
  document.body.appendChild(modal);

  const toggleModal = (show) => {
    modal.classList.toggle("is-open", show);
  };

  window.toggleEditorPanel = () => toggleModal(true);

  if (openBtn) openBtn.addEventListener("click", () => toggleModal(true));
  modal.querySelector(".editor-close").addEventListener("click", () => toggleModal(false));
  modal.querySelector(".editor-backdrop").addEventListener("click", () => toggleModal(false));

  if (autoOpen) toggleModal(true);

  // Tab switching
  const tabBtns = modal.querySelectorAll(".editor-tab");
  const tabPanes = modal.querySelectorAll(".editor-tab-pane");
  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.edTab;
      tabBtns.forEach((b) => {
        const active = b.dataset.edTab === target;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-selected", String(active));
      });
      tabPanes.forEach((p) => {
        p.classList.toggle("is-active", p.dataset.edPane === target);
      });
    });
  });

  // Photo upload & URL preview handlers
  modal.querySelectorAll(".ed-file-input").forEach((input) => {
    input.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const key = input.dataset.photoKey;
      const slot = PHOTO_SLOTS.find((s) => s.key === key);
      try {
        showToast("កំពុងរៀបចំរូបភាព...");
        const dataUrl = await compressImageFile(file, slot?.maxDim || 1200);
        const urlInput = document.getElementById(`ed-photo-url-${key}`);
        const thumb = document.getElementById(`ed-thumb-${key}`);
        if (urlInput) urlInput.value = dataUrl;
        if (thumb) thumb.src = dataUrl;
        showToast("បានផ្ទុករូបភាពរួចរាល់! សូមចុច 'អនុវត្ត & មើលផ្ទាល់'");
      } catch (err) {
        console.error(err);
        showToast("មិនអាចបើករូបភាពនេះបានទេ!");
      }
      input.value = "";
    });
  });

  modal.querySelectorAll(".ed-photo-url").forEach((urlInput) => {
    urlInput.addEventListener("input", () => {
      const key = urlInput.dataset.photoKey;
      const thumb = document.getElementById(`ed-thumb-${key}`);
      if (thumb && urlInput.value.trim()) {
        thumb.src = urlInput.value.trim();
      }
    });
  });

  modal.querySelectorAll(".ed-reset-photo-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.photoKey;
      const defVal = defaultWeddingData.photos?.[key] || "";
      const urlInput = document.getElementById(`ed-photo-url-${key}`);
      const thumb = document.getElementById(`ed-thumb-${key}`);
      if (urlInput) urlInput.value = defVal;
      if (thumb) thumb.src = defVal;
      showToast("បានត្រឡប់ទៅរូបភាពដើម!");
    });
  });

  // Handle Form Submit
  const form = document.getElementById("editor-form");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    weddingData.couple.groom.km = document.getElementById("ed-groom-km").value;
    weddingData.couple.groom.en = document.getElementById("ed-groom-en").value;
    weddingData.couple.bride.km = document.getElementById("ed-bride-km").value;
    weddingData.couple.bride.en = document.getElementById("ed-bride-en").value;

    weddingData.families.groom.father.km = document.getElementById("ed-gf").value;
    weddingData.families.groom.mother.km = document.getElementById("ed-gm").value;
    weddingData.families.bride.father.km = document.getElementById("ed-bf").value;
    weddingData.families.bride.mother.km = document.getElementById("ed-bm").value;

    weddingData.lunar.km = document.getElementById("ed-lunar").value;
    weddingData.solarDate.km = document.getElementById("ed-solar").value;
    weddingData.venue.name.km = document.getElementById("ed-venue").value;
    const mapLinkVal = document.getElementById("ed-map-link")?.value.trim();
    if (mapLinkVal) {
      weddingData.venue.mapsDirectUrl = mapLinkVal;
    }

    weddingData.gift.accounts[0].name = document.getElementById("ed-acc-name").value;
    weddingData.gift.accounts[0].khrAccount = document.getElementById("ed-khr").value;
    weddingData.gift.accounts[0].usdAccount = document.getElementById("ed-usd").value;

    // Update photos
    weddingData.photos = weddingData.photos || {};
    PHOTO_SLOTS.forEach((slot) => {
      const val = document.getElementById(`ed-photo-url-${slot.key}`)?.value.trim();
      if (val) weddingData.photos[slot.key] = val;
    });
    if (weddingData.photos.qrCode && weddingData.gift?.accounts?.[0]) {
      weddingData.gift.accounts[0].qrImage = weddingData.photos.qrCode;
    }

    // Save draft & refresh views
    saveDraftToStorage();
    syncWeddingDataToDOM();
    updateTranslations();
    const coverMount = document.getElementById("cover-mount");
    if (coverMount && coverMount.innerHTML.trim() !== "") {
      renderCover(coverMount, weddingData);
    }
    showToast("បានអនុវត្តការកែប្រែអត្ថបទ & រូបភាពដោយជោគជ័យ!");
    toggleModal(false);
  });

  // Handle Copy Config Button
  const copyConfigBtn = document.getElementById("copy-config-btn");
  if (copyConfigBtn) {
    copyConfigBtn.addEventListener("click", () => {
      const code = `export const weddingData = ${JSON.stringify(weddingData, null, 2)};\n`;
      navigator.clipboard.writeText(code).then(() => {
        showToast("បានចម្លងកូដរួចរាល់! សូម Paste ចូលក្នុង src/data/wedding.js");
      });
    });
  }

  // Handle Download wedding.js Button
  const downloadConfigBtn = document.getElementById("download-config-btn");
  if (downloadConfigBtn) {
    downloadConfigBtn.addEventListener("click", () => {
      const code = `export const weddingData = ${JSON.stringify(weddingData, null, 2)};\n`;
      const blob = new Blob([code], { type: "application/javascript;charset=utf-8" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.setAttribute("download", "wedding.js");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast("បានទាញយកឯកសារ wedding.js រួចរាល់!");
    });
  }

  // Handle Reset All Button
  const resetAllBtn = document.getElementById("reset-all-btn");
  if (resetAllBtn) {
    resetAllBtn.addEventListener("click", () => {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      window.location.reload();
    });
  }
}

// Toast notification helper
function showToast(msg) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2800);
}

// Save to Calendar .ics generator
function downloadIcsFile() {
  const icsContent = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Khmer Wedding Invitation//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    "SUMMARY:អាពាហ៍ពិពាហ៍ ហុង សុគន្ធនរៈ & ឈុយ សុគន្ធមិនា (Wedding of Hong Sokunnorak & Chhuy Sokunminea)",
    "DESCRIPTION:សូមគោរពអញ្ជើញចូលរួមជាអធិបតី និងជាភ្ញៀវកិត្តិយស ក្នុងពិធីរៀបអាពាហ៍ពិពាហ៍ ហុង សុគន្ធនរៈ & ឈុយ សុគន្ធមិនា",
    `LOCATION:${weddingData.venue.name.km} (${weddingData.venue.name.en})`,
    "DTSTART:20270317T063000",
    "DTEND:20270317T210000",
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR"
  ].join("\r\n");

  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.setAttribute("download", "Wedding-Hong-Sokunnorak-Chhuy-Sokunminea.ics");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast(currentLang === "km" ? "បានទាញយកកាលវិភាគប្រតិទិន (.ics)!" : "Calendar invitation downloaded!");
}
