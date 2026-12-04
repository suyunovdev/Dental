import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { parseCliArgs, runImport, type ImportPrismaClient } from './import-lib.js';

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL muhit o\'zgaruvchisi berilmagan');
  }

  const pool = new pg.Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    await prisma.$connect();
    const summary = await runImport({
      type: args.type,
      filePath: args.file,
      dryRun: args.dryRun,
      errorsFile: args.errorsFile,
      prisma: prisma as unknown as ImportPrismaClient,
    });

    console.log(
      `Import yakunlandi (${summary.type}${summary.dryRun ? ', DRY-RUN' : ''}): jami=${summary.totalRows}, yangi=${summary.newCount}, mavjud=${summary.existingCount}, xato=${summary.errorCount}`,
    );

    if (summary.errorsFile) {
      console.log(`Rad etilgan qatorlar yozildi: ${summary.errorsFile}`);
    }

    if (summary.credentials.length > 0) {
      console.log('\nVaqtinchalik parollar (faqat bir marta ko\'rsatiladi, faylga yozilmaydi):');
      for (const cred of summary.credentials) {
        console.log(`  ${cred.username} -> ${cred.tempPassword}`);
      }
    }
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

void main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
