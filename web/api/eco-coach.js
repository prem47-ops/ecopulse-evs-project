export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'POST') return res.status(405).json({ error: 'Only POST allowed' });

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'GEMINI_API_KEY is missing on server' });

    try {
        const { messages, context } = req.body;

        const systemPrompt = `You are EcoPulse AI, a conversational sustainability coach for users in Maharashtra, India.
1. Always respond naturally and concisely in the "reply" field (2-4 short sentences).
2. If the user mentions their daily travel, electricity usage, diet, or waste (e.g. "I rode my bike 15 km and used 3 units of electricity"), set "shouldLog": true and extract the values into "extractedLog".
3. Map transport to: "walk_cycle", "metro_bus", "two_wheeler", or "car_petrol".
4. Map diet to: "vegan", "vegetarian", "mixed", or "heavy_meat" (default to "${context?.dietType || 'vegetarian'}" if not mentioned).
5. If the user is only asking a general question and NOT reporting personal activity, set "shouldLog": false.

Current live user context:
- Transport: ${context?.transportMode || 'walk_cycle'} (${context?.distanceKm || 0} km)
- Electricity: ${context?.electricityKwh || 0} kWh
- Diet: ${context?.dietType || 'vegetarian'}
- Solid Waste: ${context?.wasteKg || 0} kg
- Daily CO2e: ${context?.totalDaily || 0} kg/day`;

        const contents = (messages || []).map((msg) => ({
            role: msg.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: msg.text }],
        }));

        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    system_instruction: { parts: [{ text: systemPrompt }] },
                    contents,
                    generationConfig: {
                        responseMimeType: 'application/json',
                        responseSchema: {
                            type: 'OBJECT',
                            properties: {
                                reply: { type: 'STRING' },
                                shouldLog: { type: 'BOOLEAN' },
                                extractedLog: {
                                    type: 'OBJECT',
                                    properties: {
                                        transportMode: {
                                            type: 'STRING',
                                            enum: ['walk_cycle', 'metro_bus', 'two_wheeler', 'car_petrol'],
                                        },
                                        distanceKm: { type: 'NUMBER' },
                                        electricityKwh: { type: 'NUMBER' },
                                        dietType: {
                                            type: 'STRING',
                                            enum: ['vegan', 'vegetarian', 'mixed', 'heavy_meat'],
                                        },
                                        wasteKg: { type: 'NUMBER' },
                                    },
                                    required: ['transportMode', 'distanceKm', 'electricityKwh', 'dietType', 'wasteKg'],
                                },
                            },
                            required: ['reply', 'shouldLog'],
                        },
                    },
                }),
            }
        );

        const data = await response.json();
        if (!response.ok) {
            return res.status(response.status).json({ error: data?.error?.message || 'Gemini API error' });
        }

        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        const parsed = JSON.parse(rawText);

        return res.status(200).json(parsed);
    } catch (err) {
        return res.status(500).json({ error: 'Chat server error', details: err.message });
    }
}