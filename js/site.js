/* =========================================================
   site.js — Shared funnel, UTM forwarding, non-Mac handoff,
   release stamping, and 4 clean Umami events across all pages.

   Events emitted by site.js:
     - Download    (Mac-only click on a[data-cta])
     - Send to Mac (non-Mac / phone / iPad tap on a[data-cta])
     - FAQ Open    (human click on a closed .faq summary — never on load)
   Buy Click is emitted EXCLUSIVELY on /buy/index.html.
   ========================================================= */
(function(){
  'use strict';

  var REL = window.VERGE_RELEASE;
  if (!REL) return;

  var SITE_URL = 'https://ontheverge.app/';
  /* iPads on iPadOS 13+ report navigator.platform === 'MacIntel' but support ontouchend */
  var IS_MAC   = /Mac/.test(navigator.platform || '') && !('ontouchend' in document);
  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'reference_id'];

  function $(s, r)  { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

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

  /* ---------- Same-session UTM & reference_id capture ---------- */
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

  /* ---------- Offer timing ---------- */
  var now         = Date.now();
  var launchStart = Date.parse(REL.launchStart);
  var launchEnd   = Date.parse(REL.launchEnd);
  var isPaidEra   = !isNaN(launchStart) && now >= launchStart;
  var isPromo     = isPaidEra && !isNaN(launchEnd) && now < launchEnd;

  /* ---------- Stamp release constants across DOM ---------- */
  $$('[data-rel="dmg"]').forEach(function(a)    { a.href = REL.dmgURL; });
  $$('[data-rel="minos"]').forEach(function(el) { el.textContent = REL.minOS; });
  $$('[data-rel="size"]').forEach(function(el)  { el.textContent = REL.dmgSize; });
  $$('[data-rel="badge"]').forEach(function(el) { el.textContent = 'v' + REL.version; });
  $$('[data-rel="price"]').forEach(function(el) { el.textContent = REL.price; });
  $$('[data-rel="eaEnds"]').forEach(function(el){ el.textContent = REL.earlyAccessEnds; });

  /* Portal links stay hidden or point cleanly to support until Polar portal URL is confirmed */
  $$('[data-rel="portal-sep"]').forEach(function(sep) {
    sep.hidden = !REL.portalURL;
  });
  $$('[data-rel="portal"]').forEach(function(a) {
    if (REL.portalURL) {
      a.href = REL.portalURL;
      a.hidden = false;
    } else if (a.hasAttribute('data-portal-hide-unset')) {
      a.hidden = true;
    } else {
      a.href = 'mailto:' + REL.supportEmail + '?subject=' + encodeURIComponent('verge license key');
    }
  });

  /* ---------- Automated paid-era & $19 launch-window UI swap ---------- */
  $$('[data-buy-surface]').forEach(function(el) {
    var surface = el.getAttribute('data-buy-surface') || 'web';
    if (!isPaidEra) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.href = buildBuyURL(surface);
    if (isPromo) {
      el.textContent = 'Buy — ' + REL.launchPrice + ' launch (until ' + REL.launchEndLabel + ')';
    } else {
      el.textContent = 'Buy — ' + REL.price + ' once';
    }
  });

  var heroCtaLabel  = $('#heroCtaLabel');
  var dlCtaLabel    = $('#dlCtaLabel');
  var heroPricePill = $('#heroPricePill');
  var offerHeadline = $('#offerHeadline');
  var offerSub      = $('#offerSub');
  var offerDesc     = $('#offerDesc');

  if (isPaidEra) {
    var trialLabel = 'Try free for ' + REL.trialDays + ' days';
    if (heroCtaLabel) heroCtaLabel.textContent = trialLabel;
    if (dlCtaLabel)   dlCtaLabel.textContent   = trialLabel;

    if (isPromo) {
      if (heroPricePill) heroPricePill.textContent = REL.launchPrice + ' launch until ' + REL.launchEndLabel + ' (then ' + REL.price + ')';
      if (offerHeadline) offerHeadline.textContent = REL.launchPrice;
      if (offerSub)      offerSub.innerHTML = '<span class="strike">' + REL.price + '</span> launch price until ' + REL.launchEndLabel + ' · then ' + REL.price + ' once';
      if (offerDesc)     offerDesc.textContent = 'Start a full-featured ' + REL.trialDays + '-day free trial with no card required, or lock in the ' + REL.launchPrice + ' launch price through ' + REL.launchEndLabel + '. Never a subscription.';
    } else {
      if (heroPricePill) heroPricePill.textContent = REL.price + ' once';
      if (offerHeadline) offerHeadline.textContent = REL.price;
      if (offerSub)      offerSub.textContent = 'one-time · never a subscription';
      if (offerDesc)     offerDesc.textContent = 'Try verge free for ' + REL.trialDays + ' days with no card required. Unlock permanently for ' + REL.price + ' once — covers up to 3 Macs and all 2.x updates.';
    }
  } else {
    if (heroPricePill) heroPricePill.textContent = 'Free until ' + REL.earlyAccessEnds + ' (keep forever) · ' + REL.launchPrice + ' launch · then ' + REL.price + ' once';
  }

  /* Keep JSON-LD offers.price synced at runtime during the $19 window */
  try {
    var ldEl = $('#vergeJsonLd');
    if (ldEl) {
      var ld = JSON.parse(ldEl.textContent);
      var app = (ld['@graph'] || []).find(function(n){ return n['@type'] === 'SoftwareApplication'; });
      if (app && app.offers) {
        if (isPromo && app.offers.price !== '19.00') {
          app.offers.price = '19.00';
          ldEl.textContent = JSON.stringify(ld);
        }
        if (app.softwareVersion !== REL.version || app.operatingSystem !== REL.minOS || app.downloadUrl !== REL.dmgURL) {
          console.warn('[verge] JSON-LD out of sync with VERGE_RELEASE.');
        }
      }
    }
  } catch (_) {}

  /* ---------- Non-Mac phone / iPad handoff modal ---------- */
  function ensureLinkSheet() {
    var existing = $('#linkSheet');
    if (existing) return existing;
    var dlg = document.createElement('dialog');
    dlg.id = 'linkSheet';
    dlg.setAttribute('aria-labelledby', 'linkSheetTitle');
    dlg.style.cssText = 'margin:auto;border:1px solid rgba(244,243,250,0.16);border-radius:20px;background:#141021;color:#F4F3FA;padding:34px 30px;max-width:400px;width:calc(100vw - 40px);font-family:inherit;';
    dlg.innerHTML =
      '<button type="button" id="sheetClose" aria-label="close" style="position:absolute;top:10px;right:12px;min-width:44px;min-height:44px;font-size:18px;color:rgba(244,243,250,0.6);background:none;border:0;cursor:pointer;">✕</button>' +
      '<h3 id="linkSheetTitle" style="font-size:20px;font-weight:800;letter-spacing:-0.03em;margin-bottom:10px;text-transform:lowercase;">verge is a mac app.</h3>' +
      '<p style="font-size:14px;color:rgba(244,243,250,0.68);line-height:1.6;margin-bottom:22px;">You\'re not on a Mac right now. Send yourself the link so you can grab verge when you\'re back at your desk.</p>' +
      '<div style="display:flex;flex-direction:column;gap:10px;">' +
        '<button type="button" id="sheetShare" hidden style="padding:13px 20px;border-radius:11px;background:#6B52E0;color:#fff;font-weight:700;font-size:14px;border:0;cursor:pointer;">Send to my Mac</button>' +
        '<a id="sheetMail" href="#" style="display:inline-flex;justify-content:center;padding:13px 20px;border-radius:11px;background:#6B52E0;color:#fff;font-weight:700;font-size:14px;text-decoration:none;">Email me the link</a>' +
        '<button type="button" id="sheetCopy" style="padding:13px 20px;border-radius:11px;border:1px solid rgba(244,243,250,0.18);background:none;color:#F4F3FA;font-weight:600;font-size:14px;cursor:pointer;">Copy link</button>' +
      '</div>';
    document.body.appendChild(dlg);
    return dlg;
  }

  var sheet = ensureLinkSheet();
  var sheetMail  = $('#sheetMail', sheet);
  var sheetShare = $('#sheetShare', sheet);
  var sheetCopy  = $('#sheetCopy', sheet);
  var sheetClose = $('#sheetClose', sheet);

  if (sheetMail) {
    sheetMail.href = 'mailto:?subject=' + encodeURIComponent('verge — the always-visible to-do list for Mac') +
      '&body=' + encodeURIComponent('Grab verge when you\'re back at your Mac:\n\n' + SITE_URL + '\n\nDirect download:\n' + REL.dmgURL);
  }
  if (navigator.share && sheetShare) {
    sheetShare.hidden = false;
    if (sheetMail && sheetMail.classList.contains('btn--primary')) {
      sheetMail.classList.replace('btn--primary', 'btn--ghost');
    }
    sheetShare.addEventListener('click', function() {
      navigator.share({ title: 'verge — to-do list for Mac', text: 'The always-visible to-do list for Mac', url: SITE_URL }).catch(function(){});
    });
  }
  if (sheetCopy) {
    sheetCopy.addEventListener('click', function() {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(SITE_URL).then(function(){ sheetCopy.textContent = 'Copied ✓'; }).catch(function(){});
      }
    });
  }
  if (sheetClose) sheetClose.addEventListener('click', function(){ sheet.close(); });
  sheet.addEventListener('click', function(e){ if (e.target === sheet) sheet.close(); });

  /* On non-Mac devices, relabel download CTAs cleanly so there is no misleading "Download" or duplicate button */
  if (!IS_MAC) {
    $$('a[data-cta]').forEach(function(a) {
      if (a.dataset.cta === 'masthead') return;
      var labelSpan = a.querySelector('[data-cta-label]');
      if (labelSpan) labelSpan.textContent = 'Send link to my Mac';
    });
  }

  /* ---------- Download vs Send to Mac click handling ---------- */
  $$('a[data-cta]').forEach(function(a) {
    a.addEventListener('click', function(e) {
      var placement = a.dataset.cta || 'unknown';
      if (placement === 'masthead') return;
      if (!IS_MAC) {
        e.preventDefault();
        track('Send to Mac', { placement: placement });
        if (typeof sheet.showModal === 'function') sheet.showModal();
        return;
      }
      track('Download', { placement: placement });
      if (typeof window.__vergeOnMacDownload === 'function') {
        try { window.__vergeOnMacDownload(placement); } catch (_) {}
      }
    });
  });

  /* ---------- FAQ Open — fires ONLY when a user clicks a closed question (never on load) ---------- */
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

  window.VERGE_SITE = {
    IS_MAC:      IS_MAC,
    isPaidEra:   isPaidEra,
    isPromo:     isPromo,
    track:       track,
    buildBuyURL: buildBuyURL
  };
})();
