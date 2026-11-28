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

// Replace with your live Vercel URL (e.g., https://ecopulse-evs-project.vercel.app/api/eco-coach)
const VERCEL_API_URL = 'https://YOUR_VERCEL_DOMAIN.vercel.app/api/eco-coach';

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

  const [chatMessages, setChatMessages] = useState([
    {
      role: 'assistant',
      text: 'Hi! Describe your daily commute, electricity, or meals—I will calculate and log your footprint to Supabase.',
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
      <StatusBar barStyle="light-content" backgroundColor="#031427" />
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.logoBox}>
            <Sprout size={22} color="#003824" />
          </View>
          <View>
            <Text style={styles.title}>EcoPulse Mobile</Text>
            <Text style={styles.subtitle}>MITAOE EVS • Live Cloud & AI</Text>
          </View>
        </View>
        <TouchableOpacity onPress={fetchLogs} style={styles.refreshBtn}>
          <RefreshCw size={18} color="#4edea3" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>DAILY OUTPUT</Text>
            <Text style={styles.kpiValue}>{stats.totalDaily.toFixed(2)} kg</Text>
            <Text style={styles.kpiSub}>Top: {stats.topDriver.name}</Text>
          </View>
          <View style={[styles.kpiCard, styles.kpiCardHighlight]}>
            <Text style={styles.kpiLabel}>MONTHLY EST.</Text>
            <Text style={[styles.kpiValue, { color: '#9ddf2e' }]}>{stats.monthlyEstimate.toFixed(1)} kg</Text>
            <Text style={styles.kpiSub}>Offset: {stats.treesNeeded} trees/yr</Text>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.chatHeaderRow}>
            <Bot size={18} color="#4edea3" />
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
              placeholder="Ask AI or log your day..."
              placeholderTextColor="#86948a"
              value={chatInput}
              onChangeText={setChatInput}
            />
            <TouchableOpacity
              style={styles.sendBtn}
              onPress={handleSendChat}
              disabled={chatLoading}
            >
              <Send size={18} color="#003824" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Log Real Daily Activity</Text>

          <Text style={styles.inputLabel}>User Email (Same as Web Login)</Text>
          <TextInput
            style={styles.input}
            placeholder="you@gmail.com"
            placeholderTextColor="#86948a"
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
            <CloudUpload size={18} color="#003824" />
            <Text style={styles.submitText}>
              {saving ? 'Syncing to Cloud...' : 'Save Real Log to Supabase'}
            </Text>
          </TouchableOpacity>

          {statusMsg ? (
            <View style={styles.statusRow}>
              <CheckCircle2 size={15} color="#4edea3" />
              <Text style={styles.statusText}>{statusMsg}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Recent Real Cloud Logs ({logs.length})</Text>
          {loadingLogs ? (
            <ActivityIndicator color="#4edea3" />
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
  container: { flex: 1, backgroundColor: '#031427' },
  header: {
    backgroundColor: '#0b1c30',
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#26364a',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logoBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#4edea3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#4edea3', fontSize: 18, fontWeight: '800' },
  subtitle: { color: '#bbcabf', fontSize: 11 },
  refreshBtn: { padding: 8, backgroundColor: '#102034', borderRadius: 10, borderWidth: 1, borderColor: '#26364a' },
  scrollContent: { padding: 16, gap: 14 },
  kpiRow: { flexDirection: 'row', gap: 12 },
  kpiCard: {
    flex: 1,
    backgroundColor: '#102034',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#26364a',
  },
  kpiCardHighlight: { borderColor: '#4edea3' },
  kpiLabel: { fontSize: 10, fontWeight: '700', color: '#86948a' },
  kpiValue: { fontSize: 22, fontWeight: '800', color: '#4edea3', marginTop: 4 },
  kpiSub: { fontSize: 11, color: '#bbcabf', marginTop: 4 },
  card: {
    backgroundColor: '#102034',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#26364a',
    gap: 10,
  },
  chatHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chatBox: {
    backgroundColor: '#031427',
    borderRadius: 12,
    padding: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: '#26364a',
  },
  bubble: { maxWidth: '85%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: '#4edea3' },
  aiBubble: { alignSelf: 'flex-start', backgroundColor: '#102034', borderWidth: 1, borderColor: '#26364a' },
  bubbleText: { fontSize: 12, lineHeight: 17 },
  userBubbleText: { color: '#003824', fontWeight: '600' },
  aiBubbleText: { color: '#d3e4fe' },
  typingText: { fontSize: 11, color: '#4edea3', fontStyle: 'italic' },
  chatInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  sendBtn: { backgroundColor: '#4edea3', padding: 11, borderRadius: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#ffffff' },
  inputLabel: { fontSize: 12, fontWeight: '600', color: '#bbcabf' },
  input: {
    backgroundColor: '#0b1c30',
    borderWidth: 1,
    borderColor: '#26364a',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#ffffff',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#0b1c30',
    borderWidth: 1,
    borderColor: '#26364a',
  },
  chipActive: { backgroundColor: '#4edea3', borderColor: '#4edea3' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#bbcabf' },
  chipTextActive: { color: '#003824', fontWeight: '700' },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 6 },
  submitBtn: {
    marginTop: 6,
    backgroundColor: '#4edea3',
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  submitText: { color: '#003824', fontWeight: '800', fontSize: 14 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  statusText: { fontSize: 12, fontWeight: '600', color: '#4edea3' },
  emptyText: { fontSize: 12, color: '#86948a' },
  logRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#1b2b3f',
  },
  logDate: { fontSize: 12, fontWeight: '700', color: '#ffffff' },
  logMeta: { fontSize: 11, color: '#bbcabf' },
  logTotal: { fontSize: 14, fontWeight: '800', color: '#4edea3' },
});
