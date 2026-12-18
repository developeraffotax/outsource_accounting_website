// Works out where a visit came from: UTM tags first, then ad click ids, then
// the referrer, then the in-app browser. Pure functions, no I/O.

const MEDIUM = {
  search: "search",
  social: "social",
  paid: "paid",
  email: "email",
  ai: "ai",
  referral: "referral",
  campaign: "campaign",
  direct: "direct",
};

const DIRECT = { source: "Direct", medium: MEDIUM.direct };

// Referrer hosts, most specific first. `host` matches the host itself and any
// subdomain of it.
const HOST_RULES = [
  { host: "mail.google.com", source: "Gmail", medium: MEDIUM.email },
  { host: "gemini.google.com", source: "Gemini", medium: MEDIUM.ai },
  { host: "googleadservices.com", source: "Google", medium: MEDIUM.paid },
  { host: "doubleclick.net", source: "Google", medium: MEDIUM.paid },
  { host: "googlesyndication.com", source: "Google", medium: MEDIUM.paid },
  { host: "mail.yahoo.com", source: "Yahoo Mail", medium: MEDIUM.email },
  { host: "outlook.live.com", source: "Outlook", medium: MEDIUM.email },
  { host: "outlook.office.com", source: "Outlook", medium: MEDIUM.email },
  { host: "outlook.office365.com", source: "Outlook", medium: MEDIUM.email },
  { host: "copilot.microsoft.com", source: "Copilot", medium: MEDIUM.ai },
  { host: "chatgpt.com", source: "ChatGPT", medium: MEDIUM.ai },
  { host: "openai.com", source: "ChatGPT", medium: MEDIUM.ai },
  { host: "perplexity.ai", source: "Perplexity", medium: MEDIUM.ai },
  { host: "claude.ai", source: "Claude", medium: MEDIUM.ai },
  { host: "bing.com", source: "Bing", medium: MEDIUM.search },
  { host: "duckduckgo.com", source: "DuckDuckGo", medium: MEDIUM.search },
  { host: "ecosia.org", source: "Ecosia", medium: MEDIUM.search },
  { host: "search.brave.com", source: "Brave Search", medium: MEDIUM.search },
  { host: "startpage.com", source: "Startpage", medium: MEDIUM.search },
  { host: "baidu.com", source: "Baidu", medium: MEDIUM.search },
  { host: "messenger.com", source: "Messenger", medium: MEDIUM.social },
  { host: "facebook.com", source: "Facebook", medium: MEDIUM.social },
  { host: "fb.com", source: "Facebook", medium: MEDIUM.social },
  { host: "fb.me", source: "Facebook", medium: MEDIUM.social },
  { host: "instagram.com", source: "Instagram", medium: MEDIUM.social },
  { host: "threads.net", source: "Threads", medium: MEDIUM.social },
  { host: "threads.com", source: "Threads", medium: MEDIUM.social },
  { host: "whatsapp.com", source: "WhatsApp", medium: MEDIUM.social },
  { host: "wa.me", source: "WhatsApp", medium: MEDIUM.social },
  { host: "t.me", source: "Telegram", medium: MEDIUM.social },
  { host: "telegram.org", source: "Telegram", medium: MEDIUM.social },
  { host: "t.co", source: "X (Twitter)", medium: MEDIUM.social },
  { host: "twitter.com", source: "X (Twitter)", medium: MEDIUM.social },
  { host: "x.com", source: "X (Twitter)", medium: MEDIUM.social },
  { host: "linkedin.com", source: "LinkedIn", medium: MEDIUM.social },
  { host: "lnkd.in", source: "LinkedIn", medium: MEDIUM.social },
  { host: "youtube.com", source: "YouTube", medium: MEDIUM.social },
  { host: "youtu.be", source: "YouTube", medium: MEDIUM.social },
  { host: "tiktok.com", source: "TikTok", medium: MEDIUM.social },
  { host: "reddit.com", source: "Reddit", medium: MEDIUM.social },
  { host: "snapchat.com", source: "Snapchat", medium: MEDIUM.social },
  { host: "quora.com", source: "Quora", medium: MEDIUM.social },
];

