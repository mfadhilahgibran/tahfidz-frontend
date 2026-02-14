"use client";
import { useState, useRef, useEffect, useMemo } from "react";
import DropdownAyat from "./components/ui/DropdownAyatQuran";
export interface Ayat {
  nomorAyat: number;
  teksArab: string;
  teksLatin: string;
  teksIndonesia: string;
}

export interface Surah {
  nomor: number;
  namaLatin: string;
  jumlahAyat: number;
  ayat?: Ayat[];
}

export interface RangeHafalan {
  start: number;
  end: number;
  surahName?: string;
}

export interface ValidatedCharacter {
  text: string;
  isCorrect: boolean;
}

export interface ValidatedWord {
  fullWord: string;
  characters: ValidatedCharacter[];
  isWordCorrect: boolean;
  // If your UI still needs these at the word level for the scoreData:
  text: string; 
  isCorrect: boolean;
}

export interface AyatResult {
  nomorAyat: number;
  words: ValidatedWord[];
}

export default function WhisperQuranChecker() {
  // --- States ---
  const [surahList, setSurahList] = useState<Surah[]>([]);
  const [selectedSurah, setSelectedSurah] = useState<Surah | null>(null);
  const [ayats, setAyats] = useState<Ayat[]>([]);
  const [filteredAyats, setFilteredAyats] = useState<Ayat[]>([]);
  const [range, setRange] = useState<RangeHafalan>({ start: 1, end: 1 });
  const [activeRange, setActiveRange] = useState<RangeHafalan>({
    start: 1,
    end: 1,
    surahName: "",
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  // const [isUploading, setIsUploading] = useState(false);
  const [repeatsUsed, setRepeatsUsed] = useState(0);
  const [ayatTimestamps, setAyatTimestamps] = useState<number[]>([]);
  const recordingStartTimeRef = useRef<number>(0);

  // hint and sound meter
  const [hintsUsed, setHintsUsed] = useState(0);
  const [showHintText, setShowHintText] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0); // Untuk sound meter

  // UI States
  const [searchQuery, setSearchQuery] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isStartOpen, setIsStartOpen] = useState(false);
  const [isEndOpen, setIsEndOpen] = useState(false);
  const [searchStart, setSearchStart] = useState("");
  const [searchEnd, setSearchEnd] = useState("");
  const [showToast, setShowToast] = useState(false);

  // Recording States
  const [isRecording, setIsRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [currentAyatIndex, setCurrentAyatIndex] = useState(0);
  const [transcribedSegments, setTranscribedSegments] = useState<any[]>([]);

  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const audioChunks = useRef<Blob[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null); // Untuk akses stream secara global

  // hint sound meter
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  // --- Effects ---
  useEffect(() => {
    fetch("https://equran.id/api/v2/surat")
      .then((res) => res.json())
      .then((data) => setSurahList(data.data));

    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
        setIsStartOpen(false);
        setIsEndOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      cleanupAudioResources();
    };
  }, []);

  // CLEANUP MIC
  const cleanupAudioResources = () => {
    if (animationFrameRef.current)
      cancelAnimationFrame(animationFrameRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      audioContextRef.current.close();
    }
  };

  // HANDLE REPEAT AYAT
  const handleRepeatAyat = () => {
    setRepeatsUsed((prev) => prev + 1);
    setShowHintText(false);

    const notify = document.createElement("div");
    notify.className =
      "fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-blue-600 text-white px-8 py-4 rounded-3xl shadow-2xl z-[200] font-bold animate-bounce";
    notify.innerText = "🔄 Ulangi bacaan ayat ini...";
    document.body.appendChild(notify);
    setTimeout(() => notify.remove(), 2000);
  };

  // --- Helpers --- CLEAN TEXT ARAB
  const cleanArabic = (text: string) => {
    if (!text) return "";
    return text
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "") // Hapus harakat & Alif kecil
      .replace(/[أإآ]/g, "ا") // Normalisasi Alif
      .replace(/ا/g, "") // HAPUS SEMUA ALIF agar "العالمين" == "العلمين"
      .replace(/[ى]/g, "ي") // Normalisasi Ya
      .replace(/[ة]/g, "ه") // Normalisasi Ta Marbutah
      .replace(/[^\u0621-\u064A]/g, "") // Hapus selain huruf Arab dasar
      .trim();
  };

  // filtered surah
  const filteredSurahList = surahList.filter((s) =>
    s.namaLatin.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  // SELECT SURAH
  const selectSurah = (surah: Surah) => {
    setSearchQuery("");
    setIsDropdownOpen(false);
    setLoading(true);
    fetch(`https://equran.id/api/v2/surat/${surah.nomor}`)
      .then((res) => res.json())
      .then((data) => {
        const fullSurah = data.data;
        setSelectedSurah(fullSurah);
        setAyats(fullSurah.ayat);
        setRange({ start: 1, end: fullSurah.jumlahAyat });
        setFilteredAyats([fullSurah.ayat[0]]);
        setShowResult(false);
        setLoading(false);
      });
  };

  // HANDLE UPDATE RANGE
  const handleUpdateRange = () => {
    if (!selectedSurah) return;
    const newFiltered = ayats.filter(
      (a) => a.nomorAyat >= range.start && a.nomorAyat <= range.end,
    );
    setFilteredAyats(newFiltered);
    setShowResult(false);
    setActiveRange({ ...range, surahName: selectedSurah.namaLatin });
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  // HANDLE HINT
  const handleUseHint = () => {
    if (!showHintText) {
      setHintsUsed((prev) => prev + 1);
      setShowHintText(true);
      // Tampilkan selama 5 detik agar user sempat membaca seluruh ayat
      // setTimeout(() => setShowHintText(false), 5000);
    }
  };

  // START RECORDING
  const startRecording = async () => {
    try {
      // 1. RESET sumber daya lama
      cleanupAudioResources();

      // 2. Minta izin Mic
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // 3. Inisialisasi Audio Context
      const AudioContextClass =
        window.AudioContext || (window as any).webkitAudioContext;
      const audioContext = new AudioContextClass();
      audioContextRef.current = audioContext;

      // --- DI SINI LETAK PERBAIKANNYA ---
      // Pastikan context aktif (penting untuk browser mobile/Chrome)
      if (audioContext.state === "suspended") {
        await audioContext.resume();
      }

      // CATAT WAKTU MULAI SEKARANG (Gunakan currentTime dari context yang baru aktif)
      recordingStartTimeRef.current = audioContext.currentTime;
      setAyatTimestamps([0]);
      // ---------------------------------

      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      // Visualizer level suara
      const updateLevel = () => {
        if (!analyserRef.current) return;
        const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(dataArray);
        const max = Math.max(...Array.from(dataArray));
        setAudioLevel((max / 150) * 100);
        animationFrameRef.current = requestAnimationFrame(updateLevel);
      };
      updateLevel();

      // Inisialisasi Recorder
      mediaRecorder.current = new MediaRecorder(stream);
      audioChunks.current = [];

      // Reset UI States
      setCurrentAyatIndex(0);
      setShowResult(false);
      setHintsUsed(0);
      setRepeatsUsed(0);

      mediaRecorder.current.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunks.current.push(e.data);
      };

      mediaRecorder.current.onstop = async () => {
        const audioBlob = new Blob(audioChunks.current, { type: "audio/webm" });
        await processFullRecording(new File([audioBlob], "recording.webm"));
        cleanupAudioResources();
      };

      mediaRecorder.current.start();
      setIsRecording(true);
    } catch (err) {
      console.error("Mic Error:", err);
      alert("Gagal mengakses mikrofon.");
    }
  };

  // STOP RECORDING
  const stopRecording = () => {
    if (mediaRecorder.current && mediaRecorder.current.state !== "inactive") {
      mediaRecorder.current.stop();
      setIsRecording(false);
    }
  };

  // HANDLE NEXT AYAT
  // Di dalam fungsi handleNextAyat Anda
  const handleNextAyat = () => {
    if (!audioContextRef.current) return;

    // 1. Matikan hint seketika
    setShowHintText(false);

    if (currentAyatIndex < filteredAyats.length - 1) {
      const elapsed =
        audioContextRef.current.currentTime - recordingStartTimeRef.current;

      // 2. Gunakan Functional Update untuk memastikan urutan state
      setAyatTimestamps((prev) => [...prev, elapsed]);

      // 3. Pindahkan index ayat
      setCurrentAyatIndex((prev) => prev + 1);
    } else {
      stopRecording();
    }
  };

  // PROCESS RECORDING
  const processFullRecording = async (file: File) => {
    setLoading(true);
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetch("https://tahfidz-backend-production.up.railway.app/transcribe", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      setTranscribedSegments(data.segments || []);
      setShowResult(true);
    } catch (e) {
      alert("Koneksi ke server backend gagal.");
    } finally {
      setLoading(false);
    }
  };

  // RESULT
  const results: AyatResult[] = useMemo(() => {
    if (!showResult) return [];

    return filteredAyats.map((ayat, index): AyatResult => {
      // 1. Tentukan rentang waktu untuk ayat ini
      const startTime = ayatTimestamps[index] || 0;
      const endTime = ayatTimestamps[index + 1] || 9999; // Jika ayat terakhir, sampai ujung rekaman

      console.log(`--- DEBUG AYAT ${ayat.nomorAyat} ---`);
      console.log(
        `Rentang Waktu: ${startTime.toFixed(2)}s s/d ${endTime.toFixed(2)}s`,
      );
      console.log("Semua Segmen dari Server:", transcribedSegments);

      const ayatSegments = transcribedSegments.filter((seg: any) => {
        const segStart = seg.start || 0;
        const segEnd = seg.end || 0;

        // LOGIKA BARU:
        // Cek apakah ada irisan (overlap) antara waktu segmen suara
        // dengan waktu saat ayat tersebut aktif di layar.
        const isOverlapping =
          (segStart >= startTime - 0.7 && segStart <= endTime + 0.7) || // Segmen mulai saat ayat aktif
          (segEnd >= startTime && segEnd <= endTime) || // Segmen berakhir saat ayat aktif
          (segStart <= startTime && segEnd >= endTime); // Segmen sangat panjang menutupi durasi ayat

        return isOverlapping;
      });

      const ayatTranscribedText = cleanArabic(
        ayatSegments.map((seg: any) => String(seg.text || "")).join(" "),
      );

      const isAnySpeechInThisAyat = ayatTranscribedText.length > 0;
      const wordsArray = ayat.teksArab.split(/\s+/);

      const validatedWords: ValidatedWord[] = wordsArray.map((word) => {
        const cleanWord = cleanArabic(word);
        // Ambil semua teks yang terekam SEPANJANG rekaman untuk dicek jika per ayat gagal
        const allText = cleanArabic(
          transcribedSegments.map((s) => s.text).join(""),
        );
        const perAyatText = cleanArabic(ayatTranscribedText);

        // Cek di segmen ayat ini dulu, jika tidak ada, cek di seluruh rekaman
        // (untuk mengantisipasi user telat klik tombol Next)
        const isWordFound =
          perAyatText.includes(cleanWord) ||
          (isAnySpeechInThisAyat && allText.includes(cleanWord));

        const characters = Array.from(word);
        const validatedChars: ValidatedCharacter[] = characters.map((char) => {
          const cleanChar = cleanArabic(char);
          if (!isWordFound) return { text: char, isCorrect: false };
          if (cleanChar === "") return { text: char, isCorrect: true };
          return { text: char, isCorrect: true }; // Jika kata ketemu, anggap karakter benar
        });

        return {
          fullWord: word,
          text: word,
          isCorrect: isWordFound,
          isWordCorrect: isWordFound,
          characters: validatedChars,
        };
      });

      return {
        nomorAyat: ayat.nomorAyat,
        words: validatedWords,
      };
    });
    // Tambahkan ayatTimestamps ke dalam dependency array
  }, [showResult, transcribedSegments, filteredAyats, ayatTimestamps]);

  // SCORED DATA
  const scoreData = useMemo(() => {
    let total = 0,
      correct = 0;
    results.forEach((a) =>
      a.words.forEach((w) => {
        total++;
        if (w.isCorrect) correct++;
      }),
    );
    return {
      percentage: total > 0 ? Math.round((correct / total) * 100) : 0,
      correct,
      total,
    };
  }, [results]);

  return (
    <div
      className="min-h-screen bg-slate-50 p-4 md:p-8 flex flex-col items-center font-sans bg-cover bg-center bg-no-repeat relative"
      style={{
        backgroundImage: `linear-gradient(rgba(248, 250, 252, 0.5), rgba(248, 250, 252, 0.5)), url('/bg-tahfidz.jpg')`,
        backgroundAttachment: "fixed", // Membuat background tetap diam saat di-scroll
      }}
    >
      {/* Toast Notification */}
      <div
        className={`fixed top-8 z-[100] transform transition-all duration-500 bg-slate-900 text-white px-6 py-3 rounded-2xl shadow-2xl ${showToast ? "translate-y-0 opacity-100" : "-translate-y-24 opacity-0"}`}
      >
        <span className="text-sm font-bold">Rentang Hafalan Diperbarui!</span>
      </div>

      <div className="max-w-4xl w-full bg-white rounded-[2.5rem] shadow-2xl p-6 md:p-12 border border-slate-100">
        <h1 className="text-3xl font-bold text-center mb-10 text-slate-800 tracking-tight">
          Quran Memorization Tester
        </h1>

        {/* --- Selection Section --- */}
        <div
          className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-10 bg-slate-50 p-6 rounded-3xl border border-slate-100"
          ref={dropdownRef}
        >
          {/* Custom Searchable Surah */}
          <div className="md:col-span-2 relative">
            <label className="text-[13px] font-bold text-slate-500 uppercase tracking-[0.1em] ml-1 mb-2 block">
              Pilih Surah
            </label>
            <div
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="w-full p-3.5 rounded-2xl bg-white border border-slate-200 shadow-sm cursor-pointer flex justify-between items-center font-semibold text-slate-700 hover:border-blue-400 transition-all"
            >
              <span className="truncate">
                {selectedSurah
                  ? `${selectedSurah.nomor}. ${selectedSurah.namaLatin}`
                  : "-- Pilih Surah --"}
              </span>
              <span
                className={`transition-transform ${isDropdownOpen ? "rotate-180" : ""}`}
              >
                ▼
              </span>
            </div>
            {isDropdownOpen && (
              <div className="absolute z-50 w-full mt-3 bg-white border border-slate-200 shadow-2xl rounded-2xl overflow-hidden animate-in fade-in slide-in-from-top-2">
                <div className="p-3 border-b bg-slate-50">
                  <input
                    type="text"
                    autoFocus
                    placeholder="Cari surah..."
                    className="w-full p-2.5 text-sm rounded-xl border border-slate-200 outline-none"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {filteredSurahList.map((s) => (
                    <div
                      key={s.nomor}
                      onClick={() => selectSurah(s)}
                      className="p-4 hover:bg-blue-50 cursor-pointer text-sm font-medium text-slate-600 border-b border-slate-50 last:border-none flex justify-between"
                    >
                      <span>
                        {s.nomor}. {s.namaLatin}
                      </span>
                      <span className="text-[10px] font-bold bg-slate-100 px-2 py-1 rounded text-slate-400">
                        {s.jumlahAyat} Ayat
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <DropdownAyat
            label="Dari"
            value={range.start}
            ayats={ayats}
            isOpen={isStartOpen}
            onToggle={() => setIsStartOpen(!isStartOpen)}
            onSelect={(val) => {
              setRange({ start: val, end: Math.max(val, range.end) });
              setIsStartOpen(false);
            }}
            searchQuery={searchStart}
            setSearchQuery={setSearchStart}
            disabled={!selectedSurah}
          />

          <DropdownAyat
            label="Sampai"
            value={range.end}
            ayats={ayats.filter((a) => a.nomorAyat >= range.start)}
            isOpen={isEndOpen}
            onToggle={() => setIsEndOpen(!isEndOpen)}
            onSelect={(val) => {
              setRange({ ...range, end: val });
              setIsEndOpen(false);
            }}
            searchQuery={searchEnd}
            setSearchQuery={setSearchEnd}
            disabled={!selectedSurah}
          />

          <button
            onClick={handleUpdateRange}
            className={`md:col-span-4 py-4 rounded-2xl font-bold transition-all flex items-center justify-center gap-2 shadow-md ${selectedSurah && (range.start !== activeRange.start || range.end !== activeRange.end) ? "bg-blue-600 text-white ring-4 ring-blue-100 scale-[1.02]" : "bg-slate-800 text-white"}`}
          >
            {" "}
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className={`h-5 w-5 ${selectedSurah && (range.start !== activeRange.start || range.end !== activeRange.end) ? "animate-spin-slow" : ""}`}
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z"
                clipRule="evenodd"
              />
            </svg>
            Update Rentang Hafalan
          </button>
        </div>

        {/* --- Recorder Section --- */}
        <div className="flex flex-col items-center gap-8 mb-16">
          {loading ? (
            <div className="flex flex-col items-center animate-pulse">
              <div className="w-44 h-44 bg-slate-100 rounded-full border-4 border-t-blue-500 animate-spin"></div>
              <p className="mt-6 font-bold text-slate-400 italic">
                Menganalisis Suara...
              </p>
            </div>
          ) : isRecording ? (
            <div className="flex flex-col items-center gap-8 w-full">
              {/* Visual Sound Meter (Lingkaran Denyut Suara) */}
              <div className="relative flex items-center justify-center">
                {/* Lingkaran Luar (Glow Ring) */}
                <div
                  className="absolute rounded-full bg-blue-500/10 border border-blue-200/20 transition-all duration-75"
                  style={{
                    // Menggunakan satu variabel agar lebar & tinggi selalu sama (tetap bulat)
                    width: `${280 + audioLevel}px`,
                    height: `${280 + audioLevel}px`,
                    opacity: audioLevel > 5 ? 1 : 0.3,
                  }}
                ></div>

                {/* Lingkaran Utama (Pusat Angka) */}
                <div className="relative z-10 flex flex-col justify-center items-center bg-white rounded-full border-2 border-blue-100 shadow-2xl w-[250px] h-[250px] transition-all duration-500">
                  <p className="text-[12px] font-bold text-blue-400 uppercase tracking-[0.1em] mb-2">
                    Ayat:
                  </p>

                  <p
                    className={`font-black text-blue-900 transition-all duration-500 ${showHintText ? "text-6xl" : "text-8xl"}`}
                  >
                    {filteredAyats[currentAyatIndex]?.nomorAyat}
                  </p>
                </div>
              </div>

              {/* Box Teks Hint (Dipisah dari lingkaran agar tidak merusak bentuk bulat) */}
              {showHintText && (
                <div
                  key={currentAyatIndex} // <--- Tambahkan ini
                  className="animate-in fade-in duration-300 ..."
                >
                  <div
                    className={`transition-all duration-700 ease-in-out overflow-hidden mt-6 ${showHintText ? "max-h-[500px] opacity-100" : "max-h-0 opacity-0"}`}
                  >
                    <div className="bg-white/80 backdrop-blur-sm p-6 rounded-[2rem] border border-blue-50 shadow-lg text-center max-w-lg">
                      <p
                        className="text-3xl leading-relaxed font-arabic text-blue-600 font-bold"
                        dir="rtl"
                      >
                        {filteredAyats[currentAyatIndex]?.teksArab}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Controls */}
              <div className="flex items-center gap-10">
                {/* Tombol Repeat (🔄) - DI SEBELAH KIRI */}
                <button
                  onClick={handleRepeatAyat}
                  className="group flex flex-col items-center gap-2 transition-all active:scale-90"
                >
                  <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center hover:bg-blue-200 transition-all shadow-lg shadow-blue-100 text-2xl border-2 border-blue-200">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-8 w-8"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                      />
                    </svg>
                  </div>
                  <span className="text-[10px] font-black text-blue-600 uppercase tracking-tighter">
                    Ulang Ayat
                  </span>
                </button>

                {/* Tombol Next Utama */}
                <button
                  onClick={() => {
                    // 1. Matikan hint terlebih dahulu
                    setShowHintText(false);

                    // 2. Berikan sedikit jeda (optional) atau pastikan urutan eksekusi
                    // Menggunakan setTimeout 0 memastikan state reset masuk ke antrean
                    // sebelum UI render ulang untuk index berikutnya.
                    setTimeout(() => {
                      handleNextAyat();
                    }, 0);
                  }}
                  className="w-36 h-36 bg-green-500 rounded-full text-white text-6xl font-bold shadow-2xl shadow-green-200 hover:bg-green-600 transition-all flex items-center justify-center border-[10px] border-green-50 active:scale-95"
                >
                  {currentAyatIndex === filteredAyats.length - 1 ? "✔" : "»"}
                </button>

                {/* Tombol Hint (💡) - DI SEBELAH KANAN */}
                <button
                  onClick={handleUseHint}
                  className={`group flex flex-col items-center gap-2 transition-all ${showHintText ? "opacity-30 scale-90" : "opacity-100"}`}
                  disabled={showHintText}
                >
                  <div className="w-16 h-16 bg-amber-400 text-white rounded-full flex items-center justify-center hover:bg-amber-500 transition-all shadow-lg shadow-amber-200 text-2xl">
                    💡
                  </div>
                  <span className="text-[10px] font-black text-amber-600 uppercase tracking-tighter">
                    Bantuan
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-4">
              <button
                onClick={startRecording}
                // Tombol di-disable jika surah belum dipilih ATAU activeRange belum di-set melalui tombol update
                disabled={!selectedSurah || !activeRange.surahName}
                className={`w-48 h-48 text-lg rounded-full font-bold shadow-xl transition-all border-[10px] 
          ${
            !selectedSurah || !activeRange.surahName
              ? "bg-slate-200 text-slate-400 border-slate-100 cursor-not-allowed"
              : "bg-blue-600 text-white border-blue-50 hover:scale-105 active:scale-95"
          }`}
              >
                <span className="flex flex-col items-center justify-center gap-2">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`w-10 h-10 transition-transform ${!selectedSurah || !activeRange.surahName ? "" : "group-hover:scale-110"}`}
                  >
                    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" x2="12" y1="19" y2="22" />
                  </svg>
                  {showResult ? "ULANGI TEST" : "MULAI REKAM"}
                </span>
              </button>

              {/* Pesan bantuan jika tombol disabled */}
              {(!selectedSurah || !activeRange.surahName) && (
                <p className="text-xs font-medium text-slate-400 animate-bounce">
                  Pilih surah & klik Update Rentang untuk memulai
                </p>
              )}
            </div>
          )}

          {/* Status info saat siap rekam */}
          {!isRecording && !loading && activeRange.surahName && (
            <div className="mb-4 animate-in zoom-in duration-300">
              <div className="flex items-center gap-2 bg-blue-50 border border-blue-100 px-4 py-2 rounded-2xl">
                <span className="flex h-2 w-2 rounded-full bg-blue-500 animate-pulse"></span>
                <p className="text-sm font-bold text-blue-900">
                  Menguji: {activeRange.surahName} (Ayat {activeRange.start} -{" "}
                  {activeRange.end})
                </p>
              </div>
            </div>
          )}
        </div>

        {/* --- Result Section --- */}
        {showResult && (
          <div className="animate-in fade-in slide-in-from-bottom-10 duration-1000">
            {/* --- SCORE BOARD UTAMA --- */}
            <div
              className=" rounded-[3rem] p-12 text-white text-center mb-12 shadow-2xl relative overflow-hidden bg-cover bg-center bg-no-repeat"
              style={{
                backgroundImage: `linear-gradient(rgba(18, 28, 53, .95), rgba(70, 129, 155, .3)), url('/bg dot.png')`,
                // backgroundAttachment: "fixed", // Membuat background tetap diam saat di-scroll
              }}
            >
              {/* <div className="absolute -top-10 -right-10 opacity-10 font-bold text-[10rem] leading-none">
                {scoreData.percentage}%
              </div> */}
              <div className="relative z-10">
                <div className="text-md font-bold opacity-85 uppercase tracking-[0.4em] mb-4">
                  Accuracy Score
                </div>
                <div className="inline-block px-4 py-1.5 rounded-full bg-white/10 border border-white/10 mb-4">
                  <span className="text-[13px] font-semibold text-white tracking-widest uppercase">
                    {activeRange.surahName} : Ayat {activeRange.start} -{" "}
                    {activeRange.end}
                  </span>
                </div>

                <div className="text-8xl md:text-9xl font-bold my-4">
                  <span className="tracking-tighter mr-2">
                    {scoreData.percentage}
                  </span>
                  %
                </div>

                {/* Statistik Kata & Durasi */}
                <div className="flex justify-center flex-wrap gap-3 mt-8">
                  <span className="bg-green-400/10 px-6 py-2 rounded-full text-sm font-bold border border-green-500/50 text-green-400">
                    {scoreData.correct} / {scoreData.total} Kata Benar
                  </span>
                </div>

                {/* Statistik Bantuan */}
                <div className="flex justify-center flex-wrap gap-3 mt-4 opacity-80">
                  <div
                    className={`flex justify-center items-center px-5 py-1.5 rounded-full text-[13px] tracking-wider font-semibold border ${hintsUsed > 0 ? "border-amber-500/50 text-amber-400 bg-amber-400/10" : "border-white/10 text-slate-500"}`}
                  >
                    💡HINT: {hintsUsed}
                  </div>
                  <div
                    className={`flex justify-center items-center px-5 py-1.5 rounded-full text-[13px] tracking-wider font-semibold border ${repeatsUsed > 0 ? "border-blue-500/50 text-blue-300 bg-blue-500/10" : "border-white/10 text-slate-500"}`}
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-4 w-4 mr-1"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                      />
                    </svg>
                    REPEAT: {repeatsUsed}
                  </div>
                </div>
              </div>
            </div>

            {/* --- DAFTAR AYAT (SCROLL) --- */}
            <div
              className="space-y-6 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar p-2"
              dir="rtl"
            >
              {results.map((ayat) => {
                const totalWords = ayat.words.length;
                const correctWords = ayat.words.filter(
                  (w) => w.isWordCorrect,
                ).length;
                const isSempurna = correctWords === totalWords;
                const isKurang = correctWords > 0 && correctWords < totalWords;

                return (
                  <div
                    key={ayat.nomorAyat}
                    className="bg-white p-8 md:p-10 rounded-[2.5rem] border border-slate-100 shadow-sm relative group hover:border-blue-200 transition-all overflow-hidden"
                  >
                    {/* Bar Samping Berwarna */}
                    <div
                      className={`absolute top-0 right-0 bottom-0 w-1.5 transition-all duration-300 ${
                        isSempurna
                          ? "bg-green-500"
                          : isKurang
                            ? "bg-orange-500"
                            : "bg-red-500"
                      }`}
                    ></div>

                    <div
                      className="mb-6 text-right border-b border-slate-50 pb-4 flex justify-between items-center"
                      dir="ltr"
                    >
                      <div className="flex items-center gap-3">
                        {isSempurna ? (
                          <span className="text-[10px] bg-green-100 text-green-600 px-3 py-1 rounded-full font-bold uppercase tracking-tight">
                            Sempurna
                          </span>
                        ) : (
                          <span
                            className={`text-[10px] px-3 py-1 rounded-full font-bold uppercase tracking-tight ${
                              isKurang
                                ? "bg-orange-100 text-orange-600"
                                : "bg-red-100 text-red-600"
                            }`}
                          >
                            {isKurang ? "Perlu Kelancaran" : "Belum Terdeteksi"}
                          </span>
                        )}
                        <span className="text-[10px] font-bold text-slate-400">
                          {correctWords} / {totalWords} KATA
                        </span>
                      </div>
                      <span className="text-xs font-bold text-slate-800 bg-slate-100 px-3 py-1 rounded-lg">
                        Ayat {ayat.nomorAyat}
                      </span>
                    </div>

                    <p
                      className="text-xl md:text-4xl md:leading-[4.5rem] leading-[2.5rem] text-right font-arabic"
                      dir="rtl"
                    >
                      {ayat.words.map((word, wIdx) => (
                        <span key={wIdx} className="inline-block ml-3">
                          {word.characters.map((char, cIdx) => (
                            <span
                              key={cIdx}
                              className={
                                char.isCorrect
                                  ? "text-slate-800"
                                  : "text-red-500 font-bold border-b-2 border-red-200"
                              }
                            >
                              {char.text}
                            </span>
                          ))}
                        </span>
                      ))}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
