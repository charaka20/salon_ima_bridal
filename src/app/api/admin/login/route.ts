import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  createSessionToken,
  SESSION_COOKIE_OPTIONS,
  verifyPassword,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import { checkRateLimit, getClientIp, sanitizeText } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`admin-login:${ip}`, 10, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many login attempts. Please wait ${rate.retryAfterSeconds} seconds.`,
        },
        { status: 429 }
      );
    }

    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };
    const email = sanitizeText(body.email, 160).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const db = getDb();
    const admin = db
      .prepare("SELECT id, email, name, password_hash, role FROM admins WHERE email = ?")
      .get(email) as
      | {
          id: number;
          email: string;
          name: string;
          password_hash: string;
          role: string;
        }
      | undefined;

    if (!admin || !verifyPassword(password, admin.password_hash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const token = createSessionToken({
      adminId: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
    });

    const response = NextResponse.json({
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
      },
    });
    response.cookies.set(ADMIN_COOKIE_NAME, token, SESSION_COOKIE_OPTIONS);
    return response;
  } catch (error) {
    console.error("POST /api/admin/login error:", error);
    return NextResponse.json(
      { error: "Unable to sign in right now." },
      { status: 500 }
    );
  }
}
