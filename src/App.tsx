/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { 
  Plus, 
  Search, 
  CreditCard, 
  Calendar as CalendarIcon, 
  TrendingUp, 
  Trash2, 
  Music,
  Tv,
  Gamepad2,
  Code,
  MoreHorizontal,
  X,
  PieChart,
  ArrowUpRight,
  Clock,
  LogIn,
  LogOut,
  User as UserIcon,
  DownloadCloud,
  HelpCircle,
  Eye,
  EyeOff,
  Shield,
  Zap
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format, addMonths, addYears, parseISO, isAfter, startOfDay, differenceInDays, addDays, isSameMonth, isSameDay } from 'date-fns';
import { fr } from 'date-fns/locale';
import { cn } from './lib/utils';
import { Subscription, Category, CATEGORIES, CATEGORY_COLORS } from './types';
import { 
  PieChart as RePieChart, 
  Pie, 
  Cell, 
  ResponsiveContainer, 
  Tooltip as ReTooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid
} from 'recharts';
import { 
  auth, 
  db, 
  googleProvider, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged, 
  collection, 
  doc, 
  setDoc, 
  deleteDoc, 
  onSnapshot, 
  query, 
  where,
  User
} from './firebase';

const INITIAL_SUBS: Subscription[] = [
  {
    id: '1',
    name: 'Netflix',
    price: 13.49,
    currency: '€',
    category: 'Streaming',
    billingCycle: 'mensuel',
    nextBillingDate: '2026-04-15',
    color: '#E50914'
  },
  {
    id: '2',
    name: 'Spotify',
    price: 10.99,
    currency: '€',
    category: 'Musique',
    billingCycle: 'mensuel',
    nextBillingDate: '2026-04-22',
    color: '#1DB954'
  },
  {
    id: '3',
    name: 'Adobe Creative Cloud',
    price: 62.99,
    currency: '€',
    category: 'Logiciel',
    billingCycle: 'mensuel',
    nextBillingDate: '2026-05-01',
    color: '#FF0000'
  }
];

const SUBSCRIPTION_TEMPLATES = [
  { name: 'Netflix', price: 13.49, category: 'Streaming' as Category, color: '#E50914' },
  { name: 'Spotify', price: 10.99, category: 'Musique' as Category, color: '#1DB954' },
  { name: 'Disney+', price: 8.99, category: 'Streaming' as Category, color: '#006E99' },
  { name: 'Prime Video', price: 6.99, category: 'Streaming' as Category, color: '#00A8E1' },
  { name: 'YouTube', price: 12.99, category: 'Streaming' as Category, color: '#FF0000' },
  { name: 'ChatGPT Plus', price: 20.00, category: 'Logiciel' as Category, color: '#10a37f' },
];

