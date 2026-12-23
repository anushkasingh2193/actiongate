import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const passwordHash = await bcrypt.hash("demo1234", 12);
const user = await prisma.user.upsert({
  where: { email: "demo@actiongate.local" },
  update: {},
  create: { name: "Demo Operator", email: "demo@actiongate.local", passwordHash, role: "operator" },
});
await prisma.policy.deleteMany({ where: { userId: user.id } });
await prisma.policy.create({ data: {
  userId: user.id, maxSingleSpend: 450, maxSessionSpend: 500, maxEmailsPerMin: 3,
  blockedDomains: ["xyz.com", "evil.example"], sensitiveFiles: ["PAN.pdf", ".env"], requireApprovalTools: ["wallet.transfer", "email.send"],
} });
console.log(`Seeded ${user.email}`);
await prisma.$disconnect();
