/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef } from 'react';
import { 
  Users, 
  Calendar, 
  TrendingUp, 
  Plus, 
  Trash2, 
  User, 
  Clock, 
  Search,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Sparkles,
  Upload,
  Loader2,
  Activity,
  UserPlus,
  Tag,
  Sticker,
  Filter,
  ArrowUpDown,
  Settings,
  History,
  BarChart,
  PieChart,
  Shield,
  Home,
  Heart,
  Star,
  LayoutDashboard
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI, Type } from "@google/genai";
import { Member, AttendanceEvent, AttendanceStats } from './types.ts';

// Gemini AI Initialization
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Initial Mock Data
const INITIAL_MEMBERS: Member[] = [
  { id: '1', name: '王小明' },
  { id: '2', name: '李華' },
  { id: '3', name: '張三' },
  { id: '4', name: '趙四' },
];

const INITIAL_EVENTS: AttendanceEvent[] = [
  { 
    id: 'e1', 
    date: '2026-05-01', 
    time: '10:00', 
    title: '每周例會', 
    season: '2026 Q2',
    notes: '討論下季預算',
    tags: ['重要', '會議'],
    attendeeIds: ['1', '2', '3'],
    attendeeLabels: { '1': '準時', '2': '遲到' }
  },
];

export default function App() {
  const [members, setMembers] = useState<Member[]>(INITIAL_MEMBERS);
  const [events, setEvents] = useState<AttendanceEvent[]>(INITIAL_EVENTS);
  const [view, setView] = useState<'dashboard' | 'events'>('dashboard');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  // Nav Customization
  const [navIcons, setNavIcons] = useState<Record<string, string>>({
    dashboard: 'TrendingUp',
    events: 'Calendar'
  });
  const [isNavSettingsOpen, setIsNavSettingsOpen] = useState(false);

  const IconMap: Record<string, any> = {
    TrendingUp, Calendar, Users, Activity, Settings, Filter, Sticker, Sparkles, BarChart, PieChart, Shield, Home, Search, Heart, Star, LayoutDashboard
  };
  
  const iconOptions = Object.keys(IconMap);

  // Seasons & Tags Management
  const [seasons, setSeasons] = useState<string[]>(['2026 Q1', '2026 Q2', '2026 Q3', '2026 Q4']);
  const [selectedSeason, setSelectedSeason] = useState<string>('2026 Q2');
  const [editingSeasonIdx, setEditingSeasonIdx] = useState<number | null>(null);
  const [predefinedTags, setPredefinedTags] = useState<string[]>(['準時', '遲到', '請假', '公假', '未到']);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);

  // Form & Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [filterYear, setFilterYear] = useState<string>('');
  const [filterMonth, setFilterMonth] = useState<string>('');
  const [filterDay, setFilterDay] = useState<string>('');
  const [filterSeason, setFilterSeason] = useState<string>('');
  
  const [newEvent, setNewEvent] = useState({ date: '', time: '', title: '', season: '2026 Q2', notes: '', tags: '' });
  const [isScanning, setIsScanning] = useState<string | null>(null); // Store eventId being scanned
  
  // Member Detail Filtering States
  const [detailTagFilter, setDetailTagFilter] = useState<string>('');
  const [detailSeasonFilter, setDetailSeasonFilter] = useState<string>('');
  const [detailMonthFilter, setDetailMonthFilter] = useState<string>('');
  
  const [expandedAttendeeTags, setExpandedAttendeeTags] = useState<Record<string, boolean>>({});
  const [expandedAttendeeLists, setExpandedAttendeeLists] = useState<Record<string, boolean>>({});

  // Pagination States
  const [detailPageSize, setDetailPageSize] = useState<number>(10);
  const [detailCurrentPage, setDetailCurrentPage] = useState<number>(1);
  const [historyPageSize, setHistoryPageSize] = useState<number>(10);
  const [historyCurrentPage, setHistoryCurrentPage] = useState<number>(1);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const currentScanningEvent = useRef<string | null>(null);

  // Helper to ensure dark mode for inputs
  const inputStyle = { colorScheme: 'dark' };

  // Statistics Calculation (Filtered by Season)
  const stats: AttendanceStats[] = useMemo(() => {
    const seasonalEvents = events.filter(e => e.season === selectedSeason);
    return members.map(member => {
      const attendedCount = seasonalEvents.filter(e => e.attendeeIds.includes(member.id)).length;
      const totalEvents = seasonalEvents.length;
      return {
        memberId: member.id,
        name: member.name,
        attendedCount,
        totalEvents,
        rate: totalEvents === 0 ? 0 : Math.min(100, Math.round((attendedCount / totalEvents) * 100)),
      };
    }).sort((a, b) => b.rate - a.rate);
  }, [members, events, selectedSeason]);

  const totalAttendanceRate = useMemo(() => {
    const seasonalEvents = events.filter(e => e.season === selectedSeason);
    if (members.length === 0 || seasonalEvents.length === 0) return 0;
    const totalPossiblePoints = members.length * seasonalEvents.length;
    const totalActualPoints = seasonalEvents.reduce((acc, e) => acc + e.attendeeIds.length, 0);
    return Math.min(100, Math.round((totalActualPoints / totalPossiblePoints) * 100));
  }, [members, events, selectedSeason]);

  // Filtering Logic
  const filteredEvents = useMemo(() => {
    return events.filter(e => {
      const dateSegments = e.date.split('-');
       const year = dateSegments[0];
       const month = dateSegments[1];
       const day = dateSegments[2];
      
      const matchesYear = !filterYear || year === filterYear;
      const matchesMonth = !filterMonth || month === filterMonth;
      const matchesDay = !filterDay || day === filterDay;
      const matchesSeason = !filterSeason || e.season === filterSeason;
      return matchesYear && matchesMonth && matchesDay && matchesSeason;
    });
  }, [events, filterYear, filterMonth, filterDay, filterSeason]);

  // AI Scanning Logic for Specific Event
  const handleAIUpload = async (e: React.ChangeEvent<HTMLInputElement>, targetEventId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsScanning(targetEventId);
    try {
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve) => {
        reader.onload = () => resolve(reader.result?.toString().split(',')[1] || '');
        reader.readAsDataURL(file);
      });

      const base64Data = await base64Promise;
      
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [{
          parts: [
            { text: "Extract all unique human names from this attendance sheet or list. Return only a JSON array of strings containing the names. If no names are found, return []." },
            { inlineData: { mimeType: file.type, data: base64Data } }
          ]
        }],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          }
        }
      });

      const detectedNames: string[] = JSON.parse(response.text);
      if (detectedNames.length === 0) {
         alert("AI 未能辨識出任何姓名。");
         return;
      }

      // Step 1: Update Global Members List (Add new ones)
      setMembers(prevMembers => {
        const currentMembers = [...prevMembers];
        const updatedList = [...currentMembers];
        const detectedMemberIds: string[] = [];

        detectedNames.forEach(name => {
          let member = updatedList.find(m => m.name === name);
          if (!member) {
            member = { id: crypto.randomUUID(), name };
            updatedList.push(member);
          }
          detectedMemberIds.push(member.id);
        });

        // Step 2: Update the Event's Attendance List (nested update)
        setEvents(prevEvents => prevEvents.map(ev => {
          if (ev.id === targetEventId) {
            const combined = Array.from(new Set([...ev.attendeeIds, ...detectedMemberIds]));
            return { ...ev, attendeeIds: combined };
          }
          return ev;
        }));

        return updatedList;
      });

      alert(`AI 成功辨識並標註了 ${detectedNames.length} 人。自動新增了不在名單內的成員。`);

    } catch (err) {
      console.error("AI Scan Error:", err);
      alert("AI 辨識發生錯誤，請稍候再試。");
    } finally {
      setIsScanning(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const addEvent = () => {
    if (!newEvent.date || !newEvent.title) return;
    const item: AttendanceEvent = {
      id: crypto.randomUUID(),
      date: newEvent.date,
      time: newEvent.time || '00:00',
      title: newEvent.title,
      season: newEvent.season,
      notes: newEvent.notes,
      tags: newEvent.tags.split(',').map(t => t.trim()).filter(t => t),
      attendeeIds: [],
    };
    setEvents([item, ...events]);
    setNewEvent({ date: '', time: '', title: '', season: newEvent.season, notes: '', tags: '' });
  };

  const updateEventMetadata = (eventId: string, field: 'title' | 'notes', value: string) => {
    setEvents(prev => prev.map(ev => ev.id === eventId ? { ...ev, [field]: value } : ev));
  };

  const updateMember = (id: string, field: string, value: string) => {
    setMembers(prev => prev.map(m => m.id === id ? { ...m, [field]: value } : m));
  };

  const renameSeason = (oldName: string, newName: string) => {
    if (!newName.trim() || oldName === newName) return;
    setSeasons(prev => prev.map(s => s === oldName ? newName : s));
    setEvents(prev => prev.map(e => e.season === oldName ? { ...e, season: newName } : e));
    if (selectedSeason === oldName) setSelectedSeason(newName);
    if (filterSeason === oldName) setFilterSeason(newName);
    if (newEvent.season === oldName) setNewEvent({ ...newEvent, season: newName });
  };

  const setAttendeeLabel = (eventId: string, memberId: string, label: string) => {
    setEvents(prev => prev.map(ev => {
      if (ev.id === eventId) {
        return {
          ...ev,
          attendeeLabels: {
            ...(ev.attendeeLabels || {}),
            [memberId]: label
          }
        };
      }
      return ev;
    }));
  };

  return (
    <div className="min-h-screen bg-[#0F172A] text-slate-100 font-sans selection:bg-indigo-500/30 selection:text-indigo-200">
      {/* Sidebar / Nav */}
      <nav className="fixed left-0 top-0 bottom-0 w-28 bg-[#1E293B] border-r border-slate-800 flex flex-col items-center py-6 gap-6 z-40">
        <div 
          onClick={() => setIsNavSettingsOpen(!isNavSettingsOpen)}
          className="bg-indigo-600 p-3 rounded-2xl shadow-xl shadow-indigo-900/50 cursor-pointer hover:scale-105 transition-transform"
        >
          <Activity className="text-white w-10 h-10" />
        </div>
        
        <div className="flex flex-col gap-4">
          {[
            { id: 'dashboard', icon: 'TrendingUp', label: '概覽' },
            { id: 'events', icon: 'Calendar', label: '記錄' },
          ].map((item) => {
            const IconComponent = IconMap[navIcons[item.id]] || IconMap[item.icon];
            const isUrl = navIcons[item.id]?.startsWith('http');
            
            return (
                <button
                key={item.id}
                onClick={() => { setView(item.id as any); setSelectedMemberId(null); }}
                className={`flex items-center justify-center w-20 h-20 rounded-3xl transition-all group relative ${
                  view === item.id 
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/30' 
                  : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800'
                }`}
              >
                {isUrl ? (
                  <img src={navIcons[item.id]} className="w-full h-full object-cover rounded-2xl" alt="" />
                ) : (
                  <IconComponent size={32} />
                )}
                <span className="absolute left-24 bg-slate-800 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-50">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>

        {isNavSettingsOpen && (
          <div className="fixed left-32 top-6 bg-slate-900 p-6 rounded-[2.5rem] border border-slate-800 shadow-2xl w-80 z-50 max-h-[90vh] overflow-y-auto">
            <h4 className="text-base font-black text-white mb-6 flex items-center gap-2 border-b border-slate-800 pb-4">
              <Settings size={18} className="text-indigo-500" /> 自訂導覽與圖示
            </h4>
            <div className="space-y-8">
              {[
                { id: 'dashboard', label: '概覽' },
                { id: 'events', label: '記錄' }
              ].map(item => (
                <div key={item.id} className="space-y-4">
                  <p className="text-xs font-black text-indigo-400 uppercase tracking-widest">{item.label} 配置</p>
                  
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-500 uppercase">或是 圖示選擇</label>
                    <div className="grid grid-cols-5 gap-2 bg-slate-950 p-2 rounded-xl border border-slate-800">
                      {iconOptions.map(iconName => {
                        const OptIcon = IconMap[iconName];
                        return (
                          <button
                            key={iconName}
                            onClick={() => setNavIcons({...navIcons, [item.id]: iconName})}
                            className={`p-2 rounded-lg flex items-center justify-center transition-all ${navIcons[item.id] === iconName ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-600 hover:bg-slate-800 hover:text-white'}`}
                          >
                            <OptIcon size={16} />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-500 uppercase">圖片網址 (URL)</label>
                    <input 
                      value={navIcons[item.id]?.startsWith('http') ? navIcons[item.id] : ''}
                      onChange={e => setNavIcons({...navIcons, [item.id]: e.target.value})}
                      placeholder="https://..."
                      className="w-full bg-slate-950 border border-slate-800 px-3 py-2 rounded-xl text-[11px] text-white outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              ))}
            </div>
            <button 
              onClick={() => setIsNavSettingsOpen(false)}
              className="w-full mt-8 bg-indigo-600 hover:bg-indigo-500 text-white py-3 rounded-2xl font-black text-sm shadow-xl shadow-indigo-900/40 transition-all"
            >
              確認並儲存
            </button>
          </div>
        )}
      </nav>

      {/* Main Content Area */}
      <div className="pl-28 pb-10">
        <header className="px-10 py-4 flex items-center justify-between border-b border-slate-800/50 mb-6">
          <div>
            <h2 className="text-5xl font-black tracking-tighter text-white">GuGu GaGa 出席表</h2>
          </div>
          <div className="flex items-center gap-4">
             <div className="bg-slate-800/50 p-1 rounded-2xl border border-slate-700 flex items-center gap-2 px-4 py-2">
                <Clock className="text-indigo-400 w-4 h-4" />
                <span className="font-mono text-xs font-bold text-slate-400">
                   {new Date().toLocaleDateString('zh-TW')}
                </span>
             </div>
          </div>
        </header>

        <main className="px-10 pb-6">
          <AnimatePresence mode="wait">
            {/* --- DASHBOARD VIEW --- */}
            {view === 'dashboard' && !selectedMemberId && (
              <motion.div
                key="dashboard"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-10"
              >
                {/* Hero Stats */}
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
                  <div className="lg:col-span-2 bg-[#1E293B] bg-gradient-to-br from-indigo-600/30 to-transparent p-6 rounded-[2rem] border border-slate-800 relative overflow-hidden group">
                    <div className="relative z-10 flex flex-col justify-between h-full">
                       <div className="flex justify-between items-start">
                         <div>
                            <p className="text-indigo-300 text-xs font-black uppercase tracking-[0.2em] mb-2">賽季出席率概覽</p>
                            <div className="flex items-baseline gap-3">
                                <h3 className="text-7xl font-black text-white font-en leading-none">{totalAttendanceRate}</h3>
                                <span className="text-3xl font-bold text-indigo-400/50">%</span>
                            </div>
                         </div>
                         <div className="flex flex-col items-end gap-3">
                               <div className="bg-slate-900/90 p-3 rounded-2xl border border-slate-700 flex items-center gap-4 shadow-2xl group/select">
                              <select 
                                  value={selectedSeason} 
                                  onChange={e => setSelectedSeason(e.target.value)}
                                  className="bg-transparent border-none text-white text-sm font-black uppercase tracking-widest outline-none cursor-pointer font-en appearance-none pr-4"
                                  style={{ colorScheme: 'dark' }}
                              >
                                  {seasons.map(s => <option key={s} value={s} className="bg-slate-900 text-white">{s}</option>)}
                              </select>
                              <button 
                                onClick={() => setEditingSeasonIdx(editingSeasonIdx === -1 ? null : -1)}
                                className="flex items-center gap-2 px-3 py-1.5 bg-indigo-600 rounded-xl text-white text-xs font-black hover:bg-indigo-500 transition-all shadow-lg"
                              >
                                <Settings size={14} /> 管理
                              </button>
                           </div>
                           {editingSeasonIdx === -1 && (
                             <div className="flex flex-col gap-2 bg-slate-900 p-4 rounded-2xl border border-slate-700 shadow-2xl mt-2 min-w-[220px] z-20">
                               <p className="text-[10px] font-black text-indigo-400 uppercase mb-2 border-b border-slate-800 pb-2">管理賽季清單 (編輯後自動儲存)</p>
                               {seasons.map((s, idx) => (
                                 <div key={idx} className="flex items-center gap-2">
                                     <input 
                                       value={s}
                                       onChange={(e) => renameSeason(s, e.target.value)}
                                       className="bg-slate-950 border border-slate-800 px-3 py-2 rounded-lg text-sm font-bold text-white outline-none focus:ring-1 focus:ring-indigo-500 font-en flex-1"
                                     />
                                     <button 
                                       onClick={() => setSeasons(seasons.filter((_, i) => i !== idx))}
                                       className="p-2 text-rose-500/50 hover:text-rose-500"
                                     >
                                       <Trash2 size={12} />
                                     </button>
                                 </div>
                               ))}
                               <button 
                                 onClick={() => setSeasons([...seasons, `SEASON_${seasons.length + 1}`])}
                                 className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-xs font-black text-indigo-400 rounded-xl mt-2 transition-colors"
                               >
                                 + 新增賽季名稱
                               </button>
                             </div>
                           )}
                         </div>
                       </div>
                       <div className="mt-6">
                         <div className="h-3 bg-slate-900 rounded-full overflow-hidden border border-slate-800 shadow-inner">
                            <motion.div 
                              initial={{ width: 0 }}
                              animate={{ width: `${totalAttendanceRate}%` }}
                              className="h-full bg-indigo-500 shadow-[0_0_15px_rgba(99,102,241,0.5)]"
                            />
                         </div>
                       </div>
                    </div>
                  </div>

                  <div className="lg:col-span-2 grid grid-cols-2 gap-4">
                    <div className="bg-[#1E293B] p-6 rounded-[2rem] border border-slate-800 flex flex-col justify-center gap-2">
                       <p className="text-slate-500 text-xs font-black uppercase tracking-[0.2em]">總出席場數</p>
                       <p className="text-6xl font-black text-white font-en leading-none">{events.length}</p>
                    </div>
                    <div className="bg-[#1E293B] p-6 rounded-[2rem] border border-slate-800 flex flex-col justify-center gap-2">
                       <p className="text-slate-500 text-xs font-black uppercase tracking-[0.2em]">成員總人數</p>
                       <p className="text-6xl font-black text-white font-en leading-none">{members.length}</p>
                    </div>
                  </div>
                </div>

                {/* Main Table */}
                <div className="bg-[#1E293B] border border-slate-800 rounded-[2.5rem] shadow-2xl">
                  <div className="px-10 py-8 border-b border-slate-800 flex items-center justify-between">
                     <h2 className="text-xl font-black flex items-center gap-3">
                        <TrendingUp className="text-indigo-500" />
                        成員出席率總表
                     </h2>
                     <div className="relative">
                        <input 
                          type="text" 
                          placeholder="搜尋成員姓名..."
                          value={searchTerm}
                          onChange={e => setSearchTerm(e.target.value)}
                          className="bg-slate-900 border-none px-6 py-3 rounded-2xl w-64 text-sm font-bold focus:ring-2 focus:ring-indigo-500/50 outline-none"
                        />
                        <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-600" size={16} />
                     </div>
                  </div>
                  
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="text-slate-500 text-sm font-black uppercase tracking-[0.2em] border-b border-slate-800">
                           <th className="px-10 py-6">排名 & 成員</th>
                           <th className="px-10 py-6">出席細節</th>
                           <th className="px-10 py-6">出席率曲線</th>
                           <th className="px-10 py-6 text-right">詳情</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/10">
                        {stats.filter(s => s.name.toLowerCase().includes(searchTerm.toLowerCase())).map((s, idx) => {
                          const memberProfile = members.find(m => m.id === s.memberId);
                          return (
                          <tr 
                            key={s.memberId} 
                            onClick={() => setSelectedMemberId(s.memberId)}
                            className="group hover:bg-slate-800/40 transition-all cursor-pointer"
                          >
                            <td className="px-10 py-2">
                               <div className="flex items-center gap-6">
                                  <span className="text-slate-600 font-mono text-xl font-en w-16 shrink-0 text-right tabular-nums">#{idx + 1}</span>
                                  <div className="w-16 h-16 rounded-2xl bg-slate-900 border-2 border-slate-700 overflow-hidden flex items-center justify-center font-black text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-all shadow-2xl shrink-0">
                                    {memberProfile?.avatarUrl ? (
                                      <img 
                                        src={memberProfile.avatarUrl} 
                                        className="w-full h-full object-cover transition-transform" 
                                        style={{ transform: `scale(${memberProfile.avatarScale || 1})` }}
                                        referrerPolicy="no-referrer" 
                                      />
                                    ) : (
                                      <span className="text-2xl">{s.name.charAt(0)}</span>
                                    )}
                                  </div>
                                  <div className="flex flex-col space-y-0.5">
                                    <span className="font-black text-white text-lg tracking-tighter leading-none">{s.name}</span>
                                    {memberProfile?.nickname && (
                                      <span className="text-[10px] font-bold text-slate-500 tracking-tight leading-none">{memberProfile.nickname}</span>
                                    )}
                                  </div>
                               </div>
                            </td>
                            <td className="px-10 py-2">
                               <span className="text-slate-400 font-mono text-2xl font-en">{s.attendedCount} / {s.totalEvents}</span>
                            </td>
                            <td className="px-10 py-2">
                               <div className="flex items-center gap-6">
                                  <div className="flex-1 max-w-[250px] h-5 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                                     <motion.div 
                                        initial={{ width: 0 }}
                                        animate={{ width: `${s.rate}%` }}
                                        className={`h-full rounded-full ${s.rate >= 80 ? 'bg-indigo-500 shadow-[0_0_25px_rgba(99,102,241,0.6)]' : 'bg-slate-700'}`}
                                     />
                                  </div>
                                  <span className="font-black text-white text-3xl font-en">{s.rate}%</span>
                               </div>
                            </td>
                            <td className="px-10 py-2 text-right">
                               <ChevronRight size={32} className="inline text-slate-700 group-hover:text-indigo-500 transition-colors" />
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            )}

            {/* --- RECORDS VIEW (EVENTS) --- */}
            {view === 'events' && (
              <motion.div
                key="records"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="space-y-6"
              >
                {/* Advanced Filtering */}
                <div className="bg-[#1E293B] p-6 rounded-[2rem] border border-slate-800 flex flex-wrap items-center gap-6 shadow-xl sticky top-4 z-30">
                   <div className="flex items-center gap-2 text-indigo-400 font-black text-xs uppercase tracking-widest">
                      <Filter size={16} /> 分類檢索
                   </div>
                   <div className="flex gap-4">
                      <select 
                        value={filterSeason} 
                        onChange={e => setFilterSeason(e.target.value)}
                        className="bg-slate-900 border-none px-4 py-2 rounded-xl text-xs font-bold text-slate-300 focus:ring-2 focus:ring-indigo-500 font-en"
                      >
                        <option value="">賽季 (All)</option>
                        {seasons.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                      <select 
                        value={filterYear} 
                        onChange={e => setFilterYear(e.target.value)}
                        className="bg-slate-900 border-none px-4 py-2 rounded-xl text-xs font-bold text-slate-300 focus:ring-2 focus:ring-indigo-500 font-en"
                      >
                        <option value="">年份 (All)</option>
                        {Array.from(new Set(events.map(e => e.date ? e.date.split('-')[0] : ''))).filter(Boolean).sort().map(year => (
                          <option key={year} value={year}>{year}</option>
                        ))}
                      </select>
                      <select 
                        value={filterMonth} 
                        onChange={e => setFilterMonth(e.target.value)}
                        className="bg-slate-900 border-none px-4 py-2 rounded-xl text-xs font-bold text-slate-300 focus:ring-2 focus:ring-indigo-500 font-en"
                      >
                        <option value="">月份 (All)</option>
                        {Array.from({length: 12}, (_, i) => (i + 1).toString().padStart(2, '0')).map(m => (
                          <option key={m} value={m}>{m}月</option>
                        ))}
                      </select>
                      <select 
                        value={filterDay} 
                        onChange={e => setFilterDay(e.target.value)}
                        className="bg-slate-900 border-none px-4 py-2 rounded-xl text-xs font-bold text-slate-300 focus:ring-2 focus:ring-indigo-500 font-en"
                      >
                        <option value="">日期 (All)</option>
                        {Array.from({length: 31}, (_, i) => (i + 1).toString().padStart(2, '0')).map(d => (
                          <option key={d} value={d}>{d}日</option>
                        ))}
                      </select>
                   </div>
                   <button 
                    onClick={() => {setFilterYear(''); setFilterMonth(''); setFilterDay(''); setFilterSeason('');}}
                    className="text-[10px] font-black uppercase text-slate-500 hover:text-white transition-colors ml-auto"
                   >
                     清除篩選
                   </button>
                </div>

                {/* Tag Quick Manager */}
                <div className="bg-[#1E293B]/50 p-4 rounded-2xl border border-slate-800 flex items-center gap-4 flex-wrap">
                    <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest pl-2">常用標籤管理:</span>
                    {predefinedTags.map(tag => (
                        <div key={tag} className="flex items-center gap-1 px-2 py-1 bg-slate-900 rounded-lg border border-slate-700 group">
                            <span className="text-[10px] font-bold text-slate-300">{tag}</span>
                            <button 
                                onClick={() => setPredefinedTags(predefinedTags.filter(t => t !== tag))}
                                className="text-slate-600 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                                <XCircle size={10} />
                            </button>
                        </div>
                    ))}
                    <div className="flex items-center gap-2">
                        <input 
                            placeholder="新標籤..."
                            id="new-tag-input"
                            onKeyDown={e => {
                                if (e.key === 'Enter') {
                                    const val = (e.target as HTMLInputElement).value.trim();
                                    if (val && !predefinedTags.includes(val)) {
                                        setPredefinedTags([...predefinedTags, val]);
                                        (e.target as HTMLInputElement).value = '';
                                    }
                                }
                            }}
                            className="bg-slate-950 border border-slate-800 px-3 py-1 rounded-lg text-[10px] text-white outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                        <span className="text-[9px] text-slate-600 font-bold">↵ 新增</span>
                    </div>
                </div>

                {/* Add Event Form (Inline below filter) */}
                <div className="bg-[#1E293B] p-8 rounded-[2.5rem] border border-slate-800 shadow-xl overflow-hidden">
                    <div className="flex flex-col lg:flex-row gap-6">
                        <div className="flex-1 space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-2">事項標題</label>
                                    <input 
                                        type="text" 
                                        value={newEvent.title}
                                        onChange={e => setNewEvent({...newEvent, title: e.target.value})}
                                        className="w-full bg-slate-900 border-none px-5 py-3 rounded-2xl text-sm font-bold text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-2">標籤 (逗號隔開)</label>
                                    <input 
                                        type="text" 
                                        placeholder="例: 重要, 會議"
                                        value={newEvent.tags}
                                        onChange={e => setNewEvent({...newEvent, tags: e.target.value})}
                                        className="w-full bg-slate-900 border-none px-5 py-3 rounded-2xl text-sm font-bold text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-2">日期</label>
                                    <input 
                                        type="date" 
                                        value={newEvent.date}
                                        onChange={e => setNewEvent({...newEvent, date: e.target.value})}
                                        className="w-full bg-slate-900 border-none px-5 py-3 rounded-2xl text-xs font-mono text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                                        style={inputStyle}
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-2">時間</label>
                                    <input 
                                        type="time" 
                                        value={newEvent.time}
                                        onChange={e => setNewEvent({...newEvent, time: e.target.value})}
                                        className="w-full bg-slate-900 border-none px-5 py-3 rounded-2xl text-xs font-mono text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                                        style={inputStyle}
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-2">賽季</label>
                                    <select 
                                        value={newEvent.season}
                                        onChange={e => setNewEvent({...newEvent, season: e.target.value})}
                                        className="w-full bg-slate-900 border-none px-5 py-3 rounded-2xl text-xs font-black text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                                    >
                                        {seasons.map(s => <option key={s} value={s}>{s}</option>)}
                                    </select>
                                </div>
                                <button 
                                    onClick={addEvent}
                                    className="h-full py-4 mt-auto mb-[2px] bg-indigo-600 hover:bg-slate-700 text-white font-black rounded-2xl transition-all shadow-lg active:scale-95"
                                >
                                    快速新增
                                </button>
                            </div>
                        </div>
                        <div className="lg:w-1/3 space-y-1">
                             <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-2">備註事項</label>
                             <textarea 
                               value={newEvent.notes}
                               onChange={e => setNewEvent({...newEvent, notes: e.target.value})}
                               className="w-full bg-slate-900 border-none px-5 py-3 rounded-2xl text-sm font-bold text-white h-[104px] resize-none focus:ring-2 focus:ring-indigo-500 outline-none"
                             />
                        </div>
                    </div>
                </div>

                <div className="space-y-8">
                  <div className="flex items-center justify-between px-2">
                     <h2 className="text-xl font-black flex items-center gap-2">
                        <History size={24} className="text-indigo-500" />
                        最近紀錄
                     </h2>
                     <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                           <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">每頁顯示</span>
                           <select 
                              value={historyPageSize} 
                              onChange={(e) => { setHistoryPageSize(Number(e.target.value)); setHistoryCurrentPage(1); }}
                              className="bg-slate-900 border border-slate-800 px-3 py-1 rounded-xl text-[10px] font-black text-slate-300 outline-none"
                              style={inputStyle}
                           >
                              <option value={5}>5筆</option>
                              <option value={10}>10筆</option>
                              <option value={20}>20筆</option>
                           </select>
                        </div>
                        <div className="flex items-center gap-2">
                           <button 
                              onClick={() => setHistoryCurrentPage(prev => Math.max(1, prev - 1))}
                              disabled={historyCurrentPage === 1}
                              className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white disabled:opacity-30"
                           >
                              <ChevronLeft size={16} />
                           </button>
                           <span className="text-xs font-black text-slate-500 font-en">{historyCurrentPage}</span>
                           <button 
                              onClick={() => setHistoryCurrentPage(prev => prev + 1)}
                              disabled={historyCurrentPage * historyPageSize >= filteredEvents.length}
                              className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white disabled:opacity-30"
                           >
                              <ChevronRight size={16} />
                           </button>
                        </div>
                     </div>
                  </div>

                  <div className="grid grid-cols-1 gap-6">
                    {filteredEvents.slice((historyCurrentPage - 1) * historyPageSize, historyCurrentPage * historyPageSize).map(event => {
                      const isEditing = editingEventId === event.id;

                      return (
                        <motion.div 
                          key={event.id}
                          layout
                          className="bg-[#1E293B] border border-slate-800 rounded-[2.5rem] overflow-hidden"
                        >
                           <div className="p-8 border-b border-slate-800 bg-slate-900/30 flex items-center justify-between">
                              <div className="flex items-center gap-8">
                                 <div className="px-5 py-3 bg-indigo-600 rounded-2xl border-2 border-indigo-500/30 flex items-center gap-3 text-white shadow-xl shadow-indigo-900/50">
                                    <span className="text-xl font-black font-en leading-none tracking-tighter">{event.date.split('-')[1]}月 {event.date.split('-')[2]}日</span>
                                 </div>
                                 <div className="space-y-1">
                                    {isEditing ? (
                                        <input 
                                          value={event.title} 
                                          onChange={e => updateEventMetadata(event.id, 'title', e.target.value)}
                                          className="bg-slate-950 border border-slate-800 px-4 py-2 rounded-xl text-lg font-black text-white outline-none focus:ring-1 focus:ring-indigo-500"
                                        />
                                    ) : (
                                        <h3 className="text-2xl font-black text-white leading-none tracking-tighter">{event.title}</h3>
                                    )}
                                    <div className="flex items-center gap-4">
                                        <span className="px-3 py-1 rounded-lg bg-slate-800 text-[10px] font-black text-indigo-400 uppercase tracking-[0.2em] font-en border border-slate-700">{event.season}</span>
                                        <div className="flex gap-2">
                                            {event.tags?.map(t => (
                                            <span key={t} className="px-3 py-1 rounded-full bg-indigo-900/40 text-[12px] font-black text-indigo-400 border border-indigo-500/20">
                                                {t}
                                            </span>
                                            ))}
                                        </div>
                                    </div>
                                 </div>
                              </div>
                              <div className="flex items-center gap-3">
                                 <button 
                                   onClick={() => setEditingEventId(isEditing ? null : event.id)}
                                   className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all ${isEditing ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}`}
                                 >
                                   {isEditing ? '完成編輯' : '編輯資料'}
                                 </button>
                                 <button 
                                   onClick={() => {
                                     currentScanningEvent.current = event.id;
                                     fileInputRef.current?.click();
                                   }}
                                   disabled={!!isScanning}
                                   className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-slate-700 rounded-xl text-white text-xs font-black transition-all"
                                 >
                                   {isScanning === event.id ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                                   AI 掃描
                                 </button>
                                 <button 
                                    onClick={() => setEvents(events.filter(e => e.id !== event.id))}
                                    className="p-3 text-slate-700 hover:text-rose-500 transition-colors"
                                 >
                                    <Trash2 size={20} />
                                 </button>
                              </div>
                           </div>

                           <div className="p-8">
                              <div className="mb-8 p-6 bg-slate-900/50 rounded-3xl border border-slate-800 flex flex-col gap-2">
                                 <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
                                    <Sticker size={14} /> 事項備註與紀錄
                                 </p>
                                 {isEditing ? (
                                     <textarea 
                                        value={event.notes} 
                                        onChange={e => updateEventMetadata(event.id, 'notes', e.target.value)}
                                        className="bg-slate-950 border border-slate-800 px-4 py-3 rounded-2xl text-sm text-slate-300 font-medium leading-relaxed h-24 outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
                                     />
                                 ) : (
                                     <p className="text-sm text-slate-400 font-medium leading-relaxed whitespace-pre-wrap">{event.notes || '尚無紀錄。'}</p>
                                 )}
                              </div>

                              <div className="flex items-center justify-between mb-4 px-2">
                                 <div className="flex items-center gap-6">
                                    <h4 className="text-xs font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
                                       <Users size={14} /> 成員出席清單
                                    </h4>
                                    <div className="flex items-center gap-2 bg-slate-900/50 p-1.5 rounded-xl border border-slate-800">
                                       <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest px-2 separator-right">批量操作:</span>
                                       <button 
                                          onClick={() => {
                                            const allIds = members.map(m => m.id);
                                            setEvents(prev => prev.map(ev => {
                                              if (ev.id === event.id) {
                                                const labels: Record<string, string> = { ...(ev.attendeeLabels || {}) };
                                                members.forEach(m => {
                                                  labels[m.id] = '準時';
                                                });
                                                return { 
                                                  ...ev, 
                                                  attendeeIds: allIds, 
                                                  attendeeLabels: labels 
                                                };
                                              }
                                              return ev;
                                            }));
                                          }}
                                          className="px-3 py-1 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white rounded-lg text-[10px] font-black transition-all border border-emerald-500/20 active:scale-95"
                                       >
                                          全體準時
                                       </button>
                                       <button 
                                          onClick={() => {
                                            if (!window.confirm('清空此記錄的所有出席與標籤？')) return;
                                            setEvents(prev => prev.map(ev => {
                                              if (ev.id === event.id) {
                                                return { ...ev, attendeeIds: [], attendeeLabels: {} };
                                              }
                                              return ev;
                                            }));
                                          }}
                                          className="px-3 py-1 bg-slate-800 hover:bg-rose-600/20 text-slate-500 hover:text-rose-400 rounded-lg text-[10px] font-black transition-all border border-slate-700"
                                       >
                                          全部清除
                                       </button>
                                    </div>
                                 </div>
                                 <button 
                                    onClick={() => setExpandedAttendeeLists(prev => ({ ...prev, [event.id]: !prev[event.id] }))}
                                    className="flex items-center gap-2 px-3 py-1 bg-slate-800 hover:bg-slate-700 rounded-lg text-[10px] font-black text-slate-400 hover:text-white transition-all border border-slate-700/50"
                                 >
                                    <ChevronDown size={14} className={`transition-transform duration-300 ${expandedAttendeeLists[event.id] ? 'rotate-180' : ''}`} />
                                    {expandedAttendeeLists[event.id] ? '收合名單' : '展開名單'}
                                 </button>
                              </div>

                               <AnimatePresence>
                                  {expandedAttendeeLists[event.id] && (
                                   <motion.div 
                                      initial={{ height: 0, opacity: 0 }}
                                      animate={{ height: 'auto', opacity: 1 }}
                                      exit={{ height: 0, opacity: 0 }}
                                      className="overflow-visible"
                                   >
                                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 pb-16">
                                         {members.map(member => {
                                           const present = event.attendeeIds.includes(member.id);
                                           const label = event.attendeeLabels?.[member.id] || '';
                                           const isExpanded = expandedAttendeeTags[`${event.id}-${member.id}`];
                                           
                                           return (
                                             <div key={member.id} className={`relative transition-all duration-300 ${isExpanded ? 'z-50' : 'z-10'}`}>
                                                <div className="flex flex-col bg-[#0F172A] hover:bg-slate-800/40 border border-slate-800/50 rounded-2xl transition-all group">
                                                   <div className="p-3.5 flex items-center gap-4">
                                                       <button 
                                                           onClick={() => {
                                                               setEvents(prev => prev.map(ev => {
                                                                   if (ev.id === event.id) {
                                                                       const newIds = present ? ev.attendeeIds.filter(id => id !== member.id) : [...ev.attendeeIds, member.id];
                                                                       return { ...ev, attendeeIds: newIds };
                                                                   }
                                                                   return ev;
                                                               }));
                                                           }}
                                                           className={`w-8 h-8 rounded-lg border-2 transition-all flex items-center justify-center shrink-0 ${
                                                               present ? 'bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-900/50' : 'border-slate-700 bg-slate-800'
                                                           }`}
                                                       >
                                                           {present && <CheckCircle2 size={18} />}
                                                       </button>
                                                       
                                                       <div className="flex flex-col flex-1 min-w-0">
                                                           <span className={`text-lg font-black truncate leading-tight ${present ? 'text-white' : 'text-slate-500'}`}>
                                                               {member.nickname ? `${member.name} (${member.nickname})` : member.name}
                                                           </span>
                                                           <div className="flex flex-wrap gap-1 leading-none min-h-[16px]">
                                                               {label && label.split(',').filter(Boolean).map(l => (
                                                                   <span key={l} className={`px-2 py-0.5 rounded text-[10px] font-black uppercase border transition-all ${l === '準時' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30 ring-1 ring-emerald-500/30' : 'bg-indigo-950/80 text-indigo-300 border-indigo-500/30'}`}>
                                                                       {l}
                                                                   </span>
                                                               ))}
                                                           </div>
                                                       </div>

                                                       <button 
                                                          onClick={(e) => {
                                                            e.stopPropagation();
                                                            setExpandedAttendeeTags(prev => ({
                                                              ...prev,
                                                              [`${event.id}-${member.id}`]: !isExpanded
                                                            }));
                                                          }}
                                                          className={`p-1.5 rounded-lg transition-all ${isExpanded ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-600 hover:text-white hover:bg-slate-700'}`}
                                                       >
                                                          <ChevronDown size={14} className={`transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`} />
                                                       </button>
                                                   </div>
                                                </div>

                                                <AnimatePresence>
                                                   {isExpanded && (
                                                     <motion.div 
                                                       initial={{ opacity: 0, y: -10, scale: 0.95 }}
                                                       animate={{ opacity: 1, y: 0, scale: 1 }}
                                                       exit={{ opacity: 0, y: -10, scale: 0.95 }}
                                                       className="absolute left-0 right-0 top-full mt-2 z-50 bg-[#1E293B] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden p-2 flex flex-wrap gap-1.5"
                                                     >
                                                       {predefinedTags.map(tag => {
                                                           const tags = (label || '').split(',').filter(Boolean);
                                                           const isActive = tags.includes(tag);
                                                           return (
                                                             <button 
                                                                 key={tag}
                                                                 onClick={(e) => { 
                                                                   e.stopPropagation(); 
                                                                   let newTags;
                                                                   if (isActive) {
                                                                     newTags = tags.filter(t => t !== tag);
                                                                   } else {
                                                                     newTags = [...tags, tag];
                                                                   }
                                                                   setAttendeeLabel(event.id, member.id, newTags.join(','));
                                                                 }}
                                                                 className={`px-2.5 py-2 rounded-lg text-[11px] font-black uppercase transition-all whitespace-nowrap flex-1 text-center ${
                                                                     isActive 
                                                                     ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/50' 
                                                                     : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white border border-slate-800'
                                                                 }`}
                                                             >
                                                                 {tag}
                                                             </button>
                                                           );
                                                         })}
                                                     </motion.div>
                                                   )}
                                                </AnimatePresence>
                                             </div>
                                           );
                                         })}
                                         {members.length === 0 && (
                                           <div className="w-full py-10 text-center text-slate-600 text-base font-bold uppercase tracking-widest border border-dashed border-slate-800 rounded-3xl">
                                              尚與成員。
                                           </div>
                                         )}
                                      </div>
                                   </motion.div>
                                 )}
                              </AnimatePresence>
                           </div>
                        </motion.div>
                      );
                    })}
                    {filteredEvents.length === 0 && (
                      <div className="py-24 text-center bg-[#1E293B] rounded-[3.5rem] border-2 border-dashed border-slate-800 flex flex-col items-center">
                         <Search size={48} className="text-slate-800 mb-4" />
                         <p className="text-slate-600 font-black uppercase tracking-widest text-xs">無相符記錄</p>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* --- MEMBER DETAIL VIEW --- */}
            {selectedMemberId && (
              <motion.div
                key="detail"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="space-y-8"
              >
                <div className="flex items-center justify-between">
                   <button onClick={() => setSelectedMemberId(null)} className="flex items-center gap-2 text-slate-500 hover:text-indigo-400 font-black text-[10px] uppercase tracking-widest transition-colors">
                      <ArrowLeft size={14} /> 返回概覽
                   </button>
                   <button 
                      onClick={() => {
                        if (confirm('確定要刪除此成員嗎？')) {
                           setMembers(members.filter(m => m.id !== selectedMemberId));
                           setSelectedMemberId(null);
                        }
                      }}
                      className="text-rose-500 hover:text-rose-400 text-[10px] font-black uppercase flex items-center gap-1"
                   >
                     <Trash2 size={12} /> 移除成員
                   </button>
                </div>
                
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
                   <div className="lg:col-span-1">
                      <div className="bg-[#1E293B] p-8 rounded-[3.5rem] border border-slate-800 text-center shadow-2xl">
                         <div className="relative group/avatar mx-auto mb-4 w-40 h-40">
                           <div className="w-full h-full bg-slate-900 border-4 border-indigo-600/30 rounded-[3.5rem] flex items-center justify-center shadow-inner overflow-hidden">
                              {members.find(m => m.id === selectedMemberId)?.avatarUrl ? (
                                <img 
                                  src={members.find(m => m.id === selectedMemberId)?.avatarUrl} 
                                  alt="Avatar" 
                                  className="w-full h-full object-cover transition-transform" 
                                  style={{ transform: `scale(${members.find(m => m.id === selectedMemberId)?.avatarScale || 1})` }}
                                  referrerPolicy="no-referrer" 
                                />
                              ) : (
                                <User size={72} className="text-white" />
                              )}
                           </div>
                           <label className="absolute inset-0 bg-black/60 rounded-[3.5rem] flex flex-col items-center justify-center opacity-0 group-hover/avatar:opacity-100 transition-all cursor-pointer">
                              <Upload className="text-white mb-2" />
                              <span className="text-[10px] font-black text-white uppercase">上傳頭像</span>
                              <input 
                                type="file" 
                                className="hidden" 
                                accept="image/*" 
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  const reader = new FileReader();
                                  reader.onload = () => {
                                    updateMember(selectedMemberId!, 'avatarUrl', reader.result as string);
                                  };
                                  reader.readAsDataURL(file);
                                }}
                              />
                           </label>
                         </div>

                         {/* Avatar Scale Slider */}
                         {members.find(m => m.id === selectedMemberId)?.avatarUrl && (
                           <div className="mb-6 px-4">
                              <label className="text-[8px] font-black text-slate-600 uppercase tracking-widest block mb-2">頭像縮放比例 (SCALE)</label>
                              <input 
                                type="range"
                                min="0.5"
                                max="3"
                                step="0.1"
                                value={members.find(m => m.id === selectedMemberId)?.avatarScale || 1}
                                onChange={e => updateMember(selectedMemberId!, 'avatarScale', e.target.value)}
                                className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                              />
                           </div>
                         )}

                         <div className="space-y-3 mb-4">
                            <div>
                                <label className="text-[8px] font-black text-indigo-400 uppercase tracking-[0.3em] block mb-1">REAL NAME</label>
                                <input 
                                    value={members.find(m => m.id === selectedMemberId)?.name || ''}
                                    onChange={e => updateMember(selectedMemberId!, 'name', e.target.value)}
                                    className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 w-full text-center text-xl font-black text-white outline-none focus:ring-1 focus:ring-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="text-[8px] font-black text-slate-500 uppercase tracking-[0.3em] block mb-1 font-en">NICKNAME</label>
                                <input 
                                    placeholder="未設置"
                                    value={members.find(m => m.id === selectedMemberId)?.nickname || ''}
                                    onChange={e => updateMember(selectedMemberId!, 'nickname', e.target.value)}
                                    className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 w-full text-center text-sm font-black text-slate-300 outline-none focus:ring-1 focus:ring-indigo-500"
                                />
                            </div>
                         </div>
                         
                         <div className="flex flex-col gap-4 mt-12 text-left">
                            <div className="space-y-4">
                               <div className="flex items-center gap-2 text-indigo-400 font-black text-[10px] uppercase tracking-widest pl-2">
                                  <Filter size={12} /> 數據篩選
                               </div>
                               <div className="grid grid-cols-1 gap-2">
                                  <select 
                                     value={detailSeasonFilter} 
                                     onChange={e => setDetailSeasonFilter(e.target.value)}
                                     className="w-full bg-slate-900 border border-slate-800 px-4 py-2 rounded-xl text-[10px] font-black text-slate-300 focus:ring-1 focus:ring-indigo-500 font-en"
                                  >
                                     <option value="">所有賽季 (ALL SEASONS)</option>
                                     {seasons.map(s => <option key={s} value={s}>{s}</option>)}
                                  </select>
                                  <select 
                                     value={detailMonthFilter} 
                                     onChange={e => setDetailMonthFilter(e.target.value)}
                                     className="w-full bg-slate-900 border border-slate-800 px-4 py-2 rounded-xl text-[10px] font-black text-slate-300 focus:ring-1 focus:ring-indigo-500 font-en"
                                  >
                                     <option value="">所有月份 (ALL MONTHS)</option>
                                     {Array.from({length: 12}, (_, i) => (i + 1).toString().padStart(2, '0')).map(m => (
                                       <option key={m} value={m}>{m}月</option>
                                     ))}
                                  </select>
                                  <select 
                                     value={detailTagFilter} 
                                     onChange={e => setDetailTagFilter(e.target.value)}
                                     className="w-full bg-slate-900 border border-slate-800 px-4 py-2 rounded-xl text-[10px] font-black text-slate-300 focus:ring-1 focus:ring-indigo-500 font-en"
                                  >
                                     <option value="">標籤篩選 (ALL TAGS)</option>
                                     {predefinedTags.map(t => <option key={t} value={t}>{t}</option>)}
                                  </select>
                               </div>
                            </div>

                            {(() => {
                               // Stats only care about Season and Month filters, not Tags
                               const statsHistory = events.filter(ev => {
                                  const matchesSeason = !detailSeasonFilter || ev.season === detailSeasonFilter;
                                  const matchesMonth = !detailMonthFilter || ev.date.split('-')[1] === detailMonthFilter;
                                  return matchesSeason && matchesMonth;
                               });
                               const attendedFiltered = statsHistory.filter(ev => ev.attendeeIds.includes(selectedMemberId!)).length;
                               const totalFiltered = statsHistory.length;
                               const rateFiltered = totalFiltered === 0 ? 0 : Math.min(100, Math.round((attendedFiltered / totalFiltered) * 100));

                               return (
                                 <>
                                    <div className="p-6 bg-slate-900/60 rounded-[2rem] border border-slate-800/50 flex justify-between items-center">
                                       <div>
                                          <p className="text-xs text-slate-400 font-black uppercase">篩選出席率</p>
                                          <p className="text-[10px] text-slate-600 font-bold uppercase mt-1">Filtered Rate</p>
                                       </div>
                                       <span className="text-3xl font-black text-indigo-400">{rateFiltered}%</span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                       <div className="p-6 bg-emerald-900/20 border border-emerald-900/20 rounded-[2rem] text-emerald-400">
                                          <p className="text-3xl font-black">{attendedFiltered}</p>
                                          <p className="text-[9px] font-black uppercase tracking-widest">Present</p>
                                       </div>
                                       <div className="p-6 bg-rose-900/20 border border-rose-900/20 rounded-[2rem] text-rose-400">
                                          <p className="text-3xl font-black">{totalFiltered - attendedFiltered}</p>
                                          <p className="text-[9px] font-black uppercase tracking-widest">Absence</p>
                                       </div>
                                    </div>
                                 </>
                               );
                            })()}
                         </div>
                      </div>
                   </div>

                   <div className="lg:col-span-2">
                     <div className="bg-[#1E293B] rounded-[3.5rem] border border-slate-800 overflow-hidden shadow-2xl">
                        <div className="p-10 border-b border-slate-800 flex items-center justify-between bg-slate-900/30">
                           <div className="flex items-center gap-3">
                              <History className="text-indigo-500" size={24} />
                              <h3 className="text-2xl font-black text-white tracking-tighter">參與事項歷史</h3>
                           </div>
                        </div>
                         <div className="p-10 space-y-4 max-h-[700px] overflow-y-auto custom-scrollbar">
                            <div className="flex items-center justify-between mb-2">
                               <div className="flex items-center gap-4">
                                  <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">每頁顯示</span>
                                  <select 
                                     value={detailPageSize} 
                                     onChange={(e) => { setDetailPageSize(Number(e.target.value)); setDetailCurrentPage(1); }}
                                     className="bg-slate-900 border border-slate-800 px-3 py-1 rounded-lg text-xs font-black text-slate-300 outline-none"
                                     style={inputStyle}
                                  >
                                     <option value={10}>10筆</option>
                                     <option value={20}>20筆</option>
                                  </select>
                               </div>
                               <div className="flex items-center gap-2">
                                  <button 
                                     onClick={() => setDetailCurrentPage(prev => Math.max(1, prev - 1))}
                                     disabled={detailCurrentPage === 1}
                                     className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white disabled:opacity-30"
                                  >
                                     <ChevronLeft size={16} />
                                  </button>
                                  <span className="text-xs font-black text-slate-500 font-en">PAGE {detailCurrentPage}</span>
                                  <button 
                                     onClick={() => setDetailCurrentPage(prev => prev + 1)}
                                     disabled={detailCurrentPage * detailPageSize >= events.filter(ev => {
                                        const matchesSeason = !detailSeasonFilter || ev.season === detailSeasonFilter;
                                        const matchesMonth = !detailMonthFilter || ev.date.split('-')[1] === detailMonthFilter;
                                        const matchesTag = !detailTagFilter || (ev.attendeeLabels?.[selectedMemberId!] === detailTagFilter);
                                        return matchesSeason && matchesMonth && matchesTag;
                                     }).length}
                                     className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white disabled:opacity-30"
                                  >
                                     <ChevronRight size={16} />
                                  </button>
                               </div>
                            </div>
                            {events
                              .filter(ev => {
                                 const matchesSeason = !detailSeasonFilter || ev.season === detailSeasonFilter;
                                 const matchesMonth = !detailMonthFilter || ev.date.split('-')[1] === detailMonthFilter;
                                 const matchesTag = !detailTagFilter || (ev.attendeeLabels?.[selectedMemberId!] === detailTagFilter);
                                 return matchesSeason && matchesMonth && matchesTag;
                              })
                              .slice((detailCurrentPage - 1) * detailPageSize, detailCurrentPage * detailPageSize)
                              .map((ev) => {
                                 const here = ev.attendeeIds.includes(selectedMemberId!);
                                 const label = ev.attendeeLabels?.[selectedMemberId!] || '';
                                 return (
                                   <div 
                                     key={ev.id}
                                     onClick={() => {
                                        setFilterSeason(ev.season);
                                        const dateParts = ev.date.split('-');
                                        setFilterYear(dateParts[0]);
                                        setFilterMonth(dateParts[1]);
                                        setFilterDay(dateParts[2]);
                                        setSelectedMemberId(null);
                                        setView('events');
                                        // Scroll to event handled by layout or view change
                                     }}
                                     className={`p-7 rounded-[2.5rem] border-2 flex items-center justify-between transition-all cursor-pointer group/item ${
                                       here ? 'bg-indigo-600/30 border-indigo-500/30 hover:bg-indigo-600/40' : 'bg-slate-900/40 border-slate-800 opacity-60 hover:opacity-100'
                                     }`}
                                   >
                                     <div className="flex items-center gap-6">
                                        <div className={`w-14 h-14 rounded-3xl flex items-center justify-center ${here ? 'bg-indigo-600 text-white shadow-xl' : 'bg-slate-800 text-slate-700'}`}>
                                           {here ? <CheckCircle2 size={24} /> : <XCircle size={24} />}
                                        </div>
                                        <div>
                                           <h4 className="font-black text-white text-xl flex items-center gap-2">
                                              {ev.title}
                                              <ChevronRight size={16} className="opacity-0 group-hover/item:opacity-100 transition-opacity text-indigo-400" />
                                           </h4>
                                           <p className="text-slate-500 text-xs font-mono mt-1">{ev.date} • {ev.time}</p>
                                        </div>
                                     </div>
                                     <div className="flex flex-col items-end gap-2">
                                        <div className={`px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest ${here ? 'bg-indigo-500/20 text-indigo-400' : 'bg-slate-800 text-slate-500'}`}>
                                          {here ? 'Present' : 'Absence'}
                                        </div>
                                        {label && (
                                           <div className="flex items-center gap-1 text-indigo-400/50">
                                              <Sticker size={12} />
                                              <span className="text-[10px] font-black uppercase">{label}</span>
                                           </div>
                                        )}
                                     </div>
                                   </div>
                                 );
                              })}
                            {events.length === 0 && <div className="text-center py-20 text-slate-700 font-black">尚無歷史記錄</div>}
                         </div>
                     </div>
                   </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>

      {/* Floating Action Button (Global AI Scanner is removed in favor of per-event scanner, but we can keep it as a shortcut for quick member bulk add) */}
      <motion.button 
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => {
           currentScanningEvent.current = null; // Global mode
           fileInputRef.current?.click();
        }}
        className="fixed bottom-10 right-10 w-20 h-20 bg-indigo-600 text-white rounded-3xl shadow-2xl shadow-indigo-900 flex items-center justify-center z-50 group border-4 border-indigo-400/20"
      >
        <Upload />
        <div className="absolute right-full mr-6 bg-slate-800 text-white text-[10px] px-4 py-3 rounded-2xl scale-0 group-hover:scale-100 transition-all font-black uppercase tracking-[0.2em] whitespace-nowrap shadow-2xl border border-slate-700">
           批量新增成員 (上傳截圖)
        </div>
      </motion.button>
      
      {/* Hidden File Input Handling */}
      <input 
        type="file" 
        ref={fileInputRef} 
        className="hidden" 
        accept="image/*" 
        onChange={e => {
          if (currentScanningEvent.current) {
            handleAIUpload(e, currentScanningEvent.current);
          } else {
            // Global Member Scan Mode
            const file = e.target.files?.[0];
            if (!file) return;
            // Similar logic but without updating an event
            (async () => {
              setIsScanning('global');
              try {
                const reader = new FileReader();
                const b64 = await new Promise<string>(res => {
                  reader.onload = () => res(reader.result?.toString().split(',')[1] || '');
                  reader.readAsDataURL(file);
                });
                const resp = await ai.models.generateContent({
                  model: "gemini-3-flash-preview",
                  contents: [{ parts: [{ text: "Extract unique human names as JSON array." }, { inlineData: { mimeType: file.type, data: b64 } }] }],
                  config: { responseMimeType: "application/json", responseSchema: { type: Type.ARRAY, items: { type: Type.STRING } } }
                });
                const names: string[] = JSON.parse(resp.text);
                if (names.length > 0) {
                  setMembers(prev => {
                    const next = [...prev];
                    names.forEach(n => {
                      if (!next.find(m => m.name === n)) next.push({ id: crypto.randomUUID(), name: n });
                    });
                    return next;
                  });
                  alert(`成功新增了成員。`);
                }
              } catch(err) { console.error(err); } finally { setIsScanning(null); }
            })();
          }
        }} 
      />
    </div>
  );
}
