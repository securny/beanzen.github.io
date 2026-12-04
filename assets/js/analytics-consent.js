const counterId = 114883719;
const consentKey = 'beanzen-analytics-consent';
const banner = document.getElementById('analytics-consent');
const settings = document.getElementById('analytics-settings-controls');
const allow = settings?.querySelector('[data-analytics-choice="allow"]');
const decline = settings?.querySelector('[data-analytics-choice="decline"]');
let consent = readConsent();
let scriptRequested = false;
let scriptLoaded = false;
let counterActive = false;

function readConsent() {
  try {
    return localStorage.getItem(consentKey);
  } catch {
    return null;
  }
}

function updateCounter() {
  if (consent !== 'allow') {
    if (counterActive) {
      window.ym(counterId, 'destruct');
      counterActive = false;
    }
    return;
  }

  if (scriptLoaded && !counterActive) {
    window.ym(counterId, 'init', {
      ssr: true,
      clickmap: true,
      ecommerce: 'dataLayer',
      referrer: document.referrer,
      url: location.href,
      accurateTrackBounce: true,
      trackLinks: true,
      webvisor: false,
      disableYtm: true
    });
    counterActive = true;
  } else if (!scriptRequested) {
    scriptRequested = true;
    window.ym = function () {
      (window.ym.a ||= []).push(arguments);
    };
    window.ym.l = Date.now();
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://mc.yandex.ru/metrika/tag.js?id=${counterId}`;
    script.addEventListener('load', () => {
      scriptLoaded = true;
      updateCounter();
    }, { once: true });
    document.head.append(script);
  }
}

function updateConsent() {
  const accepted = consent === 'allow';
  banner.hidden = accepted || consent === 'decline';
  if (settings) {
    settings.hidden = false;
    allow.hidden = accepted;
    decline.hidden = !accepted;
  }
  updateCounter();
}

document.addEventListener('click', (event) => {
  const choice = event.target.closest('[data-analytics-choice]');
  if (!choice) return;

  consent = choice.dataset.analyticsChoice;
  try {
    localStorage.setItem(consentKey, consent);
  } catch {
    // The explicit choice still applies on this page.
  }
  updateConsent();

  if (settings?.contains(choice)) {
    (consent === 'allow' ? decline : allow).focus();
  } else if (document.activeElement === choice) {
    document.getElementById('main').focus({ preventScroll: true });
  }
});

window.addEventListener('storage', (event) => {
  if (event.key === consentKey || event.key === null) {
    consent = readConsent();
    updateConsent();
  }
});

window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    consent = readConsent();
    updateConsent();
  }
});

updateConsent();
