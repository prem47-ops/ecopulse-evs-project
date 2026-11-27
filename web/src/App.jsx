import { useState, useEffect } from 'react';
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
} from 'chart.js';
import { Doughnut, Line } from 'react-chartjs-2';
import {
  Leaf,
  Zap,
  Car,
  Utensils,
  Trash2,
  CloudUpload,
  CheckCircle2,
  Sparkles,
  LogIn,
  LogOut,
  UserCheck,
} from 'lucide-react';
import { supabase } from './supabaseClient';
import { calculateDailyFootprint, getRecommendations } from './carbonEngine';

ChartJS.register(
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement
);

export default function App() {
  const [session, setSession] = useState(null);
  const [userEmail, setUserEmail] = useState('prem.sanap@mitaoe.ac.in');
  const [transportMode, setTransportMode] = useState('two_wheeler');
  const [distanceKm, setDistanceKm] = useState(18);
  const [electricityKwh, setElectricityKwh] = useState(4.5);
  const [dietType, setDietType] = useState('vegetarian');
  const [wasteKg, setWasteKg] = useState(0.8);
  const [logs, setLogs] = useState([]);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [simulatedSavings, setSimulatedSavings] = useState(0);

  const stats = calculateDailyFootprint({
    transportMode,
    distanceKm,
    electricityKwh,
    dietType,
    wasteKg,
  });
  const recommendations = getRecommendations(stats.topDriver.name);

  useEffect(() => {
    // 1. Check active session on page load
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user?.email) {
        setUserEmail(session.user.email);
        fetchLogs(session.user.email);
      } else {
        fetchLogs();
      }
    });

    // 2. Listen for Google OAuth sign-in / sign-out redirects
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
      if (currentSession?.user?.email) {
        setUserEmail(currentSession.user.email);
        fetchLogs(currentSession.user.email);
      } else {
        fetchLogs();
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function fetchLogs(filterEmail = null) {
    let query = supabase
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(7);

    if (filterEmail) {
      query = query.eq('user_email', filterEmail);
    }

    const { data, error } = await query;
    if (!error && data) {
      setLogs(data);
    }
  }

  async function handleGoogleLogin() {
    setStatusMsg('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (error) {
      setStatusMsg('Google Sign-In error: ' + error.message);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setSession(null);
    setUserEmail('prem.sanap@mitaoe.ac.in');
    setStatusMsg('Signed out successfully.');
    fetchLogs();
  }

  async function handleSaveLog(e) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');

    const activeEmail = session?.user?.email || userEmail;

    const { error } = await supabase.from('activity_logs').insert([
      {
        user_email: activeEmail,
        transport_mode: transportMode,
        distance_km: Number(distanceKm),
        electricity_kwh: Number(electricityKwh),
        diet_type: dietType,
        waste_kg: Number(wasteKg),
        total_co2_kg: stats.totalDaily,
      },
    ]);

    setSaving(false);
    if (error) {
      setStatusMsg('Error saving to Supabase: ' + error.message);
    } else {
      setStatusMsg('Logged to Supabase Cloud!');
      fetchLogs(session?.user?.email || null);
    }
  }

  const doughnutData = {
    labels: ['Transport', 'Electricity', 'Diet', 'Waste'],
    datasets: [
      {
        data: [
          stats.transportCo2,
          stats.energyCo2,
          stats.dietCo2,
          stats.wasteCo2,
        ],
        backgroundColor: ['#10b981', '#f59e0b', '#3b82f6', '#ef4444'],
        borderWidth: 0,
      },
    ],
  };

  const lineData = {
    labels: logs.length
      ? logs.map((l) => l.log_date).reverse()
      : ['Day 1', 'Day 2', 'Day 3', 'Today'],
    datasets: [
      {
        label: 'Daily CO2e (kg)',
        data: logs.length
          ? logs.map((l) => l.total_co2_kg).reverse()
          : [8.4, 7.9, 7.2, stats.totalDaily],
        borderColor: '#10b981',
        backgroundColor: 'rgba(16, 185, 129, 0.15)',
        tension: 0.35,
        fill: true,
      },
      {
        label: 'UN Sustainable Target (3.3 kg/day)',
        data: (logs.length ? logs : [1, 2, 3, 4]).map(() => 3.3),
        borderColor: '#64748b',
        borderDash: [6, 6],
        pointRadius: 0,
      },
    ],
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8 font-sans">
      {/* Header */}
      <header className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-6 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-500/20 rounded-xl border border-emerald-500/40">
            <Leaf className="w-7 h-7 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              EcoPulse
            </h1>
            <p className="text-xs text-slate-400">
              Carbon Footprint Tracker & Sustainable Lifestyle Recommender
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTransportMode('metro_bus');
              setDistanceKm(12);
              setElectricityKwh(2.5);
              setDietType('vegan');
              setWasteKg(0.3);
              setSimulatedSavings(0);
            }}
            className="px-3 py-1.5 text-xs font-medium bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 rounded-lg hover:bg-emerald-600/30"
          >
            Eco Preset
          </button>

          <button
            type="button"
            onClick={() => {
              setTransportMode('car_petrol');
              setDistanceKm(35);
              setElectricityKwh(9.0);
              setDietType('heavy_meat');
              setWasteKg(1.8);
              setSimulatedSavings(0);
            }}
            className="px-3 py-1.5 text-xs font-medium bg-rose-600/20 text-rose-300 border border-rose-500/30 rounded-lg hover:bg-rose-600/30"
          >
            High-Emitter Demo
          </button>

          {session ? (
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-200 border border-slate-700 rounded-lg hover:bg-slate-700"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-400" />
              Sign Out ({session.user.email.split('@')[0]})
            </button>
          ) : (
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-white text-slate-900 rounded-lg hover:bg-slate-200 transition"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign in with Google
            </button>
          )}
        </div>
      </header>

      {/* KPI Summary Cards */}
      <section className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 my-6">
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
          <p className="text-xs text-slate-400 uppercase">Daily Footprint</p>
          <p className="text-3xl font-bold text-white mt-1">
            {stats.totalDaily}{' '}
            <span className="text-sm font-normal text-slate-400">kg CO₂e</span>
          </p>
          <p className="text-xs text-emerald-400 mt-2">
            Top source: {stats.topDriver.name}
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
          <p className="text-xs text-slate-400 uppercase">Projected Monthly</p>
          <p className="text-3xl font-bold text-amber-400 mt-1">
            {Math.max(0, stats.monthlyEstimate - simulatedSavings).toFixed(1)}{' '}
            <span className="text-sm font-normal text-slate-400">kg/mo</span>
          </p>
          <p className="text-xs text-slate-400 mt-2">
            India Avg: 160 kg | UN Goal: 100 kg
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
          <p className="text-xs text-slate-400 uppercase">Annual Tree Offset</p>
          <p className="text-3xl font-bold text-emerald-400 mt-1">
            {stats.treesNeeded}{' '}
            <span className="text-sm font-normal text-slate-400">
              mature trees
            </span>
          </p>
          <p className="text-xs text-slate-400 mt-2">
            Required to absorb yearly CO₂
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
          <p className="text-xs text-slate-400 uppercase">Simulated Savings</p>
          <p className="text-3xl font-bold text-sky-400 mt-1">
            -{simulatedSavings.toFixed(1)}{' '}
            <span className="text-sm font-normal text-slate-400">kg/mo</span>
          </p>
          <p className="text-xs text-slate-400 mt-2">
            Select green actions below
          </p>
        </div>
      </section>

      {/* Main Grid: Logger Form + Charts */}
      <main className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Activity Logger */}
        <form
          onSubmit={handleSaveLog}
          className="lg:col-span-5 bg-slate-900 border border-slate-800 p-6 rounded-2xl space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">
              Log Daily Consumption
            </h2>
            {session && (
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                <UserCheck className="w-3 h-3" /> Verified Google User
              </span>
            )}
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Student / User Email
            </label>
            <input
              type="email"
              value={session?.user?.email || userEmail}
              onChange={(e) => setUserEmail(e.target.value)}
              disabled={Boolean(session)}
              required
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white disabled:opacity-70"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                <Car className="w-3.5 h-3.5 text-emerald-400" /> Transport Mode
              </label>
              <select
                value={transportMode}
                onChange={(e) => setTransportMode(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              >
                <option value="walk_cycle">Walk / Bicycle</option>
                <option value="metro_bus">Metro / PMPML Bus</option>
                <option value="two_wheeler">Two-Wheeler</option>
                <option value="car_petrol">Petrol Car</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Distance (km/day)
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                <Zap className="w-3.5 h-3.5 text-amber-400" /> Electricity
                (kWh/day)
              </label>
              <input
                type="number"
                min="0"
                step="0.1"
                value={electricityKwh}
                onChange={(e) => setElectricityKwh(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                <Trash2 className="w-3.5 h-3.5 text-rose-400" /> Solid Waste
                (kg/day)
              </label>
              <input
                type="number"
                min="0"
                step="0.1"
                value={wasteKg}
                onChange={(e) => setWasteKg(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
              <Utensils className="w-3.5 h-3.5 text-sky-400" /> Daily Diet
              Profile
            </label>
            <select
              value={dietType}
              onChange={(e) => setDietType(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
            >
              <option value="vegan">100% Plant-Based / Vegan</option>
              <option value="vegetarian">Vegetarian (Dairy + Plant)</option>
              <option value="mixed">Mixed (Occasional Poultry/Fish)</option>
              <option value="heavy_meat">High Meat Consumption</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-medium py-2.5 rounded-xl transition"
          >
            <CloudUpload className="w-4 h-4" />
            {saving ? 'Saving to Cloud...' : 'Save Log to Supabase'}
          </button>

          {statusMsg && (
            <p className="text-xs text-emerald-400 flex items-center gap-1.5 pt-1">
              <CheckCircle2 className="w-4 h-4" /> {statusMsg}
            </p>
          )}
        </form>

        {/* Right: Charts + Recommender */}
        <div className="lg:col-span-7 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
              <h3 className="text-sm font-semibold text-slate-300 mb-3">
                Emission Breakdown
              </h3>
              <div className="h-52 flex justify-center">
                <Doughnut
                  data={doughnutData}
                  options={{
                    maintainAspectRatio: false,
                    plugins: { legend: { labels: { color: '#cbd5e1' } } },
                  }}
                />
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
              <h3 className="text-sm font-semibold text-slate-300 mb-3">
                {session
                  ? 'Your Personal Cloud History'
                  : 'Cloud History vs. UN Target'}
              </h3>
              <div className="h-52">
                <Line
                  data={lineData}
                  options={{
                    maintainAspectRatio: false,
                    scales: {
                      x: { ticks: { color: '#94a3b8' } },
                      y: { ticks: { color: '#94a3b8' } },
                    },
                    plugins: { legend: { labels: { color: '#cbd5e1' } } },
                  }}
                />
              </div>
            </div>
          </div>

          {/* Smart Recommender */}
          <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-emerald-400 mb-3">
              <Sparkles className="w-4 h-4" /> Smart Recommender (Targeting
              Your Top Source: {stats.topDriver.name})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {recommendations.map((rec, i) => (
                <label
                  key={i}
                  className="flex items-start gap-3 p-3 bg-slate-800/70 border border-slate-700 rounded-xl cursor-pointer hover:border-emerald-500/50"
                >
                  <input
                    type="checkbox"
                    onChange={(e) =>
                      setSimulatedSavings((prev) =>
                        e.target.checked
                          ? prev + rec.saveKg
                          : Math.max(0, prev - rec.saveKg)
                      )
                    }
                    className="mt-1 accent-emerald-500"
                  />
                  <div>
                    <p className="text-sm font-medium text-white">
                      {rec.title}
                    </p>
                    <p className="text-xs text-emerald-400">
                      Saves ~{rec.saveKg} kg CO₂e / month
                    </p>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}