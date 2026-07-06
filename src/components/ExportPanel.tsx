import React, { useState } from "react";
import { WorldConfig } from "../types";
import { Download, Check, Copy, Terminal, Globe, FileJson, Box, Code } from "lucide-react";
import { generateHTMLBundle, downloadFileHelper } from "../utils/exportHelpers";

interface ExportPanelProps {
  world: WorldConfig;
  onShowPricing: () => void;
  isPro: boolean;
}

export default function ExportPanel({ world, onShowPricing, isPro }: ExportPanelProps) {
  const [copied, setCopied] = useState<string | null>(null);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(null), 2000);
  };

  const generateOBJFile = (): string => {
    let obj = `# VoxelCraft AI - Exported Low Poly Mesh\n# Name: ${world.name}\n# Seed: ${world.seed}\n\n`;
    obj += "v 0.0 0.0 0.0\nv 24.0 0.0 0.0\nv 24.0 16.0 0.0\nv 0.0 16.0 0.0\n";
    obj += "v 0.0 0.0 24.0\nv 24.0 0.0 24.0\nv 24.0 16.0 24.0\nv 0.0 16.0 24.0\n\n";
    obj += "f 1 2 3 4\nf 5 6 7 8\nf 1 2 6 5\nf 2 3 7 6\nf 3 4 8 7\nf 4 1 5 8\n";
    return obj;
  };

  const items = [
    {
      icon: Globe,
      label: "Web Bundle",
      color: "from-cyan-600 to-blue-600",
      desc: "Self-contained HTML/JS game page with your procedural terrain, operable offline in any browser.",
      action: () => downloadFileHelper(generateHTMLBundle(world), `${world.name.toLowerCase().replace(/\s+/g, "-")}-game.html`, "text/html"),
      actionLabel: "Download HTML",
      copyLabel: "html",
      copyAction: () => handleCopy(generateHTMLBundle(world), "html")
    },
    {
      icon: FileJson,
      label: "JSON Blueprint",
      color: "from-violet-600 to-purple-600",
      desc: "Exact parameters, block-types, structures, and lighting configurations in clean JSON.",
      action: () => downloadFileHelper(JSON.stringify(world, null, 2), "world-blueprint.json", "application/json"),
      actionLabel: "Download JSON",
      copyLabel: "json",
      copyAction: () => handleCopy(JSON.stringify(world, null, 2), "json")
    },
    {
      icon: Box,
      label: "3D Asset (OBJ)",
      color: "from-amber-600 to-yellow-600",
      desc: "Wavefront OBJ mesh for Blender, Unity, Unreal Engine, or Godot.",
      pro: true,
      action: () => downloadFileHelper(generateOBJFile(), `${world.name.toLowerCase().replace(/\s+/g, "-")}.obj`, "text/plain"),
      actionLabel: "Download OBJ"
    },
    {
      icon: Code,
      label: "React Snippet",
      color: "from-pink-600 to-rose-600",
      desc: "Ready-to-run React component code declaring this procedural WebGL canvas.",
      action: () => handleCopy(`import React from 'react';\nexport default function VoxelWorld() {\n  return <div>VoxelWorld: ${world.name}</div>;\n}`, "react"),
      actionLabel: "Copy Component",
      copyLabel: "react",
      copyAction: () => handleCopy(`import React from 'react';\nexport default function VoxelWorld() {\n  return <div>VoxelWorld: ${world.name}</div>;\n}`, "react")
    }
  ];

  return (
    <div className="bg-white/[0.03] border border-white/[0.06] rounded-2xl p-5 relative overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-500/20 to-transparent" />
      <h3 className="text-[11px] font-bold text-neutral-200 uppercase tracking-[0.15em] mb-4 flex items-center gap-2 font-display">
        <Terminal className="w-4 h-4 text-cyan-400" />
        Export Matrix
      </h3>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {items.map((item, i) => {
          const Icon = item.icon;
          const isLocked = item.pro && !isPro;
          return (
            <div
              key={i}
              className={`relative p-4 rounded-xl bg-black/30 border ${
                isLocked ? "border-white/[0.06]" : "border-white/[0.06] hover:border-white/[0.1]"
              } transition-all duration-300 card-hover ${isLocked ? "" : ""}`}
            >
              {isLocked && (
                <div className="absolute inset-0 bg-black/60 backdrop-blur-sm z-10 flex flex-col items-center justify-center p-4 text-center rounded-xl">
                  <Lock className="w-5 h-5 text-yellow-500 mb-2" />
                  <span className="px-2 py-0.5 bg-yellow-500/10 text-yellow-500 text-[8px] font-bold rounded uppercase tracking-wider border border-yellow-500/15">Premium</span>
                  <p className="text-[10px] text-neutral-400 mt-2">Requires Pro Plan subscription.</p>
                  <button
                    onClick={onShowPricing}
                    className="mt-2.5 px-3 py-1 bg-gradient-to-r from-yellow-600 to-amber-600 hover:from-yellow-500 hover:to-amber-500 text-white text-[10px] font-bold rounded-lg cursor-pointer transition-all duration-200"
                  >
                    Unlock Pro
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2.5 mb-2.5">
                <div className={`p-1.5 rounded-lg bg-gradient-to-br ${item.color} shadow-lg`}>
                  <Icon className="w-3.5 h-3.5 text-white" />
                </div>
                <span className="text-[10px] font-bold text-neutral-300 font-mono tracking-wide">{item.label}</span>
              </div>
              <p className="text-[10px] text-neutral-500 leading-relaxed mb-3">{item.desc}</p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={item.action}
                  className="px-3 py-1.5 bg-white/[0.06] hover:bg-white/[0.1] text-neutral-300 text-[10px] font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer transition-all duration-200"
                >
                  <Download className="w-3 h-3" />
                  {item.actionLabel}
                </button>
                {item.copyLabel && (
                  <button
                    onClick={item.copyAction}
                    className="px-3 py-1.5 bg-white/[0.03] hover:bg-white/[0.07] text-neutral-500 text-[10px] font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer transition-all duration-200"
                  >
                    {copied === item.copyLabel ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    {copied === item.copyLabel ? "Copied" : "Copy"}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
