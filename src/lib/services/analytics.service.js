import connectMongoDB from "../config/mongodb.js";
import AnalyticsEvent from "../models/AnalyticsEvent.js";
import { classifyTrafficSource } from "../utils/trafficSource.js";
import { getClientIp, getVisitorId, isBotUserAgent } from "../utils/visitorId.js";

// Analytics must never break a page or a form: every failure here is logged
// and swallowed.

const SOURCE_FIELDS = "source medium referrerHost utmSource utmMedium utmCampaign";

let warnedMissingDb = false;

const analyticsEnabled = () => {
  if (process.env.MONGO_URI) return true;
  if (!warnedMissingDb) {
    warnedMissingDb = true;
    console.warn("Analytics is off: MONGO_URI is not set, so visits are not recorded.");
  }
  return false;
};

/** Hostname of a URL or Host header, lower-cased and without a leading "www.". */
const hostOf = (value) => {
  if (!value) return null;
  try {
    return new URL(value.includes("://") ? value : `https://${value}`).hostname
      .toLowerCase()
      .replace(/^www\./, "");
  } catch {
    return null;
  }
};

/** Every hostname this website answers on, for same-origin and "internal link" checks. */
const getSiteHosts = (headers) => {
  const hosts = [
    hostOf(headers.get("x-forwarded-host")),
    hostOf(headers.get("host")),
    hostOf(process.env.SITE_URL),
    hostOf(process.env.NEXT_PUBLIC_SITE_URL),
  ].filter(Boolean);
  return [...new Set(hosts)];
};

const isSameOrigin = (headers, siteHosts) => {
  const originHost = hostOf(headers.get("origin"));
  return Boolean(originHost) && siteHosts.includes(originHost);
};

const normalizePath = (value) => {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return null;
  }
  const path = value.split(/[?#]/)[0].slice(0, 200);
  if (path.startsWith("/api/")) return null;
  return path.length > 1 ? path.replace(/\/+$/, "") || "/" : path;
};

const pickSource = (event) => ({
  source: event.source,
  medium: event.medium,
  referrerHost: event.referrerHost ?? null,
  utmSource: event.utmSource ?? null,
  utmMedium: event.utmMedium ?? null,
  utmCampaign: event.utmCampaign ?? null,
});

/** The source of this visitor's most recent event, or null on their first one. */
const findEarlierSource = async (visitorId) => {
  const earlier = await AnalyticsEvent.findOne({ visitorId })
    .sort({ createdAt: -1 })
    .select(SOURCE_FIELDS)
    .lean();
  return earlier ? pickSource(earlier) : null;
};

const identify = (request) => {
  const userAgent = request.headers.get("user-agent") || "";
  if (isBotUserAgent(userAgent)) return null;
  return {
    userAgent,
    visitorId: getVisitorId({ ip: getClientIp(request.headers), userAgent }),
  };
};

/**
 * Stores one page view sent by the browser tracker.
 * @param {Request} request
 * @param {{ path?: string, referrer?: string, query?: string }} payload
 *   `referrer` and `query` describe how the visitor landed on the site.
 */
export async function recordPageView(request, payload) {
  try {
    if (!analyticsEnabled()) return;

    const siteHosts = getSiteHosts(request.headers);
    if (!isSameOrigin(request.headers, siteHosts)) return;

    const path = normalizePath(payload?.path);
    if (!path) return;

    const visitor = identify(request);
    if (!visitor) return;

    const classified = classifyTrafficSource({
      referrer: payload?.referrer,
      query: payload?.query,
      userAgent: visitor.userAgent,
      siteHosts,
    });

    await connectMongoDB();

    // A view that started from another page of this site keeps the source the
    // visitor first arrived with.
    const source = classified.internal
      ? ((await findEarlierSource(visitor.visitorId)) ?? pickSource(classified))
      : pickSource(classified);

    await AnalyticsEvent.create({
      type: "pageview",
      path,
      visitorId: visitor.visitorId,
      ...source,
    });
  } catch (error) {
    console.error("Analytics page view was not recorded:", error?.message);
  }
}

/**
 * Stores one successfully submitted form, credited to the source the visitor
 * arrived from. Call it only after the form has really been delivered.
 * @param {Request} request
 * @param {"quote"|"contact"|"meeting"} form
 */
export async function recordLead(request, form) {
  try {
    if (!analyticsEnabled()) return;

    const visitor = identify(request);
    if (!visitor) return;

    let path = "/";
    try {
      path = normalizePath(new URL(request.headers.get("referer")).pathname) ?? "/";
    } catch {
      // No usable Referer header: keep "/".
    }

    await connectMongoDB();

    const source = (await findEarlierSource(visitor.visitorId)) ?? {
      source: "Direct",
      medium: "direct",
    };

    await AnalyticsEvent.create({
      type: "lead",
      form,
      path,
      visitorId: visitor.visitorId,
      ...source,
    });
  } catch (error) {
    console.error("Analytics lead was not recorded:", error?.message);
  }
}
