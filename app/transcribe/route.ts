import { NextResponse } from "next/server";
import OpenAI from "openai";
import fs from "fs";
import path from "path";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(req: Request) {
  const formData = await req.formData();
  const audioFile = formData.get("audio") as Blob;

  if (!audioFile) {
    return NextResponse.json({ error: "No audio" }, { status: 400 });
  }

  // Simpan sementara
  const buffer = Buffer.from(await audioFile.arrayBuffer());
  const tempPath = path.join("/tmp", `audio-${Date.now()}.webm`);
  fs.writeFileSync(tempPath, buffer);

  // Kirim ke Whisper
  const transcription = await openai.audio.transcriptions.create({
    file: fs.createReadStream(tempPath),
    model: "gpt-4o-transcribe", // whisper terbaru
    language: "ar",
  });

  fs.unlinkSync(tempPath);

  return NextResponse.json({
    text: transcription.text,
  });
}
