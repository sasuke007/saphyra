import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import type { User } from "@prisma/client";

/**
 * Single-operator model: there is exactly one user, identified by OPERATOR_EMAIL.
 * Returns it, creating it if missing. Threading `user.id` everywhere keeps the
 * schema multi-user-ready so real auth can drop in later.
 */
export async function getCurrentUser(): Promise<User> {
  const email = env.OPERATOR_EMAIL;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing;
  return prisma.user.create({
    data: { email, timezone: env.APP_TIMEZONE },
  });
}
