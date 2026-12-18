import crypto from "node:crypto";

// Days are counted in UK time, matching the admin dashboard's default.
const VISITOR_DAY_TIMEZONE = "Europe/London";

const BOT_PATTERN =
  /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|preview|scrape|phantom|puppeteer|playwright|selenium|python|curl|wget|axios|node-fetch|go-http-client|okhttp|httpclient/i;

export const isBotUserAgent = (userAgent) =>
  !userAgent || BOT_PATTERN.test(userAgent);

/** First address in X-Forwarded-For, which is the visitor behind any proxies. */
export const getClientIp = (headers) => {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0].trim();
    if (first) return first;
  }
  return headers.get("x-real-ip") || headers.get("cf-connecting-ip") || "unknown";
};

const dayKey = (date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: VISITOR_DAY_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

/**
 * Anonymous visitor id: a keyed hash of IP + browser + today's date. It needs
 * no cookie, the IP itself is never stored, and because the date is part of
 * the hash the same person gets a new id every day.
 */
export const getVisitorId = ({ ip, userAgent, date = new Date() }) => {
  const secret =
    process.env.ANALYTICS_SALT ||
    process.env.REVALIDATION_TOKEN ||
    "outsource-accounting-analytics";

  return crypto
    .createHmac("sha256", secret)
    .update(`${dayKey(date)}|${ip}|${userAgent}`)
    .digest("hex")
    .slice(0, 32);
};
