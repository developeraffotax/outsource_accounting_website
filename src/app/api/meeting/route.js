import { NextResponse } from "next/server";
import meetingService from "../../../lib/controllers/meeting.controller";
import { recordLead } from "@/lib/services/analytics.service";

export async function POST(request) {
  try {
    const response = await meetingService(request);
    if (response.status === 200) await recordLead(request, "meeting");
    return response;
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to process meeting request" },
      { status: 500 }
    );
  }
}
