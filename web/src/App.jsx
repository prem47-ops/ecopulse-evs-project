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
  LayoutGrid,
  Leaf,
  Users,
  Send,
  Bot,
  User,
  LogIn,
  LogOut,
  Trees,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  CloudUpload,
  Award,
  Car,
  Zap,
  Utensils,
  Download,
  UserPlus,
  FileSpreadsheet,
  MapPin,
  Flame,
  AlertTriangle,
  Navigation,
  Paperclip,
  LifeBuoy,
  FileText,
  ExternalLink,
  X,
  Recycle,
  Scale,
  Cpu,
} from 'lucide-react';
import { supabase } from './supabaseClient';
import { calculateDailyFootprint, getRecommendations } from './carbonEngine';
import AutoTranslate from './components/AutoTranslate';

ChartJS.register(
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement
);

const MITAOE_COORDS = { lat: 18.6752, lng: 73.8926 };

const CAMPUS_ROUTES = [
  { id: 'custom', label: 'Custom Distance (Manual)', km: null, mode: null },
  { id: 'hostel', label: 'Alandi Hostel → MITAOE Block (1.2 km)', km: 1.2, mode: 'walk_cycle' },
  { id: 'dighi', label: 'Dighi → Alandi MITAOE (7.5 km)', km: 7.5, mode: 'metro_bus' },
  { id: 'bhosari', label: 'Bhosari → Alandi MITAOE (9.5 km)', km: 9.5, mode: 'two_wheeler' },
  { id: 'pimpri', label: 'Pimpri / Chinchwad → Alandi (14.0 km)', km: 14.0, mode: 'metro_bus' },
  { id: 'swargate', label: 'Swargate / Pune Station → Alandi (22.0 km)', km: 22.0, mode: 'metro_bus' },
];

const OFFSET_PROJECTS = [
  {
    id: 'mangrove',
    badge: 'Verra VCS #2491 • Coastal India',
    durability: '100+ Years',
    title: 'Konkan & Maharashtra Coastal Mangrove Restoration',
    desc: 'Restores degraded tidal mangrove channels along the Konkan coast. Blue carbon sinks trap CO₂ up to 4× faster than terrestrial forests while protecting coastal biodiversity.',
    rateInrPerKg: 1.2,
    fundedPct: 82,
    tag: 'Blue Carbon',
  },
  {
    id: 'biochar',
    badge: 'CSI Certified • Pune Rural Belt',
    durability: '500+ Years',
    title: 'Western Maharashtra Agri-Waste Biochar Sink',
    desc: 'Converts sugarcane bagasse and farm residue via pyrolysis into elemental biochar, locking carbon into Deccan farmland soils for centuries.',
    rateInrPerKg: 1.8,
    fundedPct: 91,
    tag: 'Soil Regeneration',
  },
  {
    id: 'solar',
    badge: 'Gold Standard • Campus Microgrid',
    durability: 'Permanent Avoidance',
    title: 'Alandi & Pune Rooftop Solar Grid Offset',
    desc: 'Displaces coal-heavy MSEDCL grid electricity (0.82 kg CO₂e/kWh) through decentralized institutional rooftop solar generation.',
    rateInrPerKg: 0.95,
    fundedPct: 76,
    tag: 'Clean Grid',
  },
];

function computeHaversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
    Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(0.5, Number((R * c * 1.22).toFixed(1)));
}

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard'); // 'dashboard' | 'material3r' | 'offsets' | 'squads' | 'support' | 'admin'
  const [session, setSession] = useState(null);
  const [userEmail, setUserEmail] = useState('');
  const [squadName, setSquadName] = useState('MITAOE SE-A');

  // Hierarchical Role State (Admin -> Users)
  const [userRole, setUserRole] = useState('user');
  const [allUsers, setAllUsers] = useState([]);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState('user');
  const [newUserSquad, setNewUserSquad] = useState('MITAOE SE-A');
  const [adminMsg, setAdminMsg] = useState('');
  const [monthlyCarbonCap, setMonthlyCarbonCap] = useState(() => {
    const saved = localStorage.getItem('ecopulse_monthly_cap');
    return saved ? Number(saved) : 1500;
  });

  // Activity Inputs & Route/GPS/Document Upload State
  const [selectedRoute, setSelectedRoute] = useState('custom');
  const [gpsStatus, setGpsStatus] = useState('');
  const [transportMode, setTransportMode] = useState('walk_cycle');
  const [distanceKm, setDistanceKm] = useState(0);
  const [electricityKwh, setElectricityKwh] = useState(0);
  const [dietType, setDietType] = useState('vegetarian');
  const [wasteKg, setWasteKg] = useState(0); // Landfill waste (kg)
  const [recycledKg, setRecycledKg] = useState(0); // Recycled paper/plastic/e-waste (kg)
  const [compostedKg, setCompostedKg] = useState(0); // Reused/composted organic waste (kg)
  const [telemetryFile, setTelemetryFile] = useState(null);

  // Enquiry & Support Ticket State
  const [tickets, setTickets] = useState([]);
  const [ticketCategory, setTicketCategory] = useState('Telemetry / Calculation Issue');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [ticketFile, setTicketFile] = useState(null);
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [ticketMsg, setTicketMsg] = useState('');

  // Cloud Logs & UI State
  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [checkedActions, setCheckedActions] = useState({});
  const [selectedTiers, setSelectedTiers] = useState({
    mangrove: 50,
    biochar: 25,
    solar: 50,
  });
  const [pledgedKg, setPledgedKg] = useState(0);

  // Conversational AI Chat State (with Multimodal Image/File Attachment)
  const [chatMessages, setChatMessages] = useState([
    {
      role: 'assistant',
      text: 'Welcome to EcoPulse Telemetry. Log your commute, electricity, 3R waste recovery, or upload a product photo/bill—I will check if it is reusable/recyclable or add it to your daily log.',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatFile, setChatFile] = useState(null);
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef(null);

  const baseStats = calculateDailyFootprint({
    transportMode,
    distanceKm,
    electricityKwh,
    dietType,
    wasteKg,
  });

  // Head 1: 3R Diversion & Avoided Methane Credit (0.45 kg CO2e saved per kg diverted)
  const totalWasteGenerated =
    Number(wasteKg) + Number(recycledKg) + Number(compostedKg);
  const divertedWasteKg = Number(recycledKg) + Number(compostedKg);
  const diversionRatePct =
    totalWasteGenerated > 0
      ? Math.round((divertedWasteKg / totalWasteGenerated) * 100)
      : 0;
  const threeRSavingsCo2 = Number((divertedWasteKg * 0.45).toFixed(2));
  const netDailyCo2 = Math.max(
    0,
    Number((baseStats.totalDaily - threeRSavingsCo2).toFixed(2))
  );
  const netMonthlyEstimate = Number((netDailyCo2 * 30).toFixed(1));
  const netTreesNeeded = Math.max(1, Math.ceil((netDailyCo2 * 365) / 21));

  // Head 2: Material Balance Equation Components (kg/day equivalent)
  const inputFuelMassEq = Number((Number(distanceKm) * 0.065).toFixed(2));
  const inputGridCoalEq = Number((Number(electricityKwh) * 0.48).toFixed(2));
  const inputFoodSolidMass = Number((1.4 + totalWasteGenerated).toFixed(2));
  const totalMaterialInput = Number(
    (inputFuelMassEq + inputGridCoalEq + inputFoodSolidMass).toFixed(2)
  );
  const sinkOffsetDaily = Number((pledgedKg / 30).toFixed(2));
  const netResidualAccumulation = Math.max(
    0,
    Number((netDailyCo2 - sinkOffsetDaily).toFixed(2))
  );

  // Head 3: UN SDG 11, 12, 13 Compliance Score (0-100%)
  const sdg11Score =
    transportMode === 'walk_cycle' || transportMode === 'metro_bus' ? 100 : 55;
  const sdg12Score =
    totalWasteGenerated === 0 ? 80 : Math.min(100, 40 + diversionRatePct);
  const sdg13Score =
    netDailyCo2 <= 3.3
      ? 100
      : Math.max(20, Math.round((3.3 / Math.max(0.1, netDailyCo2)) * 100));
  const overallSdgScore = Math.round(
    (sdg11Score + sdg12Score + sdg13Score) / 3
  );

  const stats = {
    ...baseStats,
    totalDaily: netDailyCo2,
    monthlyEstimate: netMonthlyEstimate,
    treesNeeded: netTreesNeeded,
  };

  const recommendations = getRecommendations(stats.topDriver.name);
  const simulatedSavings = recommendations.reduce(
    (sum, rec) => (checkedActions[rec.title] ? sum + rec.saveKg : sum),
    0
  );

  const totalLoggedCo2 = logs.reduce(
    (sum, row) => sum + Number(row.total_co2_kg || 0),
    0
  );

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      const email = session?.user?.email || '';
      if (email) {
        setUserEmail(email);
        checkUserRole(email);
      }
      fetchRealLogs();
      fetchTickets();
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
      const email = currentSession?.user?.email || '';
      setUserEmail(email);
      checkUserRole(email);
      fetchRealLogs();
      fetchTickets();
    });

    return () => subscription.unsubscribe();
  }, []);

  async function uploadDocumentToStorage(file, folder) {
    if (!file) return { url: null, name: null };
    const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const filePath = `${folder}/${safeName}`;
    const { error } = await supabase.storage
      .from('ecopulse-docs')
      .upload(filePath, file, { upsert: true });

    if (error) {
      throw new Error('Storage upload failed: ' + error.message);
    }

    const { data } = supabase.storage.from('ecopulse-docs').getPublicUrl(filePath);
    return { url: data?.publicUrl || null, name: file.name };
  }

  async function checkUserRole(email) {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail) {
      setUserRole('user');
      setAllUsers([]);
      return;
    }

    const { data } = await supabase
      .from('user_roles')
      .select('role, assigned_squad')
      .eq('email', cleanEmail)
      .single();

    const resolvedRole = data?.role || 'user';
    setUserRole(resolvedRole);
    if (data?.assigned_squad) setSquadName(data.assigned_squad);

    if (resolvedRole === 'admin') {
      const { data: usersList } = await supabase
        .from('user_roles')
        .select('*')
        .order('created_at', { ascending: false });
      if (usersList) setAllUsers(usersList);
    }
  }

  async function fetchRealLogs() {
    setLoadingLogs(true);
    const { data, error } = await supabase
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (!error && data) setLogs(data);
    setLoadingLogs(false);
  }

  async function fetchTickets() {
    const { data, error } = await supabase
      .from('support_tickets')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (!error && data) setTickets(data);
  }

  function handleRouteSelect(routeId) {
    setSelectedRoute(routeId);
    setGpsStatus('');
    const found = CAMPUS_ROUTES.find((r) => r.id === routeId);
    if (found && found.km !== null) {
      setDistanceKm(found.km);
      if (found.mode) setTransportMode(found.mode);
    }
  }

  function handleUseLiveGps() {
    if (!navigator.geolocation) {
      setGpsStatus('GPS not supported on this browser.');
      return;
    }
    setGpsStatus('Locating coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const km = computeHaversineKm(
          pos.coords.latitude,
          pos.coords.longitude,
          MITAOE_COORDS.lat,
          MITAOE_COORDS.lng
        );
        setSelectedRoute('custom');
        setDistanceKm(km);
        setGpsStatus(`GPS locked: ${km} km to MITAOE Alandi`);
      },
      () => {
        setGpsStatus('Location permission denied. Enter distance manually.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  async function handleSaveRealLog(e) {
    e.preventDefault();
    const activeEmail = (session?.user?.email || userEmail).trim().toLowerCase();
    if (!activeEmail) {
      setStatusMsg('Sign in with Google or enter your email first.');
      return;
    }
    setSaving(true);
    setStatusMsg('');

    try {
      let attachment = { url: null, name: null };
      if (telemetryFile) {
        attachment = await uploadDocumentToStorage(telemetryFile, 'telemetry-bills');
      }

      await supabase
        .from('user_roles')
        .upsert(
          { email: activeEmail, assigned_squad: squadName },
          { onConflict: 'email', ignoreDuplicates: true }
        );

      const { error } = await supabase.from('activity_logs').insert([
        {
          user_email: activeEmail,
          squad_name: squadName,
          transport_mode: transportMode,
          distance_km: Number(distanceKm),
          electricity_kwh: Number(electricityKwh),
          diet_type: dietType,
          waste_kg: Number(wasteKg),
          total_co2_kg: stats.totalDaily,
          attachment_url: attachment.url,
          attachment_name: attachment.name,
        },
      ]);

      if (error) {
        setStatusMsg('Error: ' + error.message);
      } else {
        setStatusMsg(
          attachment.name
            ? `Synced (${stats.totalDaily.toFixed(2)} kg net CO₂e) with ${attachment.name}!`
            : `Synced (${stats.totalDaily.toFixed(2)} kg net CO₂e, 3R Diversion: ${diversionRatePct}%)!`
        );
        setTelemetryFile(null);
        checkUserRole(activeEmail);
        fetchRealLogs();
      }
    } catch (err) {
      setStatusMsg(err.message);
    }
    setSaving(false);
  }

  async function handleCreateTicket(e) {
    e.preventDefault();
    const activeEmail = (session?.user?.email || userEmail).trim().toLowerCase();
    if (!activeEmail) {
      setTicketMsg('Please sign in or enter your email before raising a ticket.');
      return;
    }
    if (!ticketSubject.trim() || !ticketDesc.trim()) return;

    setSubmittingTicket(true);
    setTicketMsg('');

    try {
      let attachment = { url: null, name: null };
      if (ticketFile) {
        attachment = await uploadDocumentToStorage(ticketFile, 'support-tickets');
      }

      const { error } = await supabase.from('support_tickets').insert([
        {
          user_email: activeEmail,
          squad_name: squadName,
          category: ticketCategory,
          subject: ticketSubject.trim(),
          description: ticketDesc.trim(),
          attachment_url: attachment.url,
          attachment_name: attachment.name,
          status: 'open',
        },
      ]);

      if (error) {
        setTicketMsg('Error raising ticket: ' + error.message);
      } else {
        setTicketMsg('Enquiry / Issue ticket submitted successfully!');
        setTicketSubject('');
        setTicketDesc('');
        setTicketFile(null);
        fetchTickets();
      }
    } catch (err) {
      setTicketMsg(err.message);
    }
    setSubmittingTicket(false);
  }

  async function handleUpdateTicketStatus(ticketId, nextStatus, adminNote = '') {
    const { error } = await supabase
      .from('support_tickets')
      .update({ status: nextStatus, admin_note: adminNote })
      .eq('id', ticketId);
    if (!error) {
      setAdminMsg(`Ticket #${ticketId} updated to ${nextStatus.toUpperCase()}.`);
      fetchTickets();
    }
  }

  async function handleAddOrUpdateUser(e) {
    e.preventDefault();
    const target = newUserEmail.trim().toLowerCase();
    if (!target) return;
    setAdminMsg('');

    const { error } = await supabase.from('user_roles').upsert({
      email: target,
      role: newUserRole,
      assigned_squad: newUserSquad,
    });

    if (error) {
      setAdminMsg('Error: ' + error.message);
    } else {
      setAdminMsg(`Saved ${target} as ${newUserRole.toUpperCase()} (${newUserSquad}).`);
      setNewUserEmail('');
      checkUserRole(session?.user?.email || userEmail);
    }
  }

  async function handleToggleUserRole(targetEmail, currentRole, currentSquad) {
    const nextRole = currentRole === 'admin' ? 'user' : 'admin';
    await supabase.from('user_roles').upsert({
      email: targetEmail,
      role: nextRole,
      assigned_squad: currentSquad || 'MITAOE SE-A',
    });
    checkUserRole(session?.user?.email || userEmail);
  }

  async function handleDeleteLog(logId) {
    const { error } = await supabase.from('activity_logs').delete().eq('id', logId);
    if (!error) {
      setAdminMsg('Audit log entry removed.');
      fetchRealLogs();
    } else {
      setAdminMsg('Delete failed: ' + error.message);
    }
  }

  function handleUpdateMonthlyCap(val) {
    const parsed = Math.max(100, Number(val) || 1500);
    setMonthlyCarbonCap(parsed);
    localStorage.setItem('ecopulse_monthly_cap', String(parsed));
  }

  function handleExportCsv() {
    const headers = [
      'ID',
      'Date',
      'User Email',
      'Squad',
      'Transport',
      'Distance (km)',
      'Electricity (kWh)',
      'Diet',
      'Waste (kg)',
      'Total CO2e (kg)',
      'Document URL',
      'Outlier Flag',
    ];
    const rows = logs.map((r) => [
      r.id,
      r.log_date,
      r.user_email,
      r.squad_name || 'MITAOE SE-A',
      r.transport_mode,
      r.distance_km,
      r.electricity_kwh,
      r.diet_type,
      r.waste_kg,
      r.total_co2_kg,
      r.attachment_url || 'None',
      Number(r.total_co2_kg) > 25 ? 'HIGH_OUTLIER' : 'NORMAL',
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'EcoPulse_MITAOE_Admin_Audit.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function handleChatFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type.startsWith('image/')) {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const scale = Math.min(1, 1024 / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.75);
        URL.revokeObjectURL(url);
        setChatFile({
          file,
          previewUrl: compressedDataUrl,
          base64Data: compressedDataUrl.split(',')[1],
          mimeType: 'image/jpeg',
          name: file.name,
        });
      };
      img.src = url;
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        setChatFile({
          file,
          previewUrl: null,
          base64Data: result.split(',')[1],
          mimeType: file.type || 'application/pdf',
          name: file.name,
        });
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  }

  async function handleSendChat(e, quickPrompt = null) {
    if (e) e.preventDefault();
    const rawText = (quickPrompt || chatInput).trim();
    if ((!rawText && !chatFile) || chatLoading) return;

    const displayUserText = chatFile
      ? `${rawText || 'Check if this item is reusable/recyclable'}\n📎 Attached: ${chatFile.name}`
      : rawText;

    const updatedHistory = [...chatMessages, { role: 'user', text: displayUserText }];
    setChatMessages(updatedHistory);

    const pendingAttachment = chatFile
      ? {
        base64Data: chatFile.base64Data,
        mimeType: chatFile.mimeType,
        fileName: chatFile.name,
      }
      : null;

    setChatInput('');
    setChatFile(null);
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
          attachment: pendingAttachment,
          context: {
            transportMode,
            distanceKm: Number(distanceKm),
            electricityKwh: Number(electricityKwh),
            dietType,
            wasteKg: Number(wasteKg),
            recycledKg: Number(recycledKg),
            compostedKg: Number(compostedKg),
            diversionRatePct,
            totalDaily: stats.totalDaily,
            monthlyEstimate: stats.monthlyEstimate,
            topDriver: stats.topDriver.name,
            recentLogsCount: logs.length,
          },
        }),
      });

      const rawTextResponse = await res.text();
      if (!rawTextResponse || !rawTextResponse.trim()) {
        throw new Error(`Empty response from /api/eco-coach (HTTP ${res.status})`);
      }

      let data;
      try {
        data = JSON.parse(rawTextResponse);
      } catch {
        throw new Error(
          `Invalid JSON from /api/eco-coach (HTTP ${res.status}): ${rawTextResponse.slice(0, 140)}`
        );
      }

      let assistantReply =
        data.reply || data.error || 'Sorry, I could not respond right now.';

      if (data.shouldLog && data.extractedLog) {
        const log = data.extractedLog;
        setTransportMode(log.transportMode || transportMode);
        setDistanceKm(log.distanceKm ?? distanceKm);
        setElectricityKwh(log.electricityKwh ?? electricityKwh);
        setDietType(log.dietType || dietType);
        setWasteKg(log.wasteKg ?? wasteKg);
        if (log.recycledKg !== undefined) setRecycledKg(log.recycledKg);
        if (log.compostedKg !== undefined) setCompostedKg(log.compostedKg);

        const freshBase = calculateDailyFootprint({
          transportMode: log.transportMode || transportMode,
          distanceKm: log.distanceKm ?? distanceKm,
          electricityKwh: log.electricityKwh ?? electricityKwh,
          dietType: log.dietType || dietType,
          wasteKg: log.wasteKg ?? wasteKg,
        });
        const diverted =
          Number(log.recycledKg ?? recycledKg) +
          Number(log.compostedKg ?? compostedKg);
        const netFreshCo2 = Math.max(
          0,
          Number((freshBase.totalDaily - diverted * 0.45).toFixed(2))
        );

        const activeEmail = (session?.user?.email || userEmail).trim().toLowerCase();

        if (activeEmail) {
          const { error } = await supabase.from('activity_logs').insert([
            {
              user_email: activeEmail,
              squad_name: squadName,
              transport_mode: log.transportMode || transportMode,
              distance_km: Number(log.distanceKm ?? distanceKm),
              electricity_kwh: Number(log.electricityKwh ?? electricityKwh),
              diet_type: log.dietType || dietType,
              waste_kg: Number(log.wasteKg ?? wasteKg),
              total_co2_kg: netFreshCo2,
            },
          ]);

          if (!error) {
            assistantReply += `\n\n✅ Auto-logged (${netFreshCo2.toFixed(2)} kg net CO₂e) to ${squadName}.`;
            fetchRealLogs();
          }
        } else {
          assistantReply += `\n\nℹ️ Calculator updated (${netFreshCo2.toFixed(2)} kg net CO₂e). Sign in or enter email to auto-save!`;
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
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setSession(null);
    setUserEmail('');
    setUserRole('user');
    if (activeTab === 'admin') setActiveTab('dashboard');
  }

  function handleDownloadCertificate() {
    const name = session?.user?.email || userEmail || 'MITAOE Student';
    const certText = [
      '====================================================',
      '   ECOPULSE CAMPUS CLIMATE ACTION CERTIFICATE',
      '   MIT Academy of Engineering (MITAOE), Alandi, Pune',
      '====================================================',
      `Issued To       : ${name}`,
      `Access Role     : ${userRole.toUpperCase()}`,
      `Squad           : ${squadName}`,
      `Net Daily CO2e  : ${stats.totalDaily.toFixed(2)} kg CO2e/day`,
      `3R Diversion    : ${diversionRatePct}% (${divertedWasteKg.toFixed(2)} kg recovered)`,
      `UN SDG Score    : ${overallSdgScore}% (SDG 11, 12, 13)`,
      `Green Streak    : ${greenStreak} low-carbon days`,
      `Trees Offset    : ${stats.treesNeeded} mature trees/year`,
      `Verified On     : ${new Date().toLocaleDateString()}`,
      '====================================================',
    ].join('\n');

    const blob = new Blob([certText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'EcoPulse_MITAOE_Green_Certificate.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  const activeEmailLower = (session?.user?.email || userEmail).trim().toLowerCase();
  const personalLogs = logs.filter(
    (r) => (r.user_email || '').toLowerCase() === activeEmailLower
  );
  const visibleUserLogs = userRole === 'admin' ? logs : personalLogs;
  const visibleTickets =
    userRole === 'admin'
      ? tickets
      : tickets.filter((t) => (t.user_email || '').toLowerCase() === activeEmailLower);

  let greenStreak = 0;
  for (const entry of personalLogs) {
    if (Number(entry.total_co2_kg) <= 3.3) {
      greenStreak += 1;
    } else {
      break;
    }
  }

  const earnedBadges = [
    {
      name: 'First Telemetry Sync',
      unlocked: personalLogs.length >= 1,
    },
    {
      name: '3-Day UN Target Streak',
      unlocked: greenStreak >= 3,
    },
    {
      name: '3R Waste Champion (≥50%)',
      unlocked: diversionRatePct >= 50 && divertedWasteKg > 0,
    },
  ];

  const budgetUsedPct = Math.min(
    100,
    Math.round((totalLoggedCo2 / monthlyCarbonCap) * 100)
  );
  const flaggedOutliers = logs.filter((r) => Number(r.total_co2_kg) > 25);

  const squadMap = logs.reduce((acc, row) => {
    const key = row.squad_name || 'MITAOE SE-A';
    if (!acc[key]) acc[key] = { squad: key, entries: 0, totalCo2: 0 };
    acc[key].entries += 1;
    acc[key].totalCo2 += Number(row.total_co2_kg || 0);
    return acc;
  }, {});
  const squadLeaderboard = Object.values(squadMap)
    .map((s) => ({
      ...s,
      avgCo2: s.entries > 0 ? s.totalCo2 / s.entries : 0,
    }))
    .sort((a, b) => a.avgCo2 - b.avgCo2);

  const hasCurrentInput = stats.totalDaily > 0;
  const doughnutData = {
    labels: ['Transport', 'Home Energy', 'Diet', 'Solid Waste'],
    datasets: [
      {
        data: hasCurrentInput
          ? [stats.transportCo2, stats.energyCo2, stats.dietCo2, stats.wasteCo2]
          : [1],
        backgroundColor: hasCurrentInput
          ? ['#4edea3', '#ffb95f', '#9ddf2e', '#ff6b6b']
          : ['#1b2b3f'],
        borderWidth: 0,
      },
    ],
  };

  const recentChronological = [...visibleUserLogs].slice(0, 10).reverse();
  const lineData = {
    labels: recentChronological.map((r) => r.log_date),
    datasets: [
      {
        label: 'Logged CO₂e (kg/day)',
        data: recentChronological.map((r) => Number(r.total_co2_kg)),
        borderColor: '#4edea3',
        backgroundColor: 'rgba(78, 222, 163, 0.14)',
        tension: 0.35,
        fill: true,
      },
      {
        label: 'UN Target (3.3 kg/day)',
        data: recentChronological.map(() => 3.3),
        borderColor: '#ffb95f',
        borderDash: [5, 5],
        pointRadius: 0,
      },
    ],
  };

  const navItems = [
    { id: 'dashboard', label: 'Dashboard & AI Coach', icon: LayoutGrid },
    { id: 'material3r', label: '3Rs & Material Balance', icon: Scale },
    { id: 'offsets', label: 'Climate Offsets Hub', icon: Leaf },
    { id: 'squads', label: 'MITAOE Squads', icon: Users },
    { id: 'support', label: 'Enquiry & Support', icon: LifeBuoy },
    ...(userRole === 'admin'
      ? [{ id: 'admin', label: 'Admin Governance', icon: ShieldCheck }]
      : []),
  ];

  return (
    <div
      className="min-h-screen bg-[#031427] text-[#d3e4fe] flex flex-col"
      style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
    >
      {/* Top Telemetry Bar */}
      <header className="fixed top-0 left-0 right-0 h-16 bg-[#0b1c30]/90 backdrop-blur-xl border-b border-[#26364a] z-50 px-4 md:px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#10b981]/20 border border-[#4edea3]/40 flex items-center justify-center text-[#4edea3]">
            <Sprout className="w-5 h-5" />
          </div>
          <div>
            <span
              className="text-lg font-bold tracking-tight text-[#4edea3] notranslate"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              EcoPulse
            </span>
            <span className="hidden sm:inline-block ml-2.5 text-[10px] uppercase tracking-widest px-2 py-0.5 rounded-full bg-[#10b981]/15 text-[#4edea3] border border-[#4edea3]/30">
              {userRole === 'admin' ? 'ADMIN • CAMPUS GOVERNANCE' : 'USER • MITAOE SDG 13'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Auto-Translate Dropdown */}
          <AutoTranslate />

          <div className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#102034] border border-[#26364a] text-xs text-[#ffb95f] font-semibold">
            <Flame className="w-3.5 h-3.5" />
            <span>{greenStreak}-Day Green Streak</span>
          </div>

          <div className="hidden md:flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#102034] border border-[#26364a] text-xs">
            <span className="w-2 h-2 rounded-full bg-[#4edea3] animate-pulse" />
            <span>
              Net Today:{' '}
              <strong className="text-[#4edea3]">
                {stats.totalDaily.toFixed(2)}
              </strong>{' '}
              / 3.30 <span className="notranslate">kg</span> UN Target
            </span>
          </div>

          {session ? (
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1b2b3f] hover:bg-[#26364a] text-xs font-semibold text-[#d3e4fe] transition"
            >
              <LogOut className="w-3.5 h-3.5 text-[#ffb4ab]" />
              <span className="notranslate">{session.user.email.split('@')[0]}</span> ({userRole})
            </button>
          ) : (
            <button
              onClick={handleGoogleLogin}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#4edea3] hover:bg-[#6ffbbe] text-[#003824] text-xs font-bold shadow-[0_0_16px_rgba(78,222,163,0.3)] transition"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign in with Google
            </button>
          )}
        </div>
      </header>

      <div className="flex pt-16 flex-1">
        {/* Left Sidebar */}
        <aside className="hidden lg:flex fixed left-0 top-16 bottom-0 w-60 bg-[#0b1c30]/80 border-r border-[#26364a] flex-col justify-between p-4">
          <div className="space-y-1.5">
            <p className="px-3 text-[10px] uppercase tracking-widest text-[#86948a] mb-2">
              Telemetry Hub
            </p>
            {navItems.map((nav) => {
              const Icon = nav.icon;
              const active = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  onClick={() => setActiveTab(nav.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${active
                    ? 'bg-[#10b981] text-[#002113] font-bold shadow-md'
                    : 'text-[#bbcabf] hover:bg-[#1b2b3f] hover:text-white'
                    }`}
                >
                  <Icon className="w-4 h-4" />
                  {nav.label}
                </button>
              );
            })}
          </div>

          <div className="p-3.5 rounded-xl bg-[#102034] border border-[#26364a] space-y-2">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider">
              <span className="text-[#86948a]">Eco-Badges</span>
              <span className="text-[#9ddf2e] font-bold">
                {earnedBadges.filter((b) => b.unlocked).length}/{earnedBadges.length}
              </span>
            </div>
            <div className="space-y-1.5">
              {earnedBadges.map((b) => (
                <div
                  key={b.name}
                  className={`text-[11px] px-2 py-1 rounded border ${b.unlocked
                    ? 'bg-[#4edea3]/10 border-[#4edea3]/30 text-[#4edea3]'
                    : 'bg-[#0b1c30] border-[#1b2b3f] text-[#86948a]'
                    }`}
                >
                  {b.unlocked ? '✓ ' : '○ '}
                  {b.name}
                </div>
              ))}
            </div>
          </div>
        </aside>

        <main className="flex-1 lg:pl-60 p-4 md:p-6 space-y-6 max-w-7xl mx-auto w-full">
          {/* Mobile Tab Bar */}
          <div className="flex lg:hidden gap-2 overflow-x-auto pb-1">
            {navItems.map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${activeTab === t.id
                  ? 'bg-[#4edea3] text-[#003824]'
                  : 'bg-[#102034] text-[#bbcabf]'
                  }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Top 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-xl bg-[#102034] border border-[#26364a] p-4 flex flex-col justify-between">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#86948a]">
                    Net Daily Carbon Output
                  </span>
                  <p
                    className="text-3xl font-bold text-[#4edea3] mt-1"
                    style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                  >
                    {stats.totalDaily.toFixed(2)}
                  </p>
                  <span className="text-xs text-[#bbcabf]">
                    kg CO₂e/day (-{threeRSavingsCo2} kg 3R credit)
                  </span>
                </div>
                <div className="w-9 h-9 rounded-lg bg-[#4edea3]/10 text-[#4edea3] flex items-center justify-center">
                  <CloudUpload className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 pt-2 border-t border-[#1b2b3f] flex justify-between text-[11px]">
                <span className="text-[#9ddf2e] font-semibold">
                  Top: {stats.topDriver.name}
                </span>
                <span className="text-[#bbcabf]">CEA Verified</span>
              </div>
            </div>

            <div className="rounded-xl bg-[#102034] border border-[#26364a] p-4 flex flex-col justify-between">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#86948a]">
                    3R Waste Diversion &amp; SDG Score
                  </span>
                  <p
                    className="text-3xl font-bold text-white mt-1"
                    style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                  >
                    {diversionRatePct}%
                  </p>
                  <span className="text-xs text-[#bbcabf]">
                    UN SDG Compliance: {overallSdgScore}%
                  </span>
                </div>
                <div className="w-9 h-9 rounded-lg bg-[#4edea3]/10 text-[#4edea3] flex items-center justify-center">
                  <Recycle className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 pt-2 border-t border-[#1b2b3f] flex justify-between text-[11px]">
                <span className="text-[#4edea3]">
                  {divertedWasteKg.toFixed(2)} kg recovered
                </span>
                <span className="text-[#bbcabf]">SDG 11 • 12 • 13</span>
              </div>
            </div>

            <div className="rounded-xl bg-[#102034] border border-[#26364a] p-4 flex flex-col justify-between">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#86948a]">
                    Biomass Equivalent
                  </span>
                  <p
                    className="text-3xl font-bold text-[#9ddf2e] mt-1"
                    style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                  >
                    {stats.treesNeeded}
                  </p>
                  <span className="text-xs text-[#bbcabf]">
                    Mature Trees / yr to offset
                  </span>
                </div>
                <div className="w-9 h-9 rounded-lg bg-[#9ddf2e]/10 text-[#9ddf2e] flex items-center justify-center">
                  <Trees className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 pt-2 border-t border-[#1b2b3f] flex justify-between text-[11px]">
                <span className="text-[#9ddf2e]">21 kg CO₂ / tree / yr</span>
                <span className="text-[#bbcabf]">MITAOE Green Index</span>
              </div>
            </div>

            <div className="rounded-xl bg-[#102034] border border-[#26364a] p-4 flex flex-col justify-between">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#86948a]">
                    {userRole === 'admin' ? 'Campus-Wide Logs' : 'Your Audit Logs'}
                  </span>
                  <p
                    className="text-3xl font-bold text-[#ffb95f] mt-1"
                    style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                  >
                    {visibleUserLogs.length}
                  </p>
                  <span className="text-xs text-[#bbcabf]">
                    {totalLoggedCo2.toFixed(1)} kg campus cumulative
                  </span>
                </div>
                <div className="w-9 h-9 rounded-lg bg-[#ffb95f]/10 text-[#ffb95f] flex items-center justify-center">
                  <Award className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 pt-2 border-t border-[#1b2b3f] flex justify-between text-[11px]">
                <span className="text-[#ffb95f] font-semibold">{squadName}</span>
                <span className="text-[#bbcabf] uppercase">{userRole}</span>
              </div>
            </div>
          </div>

          {/* VIEW 1: DASHBOARD & AI COACH */}
          {activeTab === 'dashboard' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              <div className="xl:col-span-5 space-y-6">
                <form
                  onSubmit={handleSaveRealLog}
                  className="rounded-xl bg-[#102034] border border-[#26364a] p-5 space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-[#1b2b3f] pb-3">
                    <h2 className="text-sm font-bold text-white">
                      Quick Emission &amp; 3R Telemetry Logger
                    </h2>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#4edea3]/15 text-[#4edea3] font-bold">
                      Supabase Sync
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#bbcabf] mb-1">
                        Email
                      </label>
                      <input
                        type="email"
                        placeholder="you@gmail.com"
                        value={session?.user?.email || userEmail}
                        onChange={(e) => {
                          setUserEmail(e.target.value);
                          checkUserRole(e.target.value);
                        }}
                        disabled={Boolean(session)}
                        required
                        className="w-full bg-[#0b1c30] border border-[#26364a] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#4edea3]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#bbcabf] mb-1">
                        MITAOE Squad
                      </label>
                      <select
                        value={squadName}
                        onChange={(e) => setSquadName(e.target.value)}
                        className="w-full bg-[#0b1c30] border border-[#26364a] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#4edea3]"
                      >
                        <option value="MITAOE SE-A">MITAOE SE-A</option>
                        <option value="Alandi Commuters">Alandi Commuters</option>
                        <option value="Hostel Green Squad">
                          Hostel Green Squad
                        </option>
                      </select>
                    </div>
                  </div>

                  {/* Campus Commute Route Preset & Live GPS */}
                  <div className="p-3 rounded-lg bg-[#0b1c30] border border-[#26364a] space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-1 text-[11px] font-semibold text-[#4edea3]">
                        <MapPin className="w-3.5 h-3.5" /> Pune–Alandi Route Preset
                      </label>
                      <button
                        type="button"
                        onClick={handleUseLiveGps}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#4edea3]/15 hover:bg-[#4edea3]/25 text-[#4edea3] text-[10px] font-bold"
                      >
                        <Navigation className="w-3 h-3" /> Use Live GPS
                      </button>
                    </div>
                    <select
                      value={selectedRoute}
                      onChange={(e) => handleRouteSelect(e.target.value)}
                      className="w-full bg-[#102034] border border-[#26364a] rounded-lg px-2.5 py-1.5 text-xs text-white"
                    >
                      {CAMPUS_ROUTES.map((rt) => (
                        <option key={rt.id} value={rt.id}>
                          {rt.label}
                        </option>
                      ))}
                    </select>
                    {gpsStatus && (
                      <p className="text-[10px] text-[#9ddf2e]">{gpsStatus}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="flex items-center gap-1 text-[11px] text-[#bbcabf] mb-1">
                        <Car className="w-3.5 h-3.5 text-[#4edea3]" /> Transport
                      </label>
                      <select
                        value={transportMode}
                        onChange={(e) => setTransportMode(e.target.value)}
                        className="w-full bg-[#0b1c30] border border-[#26364a] rounded-lg px-3 py-2 text-xs text-white"
                      >
                        <option value="walk_cycle">Walk / Cycle</option>
                        <option value="metro_bus">PMPML Bus / Metro</option>
                        <option value="two_wheeler">2-Wheeler</option>
                        <option value="car_petrol">Petrol Car</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#bbcabf] mb-1">
                        Distance (km)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={distanceKm}
                        onChange={(e) => {
                          setSelectedRoute('custom');
                          setDistanceKm(e.target.value);
                        }}
                        className="w-full bg-[#0b1c30] border border-[#26364a] rounded-lg px-3 py-2 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="flex items-center gap-1 text-[11px] text-[#bbcabf] mb-1">
                        <Zap className="w-3.5 h-3.5 text-[#ffb95f]" /> Electricity
                        (kWh)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={electricityKwh}
                        onChange={(e) => setElectricityKwh(e.target.value)}
                        className="w-full bg-[#0b1c30] border border-[#26364a] rounded-lg px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="flex items-center gap-1 text-[11px] text-[#bbcabf] mb-1">
                        <Utensils className="w-3.5 h-3.5 text-[#9ddf2e]" /> Diet
                        Profile
                      </label>
                      <select
                        value={dietType}
                        onChange={(e) => setDietType(e.target.value)}
                        className="w-full bg-[#0b1c30] border border-[#26364a] rounded-lg px-3 py-2 text-xs text-white"
                      >
                        <option value="vegan">Vegan (1.5 kg)</option>
                        <option value="vegetarian">Vegetarian (2.1 kg)</option>
                        <option value="mixed">Mixed (3.3 kg)</option>
                        <option value="heavy_meat">High Meat (4.8 kg)</option>
                      </select>
                    </div>
                  </div>

                  {/* Head 1: Reduce, Reuse, Recycle (3R Waste Segregation) */}
                  <div className="p-3 rounded-lg bg-[#0b1c30] border border-[#26364a] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-[#9ddf2e]">
                        <Recycle className="w-3.5 h-3.5" /> 3R Solid Waste Segregation (kg)
                      </span>
                      <span className="text-[10px] font-bold text-[#4edea3]">
                        Diversion: {diversionRatePct}%
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-[#ff6b6b] mb-1">
                          Landfill (kg)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.1"
                          value={wasteKg}
                          onChange={(e) => setWasteKg(e.target.value)}
                          className="w-full bg-[#102034] border border-[#26364a] rounded px-2 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#4edea3] mb-1">
                          Recycled (kg)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.1"
                          value={recycledKg}
                          onChange={(e) => setRecycledKg(e.target.value)}
                          className="w-full bg-[#102034] border border-[#26364a] rounded px-2 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#9ddf2e] mb-1">
                          Reused/Compost
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.1"
                          value={compostedKg}
                          onChange={(e) => setCompostedKg(e.target.value)}
                          className="w-full bg-[#102034] border border-[#26364a] rounded px-2 py-1.5 text-xs text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Upload Bill / Report / Supporting Document */}
                  <div className="p-3 rounded-lg bg-[#0b1c30] border border-dashed border-[#4edea3]/40 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 overflow-hidden">
                      <Paperclip className="w-4 h-4 text-[#4edea3] shrink-0" />
                      <div className="truncate">
                        <p className="text-[11px] font-semibold text-white truncate">
                          {telemetryFile
                            ? telemetryFile.name
                            : 'Attach Bill, Report, or Fuel Receipt'}
                        </p>
                        <p className="text-[10px] text-[#86948a]">
                          PDF, JPG, PNG, DOCX (Max 10MB)
                        </p>
                      </div>
                    </div>
                    {telemetryFile ? (
                      <button
                        type="button"
                        onClick={() => setTelemetryFile(null)}
                        className="p-1 text-[#ffb4ab] hover:bg-[#1b2b3f] rounded"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    ) : (
                      <label className="cursor-pointer px-2.5 py-1.5 rounded-lg bg-[#4edea3]/15 hover:bg-[#4edea3]/25 text-[#4edea3] text-[11px] font-bold shrink-0">
                        Browse File
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.csv"
                          className="hidden"
                          onChange={(e) =>
                            setTelemetryFile(e.target.files?.[0] || null)
                          }
                        />
                      </label>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2.5 rounded-lg bg-[#4edea3] hover:bg-[#6ffbbe] text-[#003824] font-bold text-xs flex items-center justify-center gap-2 shadow-[0_0_16px_rgba(78,222,163,0.25)] transition"
                  >
                    <CloudUpload className="w-4 h-4" />
                    {saving ? 'Uploading & Syncing...' : 'Save Telemetry & Document'}
                  </button>

                  {statusMsg && (
                    <p className="text-xs text-[#4edea3] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> {statusMsg}
                    </p>
                  )}
                </form>

                {/* Conversational Gemini AI Auto-Logger (with Product Image / File Upload) */}
                <div className="rounded-xl bg-[#102034] border border-[#26364a] overflow-hidden flex flex-col">
                  <div className="bg-[#0b1c30] px-4 py-3 border-b border-[#26364a] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Bot className="w-4 h-4 text-[#4edea3]" />
                      <span className="text-xs font-bold text-white">
                        Talk to EcoPulse AI (Auto-Logger)
                      </span>
                    </div>
                    <span className="text-[10px] text-[#4edea3] uppercase tracking-wider">
                      Gemini Vision
                    </span>
                  </div>

                  <div className="p-4 h-64 overflow-y-auto space-y-3 bg-[#031427]/60">
                    {chatMessages.map((m, idx) => (
                      <div
                        key={idx}
                        className={`flex items-start gap-2 ${m.role === 'user' ? 'justify-end' : 'justify-start'
                          }`}
                      >
                        {m.role === 'assistant' && (
                          <div className="w-6 h-6 rounded-full bg-[#4edea3]/15 text-[#4edea3] flex items-center justify-center shrink-0">
                            <Bot className="w-3.5 h-3.5" />
                          </div>
                        )}
                        <div
                          className={`max-w-[82%] px-3 py-2 rounded-xl text-xs leading-relaxed whitespace-pre-line ${m.role === 'user'
                            ? 'bg-[#4edea3] text-[#003824] font-medium'
                            : 'bg-[#102034] border border-[#26364a] text-[#d3e4fe]'
                            }`}
                        >
                          {m.text}
                        </div>
                        {m.role === 'user' && (
                          <div className="w-6 h-6 rounded-full bg-[#1b2b3f] text-white flex items-center justify-center shrink-0">
                            <User className="w-3.5 h-3.5" />
                          </div>
                        )}
                      </div>
                    ))}
                    {chatLoading && (
                      <p className="text-[11px] text-[#4edea3] animate-pulse">
                        EcoPulse AI is analyzing...
                      </p>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <div className="px-3 py-2 bg-[#0b1c30] border-t border-[#1b2b3f] flex gap-1.5 overflow-x-auto">
                    {[
                      'I rode my bike 14 km to Alandi & used 3 kWh',
                      'Is this item reusable or recyclable?',
                      'Add this to my daily log',
                    ].map((qp) => (
                      <button
                        key={qp}
                        type="button"
                        onClick={() => handleSendChat(null, qp)}
                        className="text-[10px] whitespace-nowrap px-2.5 py-1 rounded-full bg-[#102034] text-[#4edea3] border border-[#26364a] hover:border-[#4edea3]"
                      >
                        {qp}
                      </button>
                    ))}
                  </div>

                  {/* Selected Image / File Preview Bar */}
                  {chatFile && (
                    <div className="px-3 py-2 bg-[#0b1c30] border-t border-[#26364a] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 overflow-hidden">
                        {chatFile.previewUrl ? (
                          <img
                            src={chatFile.previewUrl}
                            alt="Preview"
                            className="w-8 h-8 rounded object-cover border border-[#4edea3]/40 shrink-0"
                          />
                        ) : (
                          <FileText className="w-4 h-4 text-[#4edea3] shrink-0" />
                        )}
                        <span className="text-[11px] text-[#d3e4fe] truncate">
                          {chatFile.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setChatFile(null)}
                        className="p-1 text-[#ffb4ab] hover:bg-[#1b2b3f] rounded"
                        title="Remove file"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <form
                    onSubmit={handleSendChat}
                    className="p-3 bg-[#102034] border-t border-[#26364a] flex items-center gap-2"
                  >
                    <label
                      title="Upload product photo, bill, or file"
                      className="p-2 rounded-lg bg-[#0b1c30] border border-[#26364a] hover:border-[#4edea3] text-[#4edea3] cursor-pointer transition shrink-0"
                    >
                      <Paperclip className="w-4 h-4" />
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={handleChatFileSelect}
                      />
                    </label>

                    <input
                      type="text"
                      placeholder={
                        chatFile
                          ? 'Ask "Is this reusable?" or say "Add to my daily log"...'
                          : 'Describe your day or upload a product photo...'
                      }
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      className="flex-1 bg-[#0b1c30] border border-[#26364a] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#4edea3]"
                    />

                    <button
                      type="submit"
                      disabled={chatLoading || (!chatInput.trim() && !chatFile)}
                      className="p-2 bg-[#4edea3] text-[#003824] rounded-lg font-bold disabled:opacity-50 shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              </div>

              <div className="xl:col-span-7 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-[#102034] border border-[#26364a] p-5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#bbcabf] mb-3">
                      Emission Source Breakdown
                    </h3>
                    <div className="h-52">
                      <Doughnut
                        data={doughnutData}
                        options={{
                          maintainAspectRatio: false,
                          plugins: {
                            legend: {
                              display: hasCurrentInput,
                              position: 'bottom',
                              labels: { color: '#d3e4fe', boxWidth: 10 },
                            },
                          },
                        }}
                      />
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#102034] border border-[#26364a] p-5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#bbcabf] mb-3">
                      {userRole === 'admin'
                        ? 'Campus-Wide Telemetry Trend'
                        : 'Your Personal Telemetry Trend'}
                    </h3>
                    <div className="h-52 flex items-center justify-center">
                      {loadingLogs ? (
                        <p className="text-xs text-[#86948a]">Loading...</p>
                      ) : visibleUserLogs.length === 0 ? (
                        <p className="text-xs text-[#86948a] text-center">
                          No logs yet for this account. Save an entry or chat with AI to plot.
                        </p>
                      ) : (
                        <Line
                          data={lineData}
                          options={{
                            maintainAspectRatio: false,
                            scales: {
                              x: { ticks: { color: '#86948a' } },
                              y: {
                                ticks: { color: '#86948a' },
                                beginAtZero: true,
                              },
                            },
                            plugins: {
                              legend: {
                                position: 'bottom',
                                labels: { color: '#d3e4fe', boxWidth: 10 },
                              },
                            },
                          }}
                        />
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#102034] border border-[#26364a] p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-[#4edea3]">
                      <Sparkles className="w-4 h-4" />
                      Reduction-First Action Simulator (Top Driver:{' '}
                      {stats.topDriver.name})
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {recommendations.map((rec) => (
                      <label
                        key={rec.title}
                        className="flex items-start gap-3 p-3.5 rounded-lg bg-[#0b1c30] border border-[#26364a] hover:border-[#4edea3] cursor-pointer transition"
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
                          className="mt-1 accent-[#4edea3]"
                        />
                        <div>
                          <p className="text-xs font-semibold text-white">
                            {rec.title}
                          </p>
                          <p className="text-[11px] text-[#9ddf2e] mt-0.5">
                            Avoids ~{rec.saveKg} kg CO₂e / month
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Recent Attached Bills & Reports Vault */}
                <div className="rounded-xl bg-[#102034] border border-[#26364a] p-5 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#bbcabf] flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#4edea3]" />
                    Uploaded Bills, Reports &amp; Verification Vault
                  </h3>
                  {visibleUserLogs.filter((l) => l.attachment_url).length === 0 ? (
                    <p className="text-xs text-[#86948a]">
                      No supporting bills or reports uploaded yet. Attach a PDF or photo in the logger on the left.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {visibleUserLogs
                        .filter((l) => l.attachment_url)
                        .slice(0, 6)
                        .map((item) => (
                          <a
                            key={item.id}
                            href={item.attachment_url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center justify-between p-2.5 rounded-lg bg-[#0b1c30] border border-[#26364a] hover:border-[#4edea3] text-xs transition"
                          >
                            <div className="truncate pr-2">
                              <p className="font-semibold text-white truncate">
                                {item.attachment_name || 'Attached Document'}
                              </p>
                              <p className="text-[10px] text-[#86948a]">
                                {item.log_date} • {Number(item.total_co2_kg).toFixed(2)} kg CO₂e
                              </p>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-[#4edea3] shrink-0" />
                          </a>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: 3Rs, MATERIAL BALANCE & SUSTAINABLE DEVELOPMENT LAB (Heads 1-4) */}
          {activeTab === 'material3r' && (
            <div className="space-y-6">
              <div className="rounded-xl bg-[#0b1c30] border border-[#26364a] p-6">
                <h2 className="text-2xl font-bold text-white mt-1">
                  3R Circularity, Material Balance &amp; SDG Intelligence Lab
                </h2>
                <p className="text-xs text-[#bbcabf] mt-1 max-w-3xl">
                  Real-time conservation-of-mass modeling, 3R waste diversion accounting, UN Sustainable Development Goal scoring, and environmental engineering innovations.
                </p>
              </div>

              {/* Head 2: Material Balance Concept Visualizer */}
              <div className="rounded-xl bg-[#102034] border border-[#26364a] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1b2b3f] pb-3">
                  <div>
                    <span className="text-[10px] uppercase tracking-widest text-[#ffb95f] font-bold">
                      Pollution Monitoring &amp; Control
                    </span>
                    <h3 className="text-base font-bold text-white">
                      Live Carbon &amp; Resource Material Balance Equation
                    </h3>
                  </div>
                  <span className="text-xs font-mono px-3 py-1 rounded bg-[#0b1c30] border border-[#26364a] text-[#4edea3]">
                    Input = Output + Recovery + Sink + Accumulation
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl bg-[#0b1c30] border border-[#26364a]">
                    <span className="text-[10px] uppercase text-[#86948a]">
                      1. Resource Mass Input
                    </span>
                    <p className="text-2xl font-bold text-white mt-1">
                      {totalMaterialInput.toFixed(2)} kg
                    </p>
                    <p className="text-[11px] text-[#bbcabf] mt-1">
                      Fuel ({inputFuelMassEq} kg) + Coal Eq ({inputGridCoalEq} kg) + Consumables ({inputFoodSolidMass} kg)
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#0b1c30] border border-[#26364a]">
                    <span className="text-[10px] uppercase text-[#86948a]">
                      2. Gross Flue / GHG Output
                    </span>
                    <p className="text-2xl font-bold text-[#ffb95f] mt-1">
                      {baseStats.totalDaily.toFixed(2)} kg
                    </p>
                    <p className="text-[11px] text-[#bbcabf] mt-1">
                      Unmitigated atmospheric CO₂e emission load
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#0b1c30] border border-[#26364a]">
                    <span className="text-[10px] uppercase text-[#86948a]">
                      3. 3R Recovery + Offset Sink
                    </span>
                    <p className="text-2xl font-bold text-[#4edea3] mt-1">
                      -{(threeRSavingsCo2 + sinkOffsetDaily).toFixed(2)} kg
                    </p>
                    <p className="text-[11px] text-[#bbcabf] mt-1">
                      3R Credit ({threeRSavingsCo2} kg) + Sinks ({sinkOffsetDaily} kg/day)
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#0b1c30] border border-[#4edea3]/40">
                    <span className="text-[10px] uppercase text-[#9ddf2e] font-bold">
                      4. Net Residual Accumulation
                    </span>
                    <p className="text-2xl font-bold text-[#9ddf2e] mt-1">
                      {netResidualAccumulation.toFixed(2)} kg
                    </p>
                    <p className="text-[11px] text-[#bbcabf] mt-1">
                      {netResidualAccumulation <= 3.3
                        ? 'Within UN Carbon Neutrality Budget'
                        : 'Exceeds 3.30 kg/day planetary boundary'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Head 1 (3Rs) & Head 3 (Sustainable Development) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-xl bg-[#102034] border border-[#26364a] p-5 space-y-4">
                  <div>
                    <span className="text-[10px] uppercase tracking-widest text-[#9ddf2e] font-bold">
                      Reduce, Reuse, Recycle
                    </span>
                    <h3 className="text-base font-bold text-white mt-0.5">
                      Circular Waste Diversion Breakdown
                    </h3>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-[#bbcabf]">
                          3R Diversion Efficiency (Recycled + Composted/Reused)
                        </span>
                        <span className="font-bold text-[#4edea3]">
                          {diversionRatePct}% ({divertedWasteKg.toFixed(2)} / {totalWasteGenerated.toFixed(2)} kg)
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-[#0b1c30] rounded-full overflow-hidden">
                        <div
                          className="h-2.5 bg-[#4edea3]"
                          style={{ width: `${diversionRatePct}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 text-center">
                      <div className="p-3 rounded-lg bg-[#0b1c30]">
                        <p className="text-[10px] text-[#86948a]">REDUCE</p>
                        <p className="text-sm font-bold text-white mt-1">
                          {simulatedSavings.toFixed(1)} kg
                        </p>
                        <p className="text-[10px] text-[#bbcabf]">Monthly avoided</p>
                      </div>
                      <div className="p-3 rounded-lg bg-[#0b1c30]">
                        <p className="text-[10px] text-[#86948a]">REUSE/COMPOST</p>
                        <p className="text-sm font-bold text-[#9ddf2e] mt-1">
                          {Number(compostedKg).toFixed(2)} kg
                        </p>
                        <p className="text-[10px] text-[#bbcabf]">Organic recovery</p>
                      </div>
                      <div className="p-3 rounded-lg bg-[#0b1c30]">
                        <p className="text-[10px] text-[#86948a]">RECYCLE</p>
                        <p className="text-sm font-bold text-[#4edea3] mt-1">
                          {Number(recycledKg).toFixed(2)} kg
                        </p>
                        <p className="text-[10px] text-[#bbcabf]">Material loop</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#102034] border border-[#26364a] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] uppercase tracking-widest text-[#4edea3] font-bold">
                        Sustainable Development
                      </span>
                      <h3 className="text-base font-bold text-white mt-0.5">
                        UN SDG Campus Alignment Matrix
                      </h3>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#4edea3]/15 text-[#4edea3] text-xs font-bold">
                      Overall: {overallSdgScore}%
                    </span>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="p-3 rounded-lg bg-[#0b1c30] flex items-center justify-between">
                      <div>
                        <p className="font-bold text-white">
                          SDG 11: Sustainable Cities &amp; Commutes
                        </p>
                        <p className="text-[11px] text-[#86948a]">
                          Active/Public Transit adoption (PMPML, Metro, Walk/Cycle)
                        </p>
                      </div>
                      <span className="font-bold text-[#4edea3]">{sdg11Score}%</span>
                    </div>

                    <div className="p-3 rounded-lg bg-[#0b1c30] flex items-center justify-between">
                      <div>
                        <p className="font-bold text-white">
                          SDG 12: Responsible Consumption &amp; Production
                        </p>
                        <p className="text-[11px] text-[#86948a]">
                          3R Waste segregation &amp; landfill diversion efficiency
                        </p>
                      </div>
                      <span className="font-bold text-[#9ddf2e]">{sdg12Score}%</span>
                    </div>

                    <div className="p-3 rounded-lg bg-[#0b1c30] flex items-center justify-between">
                      <div>
                        <p className="font-bold text-white">
                          SDG 13: Climate Action
                        </p>
                        <p className="text-[11px] text-[#86948a]">
                          Adherence to 3.30 kg CO₂e/day Paris Agreement target
                        </p>
                      </div>
                      <span className="font-bold text-[#ffb95f]">{sdg13Score}%</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Head 4: Environmental Innovations Architecture */}
              <div className="rounded-xl bg-[#102034] border border-[#26364a] p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#4edea3]" />
                  <span className="text-[10px] uppercase tracking-widest text-[#4edea3] font-bold">
                    Environmental Innovations
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                  <div className="p-3.5 rounded-lg bg-[#0b1c30] border border-[#26364a]">
                    <p className="font-bold text-white">1. Gemini Vision 3R Scanner</p>
                    <p className="text-[11px] text-[#bbcabf] mt-1">
                      Identifies uploaded product photos for reusability/recycling and auto-logs to Supabase.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-[#0b1c30] border border-[#26364a]">
                    <p className="font-bold text-white">2. Haversine GPS Telemetry</p>
                    <p className="text-[11px] text-[#bbcabf] mt-1">
                      Computes live road-adjusted commute distance to MITAOE Alandi without manual guesswork.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-[#0b1c30] border border-[#26364a]">
                    <p className="font-bold text-white">3. Cloud Audit Evidence Vault</p>
                    <p className="text-[11px] text-[#bbcabf] mt-1">
                      Links MSEDCL bills and receipts directly to emission entries in Supabase Storage.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-[#0b1c30] border border-[#26364a]">
                    <p className="font-bold text-white">4. Admin → Users Governance</p>
                    <p className="text-[11px] text-[#bbcabf] mt-1">
                      Hierarchical campus carbon cap monitoring, outlier detection, and ticket resolution.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 3: CLIMATE OFFSETS HUB */}
          {activeTab === 'offsets' && (
            <div className="space-y-6">
              <div className="rounded-xl bg-[#0b1c30] border border-[#26364a] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-[#4edea3] font-bold">
                    Verified Climate Mitigation &amp; Action Hub • ISO-14064
                  </span>
                  <h2 className="text-2xl font-bold text-white mt-1">
                    Climate Offsets &amp; Reduction Actions
                  </h2>
                  <p className="text-xs text-[#bbcabf] mt-1 max-w-2xl">
                    Simulate local Maharashtra carbon sequestration offsets or
                    download your verified MITAOE Green Impact Certificate.
                  </p>
                </div>
                <button
                  onClick={handleDownloadCertificate}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#4edea3] text-[#003824] text-xs font-bold shadow-[0_0_20px_rgba(78,222,163,0.3)] hover:bg-[#6ffbbe] transition self-start"
                >
                  <Download className="w-4 h-4" />
                  Download Green Certificate
                </button>
              </div>

              <div className="space-y-4">
                {OFFSET_PROJECTS.map((proj) => {
                  const chosenKg = selectedTiers[proj.id] || 50;
                  const estInr = (chosenKg * proj.rateInrPerKg).toFixed(0);
                  return (
                    <div
                      key={proj.id}
                      className="rounded-xl bg-[#102034] border border-[#26364a] p-5 flex flex-col lg:flex-row justify-between gap-5"
                    >
                      <div className="space-y-2 max-w-2xl">
                        <div className="flex flex-wrap gap-2 text-[10px] font-bold">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#4edea3]/15 text-[#4edea3]">
                            {proj.badge}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#1b2b3f] text-[#9ddf2e]">
                            Durability: {proj.durability}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-white">
                          {proj.title}
                        </h3>
                        <p className="text-xs text-[#bbcabf] leading-relaxed">
                          {proj.desc}
                        </p>
                        <div className="pt-1">
                          <div className="flex justify-between text-[11px] mb-1">
                            <span className="text-[#bbcabf]">{proj.tag}</span>
                            <span className="text-[#4edea3] font-bold">
                              {proj.fundedPct}% Capacity Active
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-[#1b2b3f] rounded-full overflow-hidden">
                            <div
                              className="h-1.5 bg-gradient-to-r from-[#4edea3] to-[#9ddf2e]"
                              style={{ width: `${proj.fundedPct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="bg-[#0b1c30] border border-[#26364a] rounded-xl p-4 flex flex-col justify-between min-w-[230px]">
                        <div>
                          <span className="text-[10px] uppercase text-[#86948a]">
                            Simulated Offset Tier
                          </span>
                          <div className="flex gap-1.5 mt-2">
                            {[10, 25, 50, 100].map((kg) => (
                              <button
                                key={kg}
                                type="button"
                                onClick={() =>
                                  setSelectedTiers((prev) => ({
                                    ...prev,
                                    [proj.id]: kg,
                                  }))
                                }
                                className={`px-2 py-1 rounded text-[11px] font-bold ${chosenKg === kg
                                  ? 'bg-[#4edea3] text-[#003824]'
                                  : 'bg-[#1b2b3f] text-[#bbcabf]'
                                  }`}
                              >
                                {kg}kg
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between">
                          <span className="text-sm font-bold text-[#4edea3]">
                            ₹{estInr} est.
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setPledgedKg((prev) => prev + chosenKg)
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#9ddf2e] text-[#213600] text-xs font-bold hover:opacity-90"
                          >
                            Simulate +{chosenKg}kg
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* VIEW 4: MITAOE SQUAD LEADERBOARD */}
          {activeTab === 'squads' && (
            <div className="rounded-xl bg-[#102034] border border-[#26364a] p-6 space-y-4">
              <div>
                <span className="text-[10px] uppercase tracking-widest text-[#9ddf2e] font-bold">
                  Live Campus Audit • Ranked by Lowest Avg Daily CO₂e
                </span>
                <h2 className="text-xl font-bold text-white mt-1">
                  MITAOE Campus Squad Leaderboard
                </h2>
                <p className="text-xs text-[#bbcabf]">
                  Calculated in real time from Supabase activity logs across
                  campus squads.
                </p>
              </div>

              {squadLeaderboard.length === 0 ? (
                <p className="text-xs text-[#86948a]">
                  No squad entries logged yet. Save a log on the Dashboard tab
                  to appear on the leaderboard.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#26364a] text-[#86948a] uppercase">
                      <tr>
                        <th className="py-2.5 pr-4">Rank</th>
                        <th className="py-2.5 pr-4">Campus Squad</th>
                        <th className="py-2.5 pr-4">Logs Submitted</th>
                        <th className="py-2.5 text-right">
                          Avg Daily Footprint
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1b2b3f]">
                      {squadLeaderboard.map((sq, idx) => (
                        <tr key={sq.squad}>
                          <td className="py-3 pr-4 font-bold text-[#4edea3]">
                            #{idx + 1}
                          </td>
                          <td className="py-3 pr-4 font-semibold text-white">
                            {sq.squad}
                          </td>
                          <td className="py-3 pr-4 text-[#bbcabf]">
                            {sq.entries} entries
                          </td>
                          <td className="py-3 text-right font-bold text-[#9ddf2e]">
                            {sq.avgCo2.toFixed(2)} kg CO₂e/day
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* VIEW 5: ENQUIRY & SUPPORT TICKET DESK */}
          {activeTab === 'support' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              <div className="xl:col-span-5">
                <form
                  onSubmit={handleCreateTicket}
                  className="rounded-xl bg-[#102034] border border-[#26364a] p-5 space-y-4"
                >
                  <div className="border-b border-[#1b2b3f] pb-3">
                    <span className="text-[10px] uppercase tracking-widest text-[#4edea3] font-bold">
                      Helpdesk &amp; Field Issue Reporting
                    </span>
                    <h2 className="text-base font-bold text-white mt-0.5">
                      Raise an Enquiry or Problem Ticket
                    </h2>
                    <p className="text-[11px] text-[#bbcabf] mt-1">
                      Report emission factor queries, campus environmental issues, or upload supporting bills/photos for Admin review.
                    </p>
                  </div>

                  {!session && (
                    <div>
                      <label className="block text-[11px] text-[#bbcabf] mb-1">
                        Your Email
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="you@mitaoe.ac.in"
                        value={userEmail}
                        onChange={(e) => setUserEmail(e.target.value)}
                        className="w-full bg-[#0b1c30] border border-[#26364a] rounded-lg px-3 py-2 text-xs text-white"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] text-[#bbcabf] mb-1">
                      Issue / Enquiry Category
                    </label>
                    <select
                      value={ticketCategory}
                      onChange={(e) => setTicketCategory(e.target.value)}
                      className="w-full bg-[#0b1c30] border border-[#26364a] rounded-lg px-3 py-2 text-xs text-white"
                    >
                      <option value="Telemetry / Calculation Issue">
                        Telemetry / Calculation Issue
                      </option>
                      <option value="Bill / Audit Verification Request">
                        Bill / Audit Verification Request
                      </option>
                      <option value="Campus Environmental Complaint">
                        Campus Environmental Complaint (Waste / Dust / Energy)
                      </option>
                      <option value="Competition / NGO Certificate Submission">
                        Competition / NGO Certificate Submission
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#bbcabf] mb-1">
                      Subject
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., MSEDCL hostel meter reading verification"
                      value={ticketSubject}
                      onChange={(e) => setTicketSubject(e.target.value)}
                      className="w-full bg-[#0b1c30] border border-[#26364a] rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#bbcabf] mb-1">
                      Problem Description
                    </label>
                    <textarea
                      rows="4"
                      required
                      placeholder="Describe the problem, location, or enquiry in detail..."
                      value={ticketDesc}
                      onChange={(e) => setTicketDesc(e.target.value)}
                      className="w-full bg-[#0b1c30] border border-[#26364a] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#4edea3]"
                    />
                  </div>

                  <div className="p-3 rounded-lg bg-[#0b1c30] border border-dashed border-[#4edea3]/40 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 overflow-hidden">
                      <Paperclip className="w-4 h-4 text-[#4edea3] shrink-0" />
                      <div className="truncate">
                        <p className="text-[11px] font-semibold text-white truncate">
                          {ticketFile
                            ? ticketFile.name
                            : 'Attach Screenshot, Report, or Certificate'}
                        </p>
                        <p className="text-[10px] text-[#86948a]">
                          Optional supporting evidence (PDF, Image, Doc)
                        </p>
                      </div>
                    </div>
                    {ticketFile ? (
                      <button
                        type="button"
                        onClick={() => setTicketFile(null)}
                        className="p-1 text-[#ffb4ab] hover:bg-[#1b2b3f] rounded"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    ) : (
                      <label className="cursor-pointer px-2.5 py-1.5 rounded-lg bg-[#4edea3]/15 hover:bg-[#4edea3]/25 text-[#4edea3] text-[11px] font-bold shrink-0">
                        Attach File
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.csv"
                          className="hidden"
                          onChange={(e) =>
                            setTicketFile(e.target.files?.[0] || null)
                          }
                        />
                      </label>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submittingTicket}
                    className="w-full py-2.5 rounded-lg bg-[#4edea3] hover:bg-[#6ffbbe] text-[#003824] font-bold text-xs flex items-center justify-center gap-2 transition"
                  >
                    <LifeBuoy className="w-4 h-4" />
                    {submittingTicket ? 'Submitting Ticket...' : 'Submit Ticket'}
                  </button>

                  {ticketMsg && (
                    <p className="text-xs text-[#4edea3]">{ticketMsg}</p>
                  )}
                </form>
              </div>

              <div className="xl:col-span-7 rounded-xl bg-[#102034] border border-[#26364a] p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#1b2b3f] pb-3">
                  <div>
                    <h3 className="text-base font-bold text-white">
                      {userRole === 'admin'
                        ? `All Campus Enquiries & Tickets (${visibleTickets.length})`
                        : `Your Raised Tickets (${visibleTickets.length})`}
                    </h3>
                    <p className="text-[11px] text-[#86948a]">
                      Real-time resolution tracking between Students and MITAOE Admins
                    </p>
                  </div>
                </div>

                {visibleTickets.length === 0 ? (
                  <p className="text-xs text-[#86948a] py-8 text-center">
                    No tickets raised yet. Use the form on the left to submit an enquiry or attach a document.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {visibleTickets.map((tk) => (
                      <div
                        key={tk.id}
                        className="p-4 rounded-xl bg-[#0b1c30] border border-[#26364a] space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#1b2b3f] text-[#4edea3]">
                              #{tk.id} • {tk.category}
                            </span>
                            <span className="text-[11px] text-[#86948a]">
                              {tk.user_email}
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${tk.status === 'resolved'
                              ? 'bg-[#4edea3]/20 text-[#4edea3]'
                              : tk.status === 'in_progress'
                                ? 'bg-[#ffb95f]/20 text-[#ffb95f]'
                                : 'bg-[#ff6b6b]/20 text-[#ffb4ab]'
                              }`}
                          >
                            {tk.status.replace('_', ' ')}
                          </span>
                        </div>

                        <h4 className="text-sm font-bold text-white">
                          {tk.subject}
                        </h4>
                        <p className="text-xs text-[#bbcabf] leading-relaxed">
                          {tk.description}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1b2b3f]">
                          {tk.attachment_url ? (
                            <a
                              href={tk.attachment_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 text-[11px] text-[#4edea3] hover:underline"
                            >
                              <Paperclip className="w-3.5 h-3.5" />
                              {tk.attachment_name || 'View Attached Document'}
                            </a>
                          ) : (
                            <span className="text-[10px] text-[#86948a]">
                              No file attached
                            </span>
                          )}

                          {userRole === 'admin' && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateTicketStatus(tk.id, 'in_progress')
                                }
                                className="px-2.5 py-1 rounded bg-[#1b2b3f] hover:bg-[#26364a] text-[10px] text-[#ffb95f] font-bold"
                              >
                                Mark In-Progress
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateTicketStatus(tk.id, 'resolved')
                                }
                                className="px-2.5 py-1 rounded bg-[#4edea3]/20 hover:bg-[#4edea3]/30 text-[10px] text-[#4edea3] font-bold"
                              >
                                Resolve Ticket
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VIEW 6: ADMIN GOVERNANCE */}
          {activeTab === 'admin' && userRole === 'admin' && (
            <div className="space-y-6">
              <div className="rounded-xl bg-[#0b1c30] border border-[#26364a] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-[#ffb95f] font-bold">
                    Hierarchical Access Control • Admin → Users
                  </span>
                  <h2 className="text-2xl font-bold text-white mt-1">
                    MITAOE Carbon Governance &amp; User Directory
                  </h2>
                  <p className="text-xs text-[#bbcabf] mt-1">
                    Manage student/admin permissions, track campus monthly carbon budget, audit attached bills, and export EVS datasets.
                  </p>
                </div>
                <button
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#9ddf2e] text-[#213600] text-xs font-bold hover:opacity-90 transition self-start"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Export Campus CSV Report
                </button>
              </div>

              {adminMsg && (
                <div className="p-3 rounded-lg bg-[#4edea3]/10 border border-[#4edea3]/40 text-xs text-[#4edea3]">
                  {adminMsg}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl bg-[#102034] border border-[#26364a] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">
                      Campus Monthly Carbon Cap (kg CO₂e)
                    </span>
                    <input
                      type="number"
                      min="100"
                      step="100"
                      value={monthlyCarbonCap}
                      onChange={(e) => handleUpdateMonthlyCap(e.target.value)}
                      className="w-28 bg-[#0b1c30] border border-[#26364a] rounded px-2.5 py-1 text-xs text-[#4edea3] font-bold text-right"
                    />
                  </div>
                  <div className="w-full h-2.5 bg-[#0b1c30] rounded-full overflow-hidden">
                    <div
                      className={`h-2.5 ${budgetUsedPct > 85 ? 'bg-[#ff6b6b]' : 'bg-[#4edea3]'
                        }`}
                      style={{ width: `${budgetUsedPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-[#bbcabf]">
                    <span>
                      Used: <strong className="text-white">{totalLoggedCo2.toFixed(1)} kg</strong>
                    </span>
                    <span>{budgetUsedPct}% of {monthlyCarbonCap} kg Cap</span>
                  </div>
                </div>

                <div className="rounded-xl bg-[#102034] border border-[#26364a] p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#ffb95f]">
                      <AlertTriangle className="w-4 h-4" />
                      High-Emission Outlier Alerts (&gt; 25 kg/day)
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#ffb95f]/15 text-[#ffb95f] text-xs font-bold">
                      {flaggedOutliers.length} Flagged
                    </span>
                  </div>
                  <p className="text-[11px] text-[#bbcabf] mt-2">
                    {flaggedOutliers.length === 0
                      ? 'All logged campus entries are within normal daily bounds.'
                      : `${flaggedOutliers.length} entry(s) exceed 25 kg CO₂e/day and are highlighted in red below for audit verification.`}
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleAddOrUpdateUser}
                className="rounded-xl bg-[#102034] border border-[#26364a] p-5 space-y-4"
              >
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#4edea3]" />
                  Assign Role &amp; Squad to User
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <input
                    type="email"
                    required
                    placeholder="student@mitaoe.ac.in"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    className="bg-[#0b1c30] border border-[#26364a] rounded-lg px-3 py-2 text-xs text-white"
                  />
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value)}
                    className="bg-[#0b1c30] border border-[#26364a] rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="user">User (Student)</option>
                    <option value="admin">Admin (Faculty / Coordinator)</option>
                  </select>
                  <select
                    value={newUserSquad}
                    onChange={(e) => setNewUserSquad(e.target.value)}
                    className="bg-[#0b1c30] border border-[#26364a] rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="MITAOE SE-A">MITAOE SE-A</option>
                    <option value="Alandi Commuters">Alandi Commuters</option>
                    <option value="Hostel Green Squad">Hostel Green Squad</option>
                    <option value="MITAOE Admin">MITAOE Admin</option>
                  </select>
                  <button
                    type="submit"
                    className="py-2 px-4 rounded-lg bg-[#4edea3] text-[#003824] font-bold text-xs hover:bg-[#6ffbbe]"
                  >
                    Save Role Assignment
                  </button>
                </div>
              </form>

              <div className="rounded-xl bg-[#102034] border border-[#26364a] p-5 space-y-3">
                <h3 className="text-sm font-bold text-white">
                  Registered Hierarchy ({allUsers.length} Accounts)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#26364a] text-[#86948a] uppercase">
                      <tr>
                        <th className="py-2 pr-4">Email</th>
                        <th className="py-2 pr-4">Role Tier</th>
                        <th className="py-2 pr-4">Assigned Squad</th>
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1b2b3f]">
                      {allUsers.map((u) => (
                        <tr key={u.email}>
                          <td className="py-2.5 pr-4 text-white font-medium">
                            {u.email}
                          </td>
                          <td className="py-2.5 pr-4">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${u.role === 'admin'
                                ? 'bg-[#ffb95f]/20 text-[#ffb95f]'
                                : 'bg-[#4edea3]/15 text-[#4edea3]'
                                }`}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="py-2.5 pr-4 text-[#bbcabf]">
                            {u.assigned_squad}
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                handleToggleUserRole(
                                  u.email,
                                  u.role,
                                  u.assigned_squad
                                )
                              }
                              className="px-2.5 py-1 rounded bg-[#1b2b3f] hover:bg-[#26364a] text-[#d3e4fe] text-[11px]"
                            >
                              Switch to {u.role === 'admin' ? 'User' : 'Admin'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-xl bg-[#102034] border border-[#26364a] p-5 space-y-3">
                <h3 className="text-sm font-bold text-white">
                  Campus-Wide Telemetry Audit Log ({logs.length} Entries)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#26364a] text-[#86948a] uppercase">
                      <tr>
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">User</th>
                        <th className="py-2 pr-3">Mode</th>
                        <th className="py-2 pr-3">CO₂e (kg)</th>
                        <th className="py-2 pr-3">Bill / Proof</th>
                        <th className="py-2 text-right">Audit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1b2b3f]">
                      {logs.map((row) => {
                        const isOutlier = Number(row.total_co2_kg) > 25;
                        return (
                          <tr
                            key={row.id}
                            className={isOutlier ? 'bg-[#93000a]/20' : ''}
                          >
                            <td className="py-2.5 pr-3 text-[#bbcabf]">
                              {row.log_date}
                            </td>
                            <td className="py-2.5 pr-3 text-white">
                              {row.user_email}
                            </td>
                            <td className="py-2.5 pr-3 text-[#bbcabf]">
                              {row.transport_mode} ({row.distance_km} km)
                            </td>
                            <td
                              className={`py-2.5 pr-3 font-bold ${isOutlier ? 'text-[#ffb4ab]' : 'text-[#4edea3]'
                                }`}
                            >
                              {Number(row.total_co2_kg).toFixed(2)}
                              {isOutlier ? ' ⚠' : ''}
                            </td>
                            <td className="py-2.5 pr-3">
                              {row.attachment_url ? (
                                <a
                                  href={row.attachment_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[#4edea3] hover:underline"
                                >
                                  <Paperclip className="w-3 h-3" />
                                  {row.attachment_name || 'View'}
                                </a>
                              ) : (
                                <span className="text-[#86948a]">—</span>
                              )}
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteLog(row.id)}
                                className="px-2 py-1 rounded bg-[#93000a]/40 hover:bg-[#93000a] text-[#ffb4ab] text-[11px]"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}