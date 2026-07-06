import React from "react";
import { SavedWorld, WorldConfig } from "../types";
import { Heart, Globe, Trash2, Calendar, User, Award, MapPin } from "lucide-react";
import { motion } from "motion/react";

interface SavedWorldsGalleryProps {
  worlds: SavedWorld[];
  onLoadWorld: (world: WorldConfig, promptText?: string) => void;
  onLikeWorld: (id: string) => void;
  onDeleteWorld: (id: string) => void;
  currentWorldName: string;
  isPro: boolean;
}

export default function SavedWorldsGallery({
  worlds, onLoadWorld, onLikeWorld, onDeleteWorld, currentWorldName, isPro,
}: SavedWorldsGalleryProps) {
  return (
    <div className="bg-white/[0.03] border border-white/[0.06] rounded-2xl p-5 relative overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-emerald-500/20 to-transparent" />
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2 mb-4">
        <div>
          <h3 className="text-[11px] font-bold text-neutral-200 uppercase tracking-[0.15em] flex items-center gap-2 font-display">
            <Globe className="w-4 h-4 text-emerald-400" />
            Saved Worlds
          </h3>
          <p className="text-[10px] text-neutral-500 mt-0.5">Community designs and saved realms.</p>
        </div>
        {isPro && (
          <span className="px-2.5 py-1 bg-yellow-500/10 text-yellow-500 border border-yellow-500/15 text-[8px] font-bold uppercase rounded-full tracking-[0.15em] flex items-center gap-1">
            <Award className="w-3 h-3" />
            Pro Explorer
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {worlds.map((w, idx) => {
          const isSelected = w.name === currentWorldName;
          const isFeatured = (w.likes || 0) > 15;

          return (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04, duration: 0.3 }}
              key={w.id || idx}
              className={`p-4 rounded-xl border transition-all duration-200 card-hover ${
                isSelected
                  ? "bg-emerald-500/5 border-emerald-500/30 shadow-lg shadow-emerald-500/5"
                  : "bg-black/30 border-white/[0.06] hover:border-white/[0.1]"
              }`}
            >
              <div className="flex justify-between items-start gap-2 mb-2">
                <h4 className="text-xs font-bold text-white tracking-tight flex items-center gap-1.5 truncate font-display">
                  <MapPin className="w-3 h-3 text-neutral-500 shrink-0" />
                  {w.name}
                </h4>
                <div className="flex gap-0.5 shrink-0">
                  <button
                    onClick={() => onLikeWorld(w.id)}
                    className="text-neutral-500 hover:text-pink-500 hover:bg-white/[0.06] p-1 rounded-lg transition-all duration-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Heart className="w-3.5 h-3.5" />
                    <span className="text-[9px] font-semibold">{w.likes || 0}</span>
                  </button>
                  <button
                    onClick={() => onDeleteWorld(w.id)}
                    className="text-neutral-500 hover:text-rose-500 hover:bg-white/[0.06] p-1 rounded-lg transition-all duration-200 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-[10px] text-neutral-500 line-clamp-2 leading-relaxed italic">
                &ldquo;{w.description || "Procedural grid."}&rdquo;
              </p>

              {w.prompt && (
                <div className="mt-2.5 p-2 bg-black/40 rounded-lg text-[8px] text-neutral-500 font-mono truncate border border-white/[0.04]">
                  <span className="text-neutral-600 block uppercase text-[7px] tracking-wider font-semibold mb-0.5">Prompt</span>
                  {w.prompt}
                </div>
              )}

              <div className="mt-3 pt-3 border-t border-white/[0.06] flex items-center justify-between text-[8px] text-neutral-500 font-mono">
                <div className="flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  <span>{new Date(w.createdAt).toLocaleDateString()}</span>
                </div>
                <div className="flex items-center gap-2">
                  {isFeatured && (
                    <span className="px-1.5 py-0.5 bg-violet-500/10 text-violet-400 text-[7px] font-bold rounded uppercase tracking-wider border border-violet-500/10">
                      Featured
                    </span>
                  )}
                  <span className="px-1.5 py-0.5 bg-white/[0.04] border border-white/[0.06] rounded font-bold uppercase tracking-wide text-neutral-400 text-[7px]">
                    {w.terrain?.type || "Standard"}
                  </span>
                  <button
                    onClick={() => onLoadWorld(w, w.prompt)}
                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[9px] font-bold rounded-lg cursor-pointer transition-all duration-200 shadow-lg shadow-emerald-600/10"
                  >
                    Load
                  </button>
                </div>
              </div>
            </motion.div>
          );
        })}
        {worlds.length === 0 && (
          <div className="col-span-full text-center py-8 text-neutral-500 text-xs">
            <Globe className="w-8 h-8 mx-auto mb-2 opacity-30" />
            <p className="font-mono">No saved worlds yet. Generate and save your first realm!</p>
          </div>
        )}
      </div>
    </div>
  );
}
