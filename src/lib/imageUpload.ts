import { supabase } from "@/lib/supabase";

/**
 * Redimensiona e comprime uma imagem no navegador (máx. 600px, JPEG 82%)
 * para garantir carregamento rápido no celular e compatibilidade com Storage/DB.
 */
export async function compressImageFile(file: File): Promise<{
  blob: Blob;
  dataUrl: string;
}> {
  const imageBitmap = await createImageBitmap(file);
  const maxDim = 600;
  const scale = Math.min(
    1,
    maxDim / Math.max(imageBitmap.width, imageBitmap.height)
  );
  const width = Math.max(1, Math.round(imageBitmap.width * scale));
  const height = Math.max(1, Math.round(imageBitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Não foi possível processar a imagem.");
  }

  ctx.drawImage(imageBitmap, 0, 0, width, height);
  imageBitmap.close();

  const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Falha ao comprimir foto."))),
      "image/jpeg",
      0.82
    );
  });

  return { blob, dataUrl };
}

/**
 * Envia a foto para o bucket 'menu-images' do Supabase Storage (se disponível)
 * ou retorna a imagem comprimida em Data URL para salvar direto no produto.
 */
export async function uploadMenuImage(file: File): Promise<string> {
  const { blob, dataUrl } = await compressImageFile(file);

  if (supabase) {
    try {
      const fileName = `item-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}.jpg`;

      const { error } = await supabase.storage
        .from("menu-images")
        .upload(fileName, blob, {
          contentType: "image/jpeg",
          upsert: true,
        });

      if (!error) {
        const { data } = supabase.storage
          .from("menu-images")
          .getPublicUrl(fileName);
        if (data?.publicUrl) {
          return data.publicUrl;
        }
      }
    } catch {
      // Fallback para Data URL comprimida caso o bucket ainda não exista
    }
  }

  return dataUrl;
}
