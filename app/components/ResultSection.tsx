import React from "react";
import { RangeHafalan } from "../../types/quran";

interface WordResult {
  text: string;
  isCorrect: boolean;
}

interface AyatResult {
  nomorAyat: number;
  words: WordResult[];
}

interface ResultSectionProps {
  activeRange: RangeHafalan;
  results: AyatResult[];
  score: {
    percentage: number;
    correct: number;
    total: number;
  };
}

export const ResultSection: React.FC<ResultSectionProps> = ({ activeRange, results, score }) => {
  return (
    <div className="animate-in fade-in slide-in-from-bottom-10 duration-1000">
      <div className="bg-slate-900 rounded-[3rem] p-12 text-white text-center mb-12 shadow-2xl relative overflow-hidden">
        <div className="absolute -top-10 -right-10 opacity-10 font-black text-[15rem] leading-none pointer-events-none">
          {score.percentage}%
        </div>
        <div className="relative z-10">
          <div className="text-xs font-bold opacity-50 uppercase tracking-[0.4em] mb-4">Accuracy Score</div>
          <div className="text-9xl font-black my-4 tracking-tighter leading-none">{score.percentage}%</div>
          <div className="flex justify-center gap-3 mt-8">
            <span className="bg-white/10 px-6 py-2 rounded-full text-sm font-bold text-blue-300">Benar: {score.correct}</span>
            <span className="bg-white/10 px-6 py-2 rounded-full text-sm font-bold text-slate-400">Total: {score.total}</span>
          </div>
        </div>
      </div>

      <div className="space-y-8" dir="rtl">
        {results.map((ayat) => (
          <div key={ayat.nomorAyat} className="bg-white p-10 rounded-[2.5rem] border border-slate-100 shadow-sm relative group overflow-hidden">
            <div className="absolute top-0 left-0 bottom-0 w-1.5 bg-slate-100 group-hover:bg-blue-500 transition-all"></div>
            <div className="mb-6 text-left border-b border-slate-50 pb-2" dir="ltr">
              <span className="text-xs font-black text-slate-400">Ayat {ayat.nomorAyat}</span>
            </div>
            <p className="text-4xl leading-[4.5rem] text-right font-arabic">
              {ayat.words.map((w, i) => (
                <span key={i} className={w.isCorrect ? "text-slate-800" : "text-red-500 underline decoration-red-200 decoration-4 underline-offset-[12px]"}>
                  {w.text}{" "}
                </span>
              ))}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};