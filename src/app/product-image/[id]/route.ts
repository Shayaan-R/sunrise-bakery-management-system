// Module owner: Ismail Firushan Mohamed (25050143). Practice project, written with AI assistance.
import { prisma } from "@/lib/db";

/** Serves a product photo. The address carries the photo's update time, so it can be cached for a long time. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const image = await prisma.productImage.findUnique({ where: { productId: Number((await params).id) || 0 } });
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(image.data), {
    headers: { "Content-Type": image.mimeType, "Cache-Control": "private, max-age=31536000, immutable" },
  });
}
