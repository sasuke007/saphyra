import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getTopic } from "@/lib/topics/data";

export const runtime = "nodejs";

const updateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  toneHint: z.string().trim().max(500).nullable().optional(),
  styleExamples: z.array(z.string().trim().min(1)).max(5).optional(),
});

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const user = await getCurrentUser();
  const { id } = await params;
  const topic = await getTopic(user.id, id);
  if (!topic) {
    return NextResponse.json({ error: "Topic not found." }, { status: 404 });
  }
  return NextResponse.json({ topic });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const user = await getCurrentUser();
  const { id } = await params;

  const existing = await getTopic(user.id, id);
  if (!existing) {
    return NextResponse.json({ error: "Topic not found." }, { status: 404 });
  }

  let body: z.infer<typeof updateSchema>;
  try {
    body = updateSchema.parse(await req.json());
  } catch (e) {
    const message =
      e instanceof z.ZodError ? e.issues[0]?.message : "Invalid request.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    const topic = await prisma.$transaction(async (tx) => {
      if (body.styleExamples) {
        await tx.styleSample.deleteMany({ where: { topicId: id } });
      }
      return tx.topic.update({
        where: { id },
        data: {
          name: body.name,
          toneHint:
            body.toneHint === undefined ? undefined : body.toneHint || null,
          styles: body.styleExamples
            ? { create: body.styleExamples.map((text) => ({ text })) }
            : undefined,
        },
        include: { styles: true, _count: { select: { recordings: true } } },
      });
    });
    return NextResponse.json({ topic });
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
    console.error("[topics PATCH]", e);
    return NextResponse.json(
      { error: "Couldn't update topic." },
      { status: 500 },
    );
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const user = await getCurrentUser();
  const { id } = await params;

  const existing = await getTopic(user.id, id);
  if (!existing) {
    return NextResponse.json({ error: "Topic not found." }, { status: 404 });
  }

  try {
    await prisma.topic.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2003"
    ) {
      return NextResponse.json(
        {
          error:
            "This topic has recordings and can't be deleted. Remove them first.",
        },
        { status: 409 },
      );
    }
    console.error("[topics DELETE]", e);
    return NextResponse.json(
      { error: "Couldn't delete topic." },
      { status: 500 },
    );
  }
}
