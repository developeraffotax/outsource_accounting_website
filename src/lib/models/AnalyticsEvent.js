import mongoose from "mongoose";

// One document per page view or submitted form. The admin panel reads this
// collection for its Analytics page, so keep field names in step with
// server/models/AnalyticsEvent.model.ts in the admin repo.
const analyticsEventSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["pageview", "lead"], required: true },
    // Which form was submitted; null for page views.
    form: { type: String, enum: ["quote", "contact", "meeting"], default: null },
    path: { type: String, default: "/", trim: true },
    visitorId: { type: String, required: true },
    source: { type: String, default: "Direct", trim: true },
    medium: { type: String, default: "direct", trim: true },
    referrerHost: { type: String, default: null },
    utmSource: { type: String, default: null },
    utmMedium: { type: String, default: null },
    utmCampaign: { type: String, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "analytics_events", versionKey: false },
);

analyticsEventSchema.index({ createdAt: -1, type: 1 });
analyticsEventSchema.index({ visitorId: 1, createdAt: -1 });

const AnalyticsEvent =
  mongoose.models.AnalyticsEvent ||
  mongoose.model("AnalyticsEvent", analyticsEventSchema);

export default AnalyticsEvent;