type Tab = 'abonnements' | 'analyses' | 'calendrier';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>(INITIAL_SUBS);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('abonnements');
  const [showHelp, setShowHelp] = useState(false);
  const [isPrivacyMode, setIsPrivacyMode] = useState(false);

  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstallBtn, setShowInstallBtn] = useState(false);

  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);

  useEffect(() => {
    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));
    
    const isStandaloneMode = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone;
    setIsStandalone(isStandaloneMode);

    setIsInIframe(window.self !== window.top);
  }, []);

  useEffect(() => {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowInstallBtn(true);
    });

    window.addEventListener('appinstalled', () => {
      setShowInstallBtn(false);
      setDeferredPrompt(null);
    });
  }, []);

  const handleInstallClick = async () => {
    if (isInIframe) {
      window.open(window.location.href, '_blank');
      return;
    }
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setShowInstallBtn(false);
    }
    setDeferredPrompt(null);
  };

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Firestore Listener
  useEffect(() => {
    if (!isAuthReady) return;
    
    if (user) {
      const q = query(collection(db, `users/${user.uid}/subscriptions`));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const subs: Subscription[] = [];
        snapshot.forEach((doc) => {
          subs.push({ id: doc.id, ...doc.data() } as Subscription);
        });
        setSubscriptions(subs.length > 0 ? subs : []);
      }, (error) => {
        console.error("Firestore Error: ", error);
      });
      return () => unsubscribe();
    } else {
      // Fallback to localStorage for guests
      const saved = localStorage.getItem('my_abonnements');
      setSubscriptions(saved ? JSON.parse(saved) : INITIAL_SUBS);
    }
  }, [user, isAuthReady]);

  // Save to localStorage for guests
  useEffect(() => {
    if (!user && isAuthReady) {
      localStorage.setItem('my_abonnements', JSON.stringify(subscriptions));
    }
  }, [subscriptions, user, isAuthReady]);

  // Form State
  const [newSub, setNewSub] = useState<Partial<Subscription>>({
    name: '',
    price: 0,
    category: 'Streaming',
    billingCycle: 'mensuel',
    nextBillingDate: format(new Date(), 'yyyy-MM-dd'),
    currency: '€'
  });

  const totalMonthly = useMemo(() => {
    return subscriptions.reduce((acc, sub) => {
      return acc + (sub.billingCycle === 'mensuel' ? sub.price : sub.price / 12);
    }, 0);
  }, [subscriptions]);

  const totalYearly = useMemo(() => totalMonthly * 12, [totalMonthly]);

  const filteredSubs = subscriptions.filter(sub => 
    sub.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Login Error: ", error);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Logout Error: ", error);
    }
  };

  const handleAddSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSub.name || !newSub.price) return;

    const subId = Math.random().toString(36).substr(2, 9);
    const subData = {
      name: newSub.name,
      price: Number(newSub.price),
      currency: newSub.currency || '€',
      category: newSub.category as Category,
      billingCycle: newSub.billingCycle as 'mensuel' | 'annuel',
      nextBillingDate: newSub.nextBillingDate || format(new Date(), 'yyyy-MM-dd'),
      color: '#' + Math.floor(Math.random()*16777215).toString(16),
      uid: user?.uid || 'guest'
    };

    if (user) {
      try {
        await setDoc(doc(db, `users/${user.uid}/subscriptions`, subId), subData);
      } catch (error) {
        console.error("Add Error: ", error);
      }
    } else {
      setSubscriptions([...subscriptions, { id: subId, ...subData } as Subscription]);
    }

    setIsModalOpen(false);
    setNewSub({
      name: '',
      price: 0,
      category: 'Streaming',
      billingCycle: 'mensuel',
      nextBillingDate: format(new Date(), 'yyyy-MM-dd'),
      currency: '€'
    });
  };

  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const removeSubscription = async (id: string) => {
    if (user) {
      try {
        await deleteDoc(doc(db, `users/${user.uid}/subscriptions`, id));
      } catch (error) {
        console.error("Delete Error: ", error);
      }
    } else {
      setSubscriptions(subscriptions.filter(s => s.id !== id));
    }
    setDeleteConfirmId(null);
  };

  const getCategoryIcon = (category: Category) => {
    switch (category) {
      case 'Streaming': return <Tv className="w-5 h-5" />;
      case 'Musique': return <Music className="w-5 h-5" />;
      case 'Jeux': return <Gamepad2 className="w-5 h-5" />;
      case 'Logiciel': return <Code className="w-5 h-5" />;
      default: return <MoreHorizontal className="w-5 h-5" />;
    }
  };

  // Analysis Data
  const categoryData = useMemo(() => {
    const data: Record<string, number> = {};
    subscriptions.forEach(sub => {
      const monthlyPrice = sub.billingCycle === 'mensuel' ? sub.price : sub.price / 12;
      data[sub.category] = (data[sub.category] || 0) + monthlyPrice;
    });
    return Object.entries(data).map(([name, value]) => ({ name, value }));
  }, [subscriptions]);

  // Savings Suggestions Logic
  const savingsSuggestions = useMemo(() => {
    const suggestions: { title: string; desc: string; icon: React.ReactNode; type: 'info' | 'success' | 'warning' }[] = [];
    
    // 1. Annual Switch Suggestion
    const monthlySubs = subscriptions.filter(s => s.billingCycle === 'mensuel');
    if (monthlySubs.length > 0) {
      const potentialSavings = monthlySubs.reduce((acc, s) => acc + (s.price * 12 * 0.15), 0);
      suggestions.push({
        title: "Passez à l'annuel",
        desc: `Économisez environ ${potentialSavings.toFixed(2)} € par an en passant vos abonnements mensuels en facturation annuelle.`,
        icon: <TrendingUp className="w-5 h-5" />,
        type: 'success'
      });
    }

    // 2. Category Concentration
    const streamingCount = subscriptions.filter(s => s.category === 'Streaming').length;
    if (streamingCount >= 3) {
      suggestions.push({
        title: "Trop de streaming ?",
        desc: `Vous avez ${streamingCount} services de streaming. Envisagez de regrouper vos abonnements ou d'en suspendre certains temporairement.`,
        icon: <Tv className="w-5 h-5" />,
        type: 'warning'
      });
    }

    // 3. High Cost Alert
    const expensiveSub = subscriptions.find(s => (s.billingCycle === 'mensuel' ? s.price : s.price / 12) > totalMonthly * 0.4);
    if (expensiveSub) {
      suggestions.push({
        title: "Abonnement coûteux",
        desc: `${expensiveSub.name} représente plus de 40% de votre budget mensuel. Vérifiez s'il existe un plan moins cher.`,
        icon: <CreditCard className="w-5 h-5" />,
        type: 'info'
      });
    }

    // 4. Music Bundle
    const musicSubs = subscriptions.filter(s => s.category === 'Musique');
    if (musicSubs.length > 1) {
      suggestions.push({
        title: "Doublon Musique",
        desc: "Vous payez pour plusieurs services de musique. Un seul est généralement suffisant pour la plupart des utilisateurs.",
        icon: <Music className="w-5 h-5" />,
        type: 'warning'
      });
    }

    return suggestions;
  }, [subscriptions, totalMonthly]);

  // Calendar Data (Next 30 days)
  const upcomingPayments = useMemo(() => {
    const today = startOfDay(new Date());
    const thirtyDaysLater = addDays(today, 30);
    
    return subscriptions
      .map(sub => {
        let nextDate = parseISO(sub.nextBillingDate);
        // If the date is in the past, calculate the next one based on cycle
        while (differenceInDays(nextDate, today) < 0) {
          if (sub.billingCycle === 'mensuel') nextDate = addMonths(nextDate, 1);
          else nextDate = addYears(nextDate, 1);
        }
        return { ...sub, actualNextDate: nextDate };
      })
      .filter(sub => differenceInDays(sub.actualNextDate, thirtyDaysLater) <= 0)
      .sort((a, b) => a.actualNextDate.getTime() - b.actualNextDate.getTime());
  }, [subscriptions]);

  return (
    <div className="min-h-screen text-slate-100 font-sans pb-24">
      {/* Header */}
      <header className="glass border-b border-white/10 px-6 py-8 sticky top-0 z-50">
        <div className="max-w-md mx-auto flex justify-between items-center">
          <div className="flex items-center gap-4">
            {user ? (
              <button onClick={handleLogout} className="relative group">
                <img 
                  src={user.photoURL || ""} 
                  alt={user.displayName || ""} 
                  className="w-12 h-12 rounded-2xl border-2 border-indigo-500/50 shadow-lg shadow-indigo-500/20"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute -bottom-1 -right-1 bg-slate-900 rounded-full p-1 shadow-sm border border-slate-800">
                  <LogOut className="w-3 h-3 text-indigo-400" />
                </div>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button 
                  onClick={handleLogin}
                  className="w-12 h-12 rounded-2xl bg-slate-900/50 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-indigo-400 hover:border-indigo-500/50 transition-all"
                >
                  <LogIn className="w-6 h-6" />
                </button>
                {showInstallBtn && (
                  <motion.button 
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    whileHover={{ scale: 1.1, boxShadow: "0 0 15px rgba(99, 102, 241, 0.4)" }}
                    onClick={handleInstallClick}
                    className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 transition-all relative overflow-hidden"
                    title="Installer l'app"
                  >
                    <DownloadCloud className="w-6 h-6 relative z-10" />
                    <div className="absolute inset-0 bg-indigo-500/10 animate-pulse" />
                  </motion.button>
                )}
              </div>
            )}
            <div>
              <h1 className="text-2xl font-display font-bold tracking-tight text-gradient">
                {activeTab === 'abonnements' && "Abonnements"}
                {activeTab === 'analyses' && "Analyses"}
                {activeTab === 'calendrier' && "Calendrier"}
              </h1>
              <p className="text-slate-400 text-xs font-medium uppercase tracking-widest">
                {user ? `Welcome, ${user.displayName?.split(' ')[0]}` : "Futuristic Finance"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setIsPrivacyMode(!isPrivacyMode)}
              className={cn(
                "p-3 rounded-2xl transition-all border",
                isPrivacyMode 
                  ? "bg-indigo-500/20 border-indigo-500/30 text-indigo-400" 
                  : "bg-white/5 border-white/5 text-slate-400 hover:bg-white/10"
              )}
              title={isPrivacyMode ? "Désactiver le mode privé" : "Activer le mode privé"}
            >
              {isPrivacyMode ? <EyeOff className="w-6 h-6" /> : <Eye className="w-6 h-6" />}
            </button>
            <button 
              onClick={() => setShowHelp(true)}
              className="p-3 bg-white/5 hover:bg-white/10 rounded-2xl transition-all border border-white/5 text-slate-400"
              title="Aide"
            >
              <HelpCircle className="w-6 h-6" />
            </button>
            {activeTab === 'abonnements' && (
              <motion.button
                whileHover={{ scale: 1.05, boxShadow: "0 0 20px rgba(99, 102, 241, 0.4)" }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setIsModalOpen(true)}
                className="bg-indigo-600 text-white p-4 rounded-2xl shadow-lg shadow-indigo-500/20"
              >
                <Plus className="w-6 h-6" />
              </motion.button>
            )}
          </div>
        </div>
      </header>

      {/* iOS Install Banner */}
      {isIOS && !isStandalone && (
        <div className="bg-indigo-600/20 backdrop-blur-md border-b border-indigo-500/30 text-indigo-200 px-6 py-3 text-center text-[10px] font-bold uppercase tracking-widest">
          <p>Installer sur iPhone : <span className="text-white">Partager</span> → <span className="text-white">Sur l'écran d'accueil</span></p>
        </div>
      )}

      {/* Android/Chrome Install Banner */}
      {!isStandalone && !isIOS && (showInstallBtn || isInIframe) && (
        <div className="bg-indigo-600/30 backdrop-blur-md border-b border-indigo-500/40 px-6 py-4">
          <div className="max-w-md mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/20 flex items-center justify-center text-indigo-400 border border-indigo-500/30">
                <DownloadCloud className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] text-indigo-100 font-black uppercase tracking-widest">
                  {isInIframe ? "Ouvrir pour installer" : "Installer My Abonnement"}
                </p>
                <p className="text-[9px] text-indigo-300 font-bold uppercase tracking-wider">
                  {isInIframe ? "L'installation nécessite un nouvel onglet" : "Accès direct depuis l'écran d'accueil"}
                </p>
              </div>
            </div>
            <button 
              onClick={handleInstallClick}
              className="bg-indigo-600 text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-lg shadow-indigo-500/20 hover:bg-indigo-500 transition-all"
            >
              {isInIframe ? "Ouvrir" : "Installer"}
            </button>
          </div>
        </div>
      )}

      {/* Guest Banner */}
      {!user && isAuthReady && (
        <div className="bg-purple-600/10 border-b border-purple-500/20 px-6 py-3">
          <div className="max-w-md mx-auto flex items-center justify-between gap-4">
            <p className="text-[10px] text-purple-300 font-bold uppercase tracking-wider">
              Sync your data across devices
            </p>
            <button 
              onClick={handleLogin}
              className="text-[10px] font-black text-purple-400 uppercase tracking-widest hover:text-purple-300 transition-colors"
            >
              Sign In
            </button>
          </div>
        </div>
      )}

      <main className="max-w-md mx-auto px-6 mt-8 space-y-8">
        <AnimatePresence mode="wait">
          {activeTab === 'abonnements' && (
            <motion.div
              key="abonnements"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="space-y-8"
            >
              {/* Stats Card */}
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-card rounded-[2.5rem] p-8 text-white neon-glow relative overflow-hidden border-indigo-500/20"
              >
                <div className="relative z-10">
                  <div className="flex justify-between items-start mb-6">
                    <div>
                      <p className="text-indigo-300 text-xs font-bold uppercase tracking-widest mb-2">Total Mensuel</p>
                      <h2 className={cn(
                        "text-5xl font-display font-bold tracking-tight transition-all duration-500",
                        isPrivacyMode && "blur-xl select-none"
                      )}>
                        {totalMonthly.toFixed(2)} <span className="text-2xl text-indigo-400">€</span>
                      </h2>
                    </div>
                    <div className="bg-indigo-500/20 p-3 rounded-2xl border border-indigo-500/30">
                      <TrendingUp className="w-6 h-6 text-indigo-400" />
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-slate-400 text-sm font-medium">
                    <div className="flex -space-x-2">
                      {subscriptions.slice(0, 3).map((sub, i) => (
                        <div key={sub.id} className="w-8 h-8 rounded-full border-2 border-slate-900 flex items-center justify-center text-[10px] font-bold" style={{ backgroundColor: sub.color }}>
                          {sub.name[0]}
                        </div>
                      ))}
                      {subscriptions.length > 3 && (
                        <div className="w-8 h-8 rounded-full border-2 border-slate-900 bg-slate-800 flex items-center justify-center text-[10px] font-bold">
                          +{subscriptions.length - 3}
                        </div>
                      )}
                    </div>
                    <span>{subscriptions.length} services actifs</span>
                  </div>
                </div>
                <div className="absolute -right-12 -top-12 w-48 h-48 bg-indigo-600/20 rounded-full blur-3xl" />
                <div className="absolute -left-12 -bottom-12 w-40 h-40 bg-purple-600/20 rounded-full blur-3xl" />
              </motion.div>

              {/* Search */}
              <div className="relative group">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-500 w-5 h-5 group-focus-within:text-indigo-400 transition-colors" />
                <input 
                  type="text"
                  placeholder="Rechercher un service..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl py-5 pl-14 pr-6 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500/50 transition-all shadow-inner text-slate-100 placeholder:text-slate-600"
                />
              </div>

              {/* Install Card (if not standalone) */}
              {!isStandalone && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="glass-card p-6 rounded-[2rem] border-indigo-500/20 bg-indigo-500/5 flex items-center justify-between group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 flex items-center justify-center text-indigo-400 border border-indigo-500/20">
                      <DownloadCloud className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-100 text-sm">Installer My Abonnement</h4>
                      <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Accès rapide & Offline</p>
                    </div>
                  </div>
                  {isIOS ? (
                    <div className="text-[9px] text-indigo-400 font-black uppercase tracking-widest text-right">
                      Via Safari<br/>Partager
                    </div>
                  ) : isInIframe ? (
                    <button 
                      onClick={handleInstallClick}
                      className="px-4 py-2 bg-indigo-600/20 text-indigo-400 text-[10px] font-black rounded-xl border border-indigo-500/30 uppercase tracking-widest hover:bg-indigo-600 hover:text-white transition-all shadow-lg shadow-indigo-500/20"
                    >
                      Ouvrir
                    </button>
                  ) : (
                    <button 
                      onClick={handleInstallClick}
                      className="px-4 py-2 bg-indigo-600 text-white text-[10px] font-black rounded-xl uppercase tracking-widest hover:bg-indigo-500 transition-all shadow-lg shadow-indigo-500/20"
                    >
                      Installer
                    </button>
                  )}
                </motion.div>
              )}

              {/* Installation Help (if not standalone) */}
              {!isStandalone && (
                <div className="p-6 rounded-[2rem] bg-slate-900/40 border border-slate-800/50">
                  <h4 className="text-xs font-black text-indigo-400 uppercase tracking-widest mb-4">Guide d'installation</h4>
                  <div className="space-y-4">
                    <div className="flex gap-4">
                      <div className="w-6 h-6 rounded-lg bg-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-400 shrink-0">1</div>
                      <p className="text-[10px] text-slate-400 leading-relaxed">
                        {isIOS 
                          ? "Appuyez sur 'Partager' en bas de Safari." 
                          : "Cliquez sur le bouton 'Installer' ci-dessus ou dans le menu de votre navigateur."}
                      </p>
                    </div>
                    <div className="flex gap-4">
                      <div className="w-6 h-6 rounded-lg bg-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-400 shrink-0">2</div>
                      <p className="text-[10px] text-slate-400 leading-relaxed">
                        {isIOS 
                          ? "Choisissez 'Sur l'écran d'accueil'." 
                          : "Confirmez l'ajout à votre écran d'accueil."}
                      </p>
                    </div>
                    <div className="flex gap-4">
                      <div className="w-6 h-6 rounded-lg bg-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-400 shrink-0">3</div>
                      <p className="text-[10px] text-slate-400 leading-relaxed">
                        L'icône <span className="text-indigo-300 font-bold">My Abonnement</span> apparaîtra sur votre téléphone !
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Subscriptions List */}
              <div className="space-y-5">
                <div className="flex justify-between items-center px-2">
                  <h3 className="text-lg font-display font-bold text-slate-100">Vos Services</h3>
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">{filteredSubs.length} items</span>
                </div>
                <AnimatePresence mode="popLayout">
                  {filteredSubs.length > 0 ? (
                    filteredSubs.map((sub) => (
                      <motion.div
                        key={sub.id}
                        layout
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        className="glass-card p-5 rounded-3xl border border-white/5 flex items-center justify-between group hover:bg-white/10"
                      >
                        <div className="flex items-center gap-5">
                          <div 
                            className={cn(
                              "w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-lg",
                              CATEGORY_COLORS[sub.category]
                            )}
                            style={{ backgroundColor: sub.color }}
                          >
                            {getCategoryIcon(sub.category)}
                          </div>
                          <div>
                            <h4 className="font-bold text-slate-100 text-lg">{sub.name}</h4>
                            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                              <CalendarIcon className="w-3.5 h-3.5" />
                              <span>Prochain: {format(parseISO(sub.nextBillingDate), 'd MMM', { locale: fr })}</span>
                            </div>
                          </div>
                        </div>
                        <div className="text-right flex items-center gap-6">
                          <div>
                            <p className={cn(
                              "font-bold text-slate-100 text-lg transition-all duration-500",
                              isPrivacyMode && "blur-md select-none"
                            )}>
                              {sub.price} {sub.currency}
                            </p>
                            <p className="text-[10px] uppercase tracking-widest text-indigo-400 font-bold">{sub.billingCycle}</p>
                          </div>
                          <button 
                            onClick={() => setDeleteConfirmId(sub.id)}
                            className="p-3 bg-slate-800/50 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-all"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>
                      </motion.div>
                    ))
                  ) : (
                    <div className="text-center py-20 glass-card rounded-[3rem] border-dashed border-slate-800 bg-slate-900/20">
                      <div className="relative mx-auto w-24 h-24 mb-8">
                        <div className="absolute inset-0 bg-indigo-500/20 rounded-full animate-ping" />
                        <div className="relative w-24 h-24 bg-slate-900/80 rounded-full flex items-center justify-center border border-slate-800 shadow-2xl">
                          <Shield className="w-10 h-10 text-indigo-400" />
                        </div>
                      </div>
                      <h3 className="text-xl font-display font-bold text-slate-100 mb-2">My Abonnement Vide</h3>
                      <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mb-10">Aucun service détecté dans le périmètre</p>
                      <button 
                        onClick={() => setIsModalOpen(true)}
                        className="inline-flex items-center gap-3 bg-indigo-600 text-white px-10 py-5 rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-indigo-500/20 hover:bg-indigo-500 transition-all"
                      >
                        <Zap className="w-5 h-5" />
                        Initialiser
                      </button>
                    </div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}

          {activeTab === 'analyses' && (
            <motion.div
              key="analyses"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              {/* Summary Cards */}
              <div className="grid grid-cols-2 gap-4">
                <div className="glass-card p-6 rounded-[2rem] border-white/5">
                  <div className="w-10 h-10 bg-indigo-500/10 rounded-xl flex items-center justify-center text-indigo-400 mb-4 border border-indigo-500/20">
                    <TrendingUp className="w-5 h-5" />
                  </div>
                  <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest mb-1">Mensuel</p>
                  <p className={cn(
                    "text-2xl font-display font-bold text-slate-100 transition-all duration-500",
                    isPrivacyMode && "blur-md select-none"
                  )}>
                    {totalMonthly.toFixed(2)} €
                  </p>
                </div>
                <div className="glass-card p-6 rounded-[2rem] border-white/5">
                  <div className="w-10 h-10 bg-emerald-500/10 rounded-xl flex items-center justify-center text-emerald-400 mb-4 border border-emerald-500/20">
                    <ArrowUpRight className="w-5 h-5" />
                  </div>
                  <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest mb-1">Annuel</p>
                  <p className={cn(
                    "text-2xl font-display font-bold text-slate-100 transition-all duration-500",
                    isPrivacyMode && "blur-md select-none"
                  )}>
                    {totalYearly.toFixed(2)} €
                  </p>
                </div>
              </div>

              {/* Category Chart */}
              <div className="glass-card p-8 rounded-[2.5rem] border-white/5">
                <h3 className="text-lg font-display font-bold mb-8 flex items-center gap-3 text-slate-100">
                  <PieChart className="w-5 h-5 text-indigo-400" />
                  Répartition
                </h3>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RePieChart>
                      <Pie
                        data={categoryData}
                        cx="50%"
                        cy="50%"
                        innerRadius={65}
                        outerRadius={85}
                        paddingAngle={8}
                        dataKey="value"
                        stroke="none"
                      >
                        {categoryData.map((entry, index) => (
                          <Cell 
                            key={`cell-${index}`} 
                            fill={['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'][index % 5]} 
                            className="drop-shadow-[0_0_8px_rgba(99,102,241,0.4)]"
                          />
                        ))}
                      </Pie>
                      <ReTooltip 
                        contentStyle={{ 
                          backgroundColor: 'rgba(15, 23, 42, 0.9)', 
                          borderRadius: '1rem', 
                          border: '1px solid rgba(255, 255, 255, 0.1)',
                          backdropFilter: 'blur(10px)',
                          boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.5)' 
                        }}
                        itemStyle={{ color: '#f1f5f9' }}
                      />
                    </RePieChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-8 grid grid-cols-2 gap-4">
                  {categoryData.map((item, index) => (
                    <div key={item.name} className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/5">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'][index % 5] }} />
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate max-w-[80px]">{item.name}</span>
                      </div>
                      <span className="text-xs font-bold text-slate-200">{item.value.toFixed(0)}€</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Top Subscriptions */}
              <div className="glass-card p-8 rounded-[2.5rem] border-white/5">
                <h3 className="text-lg font-display font-bold mb-6 text-slate-100">Top Dépenses</h3>
                <div className="space-y-5">
                  {[...subscriptions].sort((a, b) => b.price - a.price).slice(0, 3).map((sub, i) => (
                    <div key={sub.id} className="flex items-center justify-between group">
                      <div className="flex items-center gap-4">
                        <span className="text-slate-700 font-black text-2xl group-hover:text-indigo-500/50 transition-colors">0{i+1}</span>
                        <span className="font-bold text-slate-300">{sub.name}</span>
                      </div>
                      <span className="font-black text-indigo-400">{sub.price} {sub.currency}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Savings Suggestions Section */}
              <div className="space-y-5">
                <h3 className="text-lg font-display font-bold px-2 flex items-center gap-3 text-slate-100">
                  <ArrowUpRight className="w-5 h-5 text-emerald-400" />
                  Optimisation
                </h3>
                <div className="space-y-4">
                  {savingsSuggestions.map((suggestion, idx) => (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: idx * 0.1 }}
                      className={cn(
                        "p-6 rounded-[2rem] border flex gap-5 items-start glass-card",
                        suggestion.type === 'success' && "border-emerald-500/20 bg-emerald-500/5",
                        suggestion.type === 'warning' && "border-amber-500/20 bg-amber-500/5",
                        suggestion.type === 'info' && "border-blue-500/20 bg-blue-500/5"
                      )}
                    >
                      <div className={cn(
                        "w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border",
                        suggestion.type === 'success' && "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
                        suggestion.type === 'warning' && "bg-amber-500/10 text-amber-400 border-amber-500/20",
                        suggestion.type === 'info' && "bg-blue-500/10 text-blue-400 border-blue-500/20"
                      )}>
                        {suggestion.icon}
                      </div>
                      <div>
                        <h4 className={cn(
                          "font-bold text-sm mb-1 uppercase tracking-wider",
                          suggestion.type === 'success' && "text-emerald-400",
                          suggestion.type === 'warning' && "text-amber-400",
                          suggestion.type === 'info' && "text-blue-400"
                        )}>
                          {suggestion.title}
                        </h4>
                        <p className="text-xs leading-relaxed text-slate-400">
                          {suggestion.desc}
                        </p>
                      </div>
                    </motion.div>
                  ))}
                  {savingsSuggestions.length === 0 && (
                    <div className="glass-card p-10 rounded-[2.5rem] border-dashed border-slate-800 text-center">
                      <p className="text-sm text-slate-500 font-medium">Budget optimisé à 100%</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'calendrier' && (
            <motion.div
              key="calendrier"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <div className="glass-card p-8 rounded-[2.5rem] border-white/5">
                <h3 className="text-lg font-display font-bold mb-8 flex items-center gap-3 text-slate-100">
                  <Clock className="w-5 h-5 text-indigo-400" />
                  Timeline
                </h3>
                <div className="space-y-8 relative before:absolute before:left-[1.35rem] before:top-2 before:bottom-2 before:w-px before:bg-slate-800">
                  {upcomingPayments.length > 0 ? (
                    upcomingPayments.map((sub) => (
                      <div key={`${sub.id}-${sub.actualNextDate.getTime()}`} className="flex gap-5 relative">
                        <div className="w-11 h-11 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center z-10 shadow-lg">
                          <div className={cn("w-3 h-3 rounded-full shadow-[0_0_10px_currentColor]", CATEGORY_COLORS[sub.category])} style={{ backgroundColor: sub.color }} />
                        </div>
                        <div className="flex-1 pb-2">
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <h4 className="font-bold text-slate-100">{sub.name}</h4>
                              <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-1">
                                {format(sub.actualNextDate, 'EEEE d MMMM', { locale: fr })}
                              </p>
                            </div>
                            <span className="font-black text-indigo-400">{sub.price} {sub.currency}</span>
                          </div>
                          {differenceInDays(sub.actualNextDate, new Date()) <= 3 && (
                            <span className="inline-block px-3 py-1 bg-red-500/10 text-red-400 text-[9px] font-black rounded-lg uppercase tracking-[0.2em] border border-red-500/20">
                              Imminent
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-12 text-slate-500 font-medium">
                      <p>Aucun paiement en attente</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Monthly Overview */}
              <div className="bg-indigo-500/5 p-8 rounded-[2.5rem] border border-indigo-500/20 relative overflow-hidden">
                <div className="relative z-10">
                  <h4 className="text-indigo-400 font-display font-bold mb-3 uppercase tracking-widest text-xs">Smart Advice</h4>
                  <p className="text-slate-400 text-sm leading-relaxed">
                    Vous avez <span className="text-indigo-300 font-bold">{subscriptions.filter(s => s.billingCycle === 'annuel').length}</span> abonnements annuels. 
                    Optimisez vos flux de trésorerie en convertissant les services critiques en plans annuels.
                  </p>
                </div>
                <div className="absolute -right-10 -bottom-10 w-32 h-32 bg-indigo-500/10 rounded-full blur-2xl" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Help Modal */}
      <AnimatePresence>
        {showHelp && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowHelp(false)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="glass border-white/10 w-full max-w-md rounded-[3rem] p-10 relative z-10 shadow-2xl"
            >
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h2 className="text-2xl font-display font-bold text-gradient">Centre d'Aide</h2>
                  <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-1">Installation & Usage</p>
                </div>
                <button onClick={() => setShowHelp(false)} className="p-3 bg-white/5 hover:bg-white/10 rounded-2xl transition-all border border-white/5">
                  <X className="w-6 h-6 text-slate-400" />
                </button>
              </div>

              <div className="space-y-8">
                <section className="space-y-4">
                  <h3 className="text-xs font-black text-indigo-400 uppercase tracking-widest flex items-center gap-2">
                    <DownloadCloud className="w-4 h-4" />
                    Installation Mobile
                  </h3>
                  <div className="space-y-4 bg-white/5 p-6 rounded-2xl border border-white/5">
                    <div className="flex gap-4">
                      <div className="w-6 h-6 rounded-lg bg-indigo-500/20 flex items-center justify-center text-[10px] font-bold text-indigo-400 shrink-0">iOS</div>
                      <p className="text-[10px] text-slate-400 leading-relaxed">
                        Appuyez sur <span className="text-white font-bold">Partager</span> (Safari) puis <span className="text-white font-bold">Sur l'écran d'accueil</span>.
                      </p>
                    </div>
                    <div className="flex gap-4">
                      <div className="w-6 h-6 rounded-lg bg-indigo-500/20 flex items-center justify-center text-[10px] font-bold text-indigo-400 shrink-0">WEB</div>
                      <p className="text-[10px] text-slate-400 leading-relaxed">
                        {isInIframe 
                          ? "Ouvrez l'app dans un nouvel onglet pour activer l'installation." 
                          : "Cliquez sur le bouton 'Installer' dans la liste ou le menu Chrome."}
                      </p>
                    </div>
                  </div>
                </section>

                <section className="space-y-4">
                  <h3 className="text-xs font-black text-emerald-400 uppercase tracking-widest flex items-center gap-2">
                    <Eye className="w-4 h-4" />
                    Mode Confidentialité
                  </h3>
                  <p className="text-[10px] text-slate-400 leading-relaxed">
                    Utilisez l'icône <span className="text-white font-bold">Oeil</span> dans l'en-tête pour flouter vos montants financiers. Idéal pour consulter votre Vault en public.
                  </p>
                </section>

                <section className="space-y-4">
                  <h3 className="text-xs font-black text-purple-400 uppercase tracking-widest flex items-center gap-2">
                    <CreditCard className="w-4 h-4" />
                    Pourquoi My Abonnement ?
                  </h3>
                  <p className="text-[10px] text-slate-400 leading-relaxed">
                    My Abonnement est une application web progressive (PWA). Elle ne se trouve pas sur l'App Store, mais s'installe directement depuis votre navigateur pour plus de rapidité et de sécurité.
                  </p>
                </section>
              </div>

              <button 
                onClick={() => setShowHelp(false)}
                className="w-full bg-indigo-600 text-white font-black py-5 rounded-[1.5rem] shadow-xl shadow-indigo-500/20 hover:bg-indigo-500 transition-all uppercase tracking-[0.3em] text-xs mt-8"
              >
                Compris
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              className="glass border-white/10 w-full max-w-md rounded-t-[3rem] sm:rounded-[3rem] p-10 relative z-10 shadow-[0_-20px_50px_rgba(0,0,0,0.5)]"
            >
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h2 className="text-2xl font-display font-bold text-gradient">Nouveau Service</h2>
                  <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-1">Expansion du My Abonnement</p>
                </div>
                <button onClick={() => setIsModalOpen(false)} className="p-3 bg-white/5 hover:bg-white/10 rounded-2xl transition-all border border-white/5">
                  <X className="w-6 h-6 text-slate-400" />
                </button>
              </div>

              <form onSubmit={handleAddSubscription} className="space-y-8">
                <div className="space-y-4">
                  <label className="block text-[10px] font-black text-indigo-400 uppercase tracking-[0.2em] ml-1">Modèles de My Abonnement</label>
                  <div className="grid grid-cols-3 gap-3">
                    {SUBSCRIPTION_TEMPLATES.map((template) => (
                      <button
                        key={template.name}
                        type="button"
                        onClick={() => {
                          setNewSub({
                            ...newSub,
                            name: template.name,
                            price: template.price,
                            category: template.category,
                            color: template.color
                          });
                        }}
                        className="p-3 bg-white/5 border border-white/5 rounded-2xl flex flex-col items-center gap-2 hover:bg-indigo-500/10 hover:border-indigo-500/30 transition-all group"
                      >
                        <div className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold text-white shadow-lg" style={{ backgroundColor: template.color }}>
                          {template.name[0]}
                        </div>
                        <span className="text-[9px] font-bold text-slate-400 group-hover:text-indigo-300 uppercase tracking-tighter">{template.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] ml-1">Identifiant Service</label>
                  <input 
                    required
                    type="text"
                    value={newSub.name}
                    onChange={e => setNewSub({...newSub, name: e.target.value})}
                    placeholder="ex: NETFLIX_CORE"
                    className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl p-5 focus:ring-2 focus:ring-indigo-500/50 outline-none text-slate-100 placeholder:text-slate-700 transition-all"
                  />
                </div>

                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] ml-1">Crédits</label>
                    <input 
                      required
                      type="number"
                      step="0.01"
                      value={newSub.price}
                      onChange={e => setNewSub({...newSub, price: Number(e.target.value)})}
                      className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl p-5 focus:ring-2 focus:ring-indigo-500/50 outline-none text-slate-100 transition-all"
                    />
                  </div>
                  <div className="space-y-3">
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] ml-1">Cycle</label>
                    <div className="relative">
                      <select 
                        value={newSub.billingCycle}
                        onChange={e => setNewSub({...newSub, billingCycle: e.target.value as any})}
                        className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl p-5 focus:ring-2 focus:ring-indigo-500/50 outline-none appearance-none text-slate-100 transition-all"
                      >
                        <option value="mensuel">Mensuel</option>
                        <option value="annuel">Annuel</option>
                      </select>
                      <MoreHorizontal className="absolute right-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-600 pointer-events-none" />
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] ml-1">Secteur</label>
                  <div className="flex flex-wrap gap-3">
                    {CATEGORIES.map(cat => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setNewSub({...newSub, category: cat})}
                        className={cn(
                          "px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border",
                          newSub.category === cat 
                            ? "bg-indigo-600 text-white border-indigo-500 shadow-lg shadow-indigo-500/20" 
                            : "bg-slate-900/50 text-slate-500 border-slate-800 hover:border-slate-700"
                        )}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] ml-1">Date Activation</label>
                  <input 
                    type="date"
                    value={newSub.nextBillingDate}
                    onChange={e => setNewSub({...newSub, nextBillingDate: e.target.value})}
                    className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl p-5 focus:ring-2 focus:ring-indigo-500/50 outline-none text-slate-100 transition-all"
                  />
                </div>

                <button 
                  type="submit"
                  className="w-full bg-indigo-600 text-white font-black py-5 rounded-[1.5rem] shadow-xl shadow-indigo-500/20 hover:bg-indigo-500 transition-all uppercase tracking-[0.3em] text-xs mt-4"
                >
                  Initialiser Service
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteConfirmId && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeleteConfirmId(null)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="glass border-white/10 w-full max-w-xs rounded-[2.5rem] p-8 relative z-10 shadow-2xl text-center"
            >
              <div className="w-20 h-20 bg-red-500/10 text-red-500 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-red-500/20 shadow-[0_0_20px_rgba(239,68,68,0.2)]">
                <Trash2 className="w-10 h-10" />
              </div>
              <h3 className="text-xl font-display font-bold mb-2 text-slate-100">Supprimer ?</h3>
              <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mb-8">Action Irréversible</p>
              <div className="flex gap-4">
                <button 
                  onClick={() => setDeleteConfirmId(null)}
                  className="flex-1 px-4 py-4 bg-white/5 text-slate-400 font-black rounded-2xl hover:bg-white/10 transition-all border border-white/5 uppercase tracking-widest text-[10px]"
                >
                  Annuler
                </button>
                <button 
                  onClick={() => deleteConfirmId && removeSubscription(deleteConfirmId)}
                  className="flex-1 px-4 py-4 bg-red-600 text-white font-black rounded-2xl hover:bg-red-500 transition-all shadow-lg shadow-red-500/20 uppercase tracking-widest text-[10px]"
                >
                  Confirmer
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Bottom Nav (Mobile Feel) */}
      <nav className="fixed bottom-0 left-0 right-0 glass border-t border-white/10 px-8 py-5 flex justify-around items-center z-50 rounded-t-[2rem]">
        <button 
          onClick={() => setActiveTab('abonnements')}
          className={cn(
            "flex flex-col items-center gap-1.5 transition-all duration-300 relative",
            activeTab === 'abonnements' ? "text-indigo-400 scale-110" : "text-slate-500 hover:text-slate-300"
          )}
        >
          <CreditCard className={cn("w-6 h-6", activeTab === 'abonnements' && "drop-shadow-[0_0_8px_rgba(99,102,241,0.6)]")} />
          <span className="text-[10px] font-bold uppercase tracking-widest">Vault</span>
          {activeTab === 'abonnements' && (
            <motion.div layoutId="nav-glow" className="absolute -bottom-2 w-1 h-1 bg-indigo-400 rounded-full shadow-[0_0_10px_#818cf8]" />
          )}
        </button>
        <button 
          onClick={() => setActiveTab('analyses')}
          className={cn(
            "flex flex-col items-center gap-1.5 transition-all duration-300 relative",
            activeTab === 'analyses' ? "text-purple-400 scale-110" : "text-slate-500 hover:text-slate-300"
          )}
        >
          <TrendingUp className={cn("w-6 h-6", activeTab === 'analyses' && "drop-shadow-[0_0_8px_rgba(168,85,247,0.6)]")} />
          <span className="text-[10px] font-bold uppercase tracking-widest">Stats</span>
          {activeTab === 'analyses' && (
            <motion.div layoutId="nav-glow" className="absolute -bottom-2 w-1 h-1 bg-purple-400 rounded-full shadow-[0_0_10px_#a855f7]" />
          )}
        </button>
        <button 
          onClick={() => setActiveTab('calendrier')}
          className={cn(
            "flex flex-col items-center gap-1.5 transition-all duration-300 relative",
            activeTab === 'calendrier' ? "text-emerald-400 scale-110" : "text-slate-500 hover:text-slate-300"
          )}
        >
          <CalendarIcon className={cn("w-6 h-6", activeTab === 'calendrier' && "drop-shadow-[0_0_8px_rgba(16,185,129,0.6)]")} />
          <span className="text-[10px] font-bold uppercase tracking-widest">Plan</span>
          {activeTab === 'calendrier' && (
            <motion.div layoutId="nav-glow" className="absolute -bottom-2 w-1 h-1 bg-emerald-400 rounded-full shadow-[0_0_10px_#10b981]" />
          )}
        </button>
      </nav>
    </div>
  );
}
