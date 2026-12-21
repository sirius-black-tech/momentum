const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface PlanItem {
  title: string;
  bucket: string;
  minutes: number;
  reason: string;
}

function extractJsonArray(text: string): PlanItem[] | null {
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) return null;
  try {
    const arr = JSON.parse(match[0]);
    if (!Array.isArray(arr)) return null;
    return arr
      .filter((x) => x && typeof x.title === "string")
      .slice(0, 8)
      .map((x) => ({
        title: String(x.title).slice(0, 120),
        bucket: ["college", "dsa", "projects"].includes(x.bucket) ? x.bucket : "college",
        minutes: Math.min(240, Math.max(10, Number(x.minutes) || 30)),
        reason: String(x.reason ?? "").slice(0, 100),
      }));
  } catch {
    return null;
  }
}

async function callGemini(key: string, prompt: string): Promise<string | null> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.4 },
      }),
    }
  );
  if (!res.ok) return null;
  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
}

async function callOpenAi(key: string, prompt: string): Promise<string | null> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content:
            'You are a study planning assistant for an engineering student. Reply ONLY with a JSON array like [{"title":"...","bucket":"college|dsa|projects","minutes":30,"reason":"..."}]. Max 8 items. Buckets: college (sem exam prep), dsa (practice), projects (personal projects).',
        },
        { role: "user", content: prompt },
      ],
      temperature: 0.4,
    }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data?.choices?.[0]?.message?.content ?? null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { prompt } = await req.json();
    if (!prompt || typeof prompt !== "string") {
      return new Response(JSON.stringify({ error: "Missing prompt" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const geminiKey = Deno.env.get("GEMINI_API_KEY");
    const openAiKey = Deno.env.get("OPENAI_API_KEY");

    let text: string | null = null;
    let provider: string | null = null;

    if (geminiKey) {
      text = await callGemini(geminiKey, prompt);
      provider = "gemini";
    }
    if (!text && openAiKey) {
      text = await callOpenAi(openAiKey, prompt);
      provider = "openai";
    }

    if (!text) {
      return new Response(
        JSON.stringify({
          error: "no_server_key",
          hint: "Add GEMINI_API_KEY or OPENAI_API_KEY in the project secrets, or provide your own key in app Settings.",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const plan = extractJsonArray(text);
    if (!plan) {
      return new Response(JSON.stringify({ error: "bad_ai_response", provider }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ plan, provider }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: "server_error", message: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
