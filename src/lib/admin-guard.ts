import { NextResponse } from "next/server";
import { type AdminSessionPayload, getAuthenticatedAdmin } from "./auth";

export async function requireAdmin(): Promise<
  | { admin: AdminSessionPayload; errorResponse?: never }
  | { admin?: never; errorResponse: NextResponse }
> {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return {
      errorResponse: NextResponse.json(
        { error: "Unauthorized. Please sign in as salon owner." },
        { status: 401 }
      ),
    };
  }
  return { admin };
}
