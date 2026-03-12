import { useState, useEffect } from 'react';
import { GoogleGenAI, Type } from '@google/genai';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, Copy, Check, MessageCircle, Flame, Laugh, Moon, Heart, Search, Activity, AlertTriangle, CheckCircle2, Lightbulb, Send, Menu, Plus, X, Clock, User } from 'lucide-react';

const TONES = [
  { id: 'humour', label: 'Humour', icon: Laugh, color: 'text-yellow-400', bg: 'bg-yellow-400/10', border: 'border-yellow-400/20' },
  { id: 'audacieux', label: 'Audacieux', icon: Flame, color: 'text-orange-500', bg: 'bg-orange-500/10', border: 'border-orange-500/20' },
  { id: 'romantique', label: 'Romantique', icon: Heart, color: 'text-rose-500', bg: 'bg-rose-500/10', border: 'border-rose-500/20' },
  { id: 'mysterieux', label: 'Mystérieux', icon: Moon, color: 'text-purple-500', bg: 'bg-purple-500/10', border: 'border-purple-500/20' },
];

const GOALS = [
  { id: 'icebreaker', label: 'Premier message (Icebreaker)' },
  { id: 'repondre', label: 'Répondre à son message' },
  { id: 'date', label: 'Proposer un rendez-vous' },
  { id: 'relancer', label: 'Relancer la conversation' },
];

type FollowUp = {
  id: string;
  role: 'user' | 'ai';
  text: string;
  suggestions?: string[];
};

type Session = {
  id: string;
  title: string;
  type: 'generate' | 'analyze';
  updatedAt: number;
  data: {
    targetName?: string;
    inputText?: string;
    tone?: string;
    goal?: string;
    results?: string[];
    analyzeInput?: string;
    analyzeResult?: any;
  };
  followUps: FollowUp[];
};

const MessageBubble = ({ text }: { text: string }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="group relative bg-slate-800/50 hover:bg-slate-800 border border-slate-700/50 rounded-2xl rounded-tl-sm p-4 pr-12 transition-colors"
    >
      <p className="text-sm text-slate-200 leading-relaxed">{text}</p>
      <button
        onClick={handleCopy}
        className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-lg bg-slate-900/50 text-slate-400 hover:text-rose-400 hover:bg-slate-900 transition-all sm:opacity-0 group-hover:opacity-100 focus:opacity-100"
        title="Copier le message"
      >
        {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
      </button>
    </motion.div>
  );
};

