import { PrismaClient } from "@prisma/client";
import { DEFAULT_TOPICS } from "../lib/topics/defaults";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.OPERATOR_EMAIL || "operator@speak-to-post.local";
  const timezone = process.env.APP_TIMEZONE || "America/New_York";

  const user = await prisma.user.upsert({
    where: { email },
    update: { timezone },
    create: { email, timezone },
  });

  for (const t of DEFAULT_TOPICS) {
    await prisma.topic.upsert({
      where: { userId_name: { userId: user.id, name: t.name } },
      update: { toneHint: t.toneHint },
      create: {
        userId: user.id,
        name: t.name,
        toneHint: t.toneHint,
        styles: t.styleExamples?.length
          ? { create: t.styleExamples.map((text) => ({ text })) }
          : undefined,
      },
    });
  }

  console.log(
    `Seeded operator ${email} with ${DEFAULT_TOPICS.length} topics.`,
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
