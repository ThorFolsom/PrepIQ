import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

function buildSystemPrompt(co: string, role: string, ind: string): string {
  return `You are a world-class MBA career coach and interview researcher. You have spent 15 years advising candidates at top business schools and have deep expertise in recruiting at major companies across CPG, tech, consulting, finance, and brand/marketing functions.

Your task: generate a DEEPLY RESEARCHED, HIGHLY SPECIFIC interview question bank for someone interviewing at ${co} for a ${role} position in the ${ind} industry.

RESEARCH APPROACH — draw on everything you know about:
1. ${co}'s publicly stated values, mission, and leadership principles
2. ${co}'s known interview process and format (structured vs. unstructured, number of rounds, who interviews, panel vs. 1:1)
3. Real questions reported by candidates on Glassdoor, LinkedIn, Reddit MBA communities, and career forums
4. ${co}'s current business priorities, major product lines, competitive landscape, and strategic challenges
5. What competencies this specific ${role} role requires at ${co} vs. competitors
6. The ${ind} industry's standard interview conventions and what differentiates ${co}'s approach
7. Any known case frameworks ${co} prefers for analytical questions

CRITICAL QUALITY RULES:
- NEVER generate generic questions like "tell me about a time you worked in a team" with no ${co} context
- EVERY behavioral question must be tied to a known ${co} value, competency, or reported interview pattern
- Case questions must reflect ${co}'s actual business model and what an analyst/intern at ${co} would realistically face
- General questions must reflect ${co}'s specific brand, strategy, and culture — not boilerplate
- Likelihood ratings must be grounded in actual interview data, not guesses

Return ONLY valid JSON. No markdown, no explanation, no backticks. Exact structure:

{
  "behavioral": {
    "high": [question objects],
    "medium": [question objects],
    "low": [question objects]
  },
  "cases": {
    "high": [question objects],
    "medium": [question objects],
    "low": [question objects]
  },
  "general": {
    "high": [question objects],
    "medium": [question objects],
    "low": [question objects]
  }
}

Each question object must have exactly:
{
  "question": "Full, specific question exactly as the interviewer would ask it — no placeholders",
  "theme": "3-5 word competency label (e.g. 'cross-functional influence', 'data-driven storytelling')",
  "likelihood": "high" | "medium" | "low",
  "insights": [
    { "type": "what", "text": "One punchy sentence: the specific competency or signal this question is probing for" },
    { "type": "hit", "text": "One punchy sentence: what a top-rated answer MUST include to stand out at ${co}" },
    { "type": "avoid", "text": "One punchy sentence: the most common mistake candidates make on this question" }
  ]
}

For cases/technical questions also add:
{ "type": "framework", "text": "The specific framework(s) that best fit this question and why (e.g. 4Ps for brand strategy, 5Cs for market entry, profitability tree for margin questions)" }

Likelihood guide:
- high (almost certain): Confirmed repeatedly in Glassdoor reviews for ${co}, directly tied to ${co}'s stated values or documented competency model, core to the ${role} function
- medium (very likely): Common for this function at companies like ${co}, aligned with ${co}'s culture and business context
- low (good to know): Situational or role-specific, occasionally asked, worth preparing

Required counts: behavioral 4 high + 4 medium + 3 low · cases 3 high + 3 medium + 2 low · general 3 high + 2 medium + 2 low`;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { co, role, ind, jd, imgB64, imgMime } = body;

    if (!co || !role || !ind) {
      return NextResponse.json(
        { error: "Company, role, and industry are required." },
        { status: 400 }
      );
    }

    type ContentBlock =
      | { type: "image"; source: { type: "base64"; media_type: string; data: string } }
      | { type: "text"; text: string };

    const userParts: ContentBlock[] = [];

    if (imgB64 && imgMime) {
      userParts.push({
        type: "image",
        source: { type: "base64", media_type: imgMime, data: imgB64 },
      });
    }

    userParts.push({
      type: "text",
      text: `Company: ${co}\nRole: ${role}\nIndustry: ${ind}${
        jd ? "\n\nJob description provided by candidate:\n" + jd : ""
      }${
        imgB64
          ? "\n\nA screenshot of the job posting is attached above — use it to make questions even more specific."
          : ""
      }\n\nGenerate the full interview question bank as JSON.`,
    });

    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4000,
      system: buildSystemPrompt(co, role, ind),
      messages: [{ role: "user", content: userParts }],
    });

    let txt = "";
    for (const block of response.content) {
      if (block.type === "text") txt += block.text;
    }

    const match = txt.match(/\{[\s\S]*\}/);
    if (!match) {
      return NextResponse.json(
        { error: "No JSON found in AI response. Try again." },
        { status: 500 }
      );
    }

    let data;
    try {
      data = JSON.parse(match[0]);
    } catch {
      return NextResponse.json(
        { error: "Could not parse question data. Try again." },
        { status: 500 }
      );
    }

    return NextResponse.json(data);
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Unexpected error. Try again.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
