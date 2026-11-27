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
        const {
            transportMode,
            distanceKm,
            electricityKwh,
            dietType,
            wasteKg,
            totalDaily,
            topDriver,
        } = req.body;

        const prompt = `You are an environmental sustainability coach for a user in Maharashtra, India.
User's daily footprint:
- Transport: ${transportMode} (${distanceKm} km)
- Electricity: ${electricityKwh} kWh
- Diet: ${dietType}
- Solid Waste: ${wasteKg} kg
- Total Daily CO2e: ${totalDaily} kg (Top driver: ${topDriver})

Give exactly 3 practical, specific actions tailored to this user to cut their monthly carbon footprint. Return ONLY a valid JSON array with no markdown formatting, in this exact structure:
[
  { "title": "Short actionable tip", "saveKg": 12.5 }
]`;

        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: { responseMimeType: 'application/json' },
                }),
            }
        );

        const data = await response.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
        const recommendations = JSON.parse(rawText);

        return res.status(200).json({ recommendations });
    } catch (err) {
        return res.status(500).json({ error: 'Failed to generate AI tips', details: err.message });
    }
}