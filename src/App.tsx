import React, { useState, useEffect } from "react";
import VoxelCanvas from "./components/VoxelCanvas";
import GameEngine2D from "./components/GameEngine2D";
import ExportPanel from "./components/ExportPanel";
import SaaSModals from "./components/SaaSModals";
import SavedWorldsGallery from "./components/SavedWorldsGallery";
import { WorldConfig, SavedWorld } from "./types";
import {
  Sparkles, Cpu, Layers, Shuffle, Save, Award,
  Sliders, Sun, Moon, Eye, Plus, Trash2, Paintbrush, Lock,
  Compass, Hourglass, CheckCircle, FolderSync,
  Image as ImageIcon, X, Download, Brain, Globe,
  Palette, Mountain, Gem, Menu, Zap,
  Server, Box, Gamepad2
} from "lucide-react";
import { generateHTMLBundle, downloadFileHelper } from "./utils/exportHelpers";
import { motion, AnimatePresence } from "motion/react";

const INITIAL_WORLD: WorldConfig = {
  name: "Emerald Archipelago",
  description: "A gorgeous cluster of verdant islands rising gently from a crystal clear tropical sea.",
  seed: 245913,
  terrain: {
    amplitude: 11.0,
    frequency: 0.06,
    octaves: 3,
    baseHeight: 4.5,
    type: "islands"
  },
  biomes: {
    waterColor: "#0077be",
    waterHeight: 5.0,
    sandColor: "#f3e5ab",
    sandHeight: 5.8,
    grassColor: "#2e8b57",
    stoneColor: "#708090",
    stoneHeight: 10.5,
    snowColor: "#f0f8ff",
    snowHeight: 14.0,
    customBlockType: {
      name: "Golden Quartz",
      color: "#ffd700",
      emissive: true,
      transparent: false,
      heightRange: [4.0, 8.0]
    }
  },
  structures: [
    { type: "tree", color: "#8b5a2b", secondaryColor: "#1e5937", density: 0.04, heightRange: [6.0, 11.0] },
    { type: "cloud", color: "#ffffff", secondaryColor: "#e2e8f0", density: 0.015, heightRange: [14.5, 16.0] }
  ],
  atmosphere: {
    skyColor: "#bfdbfe", ambientLight: "#f1f5f9", ambientIntensity: 0.8,
    directionalLight: "#fef08a", directionalIntensity: 1.5,
    lightPosition: [40, 75, 40], fogColor: "#dbeafe", fogDensity: 0.015
  },
  gameMode: "Creative Exploration"
};

const PROMPT_PRESETS = [
  { label: "Volcanic Isles", prompt: "A series of dark volcanic islands with glowing lava flows and smoky black peaks.", icon: Mountain },
  { label: "Cyber Grid", prompt: "A glowing synthwave neon landscape with towering metallic pillars and cyan grid roads.", icon: Cpu },
  { label: "Grand Canyon", prompt: "A high-amplitude terracotta canyon with deep dry trenches and stratified rock layers.", icon: Layers },
  { label: "Ice Spikes", prompt: "A cold frozen tundra with giant glowing blue crystals, snowy mountains.", icon: Gem },
  { label: "2D Platformer", prompt: "Create a 2D platformer game with green platforms, red enemies that patrol back and forth, golden coins to collect, and a green exit goal. The player should be able to jump on enemies to defeat them.", icon: Gamepad2 },
  { label: "Breakout", prompt: "Create a Breakout game with multiple rows of colorful bricks, a paddle at the bottom, and a bouncing ball. The bricks should be in rainbow colors.", icon: Zap }
];

const NAV_ITEMS = [
  { label: "Studio", href: "#studio", icon: Brain },
  { label: "Gallery", href: "#gallery", icon: Globe },
  { label: "Export", href: "#export", icon: Box },
  { label: "Pricing", href: "#pricing", icon: Award }
];

