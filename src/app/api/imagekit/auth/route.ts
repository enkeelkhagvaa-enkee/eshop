import { getUploadAuthParams } from "@imagekit/next/server";
import { getUser } from "@/lib/auth/server";

// Signs one browser → ImageKit upload (each token works once). Admin only: the params let anyone upload to the account.
export async function GET() {
  const user = await getUser();
  if (user?.role !== "admin") return Response.json({ error: "Forbidden" }, { status: 403 });
  return Response.json(
    getUploadAuthParams({ privateKey: process.env.IMAGEKIT_PRIVATE_KEY!, publicKey: process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY! }),
  );
}
