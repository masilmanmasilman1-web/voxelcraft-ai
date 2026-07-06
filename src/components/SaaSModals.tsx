import React from "react";
import { Check, X, Sparkles, ShieldCheck, Heart, Crown, Zap } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface SaaSModalsProps {
  isOpen: boolean;
  onClose: () => void;
  onSubscribe: () => void;
  isPro: boolean;
}

export default function SaaSModals({ isOpen, onClose, onSubscribe, isPro }: SaaSModalsProps) {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl">
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 20 }}
          transition={{ type: "spring", duration: 0.5, bounce: 0.3 }}
          className="relative w-full max-w-2xl bg-[#0c0c10] border border-white/[0.08] rounded-2xl overflow-hidden shadow-2xl shadow-violet-500/5"
        >
          <button
            onClick={onClose}
            className="absolute top-4 right-4 text-neutral-500 hover:text-white hover:bg-white/[0.06] p-1.5 rounded-lg cursor-pointer transition-all duration-200 z-10"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="p-8 bg-gradient-to-br from-[#0c0c10] via-[#0c0c10] to-violet-950/30 border-b border-white/[0.06] text-center relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-violet-500/30 to-transparent" />
            <span className="px-3 py-1 bg-violet-500/10 text-violet-400 border border-violet-500/15 text-[9px] font-bold uppercase tracking-[0.2em] rounded-full">
              Subscription
            </span>
            <h2 className="text-2xl font-display font-bold text-white tracking-tight mt-3 flex items-center justify-center gap-2">
              <Crown className="w-5 h-5 text-yellow-500" />
              Realm Architect Pro
            </h2>
            <p className="text-xs text-neutral-500 mt-2 max-w-md mx-auto leading-relaxed">
              Unlock absolute control over world meshes, high-resolution procedurals, and unlimited AI generation.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-6">
            <div className="p-5 rounded-xl border border-white/[0.06] bg-black/30 flex flex-col justify-between card-hover">
              <div>
                <div className="flex justify-between items-start">
                  <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider font-mono">Standard</span>
                  {isPro === false && (
                    <span className="px-2 py-0.5 bg-white/[0.06] text-neutral-400 text-[8px] font-semibold rounded uppercase tracking-wider">Active</span>
                  )}
                </div>
                <div className="mt-4">
                  <span className="text-3xl font-bold text-white font-mono">$0</span>
                  <span className="text-xs text-neutral-500"> / forever</span>
                </div>
                <ul className="mt-5 space-y-2.5 text-xs text-neutral-500">
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-neutral-600 shrink-0" />
                    <span>24x24 standard grid</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-neutral-600 shrink-0" />
                    <span>3 AI generations / day</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-neutral-600 shrink-0" />
                    <span>Standard orbit viewport</span>
                  </li>
                  <li className="flex items-center gap-2.5 text-neutral-600 line-through">
                    <X className="w-4 h-4 shrink-0" />
                    <span>No OBJ file export</span>
                  </li>
                </ul>
              </div>
              <button disabled={isPro === false} className="mt-6 w-full py-2 bg-white/[0.06] hover:bg-white/[0.1] disabled:opacity-50 text-neutral-400 font-bold text-xs rounded-lg transition-all duration-200 cursor-pointer">
                {isPro === false ? "Current Plan" : "Standard"}
              </button>
            </div>

            <div className="p-5 rounded-xl border-2 border-violet-500/30 bg-violet-950/10 flex flex-col justify-between relative shadow-xl shadow-violet-500/5 card-hover">
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 flex items-center gap-1 px-3 py-1 bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-[8px] font-bold uppercase tracking-[0.15em] rounded-full shadow-lg">
                <Zap className="w-2.5 h-2.5" />
                Best Value
              </div>
              <div>
                <span className="text-[10px] font-bold text-violet-400 uppercase tracking-wider font-mono">World Master</span>
                <div className="mt-4">
                  <span className="text-3xl font-bold text-white font-mono">$19</span>
                  <span className="text-xs text-neutral-500"> / month</span>
                </div>
                <ul className="mt-5 space-y-2.5 text-xs text-neutral-400">
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-violet-400 shrink-0" />
                    <span className="font-medium text-neutral-200">Infinite AI generations</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-violet-400 shrink-0" />
                    <span className="font-medium text-neutral-200">3D Mesh OBJ Exports</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-violet-400 shrink-0" />
                    <span>High-res grids (48x48)</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-violet-400 shrink-0" />
                    <span>Pro Badge on gallery</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-violet-400 shrink-0" />
                    <span>Priority new biomes access</span>
                  </li>
                </ul>
              </div>
              <button
                onClick={() => { onSubscribe(); onClose(); }}
                className="mt-6 w-full py-2.5 bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white font-bold text-xs rounded-lg transition-all duration-300 cursor-pointer shadow-lg shadow-violet-600/15"
              >
                {isPro ? "Subscribed" : "Upgrade to Pro"}
              </button>
            </div>
          </div>

          <div className="p-4 bg-black/30 text-center text-[9px] text-neutral-500 border-t border-white/[0.04] flex items-center justify-center gap-4">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              Secure checkout
            </span>
            <span className="text-white/[0.06]">|</span>
            <span className="flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 text-pink-500" />
              Support indie devs
            </span>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
