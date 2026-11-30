// Selfie → vierkant uit het midden, 384×384, JPEG (kwaliteit 0,8; doel ≤ 40 kB, harde grens server 60 kB).
// Kale versie; voorbeeld met "Gebruik"/"Opnieuw" en het monogram volgen in de schermen.
export async function makeSelfieJpeg(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 384;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 384, 384);
  for (const q of [0.8, 0.7, 0.6, 0.5]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (blob && blob.size <= 40_000) return blob;
    if (blob && q === 0.5) return blob;
  }
  throw new Error("Foto maken lukte niet");
}

export async function uploadSelfie(code: string, playerId: string, token: string, jpeg: Blob) {
  const res = await fetch(`/foto/${code}/${playerId}`, {
    method: "PUT",
    headers: { "content-type": "image/jpeg", authorization: `Bearer ${token}` },
    body: jpeg,
  });
  if (!res.ok) throw new Error(((await res.json()) as { error?: string }).error ?? "Upload mislukt");
}

export const photoUrl = (code: string, playerId: string, version: number) => `/foto/${code}/${playerId}?v=${version}`;

/** Initialen voor het monogram (terugval zonder foto). */
export const monogram = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