export default function App() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  
  const [activeTab, setActiveTab] = useState<'generate' | 'analyze'>('generate');
  const [targetName, setTargetName] = useState('');

  // Generate State
  const [inputText, setInputText] = useState('');
  const [tone, setTone] = useState(TONES[0].id);
  const [goal, setGoal] = useState(GOALS[0].id);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<string[]>([]);
  const [error, setError] = useState('');

  // Analyze State
  const [analyzeInput, setAnalyzeInput] = useState('');
  const [analyzeLoading, setAnalyzeLoading] = useState(false);
  const [analyzeResult, setAnalyzeResult] = useState<any | null>(null);
  const [analyzeError, setAnalyzeError] = useState('');

  // Follow-up State
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [followUpInput, setFollowUpInput] = useState('');
  const [isFollowingUp, setIsFollowingUp] = useState(false);

  // Load sessions from local storage
  useEffect(() => {
    const saved = localStorage.getItem('lovespark_sessions');
    if (saved) {
      try {
        setSessions(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse sessions", e);
      }
    }
  }, []);

  // Save sessions to local storage
  useEffect(() => {
    localStorage.setItem('lovespark_sessions', JSON.stringify(sessions));
  }, [sessions]);

  const createNewSession = (tab: 'generate' | 'analyze' = activeTab) => {
    setActiveSessionId(null);
    setActiveTab(tab);
    setTargetName('');
    setInputText('');
    setResults([]);
    setAnalyzeInput('');
    setAnalyzeResult(null);
    setFollowUps([]);
    setFollowUpInput('');
    setError('');
    setAnalyzeError('');
    setIsSidebarOpen(false);
  };

  const loadSession = (session: Session) => {
    setActiveSessionId(session.id);
    setActiveTab(session.type);
    setTargetName(session.data.targetName || '');
    if (session.type === 'generate') {
      setInputText(session.data.inputText || '');
      setTone(session.data.tone || TONES[0].id);
      setGoal(session.data.goal || GOALS[0].id);
      setResults(session.data.results || []);
    } else {
      setAnalyzeInput(session.data.analyzeInput || '');
      setAnalyzeResult(session.data.analyzeResult || null);
    }
    setFollowUps(session.followUps || []);
    setIsSidebarOpen(false);
  };

  const updateCurrentSession = (updates: Partial<Session>) => {
    setSessions(prev => {
      if (!activeSessionId) return prev;
      return prev.map(s => {
        if (s.id === activeSessionId) {
          return { 
            ...s, 
            ...updates, 
            data: updates.data ? { ...s.data, ...updates.data } : s.data,
            updatedAt: Date.now() 
          };
        }
        return s;
      });
    });
  };

  const getMemoryContext = () => {
    if (!targetName.trim()) return '';
    const pastSessions = sessions
      .filter(s => s.data.targetName?.toLowerCase().trim() === targetName.toLowerCase().trim() && s.id !== activeSessionId)
      .sort((a, b) => a.updatedAt - b.updatedAt)
      .slice(-5);
      
    if (pastSessions.length === 0) return '';
    
    let ctx = `\n--- MÉMOIRE DES ANCIENNES SESSIONS AVEC ${targetName.toUpperCase()} ---\n`;
    pastSessions.forEach(s => {
      const date = new Date(s.updatedAt).toLocaleDateString('fr-FR');
      if (s.type === 'generate') {
        ctx += `[${date}] Message reçu: "${s.data.inputText}"\n`;
      } else {
        ctx += `[${date}] Analyse de conversation: "${s.data.analyzeInput}"\n`;
      }
    });
    ctx += `--------------------------------------------------------\n`;
    return ctx;
  };

  const generateMessages = async () => {
    if (!inputText.trim()) return;
    setLoading(true);
    setError('');
    setResults([]);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const memory = getMemoryContext();
      const currentHistory = followUps.length > 0 
        ? `\nHistorique de notre discussion actuelle :\n${followUps.map(f => `${f.role === 'user' ? 'Utilisateur' : 'IA'}: ${f.text}`).join('\n')}` 
        : '';

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Agis comme un expert en séduction et communication par message.
L'utilisateur a besoin d'aide pour écrire un message${targetName.trim() ? ` à ${targetName}` : ''}.
${memory}
Contexte ou dernier message reçu${targetName.trim() ? ` de ${targetName}` : ''} : "${inputText}"
Ton souhaité pour la réponse : ${TONES.find(t => t.id === tone)?.label}
Objectif : ${GOALS.find(g => g.id === goal)?.label}
${currentHistory}

Génère exactement 3 suggestions de messages.
Règles :
- Les messages doivent être en français.
- Ils doivent être naturels, modernes et adaptés aux applications de rencontre ou SMS.
- Évite d'être lourd, vulgaire ou inapproprié.
- Ne mets pas de guillemets autour des messages.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          }
        }
      });

      if (response.text) {
        const parsed = JSON.parse(response.text);
        setResults(parsed);

        // Create or update session
        let sessionId = activeSessionId;
        const sessionTitle = targetName.trim() ? `Avec ${targetName}` : (inputText.slice(0, 30) + (inputText.length > 30 ? '...' : ''));
        
        if (!sessionId) {
          sessionId = Date.now().toString();
          setActiveSessionId(sessionId);
          const newSession: Session = {
            id: sessionId,
            title: sessionTitle || 'Nouvelle conversation',
            type: 'generate',
            updatedAt: Date.now(),
            data: { targetName, inputText, tone, goal, results: parsed },
            followUps: []
          };
          setSessions(prev => [newSession, ...prev]);
        } else {
          updateCurrentSession({ title: sessionTitle || 'Nouvelle conversation', data: { targetName, inputText, tone, goal, results: parsed } });
        }
      }
    } catch (err) {
      setError('Une erreur est survenue lors de la génération des messages.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const analyzeConversation = async () => {
    if (!analyzeInput.trim()) return;
    setAnalyzeLoading(true);
    setAnalyzeError('');
    setAnalyzeResult(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const memory = getMemoryContext();
      const currentHistory = followUps.length > 0 
        ? `\nHistorique de notre discussion actuelle :\n${followUps.map(f => `${f.role === 'user' ? 'Utilisateur' : 'IA'}: ${f.text}`).join('\n')}` 
        : '';

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Agis comme un expert en dynamique sociale et séduction. Analyse cet historique de conversation${targetName.trim() ? ` avec ${targetName}` : ''} :
${memory}
"${analyzeInput}"
${currentHistory}

Évalue objectivement la dynamique et propose 3 messages concrets à envoyer pour la suite. Renvoie un JSON strict respectant ce schéma.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              interestLevel: { type: Type.STRING, description: "Niveau d'intérêt perçu (ex: Élevé, Moyen, Faible, Désintéressé)" },
              greenFlags: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Signes positifs ou bons points dans l'échange" },
              redFlags: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Signes négatifs, erreurs ou points d'attention" },
              advice: { type: Type.STRING, description: "Conseil stratégique pour la suite" },
              suggestedMessages: { type: Type.ARRAY, items: { type: Type.STRING }, description: "3 suggestions concrètes de messages à envoyer ensuite" }
            },
            required: ["interestLevel", "greenFlags", "redFlags", "advice", "suggestedMessages"]
          }
        }
      });

      if (response.text) {
        const parsed = JSON.parse(response.text);
        setAnalyzeResult(parsed);

        // Create or update session
        let sessionId = activeSessionId;
        const sessionTitle = targetName.trim() ? `Avec ${targetName}` : (analyzeInput.slice(0, 30) + (analyzeInput.length > 30 ? '...' : ''));

        if (!sessionId) {
          sessionId = Date.now().toString();
          setActiveSessionId(sessionId);
          const newSession: Session = {
            id: sessionId,
            title: sessionTitle || 'Nouvelle conversation',
            type: 'analyze',
            updatedAt: Date.now(),
            data: { targetName, analyzeInput, analyzeResult: parsed },
            followUps: []
          };
          setSessions(prev => [newSession, ...prev]);
        } else {
          updateCurrentSession({ title: sessionTitle || 'Nouvelle conversation', data: { targetName, analyzeInput, analyzeResult: parsed } });
        }
      }
    } catch (err) {
      setAnalyzeError("Une erreur est survenue lors de l'analyse de la conversation.");
      console.error(err);
    } finally {
      setAnalyzeLoading(false);
    }
  };

  const handleFollowUp = async () => {
    if (!followUpInput.trim()) return;
    const userMsg = followUpInput;
    setFollowUpInput('');
    const newFollowUps: FollowUp[] = [...followUps, { id: Date.now().toString(), role: 'user', text: userMsg }];
    setFollowUps(newFollowUps);
    setIsFollowingUp(true);

    if (activeSessionId) {
      updateCurrentSession({ followUps: newFollowUps });
    }

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const memory = getMemoryContext();
      
      let context = '';
      if (activeTab === 'generate') {
        context = `Contexte initial: "${inputText}"\nMatch: ${targetName || 'Inconnu'}\nTon: ${TONES.find(t => t.id === tone)?.label}\nObjectif: ${GOALS.find(g => g.id === goal)?.label}\nSuggestions initiales: ${JSON.stringify(results)}`;
      } else {
        context = `Conversation analysée: "${analyzeInput}"\nMatch: ${targetName || 'Inconnu'}\nAnalyse initiale: ${JSON.stringify(analyzeResult)}`;
      }
      
      const historyText = newFollowUps.map(f => `${f.role === 'user' ? 'Utilisateur' : 'IA'}: ${f.text}`).join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Tu es un expert en séduction. Voici le contexte de notre session :
${memory}
${context}

Historique de nos échanges :
${historyText}

L'utilisateur vient de dire : "${userMsg}"

Réponds à l'utilisateur de manière concise et propose de nouvelles suggestions de messages si pertinent (ou si demandé). Renvoie un JSON strict.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING, description: "Ta réponse conversationnelle à l'utilisateur" },
              newSuggestions: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Nouvelles suggestions de messages (laisser vide si non pertinent)" }
            },
            required: ["reply", "newSuggestions"]
          }
        }
      });

      if (response.text) {
        const parsed = JSON.parse(response.text);
        const finalFollowUps: FollowUp[] = [...newFollowUps, { 
          id: (Date.now() + 1).toString(), 
          role: 'ai', 
          text: parsed.reply, 
          suggestions: parsed.newSuggestions 
        }];
        setFollowUps(finalFollowUps);
        if (activeSessionId) {
          updateCurrentSession({ followUps: finalFollowUps });
        }
      }
    } catch (err) {
      console.error(err);
      const errorFollowUps: FollowUp[] = [...newFollowUps, { id: (Date.now() + 1).toString(), role: 'ai', text: "Désolé, une erreur est survenue lors de la réponse." }];
      setFollowUps(errorFollowUps);
      if (activeSessionId) {
        updateCurrentSession({ followUps: errorFollowUps });
      }
    } finally {
      setIsFollowingUp(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-4 font-sans selection:bg-rose-500/30">
      
      {/* Sidebar Overlay */}
      <AnimatePresence>
        {isSidebarOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-40"
              onClick={() => setIsSidebarOpen(false)}
            />
            <motion.div 
              initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 left-0 bottom-0 w-4/5 max-w-sm bg-slate-900 border-r border-slate-800 z-50 flex flex-col shadow-2xl"
            >
              <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                <h2 className="font-semibold text-slate-200 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-rose-400" /> Historique
                </h2>
                <button onClick={() => setIsSidebarOpen(false)} className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-4">
                <button 
                  onClick={() => createNewSession()}
                  className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium flex items-center justify-center gap-2 transition-colors border border-slate-700"
                >
                  <Plus className="w-4 h-4" /> Nouvelle conversation
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2">
                {sessions.length === 0 ? (
                  <p className="text-center text-sm text-slate-500 mt-10">Aucun historique pour le moment.</p>
                ) : (
                  sessions.sort((a, b) => b.updatedAt - a.updatedAt).map(session => (
                    <button
                      key={session.id}
                      onClick={() => loadSession(session)}
                      className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3 ${activeSessionId === session.id ? 'bg-rose-500/10 border-rose-500/30 text-rose-100' : 'bg-slate-950/50 border-slate-800 text-slate-400 hover:bg-slate-800 hover:border-slate-700'}`}
                    >
                      <div className="mt-0.5">
                        {session.type === 'generate' ? <MessageCircle className="w-4 h-4 text-rose-400" /> : <Search className="w-4 h-4 text-purple-400" />}
                      </div>
                      <div className="flex-1 overflow-hidden">
                        <p className="text-sm font-medium truncate">{session.title || 'Nouvelle conversation'}</p>
                        <p className="text-xs opacity-60 mt-1">{new Date(session.updatedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <div className="w-full max-w-lg bg-slate-900 rounded-3xl shadow-2xl shadow-rose-900/10 border border-slate-800 overflow-hidden flex flex-col h-[85vh] max-h-[850px]">
        {/* Header */}
        <div className="p-6 border-b border-slate-800 bg-slate-900/80 backdrop-blur-md sticky top-0 z-10">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
              <button 
                onClick={() => setIsSidebarOpen(true)}
                className="p-2 -ml-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors"
              >
                <Menu className="w-6 h-6" />
              </button>
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-purple-600 flex items-center justify-center shadow-lg shadow-rose-500/20 rotate-3">
                <Sparkles className="w-5 h-5 text-white -rotate-3" />
              </div>
              <div>
                <h1 className="text-xl font-bold bg-gradient-to-r from-rose-400 to-purple-400 bg-clip-text text-transparent">StonyLove AI</h1>
              </div>
            </div>
            <button 
              onClick={() => createNewSession()}
              className="p-2 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors"
              title="Nouvelle conversation"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
          
          {/* Tabs */}
          <div className="flex gap-2 p-1 bg-slate-950 rounded-xl border border-slate-800">
            <button
              onClick={() => {
                if (activeTab !== 'generate') createNewSession('generate');
              }}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium rounded-lg transition-all ${activeTab === 'generate' ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'}`}
            >
              <MessageCircle className="w-4 h-4" />
              Répondre
            </button>
            <button
              onClick={() => {
                if (activeTab !== 'analyze') createNewSession('analyze');
              }}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium rounded-lg transition-all ${activeTab === 'analyze' ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'}`}
            >
              <Search className="w-4 h-4" />
              Analyser
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          {/* Target Name Input (Shared) */}
          <div className="space-y-3">
            <label className="text-sm font-medium text-slate-300 flex items-center gap-2">
              <User className="w-4 h-4 text-rose-400" />
              Prénom de ton match (optionnel)
            </label>
            <input
              type="text"
              value={targetName}
              onChange={(e) => {
                const newName = e.target.value;
                setTargetName(newName);
                if (activeSessionId) {
                  const currentTitle = newName.trim() 
                    ? `Avec ${newName}` 
                    : (activeTab === 'generate' ? inputText.slice(0, 30) : analyzeInput.slice(0, 30));
                  updateCurrentSession({ 
                    title: currentTitle || 'Nouvelle conversation',
                    data: { targetName: newName }
                  });
                }
              }}
              placeholder="Ex: Sarah..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 px-4 text-sm focus:ring-2 focus:ring-rose-500/50 focus:border-rose-500 outline-none transition-all placeholder:text-slate-600"
            />
          </div>

          {activeTab === 'generate' ? (
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="space-y-8"
            >
              {/* Input */}
              <div className="space-y-3">
                <label className="text-sm font-medium text-slate-300 flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-rose-400" />
                  Contexte ou dernier message reçu
                </label>
                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Ex: Elle m'a dit 'J'adore les chiens !'..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-4 text-sm focus:ring-2 focus:ring-rose-500/50 focus:border-rose-500 outline-none resize-none transition-all placeholder:text-slate-600 min-h-[120px]"
                />
              </div>

              {/* Tone Selection */}
              <div className="space-y-3">
                <label className="text-sm font-medium text-slate-300">Ton du message</label>
                <div className="grid grid-cols-2 gap-3">
                  {TONES.map((t) => {
                    const Icon = t.icon;
                    const isSelected = tone === t.id;
                    return (
                      <button
                        key={t.id}
                        onClick={() => setTone(t.id)}
                        className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${isSelected ? `${t.bg} ${t.border} ${t.color}` : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'}`}
                      >
                        <Icon className="w-5 h-5" />
                        <span className="text-sm font-medium">{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Goal Selection */}
              <div className="space-y-3">
                <label className="text-sm font-medium text-slate-300">Objectif</label>
                <div className="flex flex-wrap gap-2">
                  {GOALS.map((g) => {
                    const isSelected = goal === g.id;
                    return (
                      <button
                        key={g.id}
                        onClick={() => setGoal(g.id)}
                        className={`px-4 py-2 rounded-full text-sm font-medium border transition-all ${isSelected ? 'bg-rose-500/10 border-rose-500/30 text-rose-400' : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'}`}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Generate Button */}
              <button
                onClick={generateMessages}
                disabled={loading || !inputText.trim()}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-rose-500 to-purple-600 text-white font-medium shadow-lg shadow-rose-500/25 hover:shadow-rose-500/40 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {loading ? (
                  <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}>
                    <Sparkles className="w-5 h-5" />
                  </motion.div>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    {activeSessionId && results.length > 0 ? 'Régénérer' : 'Générer la magie'}
                  </>
                )}
              </button>

              {/* Error */}
              {error && (
                <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm text-center">
                  {error}
                </div>
              )}

              {/* Results */}
              <AnimatePresence>
                {results.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-4 pt-6 border-t border-slate-800"
                  >
                    <h3 className="text-sm font-medium text-slate-300 flex items-center gap-2">
                      <Heart className="w-4 h-4 text-rose-400" />
                      Suggestions
                    </h3>
                    <div className="space-y-3">
                      {results.map((res, idx) => (
                        <MessageBubble key={idx} text={res} />
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ) : (
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="space-y-3">
                <label className="text-sm font-medium text-slate-300 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-purple-400" />
                  Historique de la conversation
                </label>
                <textarea
                  value={analyzeInput}
                  onChange={(e) => setAnalyzeInput(e.target.value)}
                  placeholder="Colle ici les derniers échanges pour analyser la dynamique..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-4 text-sm focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500 outline-none resize-none transition-all placeholder:text-slate-600 min-h-[160px]"
                />
              </div>

              <button
                onClick={analyzeConversation}
                disabled={analyzeLoading || !analyzeInput.trim()}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-medium shadow-lg shadow-purple-500/25 hover:shadow-purple-500/40 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {analyzeLoading ? (
                  <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}>
                    <Search className="w-5 h-5" />
                  </motion.div>
                ) : (
                  <>
                    <Search className="w-5 h-5" />
                    {activeSessionId && analyzeResult ? 'Réanalyser' : 'Analyser la dynamique'}
                  </>
                )}
              </button>

              {analyzeError && (
                <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm text-center">
                  {analyzeError}
                </div>
              )}

              <AnimatePresence>
                {analyzeResult && (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-4 pt-6 border-t border-slate-800"
                  >
                    <div className="p-4 rounded-2xl bg-slate-800/50 border border-slate-700/50 space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-700/50 pb-4">
                        <span className="text-sm text-slate-400">Niveau d'intérêt perçu</span>
                        <span className="px-3 py-1 rounded-full bg-indigo-500/10 text-indigo-400 text-sm font-medium border border-indigo-500/20">
                          {analyzeResult.interestLevel}
                        </span>
                      </div>
                      
                      {analyzeResult.greenFlags && analyzeResult.greenFlags.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="text-sm font-medium text-emerald-400 flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4" /> Points forts
                          </h4>
                          <ul className="space-y-1">
                            {analyzeResult.greenFlags.map((flag: string, i: number) => (
                              <li key={i} className="text-sm text-slate-300 pl-6 relative before:content-[''] before:absolute before:left-2 before:top-2 before:w-1.5 before:h-1.5 before:bg-emerald-500/50 before:rounded-full">{flag}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {analyzeResult.redFlags && analyzeResult.redFlags.length > 0 && (
                        <div className="space-y-2 pt-2">
                          <h4 className="text-sm font-medium text-rose-400 flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4" /> Points d'attention
                          </h4>
                          <ul className="space-y-1">
                            {analyzeResult.redFlags.map((flag: string, i: number) => (
                              <li key={i} className="text-sm text-slate-300 pl-6 relative before:content-[''] before:absolute before:left-2 before:top-2 before:w-1.5 before:h-1.5 before:bg-rose-500/50 before:rounded-full">{flag}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="pt-4 border-t border-slate-700/50">
                        <h4 className="text-sm font-medium text-amber-400 flex items-center gap-2 mb-2">
                          <Lightbulb className="w-4 h-4" /> Conseil stratégique
                        </h4>
                        <p className="text-sm text-slate-300 leading-relaxed bg-slate-900/50 p-3 rounded-xl border border-slate-800">
                          {analyzeResult.advice}
                        </p>
                      </div>

                      {analyzeResult.suggestedMessages && analyzeResult.suggestedMessages.length > 0 && (
                        <div className="pt-4 border-t border-slate-700/50">
                          <h4 className="text-sm font-medium text-rose-400 flex items-center gap-2 mb-3">
                            <MessageCircle className="w-4 h-4" /> Messages suggérés
                          </h4>
                          <div className="space-y-3">
                            {analyzeResult.suggestedMessages.map((msg: string, i: number) => (
                              <MessageBubble key={i} text={msg} />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {/* Follow-ups Section */}
          {(results.length > 0 || analyzeResult) && (
            <div className="pt-8 border-t border-slate-800 space-y-6">
              <h3 className="text-sm font-medium text-slate-300 flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-purple-400" />
                Affiner avec l'IA
              </h3>
              
              {/* Chat History */}
              <div className="space-y-4">
                {followUps.map((msg) => (
                  <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div className={`max-w-[85%] p-3 rounded-2xl ${msg.role === 'user' ? 'bg-purple-600 text-white rounded-tr-sm' : 'bg-slate-800 text-slate-200 rounded-tl-sm'}`}>
                      <p className="text-sm">{msg.text}</p>
                    </div>
                    {msg.role === 'ai' && msg.suggestions && msg.suggestions.length > 0 && (
                      <div className="mt-3 space-y-2 w-full pl-4 border-l-2 border-slate-700">
                        {msg.suggestions.map((s, i) => (
                          <MessageBubble key={i} text={s} />
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {isFollowingUp && (
                  <div className="flex items-start">
                    <div className="bg-slate-800 text-slate-400 p-3 rounded-2xl rounded-tl-sm flex gap-1 items-center h-10">
                      <motion.div className="w-1.5 h-1.5 bg-slate-500 rounded-full" animate={{ opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1.5, delay: 0 }} />
                      <motion.div className="w-1.5 h-1.5 bg-slate-500 rounded-full" animate={{ opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1.5, delay: 0.2 }} />
                      <motion.div className="w-1.5 h-1.5 bg-slate-500 rounded-full" animate={{ opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1.5, delay: 0.4 }} />
                    </div>
                  </div>
                )}
              </div>

              {/* Follow-up Input */}
              <div className="relative">
                <input
                  type="text"
                  value={followUpInput}
                  onChange={(e) => setFollowUpInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleFollowUp()}
                  placeholder="Ex: Rends le message plus drôle..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-full py-3 pl-4 pr-12 text-sm focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500 outline-none transition-all placeholder:text-slate-600"
                />
                <button
                  onClick={handleFollowUp}
                  disabled={isFollowingUp || !followUpInput.trim()}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 bg-purple-600 text-white rounded-full hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
