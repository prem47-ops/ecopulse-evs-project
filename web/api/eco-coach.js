export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'POST') {
    return res.status(405).json({ reply: 'Method Not Allowed', shouldLog: false });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ reply: 'Missing GEMINI_API_KEY', shouldLog: false });
    }

    const { messages = [], attachment = null } = req.body || {};
    const latestText = messages[messages.length - 1]?.text || 'Analyze this item for 3R.';
    const hasAttachment = Boolean(attachment?.base64Data && attachment?.mimeType);
    const modelName = hasAttachment ? 'gemini-3.8-flash' : 'gemini-3.1-flash-lite';

    const prompt = `Reply concisely to the user. If an image/PDF is attached, say if it is Reusable, Recyclable, Compostable, or Landfill and estimate kg. Only set shouldLog=true if user asks to log/add it.
Return JSON: {"reply":"string","shouldLog":boolean,"extractedLog":{"transportMode":"walk_cycle","distanceKm":0,"electricityKwh":0,"dietType":"vegetarian","wasteKg":0,"recycledKg":0,"compostedKg":0}}
User: "${latestText}"`;

    const parts = [{ text: prompt }];
    if (hasAttachment) {
      parts.push({
        inlineData: {
          data: attachment.base64Data,
          mimeType: attachment.mimeType,
        },
      });
    }

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
            maxOutputTokens: 350,
          },
        }),
      }
    );

    const geminiData = await geminiRes.json();
    if (!geminiRes.ok) {
      return res.status(geminiRes.status).json({
        reply: geminiData.error?.message || `Gemini API HTTP ${geminiRes.status}`,
        shouldLog: false,
      });
    }

    const rawText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return res.status(200).json({
        reply: 'Model returned an empty response. Please try again.',
        shouldLog: false,
      });
    }

    const parsed = JSON.parse(rawText);
    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({
      reply: `Server error: ${err.message}`,
      shouldLog: false,
    });
  }
}