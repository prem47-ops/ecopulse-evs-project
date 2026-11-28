import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const { messages = [], context = {}, attachment = null } = req.body;
    const latestUserMsg = messages[messages.length - 1]?.text || '';

    const systemInstruction = `You are EcoPulse AI for MIT Academy of Engineering (MITAOE), Alandi, Pune.
You help students identify whether uploaded items/products/bills are Reusable, Recyclable, Compostable, or Landfill waste under the 3R framework, and log daily emissions.

Current user state: ${JSON.stringify(context)}

Rules:
1. If an image or PDF is uploaded:
   - Identify the item/material (e.g., PET plastic bottle, glass jar, cardboard box, organic food scrap, MSEDCL electricity bill, fuel receipt).
   - Explain clearly whether it is REUSABLE, RECYCLABLE, or COMPOSTABLE, estimate its approximate weight in kg (e.g., 0.05 kg for a plastic bottle, 0.25 kg for cardboard), and give a practical 3R tip.
   - Set "shouldLog": true ONLY if the user asks to log/add it ("add to my daily log", "log this", "save this") OR states they used/consumed/recycled it today. If they just ask "is this reusable?" or "what is this?", set "shouldLog": false.
2. Return ONLY valid JSON matching this exact structure:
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
Keep existing values from Current user state for any field not mentioned or shown in the upload.`;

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

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [{ role: 'user', parts }],
      config: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    });

    return res.status(200).json(JSON.parse(response.text));
  } catch (err) {
    console.error('EcoPulse AI Vision Error:', err);
    return res.status(500).json({ error: 'Failed to analyze image/message: ' + err.message });
  }
}