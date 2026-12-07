process.env.NODE_ENV ??= 'test';
process.env.DATABASE_URL ??= 'postgresql://f2:f2@localhost:5432/f2';
process.env.JWT_ACCESS_SECRET ??= 'test-secret-at-least-32-characters-long';
process.env.CLINIC_NAME ??= 'Test Clinic';
process.env.CLINIC_PHONE ??= '+998901234567';
// E2E ilovasi lokal .env yoki CI tokeni bilan haqiqiy bot pollingini boshlamasin.
process.env.TELEGRAM_BOT_TOKEN = '';
