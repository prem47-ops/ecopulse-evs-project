import { useState, useEffect, useRef } from 'react';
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
  Sprout,
  CloudUpload,
  Calendar,
  Trees,
  Wand2,
  Car,
  Zap,
  Utensils,
  Trash2,
  CheckCircle2,
  Sparkles,
  LogIn,
  LogOut,
  RotateCcw,
  AlertTriangle,
  Award,
  Clock,
  Send,
  Bot,
  User,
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
  const [userEmail, setUserEmail] = useState('');

  const [transportMode, setTransportMode] = useState('walk_cycle');
  const [distanceKm, setDistanceKm] = useState(0);
  const [electricityKwh, setElectricityKwh] = useState(0);
  const [dietType, setDietType] = useState('vegetarian');
  const [wasteKg, setWasteKg] = useState(0);

  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [checkedActions, setCheckedActions] = useState({});

  const [chatMessages, setChatMessages] = useState([
    {
      role: 'assistant',
      text: 'Hi! Tell me about your daily commute, electricity use, or meals—I will calculate your carbon footprint and save it to the cloud automatically.',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef(null);

  const stats = calculateDailyFootprint({
    transportMode,
    distanceKm,
    electricityKwh,
    dietType,
    wasteKg,
  });

  const annualTons = ((stats.totalDaily * 365) / 1000).toFixed(2);
  const topDriverPercent =
    stats.totalDaily > 0
      ? Math.round((stats.topDriver.value / stats.totalDaily) * 100)
      : 0;

  const recommendations = getRecommendations(stats.topDriver.name);

  const simulatedSavings = recommendations.reduce((sum, rec) => {
    return checkedActions[rec.title] ? sum + rec.saveKg : sum;
  }, 0);

  const optimizedMonthly = Math.max(
    0,
    stats.monthlyEstimate - simulatedSavings
  ).toFixed(1);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user?.email) {
        setUserEmail(session.user.email);
        fetchRealLogs(session.user.email);
      } else {
        fetchRealLogs();
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
      if (currentSession?.user?.email) {
        setUserEmail(currentSession.user.email);
        fetchRealLogs(currentSession.user.email);
      } else {
        setUserEmail('');
        fetchRealLogs();
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function fetchRealLogs(emailFilter = null) {
    setLoadingLogs(true);
    let query = supabase
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(10);

    if (emailFilter) {
      query = query.eq('user_email', emailFilter);
    }

    const { data, error } = await query;
    if (!error && data) {
      setLogs(data);
    }
    setLoadingLogs(false);
  }

  async function handleSendChat(e, quickPrompt = null) {
    if (e) e.preventDefault();
    const textToSend = (quickPrompt || chatInput).trim();
    if (!textToSend || chatLoading) return;

    const updatedHistory = [...chatMessages, { role: 'user', text: textToSend }];
    setChatMessages(updatedHistory);
    setChatInput('');
    setChatLoading(true);

    try {
      const apiHistory = updatedHistory.filter(
        (_, idx) => !(idx === 0 && updatedHistory[0].role === 'assistant')
      );

      const res = await fetch('/api/eco-coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: apiHistory,
          context: {
            transportMode,
            distanceKm: Number(distanceKm),
            electricityKwh: Number(electricityKwh),
            dietType,
            wasteKg: Number(wasteKg),
            totalDaily: stats.totalDaily,
            monthlyEstimate: stats.monthlyEstimate,
            topDriver: stats.topDriver.name,
            recentLogsCount: logs.length,
          },
        }),
      });

      const data = await res.json();
      let assistantReply =
        data.reply || data.error || 'Sorry, I could not respond right now.';

      if (data.shouldLog && data.extractedLog) {
        const log = data.extractedLog;
        setTransportMode(log.transportMode);
        setDistanceKm(log.distanceKm);
        setElectricityKwh(log.electricityKwh);
        setDietType(log.dietType);
        setWasteKg(log.wasteKg);

        const freshStats = calculateDailyFootprint(log);
        const activeEmail = session?.user?.email || userEmail.trim();

        if (activeEmail) {
          const { error } = await supabase.from('activity_logs').insert([
            {
              user_email: activeEmail,
              transport_mode: log.transportMode,
              distance_km: Number(log.distanceKm),
              electricity_kwh: Number(log.electricityKwh),
              diet_type: log.dietType,
              waste_kg: Number(log.wasteKg),
              total_co2_kg: freshStats.totalDaily,
            },
          ]);

          if (!error) {
            assistantReply += `\n\n✅ Logged to Supabase (${freshStats.totalDaily.toFixed(2)} kg CO₂e).`;
            fetchRealLogs(session?.user?.email || activeEmail);
          } else {
            assistantReply += `\n\n⚠️ Could not save to cloud: ${error.message}`;
          }
        } else {
          assistantReply += `\n\nℹ️ Updated your calculator (${freshStats.totalDaily.toFixed(2)} kg CO₂e). Sign in with Google or enter your email above to auto-save to Supabase!`;
        }
      }

      setChatMessages((prev) => [
        ...prev,
        { role: 'assistant', text: assistantReply },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        { role: 'assistant', text: 'Network error: ' + err.message },
      ]);
    }

    setChatLoading(false);
  }

  async function handleGoogleLogin() {
    setStatusMsg('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) {
      setStatusMsg('Google Sign-In error: ' + error.message);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setSession(null);
    setUserEmail('');
    setStatusMsg('Signed out.');
    fetchRealLogs();
  }

  function handleResetInputs() {
    setTransportMode('walk_cycle');
    setDistanceKm(0);
    setElectricityKwh(0);
    setDietType('vegetarian');
    setWasteKg(0);
    setCheckedActions({});
    setStatusMsg('');
  }

  async function handleSaveRealLog(e) {
    e.preventDefault();
    const activeEmail = session?.user?.email || userEmail.trim();
    if (!activeEmail) {
      setStatusMsg('Please sign in with Google or enter your email first.');
      return;
    }

    setSaving(true);
    setStatusMsg('');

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
      setStatusMsg('Database error: ' + error.message);
    } else {
      setStatusMsg('Saved real entry to Supabase!');
      fetchRealLogs(session?.user?.email || activeEmail);
    }
  }

  const hasCurrentInput = stats.totalDaily > 0;
  const doughnutData = {
    labels: ['Transport', 'Home Energy', 'Diet', 'Solid Waste'],
    datasets: [
      {
        data: hasCurrentInput
          ? [
            stats.transportCo2,
            stats.energyCo2,
            stats.dietCo2,
            stats.wasteCo2,
          ]
          : [1],
        backgroundColor: hasCurrentInput
          ? ['#059669', '#f59e0b', '#0284c7', '#e11d48']
          : ['#e2e8f0'],
        borderWidth: 0,
      },
    ],
  };

  const chronologicalLogs = [...logs].reverse();
  const lineData = {
    labels: chronologicalLogs.map((entry) => entry.log_date),
    datasets: [
      {
        label: 'Logged Daily CO₂e (kg)',
        data: chronologicalLogs.map((entry) => Number(entry.total_co2_kg)),
        borderColor: '#059669',
        backgroundColor: 'rgba(5, 150, 105, 0.12)',
        tension: 0.35,
        fill: true,
        pointRadius: 4,
      },
      {
        label: 'UN Sustainable Limit (3.3 kg/day)',
        data: chronologicalLogs.map(() => 3.3),
        borderColor: '#94a3b8',
        borderDash: [6, 6],
        pointRadius: 0,
      },
    ],
  };

  const isHighEmitter = stats.monthlyEstimate > 160;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans pb-12">
      <header className="bg-[#064e3b] text-white px-4 md:px-8 py-6 shadow-md">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-inner">
              <Sprout className="w-7 h-7 text-slate-950" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white">
                  EcoPulse
                </h1>
                <span className="text-[11px] font-semibold tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-emerald-800/80 text-emerald-200 border border-emerald-600/50">
                  EVS PROJECT • SDG 13
                </span>
              </div>
              <p className="text-sm text-emerald-100/85 mt-0.5">
                Personal Carbon Footprint Tracker &amp; Conversational AI Coach
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleResetInputs}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-900/70 hover:bg-emerald-800 text-emerald-100 border border-emerald-700/70 rounded-xl transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Inputs
            </button>

            {session ? (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white text-emerald-950 rounded-xl hover:bg-emerald-50 transition shadow-sm"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-600" />
                Sign Out ({session.user.email.split('@')[0]})
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleLogin}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white text-emerald-950 rounded-xl hover:bg-emerald-50 transition shadow-sm"
              >
                <LogIn className="w-3.5 h-3.5 text-emerald-700" />
                Sign in with Google
              </button>
            )}
          </div>
        </div>
      </header>

      <section className="max-w-7xl mx-auto px-4 md:px-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-7">
        <div className="bg-white border border-slate-200/90 p-5 rounded-2xl shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold tracking-wider uppercase text-slate-500">
                DAILY CARBON OUTPUT
              </p>
              <p className="text-3xl font-extrabold text-[#064e3b] mt-2">
                {stats.totalDaily.toFixed(2)}{' '}
                <span className="text-sm font-medium text-slate-500">
                  kg CO₂e/day
                </span>
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-100/80 text-emerald-700">
              <CloudUpload className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-4">
            {stats.totalDaily > 0
              ? `Top driver: ${stats.topDriver.name} (${topDriverPercent}%)`
              : 'Enter today’s activity below to calculate'}
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 p-5 rounded-2xl shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold tracking-wider uppercase text-slate-500">
                MONTHLY FOOTPRINT
              </p>
              <p className="text-3xl font-extrabold text-[#064e3b] mt-2">
                {stats.monthlyEstimate.toFixed(1)}{' '}
                <span className="text-sm font-medium text-slate-500">
                  kg CO₂e/mo
                </span>
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-100/80 text-emerald-700">
              <Calendar className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-center justify-between mt-4">
            {stats.monthlyEstimate === 0 ? (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                Awaiting Input
              </span>
            ) : isHighEmitter ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                <AlertTriangle className="w-3 h-3" /> High Emitter
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                <Award className="w-3 h-3" /> Eco Sustainable
              </span>
            )}
            <span className="text-xs text-slate-400">India Avg: 160 kg</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 p-5 rounded-2xl shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold tracking-wider uppercase text-slate-500">
                ANNUAL IMPACT &amp; OFFSET
              </p>
              <p className="text-3xl font-extrabold text-[#064e3b] mt-2">
                {annualTons}{' '}
                <span className="text-sm font-medium text-slate-500">
                  Tons/yr
                </span>
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-100/80 text-emerald-700">
              <Trees className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-emerald-700 font-medium mt-4 flex items-center gap-1">
            <Sprout className="w-3.5 h-3.5" /> Requires{' '}
            <strong>{stats.treesNeeded}</strong> mature trees/yr to offset
          </p>
        </div>

        <div className="bg-[#064e3b] text-white p-5 rounded-2xl shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold tracking-wider uppercase text-emerald-300">
                SIMULATED OPTIMIZED
              </p>
              <p className="text-3xl font-extrabold text-white mt-2">
                {optimizedMonthly}{' '}
                <span className="text-sm font-medium text-emerald-200">
                  kg CO₂e/mo
                </span>
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-800/90 text-emerald-300 border border-emerald-700/60">
              <Wand2 className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-center justify-between mt-4">
            <span className="text-xs text-emerald-200/90">
              Check actions below to simulate
            </span>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950">
              -{simulatedSavings.toFixed(1)} kg
            </span>
          </div>
        </div>
      </section>

      <main className="max-w-7xl mx-auto px-4 md:px-8 grid grid-cols-1 lg:grid-cols-12 gap-6 mt-7">
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={handleSaveRealLog}
            className="bg-white border border-slate-200 p-6 rounded-2xl shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-800">
                Log Real Daily Activity
              </h2>
              {session ? (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  Synced Account
                </span>
              ) : (
                <span className="text-[11px] font-medium text-slate-400">
                  Guest Mode
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                User Email
              </label>
              <input
                type="email"
                placeholder="Sign in with Google or enter email"
                value={session?.user?.email || userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
                disabled={Boolean(session)}
                required
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-emerald-600 disabled:bg-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-1">
                  <Car className="w-3.5 h-3.5 text-emerald-600" /> Transport Mode
                </label>
                <select
                  value={transportMode}
                  onChange={(e) => setTransportMode(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                >
                  <option value="walk_cycle">Walk / Bicycle (0 kg/km)</option>
                  <option value="metro_bus">Metro / Bus (0.04 kg/km)</option>
                  <option value="two_wheeler">Two-Wheeler (0.08 kg/km)</option>
                  <option value="car_petrol">Petrol Car (0.19 kg/km)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Distance (km/day)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-1">
                  <Zap className="w-3.5 h-3.5 text-amber-500" /> Electricity
                  (kWh/day)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={electricityKwh}
                  onChange={(e) => setElectricityKwh(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-1">
                  <Trash2 className="w-3.5 h-3.5 text-rose-500" /> Solid Waste
                  (kg/day)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={wasteKg}
                  onChange={(e) => setWasteKg(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-1">
                <Utensils className="w-3.5 h-3.5 text-sky-600" /> Daily Diet
                Profile
              </label>
              <select
                value={dietType}
                onChange={(e) => setDietType(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
              >
                <option value="vegan">100% Plant-Based / Vegan (1.5 kg)</option>
                <option value="vegetarian">Vegetarian (2.1 kg)</option>
                <option value="mixed">Mixed Diet (3.3 kg)</option>
                <option value="heavy_meat">High Meat Consumption (4.8 kg)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full flex items-center justify-center gap-2 bg-[#064e3b] hover:bg-emerald-800 text-white font-semibold py-2.5 rounded-xl transition shadow-sm"
            >
              <CloudUpload className="w-4 h-4" />
              {saving ? 'Saving to Database...' : 'Save Real Log to Cloud'}
            </button>

            {statusMsg && (
              <p className="text-xs font-medium text-emerald-700 flex items-center gap-1.5 pt-1">
                <CheckCircle2 className="w-4 h-4" /> {statusMsg}
              </p>
            )}
          </form>

          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
            <div className="bg-[#064e3b] text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-emerald-300" />
                <div>
                  <h2 className="text-sm font-bold">Talk to EcoPulse AI</h2>
                  <p className="text-[11px] text-emerald-200">
                    Auto-logs your activity to Supabase
                  </p>
                </div>
              </div>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-800 text-emerald-200">
                Live Chat
              </span>
            </div>

            <div className="p-4 h-72 overflow-y-auto space-y-3 bg-slate-50/70">
              {chatMessages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex items-start gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                >
                  {msg.role === 'assistant' && (
                    <div className="w-7 h-7 rounded-full bg-emerald-100 text-[#064e3b] flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}
                  <div
                    className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-line ${msg.role === 'user'
                        ? 'bg-[#064e3b] text-white rounded-br-none'
                        : 'bg-white border border-slate-200 text-slate-800 rounded-bl-none shadow-sm'
                      }`}
                  >
                    {msg.text}
                  </div>
                  {msg.role === 'user' && (
                    <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                </div>
              ))}
              {chatLoading && (
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Bot className="w-4 h-4 text-emerald-600 animate-pulse" />
                  EcoPulse AI is typing...
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <div className="px-4 py-2 bg-white border-t border-slate-100 flex gap-1.5 overflow-x-auto">
              {[
                'I rode my bike 15 km & used 3 kWh today',
                'How can I cut my biggest emission?',
                'Give me a 7-day eco challenge',
              ].map((promptText) => (
                <button
                  key={promptText}
                  type="button"
                  onClick={() => handleSendChat(null, promptText)}
                  className="text-[11px] whitespace-nowrap px-2.5 py-1 rounded-full bg-emerald-50 text-[#064e3b] hover:bg-emerald-100 border border-emerald-200/70 transition"
                >
                  {promptText}
                </button>
              ))}
            </div>

            <form
              onSubmit={handleSendChat}
              className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
            >
              <input
                type="text"
                placeholder="Describe your day or ask anything..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                className="p-2.5 bg-[#064e3b] hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl transition"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-sm">
              <h3 className="text-sm font-bold text-slate-800 mb-3">
                Current Emission Breakdown
              </h3>
              <div className="h-52 flex justify-center items-center">
                <Doughnut
                  data={doughnutData}
                  options={{
                    maintainAspectRatio: false,
                    plugins: {
                      legend: {
                        display: hasCurrentInput,
                        position: 'bottom',
                        labels: { color: '#334155', boxWidth: 12 },
                      },
                    },
                  }}
                />
              </div>
            </div>

            <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-sm">
              <h3 className="text-sm font-bold text-slate-800 mb-3">
                Real Logged History (Supabase)
              </h3>
              <div className="h-52 flex items-center justify-center">
                {loadingLogs ? (
                  <p className="text-xs text-slate-400">
                    Loading real cloud records...
                  </p>
                ) : logs.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center px-4">
                    No saved logs in database yet. Submit your first real daily
                    entry on the left to plot your graph.
                  </p>
                ) : (
                  <Line
                    data={lineData}
                    options={{
                      maintainAspectRatio: false,
                      scales: {
                        x: { ticks: { color: '#64748b' } },
                        y: { ticks: { color: '#64748b' }, beginAtZero: true },
                      },
                      plugins: {
                        legend: {
                          position: 'bottom',
                          labels: { color: '#334155', boxWidth: 12 },
                        },
                      },
                    }}
                  />
                )}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-sm">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#064e3b] mb-3">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              Sustainable Action Simulator (Top Driver: {stats.topDriver.name})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {recommendations.map((rec) => (
                <label
                  key={rec.title}
                  className="flex items-start gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:border-emerald-500 transition"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(checkedActions[rec.title])}
                    onChange={(e) =>
                      setCheckedActions((prev) => ({
                        ...prev,
                        [rec.title]: e.target.checked,
                      }))
                    }
                    className="mt-1 accent-emerald-700"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      {rec.title}
                    </p>
                    <p className="text-xs font-medium text-emerald-700 mt-0.5">
                      Saves ~{rec.saveKg} kg CO₂e / month
                    </p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-sm">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-3">
              <Clock className="w-4 h-4 text-slate-500" />
              Recent Real Cloud Logs ({logs.length})
            </h3>
            {logs.length === 0 ? (
              <p className="text-xs text-slate-400">
                Database table is currently empty. Save an entry to see live
                rows here.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-600">
                  <thead className="border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Transport</th>
                      <th className="py-2 pr-3">Energy</th>
                      <th className="py-2 pr-3">Diet</th>
                      <th className="py-2 text-right">Total CO₂e</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((row) => (
                      <tr key={row.id}>
                        <td className="py-2 pr-3 font-medium text-slate-800">
                          {row.log_date}
                        </td>
                        <td className="py-2 pr-3">
                          {row.transport_mode} ({row.distance_km} km)
                        </td>
                        <td className="py-2 pr-3">
                          {row.electricity_kwh} kWh
                        </td>
                        <td className="py-2 pr-3 capitalize">{row.diet_type}</td>
                        <td className="py-2 text-right font-bold text-[#064e3b]">
                          {Number(row.total_co2_kg).toFixed(2)} kg
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}