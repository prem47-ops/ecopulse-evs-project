export const EMISSION_FACTORS = {
  transport: {
    walk_cycle: 0.0,
    metro_bus: 0.04,
    two_wheeler: 0.08,
    car_petrol: 0.19,
  },
  electricityPerKwh: 0.82, // CEA India Grid Emission Factor (kg CO2e/kWh)
  diet: {
    vegan: 1.5,
    vegetarian: 2.1,
    mixed: 3.3,
    heavy_meat: 4.8,
  },
  wastePerKg: 0.58,
};

export function calculateDailyFootprint({
  transportMode = 'walk_cycle',
  distanceKm = 0,
  electricityKwh = 0,
  dietType = 'vegetarian',
  wasteKg = 0,
}) {
  const transportCo2 =
    (Number(distanceKm) || 0) * (EMISSION_FACTORS.transport[transportMode] || 0);
  const energyCo2 =
    (Number(electricityKwh) || 0) * EMISSION_FACTORS.electricityPerKwh;
  const dietCo2 = EMISSION_FACTORS.diet[dietType] ?? 2.1;
  const wasteCo2 = (Number(wasteKg) || 0) * EMISSION_FACTORS.wastePerKg;

  const totalDaily = transportCo2 + energyCo2 + dietCo2 + wasteCo2;
  const monthlyEstimate = totalDaily * 30;
  const treesNeeded = Math.max(1, Math.ceil((totalDaily * 365) / 21));

  const drivers = [
    { name: 'Transport', value: transportCo2 },
    { name: 'Home Energy', value: energyCo2 },
    { name: 'Diet', value: dietCo2 },
    { name: 'Solid Waste', value: wasteCo2 },
  ].sort((a, b) => b.value - a.value);

  return {
    transportCo2,
    energyCo2,
    dietCo2,
    wasteCo2,
    totalDaily,
    monthlyEstimate,
    treesNeeded,
    topDriver: drivers[0],
  };
}

export function getRecommendations(topDriverName) {
  const catalog = {
    Transport: [
      { title: 'Switch 3 weekly commutes to PMPML Bus / Pune Metro', saveKg: 28.5 },
      { title: 'Carpool with MITAOE classmates on Alandi route', saveKg: 21.0 },
      { title: 'Walk or cycle for short <3 km campus errands', saveKg: 12.0 },
      { title: 'Maintain optimal tire pressure & steady 45 km/h speed', saveKg: 9.5 },
    ],
    'Home Energy': [
      { title: 'Set AC to 25°C instead of 20°C (saves ~25% power)', saveKg: 34.0 },
      { title: 'Replace incandescent bulbs with 9W BEE 5-Star LEDs', saveKg: 14.5 },
      { title: 'Unplug laptop/phone chargers & idle appliances overnight', saveKg: 8.0 },
      { title: 'Use natural daylight & cross-ventilation until 6 PM', saveKg: 11.0 },
    ],
    Diet: [
      { title: 'Adopt 3 plant-based / millet-rich meals per week', saveKg: 18.0 },
      { title: 'Source local Maharashtra seasonal produce', saveKg: 10.5 },
      { title: 'Eliminate plate food waste via portion planning', saveKg: 13.0 },
      { title: 'Swap dairy milk for oat/soy alternatives twice weekly', saveKg: 7.5 },
    ],
    'Solid Waste': [
      { title: 'Segregate wet kitchen waste for campus composting', saveKg: 15.0 },
      { title: 'Carry reusable steel bottle & cloth bag to college', saveKg: 9.0 },
      { title: 'Recycle dry paper, cardboard & e-waste separately', saveKg: 7.5 },
      { title: 'Switch to digital notes instead of printed handouts', saveKg: 6.0 },
    ],
  };
  return catalog[topDriverName] || catalog.Transport;
}
