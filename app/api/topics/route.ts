import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { listTopics } from "@/lib/topics/data";

export const runtime = "nodejs";

const createSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(80),
  toneHint: z.string().trim().max(500).nullable().optional(),
  styleExamples: z.array(z.string().trim().min(1)).max(5).default([]),
});

export async function GET() {
  const user = await getCurrentUser();
  const topics = await listTopics(user.id);
  return NextResponse.json({ topics });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  let body: z.infer<typeof createSchema>;
  try {
    body = createSchema.parse(await req.json());
  } catch (e) {
    const message =
      e instanceof z.ZodError ? e.issues[0]?.message : "Invalid request.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    const topic = await prisma.topic.create({
      data: {
        userId: user.id,
        name: body.name,
        toneHint: body.toneHint || null,
        styles: body.styleExamples.length
          ? { create: body.styleExamples.map((text) => ({ text })) }
          : undefined,
      },
      include: { styles: true, _count: { select: { recordings: true } } },
    });
    return NextResponse.json({ topic }, { status: 201 });
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "A topic with that name already exists." },
        { status: 409 },
      );
    }
    console.error("[topics POST]", e);
    return NextResponse.json(
      { error: "Couldn't create topic." },
      { status: 500 },
    );
  }
}
