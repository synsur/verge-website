/* =========================================================
   site.js: shared funnel, UTM forwarding, non-Mac handoff,
   release stamping, and 4 clean Umami events across all pages.

   Events emitted by site.js:
     - Download    (Mac-only click on a[data-cta])
     - Send to Mac (non-Mac / phone / iPad tap on a[data-cta])
     - FAQ Open    (human click on a closed .faq summary, never on load)
   Buy Click is emitted EXCLUSIVELY on /buy/index.html.
   ========================================================= */
(function(){
  'use strict';

  var REL   = window.VERGE_RELEASE;
  var OFFER = window.VERGE_OFFER;
  if (!REL || !OFFER) return;

  var SITE_URL = 'https://ontheverge.app/';
  var IS_MAC   = OFFER.isMac;
  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'reference_id'];

  function $(s, r)  { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  /* ---------- Umami, queued until its script is ready ---------- */
  var pendingEvents = [];
  function flushPendingEvents() {
    if (!window.umami || typeof window.umami.track !== 'function' || !pendingEvents.length) return;
    while (pendingEvents.length) {
      var item = pendingEvents.shift();
      try { window.umami.track(item[0], item[1]); } catch (_) {}
    }
  }
  var umamiEl = document.getElementById('umamiScript');
  if (umamiEl) umamiEl.addEventListener('load', flushPendingEvents, { once: true });
  window.addEventListener('load', flushPendingEvents, { once: true });

  function track(name, props) {
    try {
      if (window.umami && typeof window.umami.track === 'function') {
        window.umami.track(name, props || undefined);
      } else {
        pendingEvents.push([name, props || undefined]);
      }
    } catch (_) {}
  }

  /* ---------- Same-tab UTM & reference_id capture ---------- */
  (function captureSessionUTMs() {
    try {
      var incoming = new URLSearchParams(window.location.search);
      UTM_KEYS.forEach(function(k) {
        var v = incoming.get(k);
        if (v) sessionStorage.setItem('verge_' + k, v);
      });
    } catch (_) {}
  })();

  function buildBuyURL(surface) {
    var params = new URLSearchParams();
    try {
      UTM_KEYS.forEach(function(k) {
        var v = sessionStorage.getItem('verge_' + k);
        if (v) params.set(k, v);
      });
    } catch (_) {}
    if (surface && !params.get('utm_content')) params.set('utm_content', surface);
    var qs = params.toString();
    return REL.buyURL + (qs ? ('?' + qs) : '');
  }

  /* ---------- Stamp release constants across DOM ---------- */
  $$('[data-rel="dmg"]').forEach(function(a)    { a.href = REL.dmgURL; });
  $$('[data-rel="minos"]').forEach(function(el) { el.textContent = REL.minOS; });
  $$('[data-rel="size"]').forEach(function(el)  { el.textContent = REL.dmgSize; });
  $$('[data-rel="version"]').forEach(function(el){ el.textContent = REL.version; });

  $$('[data-rel="portal"]').forEach(function(a) {
    if (REL.portalURL) {
      a.href = REL.portalURL;
      a.hidden = false;
    } else {
      a.hidden = true;
    }
  });

  /* ---------- Date-aware offer, plus a live flip for tabs left open ---------- */
  function syncOffer() {
    var era = OFFER.apply();
    $$('[data-buy-surface]').forEach(function(el) {
      el.href = buildBuyURL(el.getAttribute('data-buy-surface') || 'web');
    });
    /* Keep JSON-LD offers.price in step with the launch window */
    try {
      var ldEl = $('#vergeJsonLd');
      if (!ldEl) return;
      var ld  = JSON.parse(ldEl.textContent);
      var app = (ld['@graph'] || []).find(function(n){ return n['@type'] === 'SoftwareApplication'; });
      if (!app || !app.offers) return;
      var want = (era === 'launch' ? REL.launchPrice : REL.price).replace('$', '') + '.00';
      if (app.offers.price !== want) {
        app.offers.price = want;
        ldEl.textContent = JSON.stringify(ld);
      }
      if (app.softwareVersion !== REL.version || app.operatingSystem !== REL.minOS || app.downloadUrl !== REL.dmgURL) {
        console.warn('[verge] JSON-LD out of sync with VERGE_RELEASE.');
      }
    } catch (_) {}
  }
  syncOffer();
  (function scheduleFlip() {
    var ms = OFFER.msToNextEra();
    if (ms > 0 && ms < 864e5) setTimeout(function(){ syncOffer(); scheduleFlip(); }, ms + 250);
  })();
  document.addEventListener('visibilitychange', function(){ if (!document.hidden) syncOffer(); });

  /* ---------- Non-Mac phone / iPad handoff sheet ---------- */
  var sheet = null;
  function openSheet() {
    if (!sheet) {
      sheet = document.createElement('dialog');
      sheet.id = 'linkSheet';
      sheet.className = 'sheet';
      sheet.setAttribute('aria-labelledby', 'linkSheetTitle');
      sheet.innerHTML =
        '<button type="button" class="sheet-x" id="sheetClose" aria-label="Close"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8"/></svg></button>' +
        '<h2 id="linkSheetTitle">verge is a Mac app.</h2>' +
        '<p>Send yourself the link and open it when you\'re back at your Mac.</p>' +
        '<div class="sheet-row">' +
          '<button type="button" class="btn btn-go" id="sheetShare" hidden>Send to my Mac</button>' +
          '<a class="btn btn-go" id="sheetMail" href="#">Email me the link</a>' +
          '<button type="button" class="btn btn-line" id="sheetCopy">Copy link</button>' +
        '</div>';
      document.body.appendChild(sheet);

      var mail = $('#sheetMail', sheet), share = $('#sheetShare', sheet), copy = $('#sheetCopy', sheet);
      mail.href = 'mailto:?subject=' + encodeURIComponent('verge, the to-do list on the edge of your Mac') +
        '&body=' + encodeURIComponent('Open this on your Mac:\n\n' + SITE_URL + '\n\nOr download it directly:\n' + REL.dmgURL);
      if (navigator.share) {
        share.hidden = false;
        mail.className = 'btn btn-line';
        share.addEventListener('click', function() {
          navigator.share({ title: 'verge for Mac', text: 'The to-do list on the edge of your Mac\'s screen', url: SITE_URL }).catch(function(){});
        });
      }
      copy.addEventListener('click', function() {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(SITE_URL).then(function(){ copy.textContent = 'Copied'; }).catch(function(){});
        }
      });
      $('#sheetClose', sheet).addEventListener('click', function(){ sheet.close(); });
      sheet.addEventListener('click', function(e){ if (e.target === sheet) sheet.close(); });
    }
    if (typeof sheet.showModal === 'function' && !sheet.open) sheet.showModal();
  }

  /* ---------- What to do next, shown once a Mac download starts ---------- */
  var steps = null;
  function showSteps() {
    if (!steps) {
      steps = document.createElement('aside');
      steps.id = 'installSteps';
      steps.className = 'steps';
      steps.setAttribute('role', 'status');
      steps.innerHTML =
        '<button type="button" class="sheet-x" aria-label="Close"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8"/></svg></button>' +
        '<h2>verge is downloading.</h2>' +
        '<ol><li>Open <b>verge.dmg</b> and drag verge into Applications.</li>' +
        '<li>Open verge. Choose how it rests: the line, or always visible.</li>' +
        '<li>Press <kbd>⌃⌥T</kbd> in any app and type your first task.</li></ol>';
      document.body.appendChild(steps);
      $('.sheet-x', steps).addEventListener('click', function(){ steps.classList.remove('on'); steps.inert = true; });
    }
    steps.inert = false;
    requestAnimationFrame(function(){ steps.classList.add('on'); });
  }

  /* ---------- Download vs Send to Mac ---------- */
  $$('a[data-cta]').forEach(function(a) {
    a.addEventListener('click', function(e) {
      var placement = a.dataset.cta || 'unknown';
      if (!IS_MAC) {
        e.preventDefault();
        track('Send to Mac', { placement: placement });
        openSheet();
        return;
      }
      track('Download', { placement: placement });
      showSteps();
    });
  });

  /* ---------- FAQ Open: only when a person clicks a closed question ---------- */
  $$('.faq summary').forEach(function(summary) {
    summary.addEventListener('click', function() {
      var details = summary.parentElement;
      if (details && !details.open) {
        track('FAQ Open', { question: details.dataset.faq || 'unknown' });
      }
    });
  });

  var yearEl = $('#year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  window.VERGE_SITE = { IS_MAC: IS_MAC, track: track, buildBuyURL: buildBuyURL };
})();
