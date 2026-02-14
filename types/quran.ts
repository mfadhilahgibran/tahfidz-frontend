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