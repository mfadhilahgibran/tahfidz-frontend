import React from "react";
import { Ayat } from "../../../types/quran";

interface DropdownAyatProps {
  label: string;
  value: number;
  ayats: Ayat[];
  isOpen: boolean;
  onToggle: () => void;
  onSelect: (val: number) => void;
  searchQuery: string;
  setSearchQuery: (val: string) => void;
  disabled: boolean;
}

export default function DropdownAyat({
  label,
  value,
  ayats,
  isOpen,
  onToggle,
  onSelect,
  searchQuery,
  setSearchQuery,
  disabled,
}: DropdownAyatProps) {
  return (
    <div className="relative">
      <label className="text-[13px] font-bold text-slate-500 uppercase tracking-[0.1em] ml-1 mb-2 block">
        {label}
      </label>
      <div
        onClick={() => !disabled && onToggle()}
        className={`w-full p-3.5 rounded-2xl bg-white border border-slate-200 shadow-sm cursor-pointer flex justify-between items-center font-semibold text-slate-700 hover:border-blue-400 transition-all ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
      >
        <span>Ayat {value}</span>
        <span
          className={`text-[10px] transition-transform ${isOpen ? "rotate-180" : ""}`}
        >
          ▼
        </span>
      </div>

      {isOpen && !disabled && (
        <div className="absolute z-[60] w-full mt-2 bg-white border border-slate-200 shadow-2xl rounded-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
          <div className="p-2 border-b bg-slate-50">
            <input
              type="number"
              autoFocus
              placeholder="Cari..."
              className="w-full p-2 text-sm rounded-lg border border-slate-200 outline-none focus:ring-2 focus:ring-blue-500"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="max-h-48 overflow-y-auto">
            {ayats
              .filter((a) => a.nomorAyat.toString().includes(searchQuery))
              .map((a) => (
                <div
                  key={a.nomorAyat}
                  onClick={() => onSelect(a.nomorAyat)}
                  className="p-3 hover:bg-blue-50 cursor-pointer text-sm font-bold text-slate-600 border-b border-slate-50 last:border-none"
                >
                  Ayat {a.nomorAyat}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
