import Fastify from 'fastify';

/**
 * Document worker: consumes pgmq jobs ({type, school_id, ref_id, version})
 * and renders report cards, receipts, payslips, statements, broadsheets and
 * Excel exports with @react-pdf/renderer and ExcelJS.
 *
 * Runs outside Supabase Edge Functions because PDF generation is CPU/memory
 * heavy. Authenticated by WORKER_SHARED_SECRET.
 */
const app = Fastify({ logger: true });

app.get('/health', async () => ({ ok: true }));

// TODO(Phase 3): pgmq consumer loop, report_card_payload view reads,
// @react-pdf/renderer templates, storage upload, dead-letter handling.

const port = Number(process.env.PORT ?? 3100);
app.listen({ port, host: '0.0.0.0' }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