export default function App() {
  const [isPro, setIsPro] = useState<boolean>(false);
  const [isPricingOpen, setIsPricingOpen] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [world, setWorld] = useState<WorldConfig>(INITIAL_WORLD);
  const [promptInput, setPromptInput] = useState<string>("A tropical volcanic island with glowing basalt pillars and turquoise warm water.");
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<{ mimeType: string; data: string; preview: string } | null>(null);

  const [chatMessages, setChatMessages] = useState<Array<{ sender: "user" | "ai"; text: string; actionType?: "create" | "edit" }>>([
    { sender: "ai", text: "أهلاً بك في VoxelCraft AI! أنا محرك الألعاب الشامل الذكي.\n\nWelcome! I am your Universal Game Engine. Describe ANY game - 3D world, 2D arcade, platformer, shooter, puzzle, racing, sports, or anything else - and I will generate it complete and playable!" }
  ]);
  const [chatMode, setChatMode] = useState<"create" | "edit">("create");

  const [loaderMessage, setLoaderMessage] = useState<string>("Interpreting description...");
  const loaderMessages = [
    "Contacting Gemini-3.5-Flash architect...",
    "Drafting procedural seed formulas...",
    "Calculating spatial noise frequencies...",
    "Baking custom material glow maps...",
    "Distributing modular tree matrices...",
    "Configuring atmospheric sky dome..."
  ];

  const [savedWorlds, setSavedWorlds] = useState<SavedWorld[]>([]);
  const [saveTitle, setSaveTitle] = useState<string>("");
  const [saveAuthor, setSaveAuthor] = useState<string>("");
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const [renderingMode, setRenderingMode] = useState<"voxels" | "lowpoly">("voxels");
  const [cameraMode, setCameraMode] = useState<"orbit" | "fps">("orbit");
  const [activeTool, setActiveTool] = useState<"view" | "add" | "delete" | "paint">("view");
  const [activePaintColor, setActivePaintColor] = useState<string>("#2e8b57");
  const [timeOfDay, setTimeOfDay] = useState<number>(12);
  const [hoveredBlockText, setHoveredBlockText] = useState<string | null>(null);
  const [gameViewMode, setGameViewMode] = useState<"3d" | "2d">("3d");
  const [game2DScore, setGame2DScore] = useState(0);

  const fetchWorlds = async () => {
    try { const res = await fetch("/api/worlds"); if (res.ok) setSavedWorlds(await res.json()); } catch (e) { console.error(e); }
  };

  useEffect(() => { fetchWorlds(); }, []);

  useEffect(() => {
    let interval: any;
    if (isGenerating) {
      let idx = 0;
      interval = setInterval(() => { setLoaderMessage(loaderMessages[idx % loaderMessages.length]); idx++; }, 2500);
    }
    return () => clearInterval(interval);
  }, [isGenerating]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      const commaIdx = base64String.indexOf(",");
      setSelectedImage({ mimeType: file.type, data: base64String.substring(commaIdx + 1), preview: base64String });
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateWorld = async (promptText: string) => {
    if (!promptText.trim()) return;
    setIsGenerating(true); setAiError(null); setLoaderMessage("Summoning AI architect...");
    const textWithImage = selectedImage ? `[Image Attached] ${promptText}` : promptText;
    setChatMessages(prev => [...prev, { sender: "user" as const, text: textWithImage, actionType: "create" }]);
    try {
      const response = await fetch("/api/generate-world", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: promptText, image: selectedImage ? { mimeType: selectedImage.mimeType, data: selectedImage.data } : undefined })
      });
      if (!response.ok) { const errData = await response.json(); throw new Error(errData.details || "Generation failed."); }
      const generatedWorld: WorldConfig = await response.json();
      setWorld(generatedWorld);
      if (generatedWorld.biomes.customBlockType) setActivePaintColor(generatedWorld.biomes.customBlockType.color);
      setChatMessages(prev => [...prev, { sender: "ai" as const, text: `تم توليد عالم "${generatedWorld.name}" بنجاح!\n\nSuccessfully generated "${generatedWorld.name}"!\n${generatedWorld.description}` }]);
      setSelectedImage(null);
    } catch (error: any) {
      const errMsg = error.message || "Could not connect to the API proxy.";
      setAiError(errMsg);
      setChatMessages(prev => [...prev, { sender: "ai" as const, text: `عذراً، فشل الإجراء: ${errMsg}` }]);
    } finally { setIsGenerating(false); }
  };

  const handleEditWorld = async (promptText: string) => {
    if (!promptText.trim()) return;
    setIsGenerating(true); setAiError(null); setLoaderMessage("Refining world parameters...");
    const textWithImage = selectedImage ? `[Image Attached] ${promptText}` : promptText;
    setChatMessages(prev => [...prev, { sender: "user" as const, text: textWithImage, actionType: "edit" }]);
    try {
      const response = await fetch("/api/edit-world", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: promptText, currentWorld: world, image: selectedImage ? { mimeType: selectedImage.mimeType, data: selectedImage.data } : undefined })
      });
      if (!response.ok) { const errData = await response.json(); throw new Error(errData.details || "Edit failed."); }
      const editedWorld: WorldConfig = await response.json();
      setWorld(editedWorld);
      if (editedWorld.biomes.customBlockType) setActivePaintColor(editedWorld.biomes.customBlockType.color);
      setChatMessages(prev => [...prev, { sender: "ai" as const, text: `تم تعديل العالم إلى "${editedWorld.name}"!\n\nModified to "${editedWorld.name}"!\n${editedWorld.description}` }]);
      setSelectedImage(null);
    } catch (error: any) {
      const errMsg = error.message || "Could not connect to the API proxy.";
      setAiError(errMsg);
      setChatMessages(prev => [...prev, { sender: "ai" as const, text: `عذراً، فشل الإجراء: ${errMsg}` }]);
    } finally { setIsGenerating(false); }
  };

  const handleSaveWorld = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saveTitle.trim()) return;
    setIsSaving(true);
    const payload: Partial<SavedWorld> = { ...world, name: saveTitle, prompt: promptInput, createdAt: new Date().toISOString(), isPublic: true, likes: 1 };
    try { const res = await fetch("/api/worlds", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }); if (res.ok) { setSaveTitle(""); await fetchWorlds(); } } catch (err) { console.error(err); } finally { setIsSaving(false); }
  };

  const handleLikeWorld = async (id: string) => { try { const res = await fetch(`/api/worlds/${id}/like`, { method: "POST" }); if (res.ok) await fetchWorlds(); } catch (err) { console.error(err); } };
  const handleDeleteWorld = async (id: string) => { try { const res = await fetch(`/api/worlds/${id}`, { method: "DELETE" }); if (res.ok) await fetchWorlds(); } catch (err) { console.error(err); } };

  const handleLoadWorld = (loadedWorld: WorldConfig, promptText?: string) => {
    setWorld(loadedWorld);
    if (promptText) setPromptInput(promptText);
    if (loadedWorld.biomes.customBlockType) setActivePaintColor(loadedWorld.biomes.customBlockType.color);
    document.getElementById("webgl-viewport")?.scrollIntoView({ behavior: "smooth" });
  };

  const handleSubscribe = () => { setIsPro(true); };
  const handleRandomizeSeed = () => { setWorld({ ...world, seed: Math.floor(Math.random() * 999999) + 1 }); };
  const updateTerrainProperty = (key: string, val: number | string) => { setWorld({ ...world, terrain: { ...world.terrain, [key]: val } }); };
  const updateBiomesProperty = (key: string, val: number | string) => { setWorld({ ...world, biomes: { ...world.biomes, [key]: val } }); };

  return (
    <div className="min-h-screen bg-[#050508] text-neutral-100 flex flex-col selection:bg-violet-500/20 selection:text-white">
      {/* Animated Background Orbs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute -top-48 -left-48 w-[500px] h-[500px] rounded-full bg-violet-600/8 blur-[120px] animate-pulse-soft" style={{ animationDelay: '0s' }} />
        <div className="absolute -bottom-48 -right-48 w-[600px] h-[600px] rounded-full bg-cyan-600/6 blur-[140px] animate-pulse-soft" style={{ animationDelay: '2s' }} />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full bg-fuchsia-600/4 blur-[160px] animate-pulse-soft" style={{ animationDelay: '4s' }} />
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmZmZmYiIGZpbGwtb3BhY2l0eT0iMC4wMiI+PGNpcmNsZSBjeD0iMzAiIGN5PSIzMCIgcj0iMSIvPjwvZz48L2c+PC9zdmc+')] opacity-40" />
      </div>

      {/* Premium Header */}
      <header className="sticky top-0 z-50 glass border-b border-white/[0.04]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-10">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gradient-to-br from-violet-600 to-fuchsia-600 rounded-xl shadow-xl shadow-violet-600/25">
                <Cpu className="w-5 h-5 text-white" />
              </div>
              <div>
                <span className="font-display font-bold text-base text-gradient bg-gradient-to-r from-white via-neutral-200 to-neutral-400">VoxelCraft</span>
                <span className="text-[9px] text-violet-400/60 font-mono block tracking-[0.15em] uppercase -mt-0.5">Procedural AI</span>
              </div>
            </div>
            <nav className="hidden md:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <a key={item.label} href={item.href}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-neutral-500 hover:text-neutral-200 rounded-lg hover:bg-white/[0.04] transition-all duration-200"
                    onClick={(e) => { e.preventDefault(); if (item.label === "Pricing") setIsPricingOpen(true); }}>
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </a>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-emerald-500/5 border border-emerald-500/10 rounded-lg">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50" />
              <span className="text-[10px] text-emerald-400/70 font-mono font-medium">online</span>
            </div>
            <button
              onClick={() => setIsPricingOpen(true)}
              className="relative group px-4 py-1.5 text-xs font-bold rounded-xl border flex items-center gap-2 cursor-pointer transition-all duration-300 overflow-hidden bg-violet-600/10 border-violet-500/25 text-violet-300 hover:bg-violet-600/20"
            >
              <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.04] to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
              <Award className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">{isPro ? "PRO" : "Upgrade"}</span>
            </button>
            <button onClick={() => setMobileNavOpen(!mobileNavOpen)} className="md:hidden p-2 text-neutral-500 hover:text-white rounded-lg hover:bg-white/[0.06] transition-colors">
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Stats Bar */}
      <div className="max-w-7xl mx-auto w-full px-6 pt-6">
        <div className="glass rounded-2xl border border-white/[0.04] px-6 py-4">
          <div className="grid grid-cols-3 md:grid-cols-4 gap-4">
            {[
              { label: "AI Models", value: "Gemini + Groq", icon: Brain },
              { label: "Grid Size", value: "24x16x24", icon: Box },
              { label: "Game Modes", value: "6", icon: Zap },
              { label: "API Status", value: "Active", icon: Server, highlight: true }
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <div key={stat.label} className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${stat.highlight ? "bg-emerald-500/10" : "bg-white/[0.04]"}`}>
                    <Icon className={`w-4 h-4 ${stat.highlight ? "text-emerald-400" : "text-violet-400"}`} />
                  </div>
                  <div>
                    <p className="text-[9px] text-neutral-500 font-mono uppercase tracking-wider">{stat.label}</p>
                    <p className={`text-xs font-semibold mt-0.5 ${stat.highlight ? "text-emerald-400" : "text-neutral-200"}`}>{stat.value}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Workspace */}
      <main className="flex-grow max-w-7xl mx-auto w-full px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          {/* AI Studio Card */}
          <div id="studio" className="card-hover glass rounded-2xl border border-white/[0.06] p-5 relative overflow-hidden group">
            <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-violet-500/30 to-transparent" />
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-violet-500/10">
                  <Brain className="w-4 h-4 text-violet-400" />
                </div>
                <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-neutral-200 font-display">AI Studio</h3>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[7px] px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-400 border border-violet-500/12 font-mono font-semibold tracking-wider uppercase flex items-center gap-1">
                  <span className="w-1 h-1 bg-violet-400 rounded-full animate-pulse" />
                  Gemini
                </span>
                <span className="text-[7px] px-2 py-0.5 rounded-full bg-pink-500/10 text-pink-400 border border-pink-500/12 font-mono font-semibold tracking-wider uppercase flex items-center gap-1">
                  <span className="w-1 h-1 bg-pink-400 rounded-full animate-pulse" />
                  Groq
                </span>
              </div>
            </div>

            {/* Chat */}
            <div className="flex flex-col gap-2 max-h-52 overflow-y-auto p-2.5 bg-black/20 rounded-xl border border-white/[0.04] mb-3">
              {chatMessages.map((msg, index) => (
                <motion.div key={index} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}
                  className={`flex items-start gap-2 max-w-[92%] ${msg.sender === "user" ? "self-end flex-row-reverse" : "self-start"}`}>
                  <div className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${
                    msg.sender === "user" ? "bg-violet-600/20 text-violet-400" : "bg-emerald-600/20 text-emerald-400"
                  }`}>
                    {msg.sender === "user" ? "U" : "AI"}
                  </div>
                  <div className={`px-3 py-2 rounded-2xl text-[11px] leading-relaxed whitespace-pre-wrap ${
                    msg.sender === "user"
                      ? "bg-violet-600/70 text-white rounded-tr-[4px]"
                      : "bg-white/[0.05] text-neutral-200 rounded-tl-[4px] border border-white/[0.04]"
                  }`}>
                    {msg.text}
                  </div>
                </motion.div>
              ))}
              {isGenerating && (
                <div className="self-start flex items-center gap-2 bg-white/[0.04] border border-white/[0.06] px-3 py-2 rounded-2xl text-[10px] text-violet-400">
                  <Hourglass className="w-3 h-3 animate-spin" />
                  <span className="font-mono">{loaderMessage}</span>
                </div>
              )}
            </div>

            {/* Mode */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-black/20 rounded-xl border border-white/[0.04] mb-3">
              <button onClick={() => setChatMode("create")}
                className={`py-1.5 text-[10px] font-bold rounded-lg transition-all duration-200 flex items-center justify-center gap-1.5 cursor-pointer ${
                  chatMode === "create" ? "bg-violet-600 text-white shadow-lg" : "text-neutral-500 hover:text-neutral-200 hover:bg-white/[0.04]"
                }`}>
                <Sparkles className="w-3 h-3" /> Create
              </button>
              <button onClick={() => setChatMode("edit")}
                className={`py-1.5 text-[10px] font-bold rounded-lg transition-all duration-200 flex items-center justify-center gap-1.5 cursor-pointer ${
                  chatMode === "edit" ? "bg-violet-600 text-white shadow-lg" : "text-neutral-500 hover:text-neutral-200 hover:bg-white/[0.04]"
                }`}>
                <Paintbrush className="w-3 h-3" /> Edit
              </button>
            </div>

            {/* Presets */}
            <div className="flex flex-wrap gap-1.5 mb-3">
              {PROMPT_PRESETS.map((p, i) => {
                const Icon = p.icon;
                return (
                  <button key={i} disabled={isGenerating}
                    onClick={() => { setPromptInput(p.prompt); if (chatMode === "create") handleGenerateWorld(p.prompt); else handleEditWorld(p.prompt); }}
                    className="px-2.5 py-1 bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] hover:border-violet-500/15 text-[8px] text-neutral-500 hover:text-violet-300 rounded-lg cursor-pointer transition-all duration-200 flex items-center gap-1.5 disabled:opacity-40">
                    <Icon className="w-3 h-3" />{p.label}
                  </button>
                );
              })}
            </div>

            {/* Input */}
            <div className="flex flex-col gap-2">
              <div className="relative">
                <textarea value={promptInput} onChange={(e) => setPromptInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (!promptInput.trim() || isGenerating) return; if (chatMode === "create") handleGenerateWorld(promptInput); else handleEditWorld(promptInput); setPromptInput(""); }
                  }}
                  placeholder={chatMode === "create" ? "Describe your world..." : "e.g. Make water lava..."}
                  className="w-full h-[68px] bg-black/30 border border-white/[0.06] focus:border-violet-500/30 rounded-xl p-3 pb-10 text-xs text-white placeholder-neutral-600 focus:outline-none resize-none transition-all duration-200" />
                <div className="absolute bottom-2.5 right-2.5 flex items-center gap-2">
                  <label className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.08] border border-white/[0.06] text-neutral-500 hover:text-violet-400 cursor-pointer transition-all duration-200" title="Attach image">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageChange} />
                  </label>
                </div>
              </div>

              {selectedImage && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
                  className="flex items-center gap-2 bg-black/30 border border-white/[0.06] p-2 rounded-xl self-start">
                  <img src={selectedImage.preview} alt="" className="w-9 h-9 object-cover rounded-lg border border-white/[0.06]" referrerPolicy="no-referrer" />
                  <span className="text-[9px] text-neutral-400">Image ready</span>
                  <button onClick={() => setSelectedImage(null)} className="p-1 hover:bg-white/[0.06] rounded text-neutral-500 hover:text-rose-400 transition-colors"><X className="w-3 h-3" /></button>
                </motion.div>
              )}

              {aiError && (
                <div className="p-2 bg-rose-500/5 border border-rose-500/12 text-rose-400 text-[10px] rounded-xl leading-relaxed">
                  <span className="font-bold block uppercase text-[8px] mb-0.5 tracking-wider">Error</span>{aiError}
                </div>
              )}

              <button onClick={() => { if (chatMode === "create") handleGenerateWorld(promptInput); else handleEditWorld(promptInput); setPromptInput(""); }}
                disabled={isGenerating || !promptInput.trim()}
                className="relative group w-full py-2.5 bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 disabled:from-neutral-800 disabled:to-neutral-800 disabled:opacity-30 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all duration-300 shadow-lg shadow-violet-600/15 overflow-hidden">
                <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.06] to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                {chatMode === "create" ? <><Sparkles className="w-3.5 h-3.5 relative z-10" /><span className="relative z-10">Generate World</span></>
                  : <><Paintbrush className="w-3.5 h-3.5 relative z-10" /><span className="relative z-10">Apply Edits</span></>}
              </button>
            </div>
          </div>

          {/* Controls Card */}
          <div className="card-hover glass rounded-2xl border border-white/[0.06] p-5 relative overflow-hidden group">
            <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-500/25 to-transparent" />
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-cyan-500/10"><Sliders className="w-4 h-4 text-cyan-400" /></div>
                <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-neutral-200 font-display">Terrain Controls</h3>
              </div>
              <button onClick={handleRandomizeSeed} className="p-1.5 bg-white/[0.04] hover:bg-white/[0.08] rounded-lg border border-white/[0.06] text-neutral-500 hover:text-cyan-400 transition-all duration-200 cursor-pointer">
                <Shuffle className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-[8px] text-neutral-500 block font-mono font-medium tracking-wider uppercase">Seed</label>
                <input type="number" value={world.seed} onChange={(e) => setWorld({ ...world, seed: Number(e.target.value) })}
                  className="w-full mt-1 px-3 py-1.5 bg-black/30 border border-white/[0.06] rounded-xl text-xs text-cyan-400 font-mono focus:outline-none focus:border-cyan-500/30 transition-colors" />
              </div>
              <div>
                <label className="text-[8px] text-neutral-500 block font-mono font-medium tracking-wider uppercase">Terrain</label>
                <select value={world.terrain.type} onChange={(e) => updateTerrainProperty("type", e.target.value)}
                  className="w-full mt-1 px-3 py-1.5 bg-black/30 border border-white/[0.06] rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500/30 transition-colors cursor-pointer">
                  {["islands", "canyon", "mountains", "flat", "waves", "cliffs", "volcanic"].map(t => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
                </select>
              </div>
              {[
                { label: "Amplitude", value: world.terrain.amplitude, min: 4, max: 18, step: 0.5, onChange: (v: number) => updateTerrainProperty("amplitude", v) },
                { label: "Frequency", value: world.terrain.frequency, min: 0.03, max: 0.15, step: 0.005, onChange: (v: number) => updateTerrainProperty("frequency", v) },
                { label: "Water Level", value: world.biomes.waterHeight, min: 2, max: 7, step: 0.2, onChange: (v: number) => updateBiomesProperty("waterHeight", v) }
              ].map((slider) => (
                <div key={slider.label}>
                  <div className="flex justify-between text-[8px] font-mono mb-1.5">
                    <span className="text-neutral-500">{slider.label}</span>
                    <span className="text-white font-medium">{typeof slider.value === "number" ? slider.value.toFixed(slider.step < 0.01 ? 3 : 1) : slider.value}</span>
                  </div>
                  <input type="range" min={slider.min} max={slider.max} step={slider.step} value={slider.value} onChange={(e) => slider.onChange(Number(e.target.value))}
                    className="w-full accent-cyan-500 bg-black/30 rounded-lg appearance-none h-1.5 cursor-pointer" />
                </div>
              ))}
            </div>
          </div>

          {/* Biome Palette Card */}
          <div className="card-hover glass rounded-2xl border border-white/[0.06] p-5 relative overflow-hidden group">
            <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-emerald-500/25 to-transparent" />
            <div className="flex items-center gap-2.5 mb-4">
              <div className="p-1.5 rounded-lg bg-emerald-500/10"><Palette className="w-4 h-4 text-emerald-400" /></div>
              <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-neutral-200 font-display">Biome Palette</h3>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Grass", value: world.biomes.grassColor, key: "grassColor" },
                { label: "Water", value: world.biomes.waterColor, key: "waterColor" },
                { label: "Sand", value: world.biomes.sandColor, key: "sandColor" },
                { label: "Snow", value: world.biomes.snowColor, key: "snowColor" }
              ].map((item) => (
                <div key={item.key}>
                  <span className="text-[7px] text-neutral-500 block font-mono font-medium tracking-wider uppercase">{item.label}</span>
                  <div className="flex items-center gap-2 mt-1.5">
                    <input type="color" value={item.value} onChange={(e) => updateBiomesProperty(item.key, e.target.value)}
                      className="w-8 h-8 rounded-xl border border-white/[0.06] bg-transparent cursor-pointer shrink-0" />
                    <span className="text-[9px] text-neutral-500 font-mono">{item.value}</span>
                  </div>
                </div>
              ))}
            </div>
            {world.biomes.customBlockType && (
              <div className="mt-4 p-3 bg-black/20 border border-white/[0.06] rounded-xl">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[9px] font-bold text-amber-500 font-mono tracking-wide">{world.biomes.customBlockType.name}</span>
                  {world.biomes.customBlockType.emissive && <span className="text-[7px] bg-amber-500/8 border border-amber-500/12 text-amber-400 font-bold uppercase rounded px-1.5 py-0.5 tracking-wider">Glowing</span>}
                </div>
                <div className="flex items-center gap-3">
                  <input type="color" value={world.biomes.customBlockType.color}
                    onChange={(e) => { if (world.biomes.customBlockType) setWorld({ ...world, biomes: { ...world.biomes, customBlockType: { ...world.biomes.customBlockType, color: e.target.value } } }); }}
                    className="w-8 h-8 rounded-xl border border-white/[0.06] bg-transparent cursor-pointer shrink-0" />
                  <p className="text-[9px] text-neutral-500">Custom thematic block throughout elevation layers.</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* WebGL Viewport */}
          <div id="webgl-viewport" className="relative h-[540px] w-full rounded-2xl overflow-hidden border border-white/[0.06] bg-black/30 shadow-2xl shadow-violet-500/5 hover:shadow-violet-500/10 transition-shadow duration-700">
            <div className="absolute top-4 left-4 z-20 pointer-events-none max-w-[55%]">
              <div className="glass rounded-xl border border-white/[0.06] p-3.5 shadow-2xl">
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50" />
                  <span className="text-[7px] font-bold text-emerald-400 uppercase tracking-[0.15em] font-mono">{world.gameMode || "Creative"}</span>
                </div>
                <h2 className="text-sm font-display font-bold text-white tracking-tight">{world.name}</h2>
                <p className="text-[9px] text-neutral-400 leading-relaxed mt-1 line-clamp-2">{world.description}</p>
              </div>
            </div>

            <div className="absolute top-4 right-4 z-20 flex flex-wrap justify-end gap-2 max-w-[90%] pointer-events-auto">
              <button onClick={() => downloadFileHelper(generateHTMLBundle(world), `${world.name.toLowerCase().replace(/\s+/g, "-")}-game.html`, "text/html")}
                className="group relative glass px-3 py-1.5 rounded-xl text-[9px] font-bold shadow-lg flex items-center gap-1.5 cursor-pointer transition-all duration-300 overflow-hidden border border-white/[0.06] hover:border-emerald-500/30 text-white hover:text-emerald-300">
                <span className="absolute inset-0 bg-gradient-to-r from-emerald-600/20 to-teal-600/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <Download className="w-3 h-3 relative z-10" />
                <span className="relative z-10">Export</span>
              </button>

              <div className="glass px-2.5 py-1.5 rounded-xl border border-white/[0.06] flex items-center gap-2 shadow-lg">
                <Sun className="w-3 h-3 text-yellow-500" />
                <input type="range" min="0" max="24" step="1" value={timeOfDay} onChange={(e) => setTimeOfDay(Number(e.target.value))}
                  className="w-14 h-1 bg-white/10 rounded accent-yellow-500 cursor-pointer" />
                <Moon className="w-3 h-3 text-indigo-400" />
              </div>

              <div className="glass p-0.5 rounded-xl border border-white/[0.06] flex shadow-lg">
                {(["voxels", "lowpoly"] as const).map((mode) => (
                  <button key={mode} onClick={() => setRenderingMode(mode)}
                    className={`px-2.5 py-1 text-[9px] font-bold rounded-lg cursor-pointer transition-all duration-200 ${renderingMode === mode ? "bg-cyan-500/60 text-white" : "text-neutral-500 hover:text-neutral-200"}`}>
                    {mode === "voxels" ? "Voxel" : "LowPoly"}
                  </button>
                ))}
              </div>

              {world.game2d?.enabled && (
                <div className="glass p-0.5 rounded-xl border border-white/[0.06] flex shadow-lg">
                  <button onClick={() => setGameViewMode("3d")}
                    className={`px-2.5 py-1 text-[9px] font-bold rounded-lg cursor-pointer transition-all duration-200 ${gameViewMode === "3d" ? "bg-violet-600/60 text-white" : "text-neutral-500 hover:text-neutral-200"}`}>
                    3D
                  </button>
                  <button onClick={() => setGameViewMode("2d")}
                    className={`px-2.5 py-1 text-[9px] font-bold rounded-lg cursor-pointer transition-all duration-200 ${gameViewMode === "2d" ? "bg-violet-600/60 text-white" : "text-neutral-500 hover:text-neutral-200"}`}>
                    2D
                  </button>
                </div>
              )}

              <div className="glass p-0.5 rounded-xl border border-white/[0.06] flex shadow-lg">
                <button onClick={() => setCameraMode("orbit")}
                  className={`px-2.5 py-1 text-[9px] font-bold rounded-lg cursor-pointer flex items-center gap-1 transition-all duration-200 ${cameraMode === "orbit" ? "bg-violet-600/60 text-white" : "text-neutral-500 hover:text-neutral-200"}`}>
                  <Compass className="w-3 h-3" /> Orbit
                </button>
                <button onClick={() => setCameraMode("fps")}
                  className={`px-2.5 py-1 text-[9px] font-bold rounded-lg cursor-pointer flex items-center gap-1 transition-all duration-200 ${cameraMode === "fps" ? "bg-violet-600/60 text-white" : "text-neutral-500 hover:text-neutral-200"}`}>
                  Walk
                </button>
              </div>
            </div>

            {renderingMode === "voxels" && (
              <div className="absolute right-4 z-20 flex flex-col pointer-events-auto" style={{ top: '104px' }}>
                <div className="glass p-1.5 rounded-2xl border border-white/[0.06] flex flex-col gap-1 shadow-xl">
                  <span className="text-[6px] text-neutral-500 font-bold text-center uppercase tracking-[0.15em] font-mono px-1 pb-1">Brush</span>
                  {(["view", "add", "delete", "paint"] as const).map((tool) => {
                    const icons = { view: Eye, add: Plus, delete: Trash2, paint: Paintbrush };
                    const Icon = icons[tool];
                    return (
                      <button key={tool} onClick={() => setActiveTool(tool)}
                        className={`p-2 rounded-xl flex justify-center cursor-pointer transition-all duration-200 ${activeTool === tool ? "bg-cyan-500/70 text-white shadow-lg" : "text-neutral-500 hover:text-neutral-200 hover:bg-white/[0.06]"}`}
                        title={tool.charAt(0).toUpperCase() + tool.slice(1)}>
                        <Icon className="w-4 h-4" />
                      </button>
                    );
                  })}
                  {(activeTool === "paint" || activeTool === "add") && (
                    <div className="mt-2 pt-2 border-t border-white/[0.06] flex flex-col gap-1.5 items-center">
                      <span className="text-[6px] text-neutral-500 font-bold uppercase tracking-[0.15em] font-mono">Color</span>
                      {[world.biomes.grassColor, world.biomes.sandColor, world.biomes.stoneColor, world.biomes.snowColor, world.biomes.waterColor, world.biomes.customBlockType?.color || "#ffd700"].map((color, cIdx) => (
                        <button key={cIdx} onClick={() => setActivePaintColor(color)}
                          className={`w-4 h-4 rounded-full border-2 border-black/40 transition-all duration-200 ${activePaintColor === color ? "scale-125 ring-2 ring-cyan-400 ring-offset-1 ring-offset-black/40" : ""}`}
                          style={{ backgroundColor: color }} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {hoveredBlockText && (
              <div className="absolute bottom-4 right-4 z-20 glass px-3 py-1.5 border border-white/[0.06] rounded-xl text-[9px] text-cyan-400 font-mono shadow-xl">
                {hoveredBlockText}
              </div>
            )}

            {gameViewMode === "2d" && world.game2d?.enabled ? (
              <GameEngine2D
                gameConfig={world.game2d.gameConfig}
                canvasWidth={world.game2d.canvasWidth || 800}
                canvasHeight={world.game2d.canvasHeight || 450}
                onScoreChange={(s) => setGame2DScore(s)}
                onGameOver={(won) => { console.log("2D game over:", won ? "won" : "lost"); }}
              />
            ) : (
              <VoxelCanvas world={world} renderingMode={renderingMode} cameraMode={cameraMode} activeTool={activeTool} activeColor={activePaintColor} timeOfDay={timeOfDay} onGridModified={() => {}} onBlockHovered={(info) => setHoveredBlockText(info)} />
            )}

            <AnimatePresence>
              {isGenerating && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="absolute inset-0 bg-black/80 backdrop-blur-md z-30 flex flex-col items-center justify-center p-6 text-center">
                  <div className="relative mb-6">
                    <div className="w-20 h-20 rounded-full border-2 border-violet-500/15 border-t-violet-500 animate-spin" />
                    <div className="absolute inset-0 flex items-center justify-center"><Cpu className="w-8 h-8 text-violet-500/50" /></div>
                  </div>
                  <h4 className="text-base font-display font-bold text-white tracking-tight">Synthesizing Landscape</h4>
                  <p className="text-xs text-violet-400 mt-2 font-mono">{loaderMessage}</p>
                  <div className="mt-6 space-y-2 text-[10px] text-neutral-500">
                    {["Spawning elevation grids", "Binding AI models", "Packing WebGL vertices"].map((step, i) => (
                      <div key={i} className="flex items-center gap-1.5"><CheckCircle className="w-3 h-3 text-emerald-500/50" /><span>{step}</span></div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Save Section */}
          <div className="card-hover glass rounded-2xl border border-white/[0.06] p-5 relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-emerald-500/25 to-transparent" />
            <h4 className="text-[11px] font-bold text-neutral-200 uppercase tracking-[0.12em] mb-4 flex items-center gap-2 font-display">
              <Save className="w-4 h-4 text-emerald-400" /> Save Realm
            </h4>
            <form onSubmit={handleSaveWorld} className="flex flex-col md:flex-row gap-3 items-end">
              <div className="flex-1 w-full">
                <label className="text-[7px] text-neutral-500 block font-mono font-medium tracking-wider uppercase">World Name</label>
                <input type="text" required value={saveTitle} onChange={(e) => setSaveTitle(e.target.value)} placeholder="e.g. Sapphire Valley"
                  className="w-full mt-1 px-3 py-1.5 bg-black/30 border border-white/[0.06] rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500/30 placeholder-neutral-600 transition-colors" />
              </div>
              <div className="flex-1 w-full">
                <label className="text-[7px] text-neutral-500 block font-mono font-medium tracking-wider uppercase">Creator</label>
                <input type="text" value={saveAuthor} onChange={(e) => setSaveAuthor(e.target.value)} placeholder="e.g. Alex"
                  className="w-full mt-1 px-3 py-1.5 bg-black/30 border border-white/[0.06] rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500/30 placeholder-neutral-600 transition-colors" />
              </div>
              <button type="submit" disabled={isSaving || !saveTitle.trim()}
                className="w-full md:w-auto px-5 py-2 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 disabled:opacity-30 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all duration-200 shadow-lg shadow-emerald-600/10">
                <FolderSync className="w-3.5 h-3.5" />{isSaving ? "Saving..." : "Save"}
              </button>
            </form>
          </div>

          {/* Export Panel */}
          <div id="export" className="card-hover glass rounded-2xl border border-white/[0.06] p-5 relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-500/25 to-transparent" />
            <ExportPanel world={world} isPro={isPro} onShowPricing={() => setIsPricingOpen(true)} />
          </div>

          {/* Saved Worlds Gallery */}
          <div id="gallery" className="card-hover glass rounded-2xl border border-white/[0.06] p-5 relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-emerald-500/25 to-transparent" />
            <SavedWorldsGallery worlds={savedWorlds} onLoadWorld={handleLoadWorld} onLikeWorld={handleLikeWorld} onDeleteWorld={handleDeleteWorld} currentWorldName={world.name} isPro={isPro} />
          </div>
        </div>
      </main>

      <SaaSModals isOpen={isPricingOpen} onClose={() => setIsPricingOpen(false)} onSubscribe={handleSubscribe} isPro={isPro} />

      {/* Professional Footer */}
      <footer className="border-t border-white/[0.04] mt-auto">
        <div className="max-w-7xl mx-auto px-6 py-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-8">
            <div>
              <span className="font-display font-bold text-sm text-gradient bg-gradient-to-r from-white to-neutral-400">VoxelCraft</span>
              <p className="text-[10px] text-neutral-500 mt-2 leading-relaxed">AI-powered procedural world generation platform built with Three.js, React 19, and Gemini 3.5.</p>
            </div>
            {[
              { title: "Platform", items: ["Studio", "Gallery", "API", "Pricing"] },
              { title: "Resources", items: ["Docs", "Tutorials", "Blog", "Support"] },
              { title: "Company", items: ["About", "Careers", "Privacy", "Terms"] }
            ].map((section) => (
              <div key={section.title}>
                <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-widest font-mono">{section.title}</span>
                <ul className="mt-3 space-y-1.5">
                  {section.items.map((item) => (
                    <li key={item}><a href="#" className="text-[11px] text-neutral-600 hover:text-neutral-300 transition-colors">{item}</a></li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="border-t border-white/[0.04] pt-6 flex flex-col md:flex-row justify-between items-center gap-2">
            <p className="text-[10px] text-neutral-600">&copy; 2026 VoxelCraft AI. Built with Three.js, React 19, Gemini 3.5.</p>
            <p className="text-[10px] text-neutral-600">Persistent procedural Micro-SaaS platform</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
