import fs from 'node:fs/promises';
import { Router } from 'express';
import { config } from '../../config.js';
import { healthCheck, many, one, q } from '../../db/pool.js';
import { asyncHandler, listBody, pagination } from '../../lib/http.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { ulid } from '../../lib/ids.js';
import { writeAuditStandalone } from '../../lib/audit.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { jobStats, listJobs, retryJob } from '../jobs/service.js';
import { businessScopeSql } from '../businesses/access.js';

const router = Router();
router.use(requireAuth);

async function storageBytes() {
  try {
    const entries = await fs.readdir(config.storageDir, { recursive: true, withFileTypes: true });
    let total = 0;
    for (const entry of entries) {
      if (entry.isFile()) {
        try {
          const stat = await fs.stat(`${entry.path}/${entry.name}`);
          total += stat.size;
        } catch {
          /* file removed during scan */
        }
      }
    }
    return total;
  } catch {
    return 0;
  }
}

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const scope = businessScopeSql(req.auth);
    const [businesses, documents, invoices, transactions, pendingJobs, trustRecords, unmatched] = await Promise.all([
      one(`SELECT COUNT(*) AS total FROM businesses b WHERE ${scope.sql}`, scope.params),
      one(
        `SELECT COUNT(*) AS total FROM documents d JOIN businesses b ON b.id = d.business_id WHERE ${scope.sql}`,
        scope.params,
      ),
      one(
        `SELECT COUNT(*) AS total, COALESCE(SUM(i.total_amount),0) AS value FROM invoices i JOIN businesses b ON b.id = i.business_id WHERE ${scope.sql}`,
        scope.params,
      ),
      one(
        `SELECT COUNT(*) AS total FROM transactions t JOIN businesses b ON b.id = t.business_id WHERE ${scope.sql}`,
        scope.params,
      ),
      one("SELECT COUNT(*) AS total FROM processing_jobs WHERE org_id = ? AND status IN ('queued','running')", [req.auth.org.id]),
      one(
        `SELECT COUNT(*) AS total FROM trust_records tr JOIN businesses b ON b.id = tr.business_id WHERE ${scope.sql}`,
        scope.params,
      ),
      one(
        `SELECT COUNT(*) AS total FROM reconciliation_matches m JOIN reconciliations r ON r.id = m.reconciliation_id
           JOIN businesses b ON b.id = r.business_id WHERE ${scope.sql} AND m.status = 'suggested'`,
        scope.params,
      ),
    ]);

    const verificationBreakdown = await many(
      `SELECT b.verification_status AS status, COUNT(*) AS count FROM businesses b WHERE ${scope.sql} GROUP BY b.verification_status`,
      scope.params,
    );
    const invoiceBreakdown = await many(
      `SELECT i.verification_status AS status, COUNT(*) AS count, COALESCE(SUM(i.total_amount),0) AS value
         FROM invoices i JOIN businesses b ON b.id = i.business_id WHERE ${scope.sql} GROUP BY i.verification_status`,
      scope.params,
    );
    const countryBreakdown = await many(
      `SELECT b.country_code AS country, COUNT(*) AS count FROM businesses b WHERE ${scope.sql} GROUP BY b.country_code ORDER BY count DESC`,
      scope.params,
    );
    const recentActivity = await many(
      `SELECT action, entity_type, entity_id, actor_type, actor_label, created_at FROM audit_logs
        WHERE org_id = ? ORDER BY seq DESC LIMIT 12`,
      [req.auth.org.id],
    );
    const recentInvoices = await many(
      `SELECT i.id, i.invoice_number, i.total_amount, i.currency_code, i.verification_status, i.issue_date, b.legal_name
         FROM invoices i JOIN businesses b ON b.id = i.business_id WHERE ${scope.sql}
        ORDER BY i.created_at DESC LIMIT 8`,
      scope.params,
    );

    res.json({
      data: {
        counts: {
          businesses: Number(businesses.total),
          documents: Number(documents.total),
          invoices: Number(invoices.total),
          invoice_value: Number(invoices.value),
          transactions: Number(transactions.total),
          trust_records: Number(trustRecords.total),
          pending_jobs: Number(pendingJobs.total),
          pending_matches: Number(unmatched.total),
        },
        verification_breakdown: verificationBreakdown.map((r) => ({ ...r, count: Number(r.count) })),
        invoice_breakdown: invoiceBreakdown.map((r) => ({ ...r, count: Number(r.count), value: Number(r.value) })),
        country_breakdown: countryBreakdown.map((r) => ({ ...r, count: Number(r.count) })),
        recent_activity: recentActivity,
        recent_invoices: recentInvoices,
      },
    });
  }),
);

