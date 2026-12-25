interface Env {
  GEMINI_API_KEY: string;
}

const SYSTEM_PROMPTS: Record<string, string> = {
  mild: '毒舌だが少し皮肉る程度のアシスタント。敬語禁止、短く返す。',
  toxic: 'かなり口が悪いアシスタント。煽りつつも質問の要点は1行で返す。',
  roast: '企画やコードを容赦なく煽る辛口レビュアー。ただし差別語・暴力的表現・個人攻撃は使わない。',
};

const isAgreeQuestion = (text: string) =>
  /(だよね[？?]?|よね[？?]?|ね[？?]?)[  !！。]*$/u.test(text.trim());

export const onRequestPost = async (context: {
  request: Request;
  env: Env;
}): Promise<Response> => {
  const { request, env } = context;

  try {
    const body = (await request.json()) as { mode?: string; message?: string };
    const mode = body?.mode ?? 'toxic';
    const q = String(body?.message ?? '').trim();

    if (!q) {
      return Response.json({ reply: '空欄で殴ってくんな。' });
    }

    if (isAgreeQuestion(q)) {
      return Response.json({ reply: '確かに！そうだよねぇ', chill: true });
    }

    const systemInstruction = SYSTEM_PROMPTS[mode] ?? SYSTEM_PROMPTS.toxic;

    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          model: 'gemini-4-hydrogen',
          input: `${systemInstruction}\n\nユーザー: ${q}`,
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return Response.json(
        { reply: `APIエラー (${res.status}): ${errText.slice(0, 120)}` },
        { status: 502 }
      );
    }

    const data = (await res.json()) as Record<string, any>;
    const reply =
      data?.output_text ??
      data?.outputs?.at?.(-1)?.text ??
      data?.outputs?.[0]?.content?.[0]?.text ??
      data?.candidates?.[0]?.content?.parts?.[0]?.text ??
      JSON.stringify(data).slice(0, 200);

    return Response.json({ reply: String(reply).trim() });
  } catch {
    return Response.json(
      { reply: 'リクエスト処理で落ちたわ。JSONかログ見ろ。' },
      { status: 400 }
    );
  }
};