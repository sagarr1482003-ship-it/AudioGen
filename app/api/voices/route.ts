import { NextResponse } from "next/server";

export async function GET() {
  try {
    const response = await fetch("https://api.elevenlabs.io/v1/voices", {
      headers: {
        "xi-api-key": process.env.ELEVENLABS_API_KEY!,
      },
      next: { revalidate: 300 },
    });

    if (!response.ok) {
      throw new Error(`ElevenLabs API error: ${response.status}`);
    }

    const data = await response.json();
    const voices = data.voices.map((v: { voice_id: string; name: string; labels?: Record<string, string> }) => ({
      voice_id: v.voice_id,
      name: v.name,
      accent: v.labels?.accent || "",
    }));

    return NextResponse.json({ voices });
  } catch (error: unknown) {
    console.error("Voices fetch error:", error);
    const message = error instanceof Error ? error.message : "Failed to fetch voices";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
