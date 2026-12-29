/* =========================================================
   VERGE_RELEASE — Single source of truth across every page.
   Verified against Pricing.swift, TrialStore.swift, appcast.xml,
   and index.html JSON-LD by Scripts/check-price-parity.sh.
   ========================================================= */
window.VERGE_RELEASE = {
  version:          '2.1',
  releaseDate:      '2026-12-13',
  minOS:            'macOS 26+',
  dmgSize:          '~3.4 MB',
  price:            '$29',
  launchPrice:      '$19',
  launchStart:      '2027-01-01T00:00:00Z',
  launchEnd:        '2027-02-03T08:00:00Z',
  launchEndLabel:   '2 Feb',
  earlyAccessEnds:  '31 December 2026',
  trialDays:        14,
  /* Unversioned latest DMG asset — verified HTTP 200 (3,227,106 bytes) on v2.0+. */
  dmgURL:           'https://github.com/synsur/verge-releases/releases/latest/download/verge.dmg',
  buyURL:           '/buy/',
  /* Live Polar Checkout Link (preset $19 launch discount 1 Jan – 2 Feb 2027) & Customer Portal. */
  polarCheckoutURL: 'https://buy.polar.sh/polar_cl_DKHS7v4dzSlWa5sL4KvmZqB9PXkQJzWbQtNXm3xSz2O',
  portalURL:        'https://polar.sh/revhance-inc/portal',
  supportEmail:     'support@ontheverge.app'
};

/* =========================================================
   VERGE_OFFER: every price-bearing string on the site, in one place,
   built from the constants above and switched by date:

     early   until launchStart             free early access
     launch  launchStart to launchEnd      14-day trial, launch price
     list    from launchEnd                14-day trial, list price

   Markup carries data-offer="<key>". The static text inside those
   elements is true on every date, for crawlers and for no-JS visitors.
   apply() runs inline right after the hero so nothing flashes.
   ========================================================= */
window.VERGE_OFFER = (function (R) {
  'use strict';
  var root   = document.documentElement;
  var START  = Date.parse(R.launchStart);
  var END    = Date.parse(R.launchEnd);
  var TRIAL  = R.trialDays + ' days free, no card.';
  var CTA    = 'Try it free for ' + R.trialDays + ' days';
  /* iPads on iPadOS 13+ report navigator.platform === 'MacIntel' but support ontouchend */
  var IS_MAC = /Mac/.test(navigator.platform || '') && !('ontouchend' in document);

  var COPY = {
    early: {
      cta:        'Download free for Mac',
      navNote:    'Free until ' + R.earlyAccessEnds.replace(/ \d{4}$/, ''),
      line:       'Free until ' + R.earlyAccessEnds + ', 4 pm PT. Open it once before then and it stays free.',
      priceBig:   'free',
      priceUnit:  'until ' + R.earlyAccessEnds + ', 4 pm PT',
      priceBody:  'Open verge on your Mac before then and it stays free for good. No card, no account, nothing to renew. From 1 January, new installs get ' + R.trialDays + ' days free, then pay ' + R.launchPrice + ' once until ' + R.launchEndLabel + ', or ' + R.price + ' after.'
    },
    launch: {
      cta:        CTA,
      buy:        'Buy for ' + R.launchPrice,
      navNote:    R.launchPrice + ' once, until ' + R.launchEndLabel,
      line:       TRIAL + ' Then ' + R.launchPrice + ' once until ' + R.launchEndLabel + ', ' + R.price + ' after.',
      priceBig:   R.launchPrice,
      priceUnit:  'once, until ' + R.launchEndLabel + '.\nThen ' + R.price + '.',
      priceBody:  'Use all of it for ' + R.trialDays + ' days first, no card. If it earns its place on your screen, pay once and keep it.'
    },
    list: {
      cta:        CTA,
      buy:        'Buy for ' + R.price,
      navNote:    R.price + ' once',
      line:       TRIAL + ' Then ' + R.price + ' once.',
      priceBig:   R.price,
      priceUnit:  'once',
      priceBody:  'Use all of it for ' + R.trialDays + ' days first, no card. If it earns its place on your screen, pay once and keep it.'
    }
  };

  /* Dates never break across a line. */
  Object.keys(COPY).forEach(function (era) {
    Object.keys(COPY[era]).forEach(function (k) {
      COPY[era][k] = COPY[era][k].replace(/(\d) (Jan|Feb|Dec|pm)/g, '$1\u00a0$2').replace(' PT', '\u00a0PT');
    });
  });

  function eraAt(t) { return t < START ? 'early' : (t < END ? 'launch' : 'list'); }

  function apply() {
    var era  = eraAt(Date.now());
    var copy = COPY[era];
    root.setAttribute('data-era', era);
    root.classList.add(IS_MAC ? 'is-mac' : 'not-mac');
    document.querySelectorAll('[data-offer]').forEach(function (el) {
      var text = copy[el.getAttribute('data-offer')];
      if (text && (IS_MAC || !el.hasAttribute("data-cta-label")) && el.textContent !== text) el.textContent = text;
    });
    if (!IS_MAC) document.querySelectorAll('[data-cta-label]').forEach(function (el) { el.textContent = 'Send it to my Mac'; });
    /* Buy links exist only in the paid eras. site.js adds the attribution query. */
    document.querySelectorAll('[data-buy-surface]').forEach(function (el) {
      el.hidden = era === 'early';
      if (copy.buy) el.textContent = copy.buy;
    });
    return era;
  }

  return {
    isMac: IS_MAC,
    eraAt: eraAt,
    era:   function () { return eraAt(Date.now()); },
    copy:  function () { return COPY[eraAt(Date.now())]; },
    /* ms until the next price change, or 0 when there is none ahead */
    msToNextEra: function () {
      var n = Date.now();
      return n < START ? START - n : (n < END ? END - n : 0);
    },
    apply: apply
  };
})(window.VERGE_RELEASE);
