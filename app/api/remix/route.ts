import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function POST(req: NextRequest) {
  try {
    const { theme, co, role } = await req.json();

    if (!theme || !co || !role) {
      return NextResponse.json(
        { error: "theme, co, and role are required." },
        { status: 400 }
      );
    }

    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 150,
      messages: [
        {
          role: "user",
          content: `You are an interview coach. Rewrite this interview question for a ${role} role at ${co}. Keep the same underlying competency but use completely different wording, scenario, or framing so the candidate must think rather than pattern-match. Return ONLY the new question — no quotes, no explanation.\n\nOriginal theme: "${theme}"`,
        },
      ],
    });

    const text =
      response.content.find((b) => b.type === "text")?.text?.trim() ?? "";

    return NextResponse.json({ question: text });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Remix failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