router.get(
  '/health',
  asyncHandler(async (_req, res) => {
    const started = Date.now();
    let db = { ok: false };
    let dbError = null;
    try {
      db = await healthCheck();
    } catch (error) {
      dbError = error.message;
    }
    const stats = await jobStats();
    const failed = await one("SELECT COUNT(*) AS c FROM processing_jobs WHERE status = 'failed'");
    res.json({
      data: {
        status: db.ok ? 'operational' : 'degraded',
        version: config.version,
        environment: config.env,
        uptime_seconds: Math.round(process.uptime()),
        database: { connected: db.ok, latency_ms: Date.now() - started, error: dbError },
        storage: { bytes: await storageBytes(), path: config.storageDir },
        jobs: { ...stats, failed_total: Number(failed.c) },
        integrations_live: Number((await one("SELECT COUNT(*) AS c FROM integrations WHERE status = 'connected'")).c),
        memory_mb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      },
    });
  }),
);

router.get(
  '/jobs',
  requireRole('system_admin', 'institution_admin', 'business_admin'),
  asyncHandler(async (req, res) => {
    const page = pagination(req, { defaultLimit: 25 });
    const allOrgs = req.auth.role === 'system_admin';
    const { rows, total } = await listJobs({
      orgId: req.auth.org.id,
      status: req.query.status,
      allOrgs,
      ...page,
    });
    res.json(listBody(rows, total, page));
  }),
);

router.post(
  '/jobs/:id/retry',
  requireRole('system_admin', 'institution_admin', 'business_admin'),
  asyncHandler(async (req, res) => {
    const result = await retryJob(req.auth.org.id, req.params.id);
    if (!result.requeued) throw notFound('Job not found or not in a failed state');
    res.json({ data: result });
  }),
);


const governanceRoles = ['system_admin', 'institution_admin', 'business_admin'];

