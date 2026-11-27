import React, { useState, useEffect } from 'react';
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { Sprout, CloudUpload, CheckCircle2, RefreshCw, Send, Bot } from 'lucide-react-native';
import { supabase } from './supabaseClient';
import { calculateDailyFootprint } from './carbonEngine';

// Replace with your live Vercel URL (e.g., https://ecopulse-evs-project.vercel.app)
const VERCEL_API_URL = 'https://ecopulse-evs-project.vercel.app/api/eco-coach';

const TRANSPORT_OPTIONS = [
  { id: 'walk_cycle', label: 'Walk / Cycle' },
  { id: 'metro_bus', label: 'Metro / Bus' },
  { id: 'two_wheeler', label: '2-Wheeler' },
  { id: 'car_petrol', label: 'Petrol Car' },
];

const DIET_OPTIONS = [
  { id: 'vegan', label: 'Vegan' },
  { id: 'vegetarian', label: 'Vegetarian' },
  { id: 'mixed', label: 'Mixed' },
  { id: 'heavy_meat', label: 'High Meat' },
];

export default function App() {
  const [userEmail, setUserEmail] = useState('');
  const [transportMode, setTransportMode] = useState('walk_cycle');
  const [distanceKm, setDistanceKm] = useState('0');
  const [electricityKwh, setElectricityKwh] = useState('0');
  const [dietType, setDietType] = useState('vegetarian');
  const [wasteKg, setWasteKg] = useState('0');
  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Conversational AI Chat State
  const [chatMessages, setChatMessages] = useState([
    {
      role: 'assistant',
      text: 'Hi! Ask me anything about your carbon footprint or how to cut your emissions.',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  const stats = calculateDailyFootprint({
    transportMode,
    distanceKm: parseFloat(distanceKm) || 0,
    electricityKwh: parseFloat(electricityKwh) || 0,
    dietType,
    wasteKg: parseFloat(wasteKg) || 0,
  });

  useEffect(() => {
    fetchLogs();
  }, []);

  async function fetchLogs() {
    setLoadingLogs(true);
    const { data, error } = await supabase
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(6);
    if (!error && data) setLogs(data);
    setLoadingLogs(false);
  }

  async function handleSaveLog() {
    const email = userEmail.trim();
    if (!email) {
      setStatusMsg('Enter your email address first.');
      return;
    }
    setSaving(true);
    setStatusMsg('');

    const { error } = await supabase.from('activity_logs').insert([
      {
        user_email: email,
        transport_mode: transportMode,
        distance_km: parseFloat(distanceKm) || 0,
        electricity_kwh: parseFloat(electricityKwh) || 0,
        diet_type: dietType,
        waste_kg: parseFloat(wasteKg) || 0,
        total_co2_kg: stats.totalDaily,
      },
    ]);

    setSaving(false);
    if (error) {
      setStatusMsg('Error: ' + error.message);
    } else {
      setStatusMsg('Synced to Supabase Cloud!');
      fetchLogs();
    }
  }

  async function handleSendChat() {
    const trimmed = chatInput.trim();
    if (!trimmed || chatLoading) return;

    const updatedHistory = [...chatMessages, { role: 'user', text: trimmed }];
    setChatMessages(updatedHistory);
    setChatInput('');
    setChatLoading(true);

    try {
      const apiHistory = updatedHistory.filter(
        (_, idx) => !(idx === 0 && updatedHistory[0].role === 'assistant')
      );

      const res = await fetch(VERCEL_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: apiHistory,
          context: {
            transportMode,
            distanceKm: parseFloat(distanceKm) || 0,
            electricityKwh: parseFloat(electricityKwh) || 0,
            dietType,
            wasteKg: parseFloat(wasteKg) || 0,
            totalDaily: stats.totalDaily,
            monthlyEstimate: stats.monthlyEstimate,
            topDriver: stats.topDriver.name,
            recentLogsCount: logs.length,
          },
        }),
      });

      const data = await res.json();
      let assistantReply = data.reply || data.error || 'Could not respond right now.';

      if (data.shouldLog && data.extractedLog) {
        const log = data.extractedLog;
        setTransportMode(log.transportMode);
        setDistanceKm(String(log.distanceKm));
        setElectricityKwh(String(log.electricityKwh));
        setDietType(log.dietType);
        setWasteKg(String(log.wasteKg));

        const freshStats = calculateDailyFootprint(log);
        const email = userEmail.trim();

        if (email) {
          const { error } = await supabase.from('activity_logs').insert([
            {
              user_email: email,
              transport_mode: log.transportMode,
              distance_km: Number(log.distanceKm),
              electricity_kwh: Number(log.electricityKwh),
              diet_type: log.dietType,
              waste_kg: Number(log.wasteKg),
              total_co2_kg: freshStats.totalDaily,
            },
          ]);

          if (!error) {
            assistantReply += `\n\n✅ Saved to Supabase (${freshStats.totalDaily.toFixed(2)} kg CO₂e).`;
            fetchLogs();
          }
        } else {
          assistantReply += `\n\nℹ️ Updated inputs (${freshStats.totalDaily.toFixed(2)} kg CO₂e). Enter your email below to auto-save!`;
        }
      }

      setChatMessages((prev) => [...prev, { role: 'assistant', text: assistantReply }]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        { role: 'assistant', text: 'Network error: ' + err.message },
      ]);
    }

    setChatLoading(false);
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#064e3b" />
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.logoBox}>
            <Sprout size={24} color="#022c22" />
          </View>
          <View>
            <Text style={styles.title}>EcoPulse Mobile</Text>
            <Text style={styles.subtitle}>EVS Project • Live Cloud & AI</Text>
          </View>
        </View>
        <TouchableOpacity onPress={fetchLogs} style={styles.refreshBtn}>
          <RefreshCw size={18} color="#a7f3d0" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>DAILY OUTPUT</Text>
            <Text style={styles.kpiValue}>{stats.totalDaily.toFixed(2)} kg</Text>
            <Text style={styles.kpiSub}>Top: {stats.topDriver.name}</Text>
          </View>
          <View style={[styles.kpiCard, styles.kpiCardDark]}>
            <Text style={[styles.kpiLabel, { color: '#6ee7b7' }]}>MONTHLY EST.</Text>
            <Text style={[styles.kpiValue, { color: '#ffffff' }]}>{stats.monthlyEstimate.toFixed(1)} kg</Text>
            <Text style={[styles.kpiSub, { color: '#a7f3d0' }]}>Offset: {stats.treesNeeded} trees/yr</Text>
          </View>
        </View>

        {/* Talk to EcoPulse AI Chat Card */}
        <View style={styles.card}>
          <View style={styles.chatHeaderRow}>
            <Bot size={18} color="#064e3b" />
            <Text style={styles.sectionTitle}>Talk to EcoPulse AI</Text>
          </View>

          <View style={styles.chatBox}>
            {chatMessages.map((msg, idx) => (
              <View
                key={idx}
                style={[
                  styles.bubble,
                  msg.role === 'user' ? styles.userBubble : styles.aiBubble,
                ]}
              >
                <Text
                  style={[
                    styles.bubbleText,
                    msg.role === 'user' ? styles.userBubbleText : styles.aiBubbleText,
                  ]}
                >
                  {msg.text}
                </Text>
              </View>
            ))}
            {chatLoading && (
              <Text style={styles.typingText}>EcoPulse AI is typing...</Text>
            )}
          </View>

          <View style={styles.chatInputRow}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Ask AI anything..."
              placeholderTextColor="#94a3b8"
              value={chatInput}
              onChangeText={setChatInput}
            />
            <TouchableOpacity
              style={styles.sendBtn}
              onPress={handleSendChat}
              disabled={chatLoading}
            >
              <Send size={18} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Real Consumption Logger Card */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Log Real Daily Activity</Text>

          <Text style={styles.inputLabel}>User Email (Same as Web Login)</Text>
          <TextInput
            style={styles.input}
            placeholder="you@gmail.com"
            placeholderTextColor="#94a3b8"
            keyboardType="email-address"
            autoCapitalize="none"
            value={userEmail}
            onChangeText={setUserEmail}
          />

          <Text style={styles.inputLabel}>Transport Mode</Text>
          <View style={styles.chipRow}>
            {TRANSPORT_OPTIONS.map((item) => (
              <TouchableOpacity
                key={item.id}
                onPress={() => setTransportMode(item.id)}
                style={[styles.chip, transportMode === item.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, transportMode === item.id && styles.chipTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Text style={styles.inputLabel}>Distance (km)</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={distanceKm}
                onChangeText={setDistanceKm}
              />
            </View>
            <View style={styles.col}>
              <Text style={styles.inputLabel}>Electricity (kWh)</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={electricityKwh}
                onChangeText={setElectricityKwh}
              />
            </View>
          </View>

          <Text style={styles.inputLabel}>Daily Diet Profile</Text>
          <View style={styles.chipRow}>
            {DIET_OPTIONS.map((item) => (
              <TouchableOpacity
                key={item.id}
                onPress={() => setDietType(item.id)}
                style={[styles.chip, dietType === item.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, dietType === item.id && styles.chipTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.inputLabel}>Solid Waste (kg/day)</Text>
          <TextInput
            style={styles.input}
            keyboardType="numeric"
            value={wasteKg}
            onChangeText={setWasteKg}
          />

          <TouchableOpacity
            style={styles.submitBtn}
            onPress={handleSaveLog}
            disabled={saving}
          >
            <CloudUpload size={18} color="#ffffff" />
            <Text style={styles.submitText}>
              {saving ? 'Syncing to Cloud...' : 'Save Real Log to Supabase'}
            </Text>
          </TouchableOpacity>

          {statusMsg ? (
            <View style={styles.statusRow}>
              <CheckCircle2 size={15} color="#059669" />
              <Text style={styles.statusText}>{statusMsg}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Recent Real Cloud Logs ({logs.length})</Text>
          {loadingLogs ? (
            <ActivityIndicator color="#064e3b" />
          ) : logs.length === 0 ? (
            <Text style={styles.emptyText}>No logs in Supabase yet. Save your first entry above.</Text>
          ) : (
            logs.map((row) => (
              <View key={row.id} style={styles.logRow}>
                <View>
                  <Text style={styles.logDate}>{row.log_date} • {row.transport_mode}</Text>
                  <Text style={styles.logMeta}>{row.user_email}</Text>
                </View>
                <Text style={styles.logTotal}>{Number(row.total_co2_kg).toFixed(2)} kg</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    backgroundColor: '#064e3b',
    paddingHorizontal: 18,
    paddingVertical: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logoBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#34d399',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#ffffff', fontSize: 19, fontWeight: '800' },
  subtitle: { color: '#a7f3d0', fontSize: 11 },
  refreshBtn: { padding: 8, backgroundColor: '#065f46', borderRadius: 10 },
  scrollContent: { padding: 16, gap: 14 },
  kpiRow: { flexDirection: 'row', gap: 12 },
  kpiCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  kpiCardDark: { backgroundColor: '#064e3b', borderColor: '#064e3b' },
  kpiLabel: { fontSize: 10, fontWeight: '700', color: '#64748b' },
  kpiValue: { fontSize: 22, fontWeight: '800', color: '#064e3b', marginTop: 4 },
  kpiSub: { fontSize: 11, color: '#64748b', marginTop: 4 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  chatHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chatBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  bubble: { maxWidth: '85%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: '#064e3b' },
  aiBubble: { alignSelf: 'flex-start', backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0' },
  bubbleText: { fontSize: 12, lineHeight: 17 },
  userBubbleText: { color: '#ffffff' },
  aiBubbleText: { color: '#1e293b' },
  typingText: { fontSize: 11, color: '#64748b', fontStyle: 'italic' },
  chatInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  sendBtn: { backgroundColor: '#064e3b', padding: 11, borderRadius: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  inputLabel: { fontSize: 12, fontWeight: '600', color: '#475569' },
  input: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#0f172a',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  chipActive: { backgroundColor: '#064e3b', borderColor: '#064e3b' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  chipTextActive: { color: '#ffffff' },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 6 },
  submitBtn: {
    marginTop: 6,
    backgroundColor: '#064e3b',
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  submitText: { color: '#ffffff', fontWeight: '700', fontSize: 14 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  statusText: { fontSize: 12, fontWeight: '600', color: '#059669' },
  emptyText: { fontSize: 12, color: '#94a3b8' },
  logRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  logDate: { fontSize: 12, fontWeight: '700', color: '#1e293b' },
  logMeta: { fontSize: 11, color: '#64748b' },
  logTotal: { fontSize: 14, fontWeight: '800', color: '#064e3b' },
});