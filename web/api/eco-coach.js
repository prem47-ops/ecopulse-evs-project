export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Only POST requests allowed' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is missing on server' });
    }

    try {
        const { messages, context } = req.body;

        const systemPrompt = `You are EcoPulse AI, a friendly, practical sustainability assistant built for users in Maharashtra, India.
Talk naturally like a helpful peer—keep replies concise, conversational, and actionable (2 to 4 short sentences unless the user asks for details).
Use the user's live footprint context when relevant:
- Transport: ${context?.transportMode || 'unknown'} (${context?.distanceKm || 0} km/day)
- Electricity: ${context?.electricityKwh || 0} kWh/day
- Diet: ${context?.dietType || 'unknown'}
- Solid Waste: ${context?.wasteKg || 0} kg/day
- Total Daily CO2e: ${context?.totalDaily || 0} kg/day (Monthly est: ${context?.monthlyEstimate || 0} kg/mo, Top driver: ${context?.topDriver || 'None'})
- Recent Saved Logs Count: ${context?.recentLogsCount || 0}

Never output raw JSON or code blocks. Speak directly to the user.`;

        // Format conversation history for Gemini multi-turn chat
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
                    system_instruction: {
                        parts: [{ text: systemPrompt }],
                    },
                    contents,
                }),
            }
        );

        const data = await response.json();
        if (!response.ok) {
            return res.status(response.status).json({
                error: data?.error?.message || 'Gemini API error',
            });
        }

        const reply =
            data?.candidates?.[0]?.content?.parts?.[0]?.text ||
            "I couldn't process that right now—try asking again!";

        return res.status(200).json({ reply });
    } catch (err) {
        return res.status(500).json({ error: 'Chat server error', details: err.message });
    }
}