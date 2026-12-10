/* =========================================================
   VERGE_RELEASE — Single source of truth across every page.
   Verified against Pricing.swift, TrialStore.swift, appcast.xml,
   and index.html JSON-LD by Scripts/check-price-parity.sh.
   ========================================================= */
window.VERGE_RELEASE = {
  version:          '2.0',
  releaseDate:      '2026-08-30',
  minOS:            'macOS 26+',
  dmgSize:          '~3.2 MB',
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
  /* Populate before 21 Dec 2026 once Polar Checkout Link and Customer Portal slug are live. */
  polarCheckoutURL: '',
  portalURL:        '',
  supportEmail:     'support@ontheverge.app'
};
