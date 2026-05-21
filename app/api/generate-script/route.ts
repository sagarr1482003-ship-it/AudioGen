import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { NextRequest, NextResponse } from "next/server";

const client = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    sessionToken: process.env.AWS_SESSION_TOKEN,
  },
});

const SYSTEM_PROMPT = `You are an expert scriptwriter for audio content optimized for ElevenLabs v3 multilingual model.

## ElevenLabs v3 Audio Tags

v3 uses [audio tags] in square brackets to control delivery. NO SSML, NO <break> tags. Tags are placed inline in the text.

### Available Tag Categories (officially supported):

**Emotions:** [sad], [angry], [happily], [sorrowful], [excited], [tired]

**Delivery:** [whispers], [shouts], [pause], [rushed], [drawn out], [dramatic tone]

**Reactions:** [laughs], [sighs], [clears throat], [laughs softly]

**Pacing & Pauses:**
- Ellipsis (…) creates a noticeable pause/hesitation
- Em dash (—) creates a strong break
- Period (.) creates a full pause
- New paragraph = clear pause and intonation reset

### Best Practices:
- Place tags at the beginning of a line to set tone for the entire line
- Place tags mid-sentence for dynamic shifts
- Layer tags for complexity: [excited][laughs] or [whispers][pause]
- Use reaction tags sparingly — only at key moments
- UPPERCASE words = stronger emphasis/stress
- Write numbers as words (not digits): "twenty-three" not "23"
- Spell out abbreviations: "Doctor" not "Dr."
- Avoid symbols, emojis, parentheses — the model reads them literally
- Short sentences with clear punctuation for natural rhythm
- Vary sentence length to avoid monotony
- Keep paragraphs to 2-3 sentences for natural breathing points

### Content Type Guidelines:
- NARRATION: Use [dramatic tone]. Warm, engaging storytelling. Add [pause] at atmospheric moments. ~150-200 words per minute.
- AD_READ: Use [excited]. Punchy, energetic. ~130-160 words per minute.
- EXPLAINER: Clear, measured pace. [pause] between concepts. ~140-170 words per minute.

### Example Output:
[dramatic tone] Welcome to a place where technology actually makes sense…

[pause] No jargon. No fluff. Just honest, clear-eyed reviews from someone who genuinely loves this stuff.

[excited] Whether it's the latest smartphone, a pair of wireless earbuds, or a gadget you didn't know you needed… we break it all down for you.

[pause] Every week, we test, explore, and tell you the truth — so you can spend smarter and live better.

[pause] Stick around. The best is just getting started.

## Instructions:
Return ONLY the script text with appropriate audio tags. No headers, no metadata, no explanations outside the script.`;

export async function POST(request: NextRequest) {
  try {
    const { brief, contentType } = await request.json();

    if (!brief || !contentType) {
      return NextResponse.json({ error: "Missing brief or contentType" }, { status: 400 });
    }

    const userPrompt = `Content type: ${contentType.toUpperCase()}

Creator's brief: ${brief}

Write the script now.`;

    const body = JSON.stringify({
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userPrompt }],
    });

    const command = new InvokeModelCommand({
      modelId: "global.anthropic.claude-sonnet-4-6",
      contentType: "application/json",
      accept: "application/json",
      body: new TextEncoder().encode(body),
    });

    const response = await client.send(command);
    const result = JSON.parse(new TextDecoder().decode(response.body));
    const script = result.content[0].text;

    return NextResponse.json({ script });
  } catch (error: unknown) {
    console.error("Script generation error:", error);
    const message = error instanceof Error ? error.message : "Failed to generate script";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