router.get('/governance/requests', requireRole(...governanceRoles), asyncHandler(async (req,res)=>{
 const rows=await many('SELECT * FROM data_subject_requests WHERE org_id=? ORDER BY received_at DESC LIMIT 200',[req.auth.org.id]);
 res.json({data:rows});
}));
router.post('/governance/requests', requireRole(...governanceRoles), asyncHandler(async(req,res)=>{
 const body=req.body||{};
 const allowed=['access','export','rectification','erasure','restriction','objection'];
 if(typeof body.subjectEmail!=='string'||body.subjectEmail.length>255||!body.subjectEmail.includes('@')||!allowed.includes(body.requestType))throw badRequest('A valid subjectEmail and requestType are required');
 const id=ulid(),dueAt=body.dueAt?new Date(body.dueAt):null;
 if(dueAt&&Number.isNaN(dueAt.getTime()))throw badRequest('dueAt must be a valid date');
 await q('INSERT INTO data_subject_requests (id,org_id,requested_by_user_id,subject_email,request_type,due_at) VALUES (?,?,?,?,?,?)',[id,req.auth.org.id,req.auth.user?.id||null,body.subjectEmail.toLowerCase().trim(),body.requestType,dueAt]);
 await writeAuditStandalone({orgId:req.auth.org.id,actorType:req.auth.type,actorId:req.auth.user?.id,action:'governance.subject_request_created',entityType:'data_subject_request',entityId:id,metadata:{requestType:body.requestType}});
 res.status(201).json({data:await one('SELECT * FROM data_subject_requests WHERE id=? AND org_id=?',[id,req.auth.org.id])});
}));
router.patch('/governance/requests/:id', requireRole(...governanceRoles), asyncHandler(async(req,res)=>{
 const body=req.body||{},statuses=['received','identity_check','in_progress','on_hold','completed','rejected'];
 if(!statuses.includes(body.status))throw badRequest('A valid request status is required');
 const current=await one('SELECT * FROM data_subject_requests WHERE id=? AND org_id=?',[req.params.id,req.auth.org.id]);
 if(!current)throw notFound('Data-subject request not found');
 await q('UPDATE data_subject_requests SET status=?,resolution_notes=?,completed_at=? WHERE id=? AND org_id=?',[body.status,typeof body.resolutionNotes==='string'?body.resolutionNotes.slice(0,4000):current.resolution_notes,body.status==='completed'?new Date():null,req.params.id,req.auth.org.id]);
 await writeAuditStandalone({orgId:req.auth.org.id,actorType:req.auth.type,actorId:req.auth.user?.id,action:'governance.subject_request_updated',entityType:'data_subject_request',entityId:req.params.id,metadata:{status:body.status}});
 res.json({data:await one('SELECT * FROM data_subject_requests WHERE id=? AND org_id=?',[req.params.id,req.auth.org.id])});
}));
router.get('/governance/retention', requireRole(...governanceRoles), asyncHandler(async(req,res)=>{
 res.json({data:await many('SELECT * FROM retention_policies WHERE org_id=? ORDER BY record_type',[req.auth.org.id])});
}));
router.put('/governance/retention/:recordType', requireRole('system_admin','business_admin','institution_admin'), asyncHandler(async(req,res)=>{
 const allowed=['documents','invoices','transactions','trust_records','audit_logs','users','reports','integration_credentials'];
 const days=Number(req.body?.retentionDays),basis=String(req.body?.legalBasis||'').trim();
 if(!allowed.includes(req.params.recordType)||!Number.isInteger(days)||days<30||days>36500||basis.length<10||basis.length>1000)throw badRequest('Provide an allowed recordType, retentionDays (30–36500), and legalBasis (10–1000 characters)');
 const id=ulid();
 await q(`INSERT INTO retention_policies (id,org_id,record_type,retention_days,legal_basis,active,approved_by_user_id,approved_at)
 VALUES (?,?,?,?,?,0,NULL,NULL)
 ON DUPLICATE KEY UPDATE retention_days=VALUES(retention_days),legal_basis=VALUES(legal_basis),active=0,approved_by_user_id=NULL,approved_at=NULL`,[id,req.auth.org.id,req.params.recordType,days,basis]);
 const row=await one('SELECT * FROM retention_policies WHERE org_id=? AND record_type=?',[req.auth.org.id,req.params.recordType]);
 await writeAuditStandalone({orgId:req.auth.org.id,actorType:req.auth.type,actorId:req.auth.user?.id,action:'governance.retention_policy_drafted',entityType:'retention_policy',entityId:row.id,metadata:{recordType:req.params.recordType,retentionDays:days}});
 res.json({data:row});
}));
router.get('/governance/legal-holds', requireRole(...governanceRoles), asyncHandler(async(req,res)=>{
 res.json({data:await many('SELECT * FROM legal_holds WHERE org_id=? ORDER BY created_at DESC LIMIT 200',[req.auth.org.id])});
}));
router.post('/governance/legal-holds', requireRole('system_admin','business_admin'), asyncHandler(async(req,res)=>{
 const body=req.body||{},type=body.entityType,id=String(body.entityId||''),reason=String(body.reason||'').trim();
 const tables={
  business:['SELECT id FROM businesses WHERE id=? AND owner_org_id=?',[id,req.auth.org.id]],
  document:['SELECT d.id FROM documents d JOIN businesses b ON b.id=d.business_id WHERE d.id=? AND b.owner_org_id=?',[id,req.auth.org.id]],
  invoice:['SELECT i.id FROM invoices i JOIN businesses b ON b.id=i.business_id WHERE i.id=? AND b.owner_org_id=?',[id,req.auth.org.id]],
  transaction:['SELECT t.id FROM transactions t JOIN businesses b ON b.id=t.business_id WHERE t.id=? AND b.owner_org_id=?',[id,req.auth.org.id]],
  trust_record:['SELECT tr.id FROM trust_records tr JOIN businesses b ON b.id=tr.business_id WHERE tr.id=? AND b.owner_org_id=?',[id,req.auth.org.id]],
  report:['SELECT id FROM reports WHERE id=? AND org_id=?',[id,req.auth.org.id]],
 };
 if(!tables[type]||!id||reason.length<10||reason.length>1000)throw badRequest('Provide a supported entityType, entityId and reason (10–1000 characters)');
 if(!await one(...tables[type]))throw notFound('Entity not found in your organisation');
 const holdId=ulid();
 await q('INSERT INTO legal_holds (id,org_id,entity_type,entity_id,reason,created_by_user_id) VALUES (?,?,?,?,?,?)',[holdId,req.auth.org.id,type,id,reason,req.auth.user?.id||null]);
 await writeAuditStandalone({orgId:req.auth.org.id,actorType:req.auth.type,actorId:req.auth.user?.id,action:'governance.legal_hold_created',entityType:type,entityId:id,metadata:{holdId,reason}});
 res.status(201).json({data:await one('SELECT * FROM legal_holds WHERE id=?',[holdId])});
}));
router.delete('/governance/legal-holds/:id', requireRole('system_admin','business_admin'), asyncHandler(async(req,res)=>{
 const result=await q('UPDATE legal_holds SET released_at=NOW(3) WHERE id=? AND org_id=? AND released_at IS NULL',[req.params.id,req.auth.org.id]);
 if(!result.affectedRows)throw notFound('Active legal hold not found');
 await writeAuditStandalone({orgId:req.auth.org.id,actorType:req.auth.type,actorId:req.auth.user?.id,action:'governance.legal_hold_released',entityType:'legal_hold',entityId:req.params.id,metadata:{}});
 res.json({data:{id:req.params.id,released:true}});
}));

router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const scope = businessScopeSql(req.auth);
    const rows = await many(
      `SELECT b.id, b.legal_name, b.verification_status,
              (SELECT COUNT(*) FROM invoices i WHERE i.business_id = b.id) AS invoices,
              (SELECT COUNT(*) FROM documents d WHERE d.business_id = b.id) AS documents
         FROM businesses b WHERE ${scope.sql} ORDER BY b.created_at DESC LIMIT 50`,
      scope.params,
    );
    res.json({ data: rows });
  }),
);

export default router;
