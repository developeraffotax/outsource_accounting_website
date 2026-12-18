import { NextResponse } from "next/server";
import { processContactTwoRequest } from "@/lib/controllers/contacttwo.controller";
import { recordLead } from "@/lib/services/analytics.service";

export async function POST(request) {
  try {
    const body = await request.json();
    const result = await processContactTwoRequest(body);
    if (result.delivered) await recordLead(request, "contact");
    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    console.error("Contact form error:", {
      message: error?.message,
      code: error?.code,
      statusCode: error?.statusCode,
      causeMessage: error?.cause?.message,
    });

    const status = error?.statusCode || 500;
    const message =
      status >= 400 && status < 500
        ? error?.message || "Request failed"
        : error?.code === "MAIL_DELIVERY_FAILED"
          ? "Failed to deliver email"
          : "Failed to send message";

    return NextResponse.json(
      {
        error: message,
        code: error?.code || "INTERNAL_ERROR",
      },
      { status },
    );
  }
}
