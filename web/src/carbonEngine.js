export const EMISSION_FACTORS = {
    transport: {
        walk_cycle: 0,
        metro_bus: 0.04,    // kg CO2e per km
        two_wheeler: 0.08,  // kg CO2e per km
        car_petrol: 0.19,   // kg CO2e per km
    },
    electricity: 0.82,    // Indian CEA grid factor (kg CO2e per kWh)
    diet: {
        vegan: 1.5,
        vegetarian: 2.1,
        mixed: 3.3,
        heavy_meat: 4.8,
    },
    waste: 0.58,          // kg CO2e per kg municipal solid waste
};

export function calculateDailyFootprint({ transportMode, distanceKm, electricityKwh, dietType, wasteKg }) {
    const transportCo2 = Number(((EMISSION_FACTORS.transport[transportMode] || 0) * Number(distanceKm || 0)).toFixed(2));
    const energyCo2 = Number((EMISSION_FACTORS.electricity * Number(electricityKwh || 0)).toFixed(2));
    const dietCo2 = Number((EMISSION_FACTORS.diet[dietType] || 2.1).toFixed(2));
    const wasteCo2 = Number((EMISSION_FACTORS.waste * Number(wasteKg || 0)).toFixed(2));

    const totalDaily = Number((transportCo2 + energyCo2 + dietCo2 + wasteCo2).toFixed(2));
    const monthlyEstimate = Number((totalDaily * 30).toFixed(1));
    const treesNeeded = Math.ceil((totalDaily * 365) / 21);

    const breakdown = [
        { name: 'Transport', value: transportCo2 },
        { name: 'Electricity', value: energyCo2 },
        { name: 'Diet', value: dietCo2 },
        { name: 'Waste', value: wasteCo2 },
    ].sort((a, b) => b.value - a.value);

    return {
        transportCo2,
        energyCo2,
        dietCo2,
        wasteCo2,
        totalDaily,
        monthlyEstimate,
        treesNeeded,
        topDriver: breakdown[0],
    };
}

export function getRecommendations(topCategory) {
    const tips = {
        Transport: [
            { title: 'Switch 2 days/week to Metro or Bus', saveKg: 14.4 },
            { title: 'Carpool with classmates for campus commute', saveKg: 18.0 },
        ],
        Electricity: [
            { title: 'Reduce AC usage by 1.5 hours daily', saveKg: 36.9 },
            { title: 'Eliminate phantom standby power overnight', saveKg: 9.8 },
        ],
        Diet: [
            { title: 'Adopt 3 plant-based meals per week', saveKg: 16.5 },
            { title: 'Source local seasonal produce', saveKg: 7.2 },
        ],
        Waste: [
            { title: 'Segregate wet waste for campus composting', saveKg: 10.4 },
            { title: 'Switch to reusable bottle & cloth bag', saveKg: 5.2 },
        ],
    };
    return tips[topCategory] || tips.Transport;
}