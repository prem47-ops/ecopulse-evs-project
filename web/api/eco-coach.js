export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({
        reply: 'Server config error: GEMINI_API_KEY is missing in Vercel Environment Variables.',
        shouldLog: false,
      });
    }

    const { messages = [], context = {}, attachment = null } = req.body || {};
    const latestUserMsg = messages[messages.length - 1]?.text || '';

    const systemInstruction = `You are EcoPulse AI for MIT Academy of Engineering (MITAOE), Alandi, Pune.
You help students identify whether uploaded items/products/bills are Reusable, Recyclable, Compostable, or Landfill waste under the 3R framework, log daily emissions, and answer questions concisely.

Current user state: ${JSON.stringify(context)}

Rules:
1. If an image or PDF is uploaded:
   - Identify the item/material and explain whether it is REUSABLE, RECYCLABLE, or COMPOSTABLE, estimate its weight in kg, and give a practical 3R tip.
   - Set "shouldLog": true ONLY if the user asks to log/add it ("add to my daily log", "log this", "save this") OR states they used/recycled it today. Otherwise set "shouldLog": false.
2. Return ONLY valid JSON matching this schema:
{
  "reply": "Clear, helpful response",
  "shouldLog": boolean,
  "extractedLog": {
    "transportMode": "walk_cycle" | "metro_bus" | "two_wheeler" | "car_petrol",
    "distanceKm": number,
    "electricityKwh": number,
    "dietType": "vegan" | "vegetarian" | "mixed" | "heavy_meat",
    "wasteKg": number,
    "recycledKg": number,
    "compostedKg": number
  }
}
Keep existing values from Current user state for any field not mentioned.`;

    const parts = [
      {
        text: `${systemInstruction}\n\nUser message: "${latestUserMsg || 'Analyze this uploaded item for 3R reusability/recycling.'
          }"`,
      },
    ];

    if (attachment?.base64Data && attachment?.mimeType) {
      parts.push({
        inlineData: {
          data: attachment.base64Data,
          mimeType: attachment.mimeType,
        },
      });
    }

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
          },
        }),
      }
    );

    const geminiData = await geminiRes.json();
    if (!geminiRes.ok) {
      throw new Error(geminiData.error?.message || `Gemini API HTTP ${geminiRes.status}`);
    }

    const rawText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    return res.status(200).json(JSON.parse(rawText));
  } catch (err) {
    console.error('EcoPulse AI Vision Error:', err);
    return res.status(500).json({
      reply: `AI Server Error: ${err.message}`,
      shouldLog: false,
    });
  }
}