// Country domains (google.co.uk, uk.search.yahoo.com, pinterest.co.uk, …).
const HOST_PATTERNS = [
  { pattern: /(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/, source: "Google", medium: MEDIUM.search },
  { pattern: /(^|\.)yahoo\.[a-z]{2,3}(\.[a-z]{2})?$/, source: "Yahoo", medium: MEDIUM.search },
  { pattern: /(^|\.)yandex\.[a-z]{2,3}(\.[a-z]{2})?$/, source: "Yandex", medium: MEDIUM.search },
  { pattern: /(^|\.)pinterest\.[a-z]{2,3}(\.[a-z]{2})?$/, source: "Pinterest", medium: MEDIUM.social },
];

// Android apps report themselves as android-app://<package>/.
const ANDROID_APPS = {
  "com.google.android.googlequicksearchbox": { source: "Google", medium: MEDIUM.search },
  "com.google.android.gm": { source: "Gmail", medium: MEDIUM.email },
  "com.facebook.katana": { source: "Facebook", medium: MEDIUM.social },
  "com.facebook.lite": { source: "Facebook", medium: MEDIUM.social },
  "com.facebook.orca": { source: "Messenger", medium: MEDIUM.social },
  "com.instagram.android": { source: "Instagram", medium: MEDIUM.social },
  "com.whatsapp": { source: "WhatsApp", medium: MEDIUM.social },
  "com.whatsapp.w4b": { source: "WhatsApp", medium: MEDIUM.social },
  "org.telegram.messenger": { source: "Telegram", medium: MEDIUM.social },
  "com.linkedin.android": { source: "LinkedIn", medium: MEDIUM.social },
  "com.twitter.android": { source: "X (Twitter)", medium: MEDIUM.social },
  "com.zhiliaoapp.musically": { source: "TikTok", medium: MEDIUM.social },
  "com.google.android.youtube": { source: "YouTube", medium: MEDIUM.social },
  "com.pinterest": { source: "Pinterest", medium: MEDIUM.social },
  "com.reddit.frontpage": { source: "Reddit", medium: MEDIUM.social },
  "com.snapchat.android": { source: "Snapchat", medium: MEDIUM.social },
};

// Ad platforms append these to the landing URL. fbclid is absent on purpose:
// Facebook adds it to every outbound link, paid or not.
const PAID_CLICK_IDS = [
  { params: ["gclid", "gbraid", "wbraid"], source: "Google" },
  { params: ["msclkid"], source: "Bing" },
  { params: ["ttclid"], source: "TikTok" },
  { params: ["li_fat_id"], source: "LinkedIn" },
  { params: ["twclid"], source: "X (Twitter)" },
];

// Apps that open links in their own browser and send no referrer.
const IN_APP_BROWSERS = [
  { pattern: /Instagram/i, source: "Instagram", medium: MEDIUM.social },
  { pattern: /FBAN|FBAV|FB_IAB|FBIOS/i, source: "Facebook", medium: MEDIUM.social },
  { pattern: /WhatsApp/i, source: "WhatsApp", medium: MEDIUM.social },
  { pattern: /LinkedInApp/i, source: "LinkedIn", medium: MEDIUM.social },
  { pattern: /musical_ly|BytedanceWebview|TikTok/i, source: "TikTok", medium: MEDIUM.social },
  { pattern: /Twitter/i, source: "X (Twitter)", medium: MEDIUM.social },
  { pattern: /Snapchat/i, source: "Snapchat", medium: MEDIUM.social },
  { pattern: /Pinterest/i, source: "Pinterest", medium: MEDIUM.social },
  { pattern: /Telegram/i, source: "Telegram", medium: MEDIUM.social },
];

// What people type into utm_source, mapped to the names used above.
const UTM_SOURCE_ALIASES = {
  google: { source: "Google", medium: MEDIUM.search },
  adwords: { source: "Google", medium: MEDIUM.paid },
  googleads: { source: "Google", medium: MEDIUM.paid },
  "google-ads": { source: "Google", medium: MEDIUM.paid },
  google_ads: { source: "Google", medium: MEDIUM.paid },
  gmb: { source: "Google Business Profile", medium: MEDIUM.search },
  "google-business": { source: "Google Business Profile", medium: MEDIUM.search },
  bing: { source: "Bing", medium: MEDIUM.search },
  facebook: { source: "Facebook", medium: MEDIUM.social },
  fb: { source: "Facebook", medium: MEDIUM.social },
  meta: { source: "Facebook", medium: MEDIUM.social },
  instagram: { source: "Instagram", medium: MEDIUM.social },
  ig: { source: "Instagram", medium: MEDIUM.social },
  whatsapp: { source: "WhatsApp", medium: MEDIUM.social },
  wa: { source: "WhatsApp", medium: MEDIUM.social },
  messenger: { source: "Messenger", medium: MEDIUM.social },
  telegram: { source: "Telegram", medium: MEDIUM.social },
  twitter: { source: "X (Twitter)", medium: MEDIUM.social },
  x: { source: "X (Twitter)", medium: MEDIUM.social },
  linkedin: { source: "LinkedIn", medium: MEDIUM.social },
  youtube: { source: "YouTube", medium: MEDIUM.social },
  tiktok: { source: "TikTok", medium: MEDIUM.social },
  pinterest: { source: "Pinterest", medium: MEDIUM.social },
  reddit: { source: "Reddit", medium: MEDIUM.social },
  chatgpt: { source: "ChatGPT", medium: MEDIUM.ai },
  email: { source: "Email", medium: MEDIUM.email },
  newsletter: { source: "Newsletter", medium: MEDIUM.email },
  gmail: { source: "Gmail", medium: MEDIUM.email },
};

const UTM_MEDIUMS = [
  { pattern: /^(cpc|ppc|cpm|cpv|paid.*|ads?|display|banner|retargeting|remarketing)$/, medium: MEDIUM.paid },
  { pattern: /^(e-?mail|newsletter)$/, medium: MEDIUM.email },
  { pattern: /^(social.*|sm)$/, medium: MEDIUM.social },
  { pattern: /^(organic|search|seo)$/, medium: MEDIUM.search },
  { pattern: /^(referral|partner|affiliate)$/, medium: MEDIUM.referral },
];

// The visitor left for a payment or verification step and came back: that is
// still the same visit, not a new source.
const PASS_THROUGH_HOSTS = ["stripe.com", "challenges.cloudflare.com"];

const clean = (value, max = 120) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

const hostMatches = (host, candidate) =>
  host === candidate || host.endsWith(`.${candidate}`);

const stripWww = (host) => host.replace(/^www\./, "");

const parseReferrer = (referrer) => {
  const value = clean(referrer, 2000);
  if (!value) return null;
  try {
    const url = new URL(value);
    return { protocol: url.protocol, host: url.hostname.toLowerCase() };
  } catch {
    return null;
  }
};

const parseQuery = (query) => {
  const value = clean(query, 2000);
  try {
    return new URLSearchParams(value.startsWith("?") ? value.slice(1) : value);
  } catch {
    return new URLSearchParams();
  }
};

// "Google" + paid reads better as its own row than as a medium column.
const withPaidName = (entry) =>
  entry.medium === MEDIUM.paid && !/ Ads$/.test(entry.source)
    ? { ...entry, source: `${entry.source} Ads` }
    : entry;

const fromReferrerHost = (host) => {
  const rule = HOST_RULES.find((r) => hostMatches(host, r.host));
  if (rule) return { source: rule.source, medium: rule.medium };

  const pattern = HOST_PATTERNS.find((p) => p.pattern.test(host));
  if (pattern) return { source: pattern.source, medium: pattern.medium };

  return { source: stripWww(host), medium: MEDIUM.referral };
};

const fromUtm = (utmSource, utmMedium) => {
  const key = utmSource.toLowerCase();
  const known =
    UTM_SOURCE_ALIASES[key] ??
    // utm_source=facebook.com and similar.
    (key.includes(".") ? fromReferrerHost(stripWww(key)) : null);

  const mediumKey = utmMedium.toLowerCase();
  const explicit = UTM_MEDIUMS.find((m) => m.pattern.test(mediumKey))?.medium;

  return {
    source: known?.source ?? utmSource,
    medium: explicit ?? known?.medium ?? MEDIUM.campaign,
  };
};

/**
 * @param {object} input
 * @param {string} [input.referrer]  document.referrer of the landing page
 * @param {string} [input.query]     location.search of the landing page
 * @param {string} [input.userAgent]
 * @param {string[]} [input.siteHosts] hosts that count as this website
 * @returns {{ source: string, medium: string, referrerHost: string|null,
 *   utmSource: string|null, utmMedium: string|null, utmCampaign: string|null,
 *   internal: boolean }}
 *   `internal` means the visit carries no source of its own (it came from
 *   another page of this site), so the caller should reuse the visitor's
 *   earlier source.
 */
export function classifyTrafficSource({
  referrer = "",
  query = "",
  userAgent = "",
  siteHosts = [],
} = {}) {
  const params = parseQuery(query);
  const utmSource = clean(params.get("utm_source"));
  const utmMedium = clean(params.get("utm_medium"));
  const utmCampaign = clean(params.get("utm_campaign"));

  const ref = parseReferrer(referrer);
  const ownHosts = siteHosts.map((h) => stripWww(String(h).toLowerCase()));
  const refHost = ref ? stripWww(ref.host) : "";
  const isAndroidApp = ref?.protocol === "android-app:";

  const isInternal =
    Boolean(refHost) &&
    !isAndroidApp &&
    (ownHosts.includes(refHost) ||
      PASS_THROUGH_HOSTS.some((h) => hostMatches(refHost, h)));

  const base = {
    referrerHost: refHost && !isInternal ? refHost : null,
    utmSource: utmSource || null,
    utmMedium: utmMedium || null,
    utmCampaign: utmCampaign || null,
    internal: false,
  };

  if (utmSource) {
    return { ...base, ...withPaidName(fromUtm(utmSource, utmMedium)) };
  }

  const clickId = PAID_CLICK_IDS.find((c) => c.params.some((p) => params.has(p)));
  if (clickId) {
    return { ...base, ...withPaidName({ source: clickId.source, medium: MEDIUM.paid }) };
  }

  if (isInternal) {
    return { ...base, ...DIRECT, internal: true };
  }

  if (isAndroidApp) {
    const app = ANDROID_APPS[ref.host];
    if (app) return { ...base, ...app };
    return { ...base, source: ref.host, medium: MEDIUM.referral };
  }

  if (refHost) {
    return { ...base, ...withPaidName(fromReferrerHost(refHost)) };
  }

  const inApp = IN_APP_BROWSERS.find((b) => b.pattern.test(userAgent));
  if (inApp) {
    return { ...base, source: inApp.source, medium: inApp.medium };
  }

  if (params.has("fbclid")) {
    return { ...base, source: "Facebook", medium: MEDIUM.social };
  }

  return { ...base, ...DIRECT };
}
