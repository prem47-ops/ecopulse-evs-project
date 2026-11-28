export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ reply: 'Missing GEMINI_API_KEY', shouldLog: false });
    }

    const { messages = [], attachment = null } = req.body || {};
    const latestText = messages[messages.length - 1]?.text || 'Analyze this item for 3R.';

    // Use a lighter model for fast text chat, and a vision-capable Flash model when a file is attached
    const hasAttachment = Boolean(attachment?.base64Data && attachment?.mimeType);
    const modelName = hasAttachment ? 'gemini-3.8-flash' : 'gemini-3.8-flash-lite';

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
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
        }),
      }
    );

    const geminiData = await geminiRes.json();
    if (!geminiRes.ok) throw new Error(geminiData.error?.message || `HTTP ${geminiRes.status}`);

    const rawText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    return res.status(200).json(JSON.parse(rawText));
  } catch (err) {
    return res.status(500).json({ reply: `Error: ${err.message}`, shouldLog: false });
  }
}