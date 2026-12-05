import { NextRequest, NextResponse } from "next/server";
import { buildHybridStudyGuide } from "@/lib/quizbowl-engine";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const query = (body.query || "").trim();
    const apiKey = (body.apiKey || "").trim();

    if (!query) {
      return NextResponse.json(
        { error: "Please enter a topic, person, place, or work to study." },
        { status: 400 }
      );
    }

    const guide = await buildHybridStudyGuide(query, apiKey || undefined);
    return NextResponse.json(guide);
  } catch (err: any) {
    console.error("Error generating study guide:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to generate study guide" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("q")?.trim() || "";
  if (!query) {
    return NextResponse.json({ error: "Missing ?q= parameter" }, { status: 400 });
  }
  try {
    const guide = await buildHybridStudyGuide(query);
    return NextResponse.json(guide);
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to generate study guide" },
      { status: 500 }
    );
  }
}
