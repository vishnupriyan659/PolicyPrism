import crypto from 'crypto';

// Phase 5 — Compulsory Tool Approval & Human Safety Checkpoint Service
// Enforces:
// 1. Execution Pause before irreversible / externally consequential actions
// 2. Cryptographic SHA-256 payload binding (changed details invalidate approval)
// 3. Strict TTL expiration (expired approvals block execution)
// 4. Rejection enforcement (rejected actions never execute)
// 5. Idempotency key deduplication (retries never duplicate an approved action)
// 6. Immutable Audit Ledger + optional live TrueForge turn event synchronization

const approvalStore = new Map();
const idempotencyReceipts = new Map();
const publishedRegistry = [];
const approvalAuditLog = [];

let trueforgeEventNotifier = null;

export function registerTrueForgeApprovalNotifier(fn) {
  trueforgeEventNotifier = fn;
}

export function computeActionPayloadHash({ actionType, targetId, destination, payload }) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({ actionType, targetId, destination, payload }))
    .digest('hex');
}

export function createApprovalCheckpoint({
  actionType = 'PUBLISH_ROBUSTNESS_REPORT',
  targetId,
  proposedAction,
  destination = 'Shared Regulatory Advisory Registry (Local Simulation Ledger)',
  reason,
  reportPreview = {},
  consequences = 'Publishes certified regulatory verdict to shared compliance registry and locks audit record.',
  payload = {},
  ttlMs = 5 * 60 * 1000,
  idempotencyKey = null,
  trueforgeContext = null // { sessionId, turnId, threadId, toolCallId }
}) {
  const payloadHash = computeActionPayloadHash({ actionType, targetId, destination, payload });
  const effectiveIdemKey = idempotencyKey || `${actionType}:${targetId}:${payloadHash.slice(0, 16)}`;

  // Return existing pending/completed checkpoint if identical idempotency key already submitted
  for (const existing of approvalStore.values()) {
    if (
      existing.idempotencyKey === effectiveIdemKey &&
      (existing.status === 'PENDING' || existing.status === 'APPROVED_EXECUTED')
    ) {
      return existing;
    }
  }

  const now = Date.now();
  const approvalId = `APR-${now}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const checkpoint = {
    approvalId,
    idempotencyKey: effectiveIdemKey,
    actionType,
    targetId,
    proposedAction:
      proposedAction || `Publish Robustness Report ${targetId} to ${destination}`,
    destination,
    reason:
      reason ||
      'External/shared regulatory publication is irreversible and requires explicit human sign-off.',
    reportPreview,
    consequences,
    payload,
    payloadHash,
    status: 'PENDING', // 'PENDING' | 'APPROVED_EXECUTED' | 'REJECTED' | 'EXPIRED' | 'INVALIDATED'
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + Math.max(15, ttlMs)).toISOString(),
    expiresAtMs: now + Math.max(15, ttlMs),
    resolvedAt: null,
    reviewerDecision: null,
    reviewerNote: null,
    executionReceipt: null,
    trueforgeContext
  };

  approvalStore.set(approvalId, checkpoint);
  appendAuditEntry({
    approvalId,
    event: 'CHECKPOINT_CREATED_PAUSED',
    actionType,
    targetId,
    destination,
    payloadHash,
    detail: 'Agent execution paused awaiting human Tool Approval decision.'
  });

  return checkpoint;
}

export async function resolveApprovalCheckpoint(
  approvalId,
  {
    decision, // 'APPROVE' | 'REJECT'
    reviewerNote = '',
    verifyPayload = null // if caller supplies current payload/destination, verify hash hasn't drifted
  } = {}
) {
  const cp = approvalStore.get(approvalId);
  if (!cp) {
    const err = new Error(`Approval checkpoint ${approvalId} not found.`);
    err.code = 'APPROVAL_NOT_FOUND';
    err.statusCode = 404;
    throw err;
  }

  // 1. Idempotency: if already approved & executed, do NOT duplicate execution on retry!
  if (cp.status === 'APPROVED_EXECUTED' && String(decision).toUpperCase() === 'APPROVE') {
    const receipt = idempotencyReceipts.get(cp.idempotencyKey) || cp.executionReceipt;
    appendAuditEntry({
      approvalId,
      event: 'IDEMPOTENT_RETRY_DEDUPLICATED',
      actionType: cp.actionType,
      targetId: cp.targetId,
      destination: cp.destination,
      payloadHash: cp.payloadHash,
      detail: 'Duplicate approval retry detected; returned existing receipt without re-executing.'
    });
    return {
      checkpoint: cp,
      executed: false,
      deduplicatedRetry: true,
      receipt
    };
  }

  if (cp.status !== 'PENDING') {
    const err = new Error(
      `Approval checkpoint ${approvalId} is already in terminal state ${cp.status}.`
    );
    err.code = `APPROVAL_ALREADY_${cp.status}`;
    err.statusCode = 409;
    throw err;
  }

  // 2. Check TTL expiration BEFORE allowing execution
  if (Date.now() > cp.expiresAtMs) {
    cp.status = 'EXPIRED';
    cp.resolvedAt = new Date().toISOString();
    appendAuditEntry({
      approvalId,
      event: 'APPROVAL_TIMEOUT_EXPIRED',
      actionType: cp.actionType,
      targetId: cp.targetId,
      destination: cp.destination,
      payloadHash: cp.payloadHash,
      detail: 'Approval window expired; irreversible action permanently prevented.'
    });
    const err = new Error(
      `Approval checkpoint ${approvalId} expired at ${cp.expiresAt}. Action prevented.`
    );
    err.code = 'APPROVAL_TIMEOUT_EXPIRED';
    err.statusCode = 408;
    throw err;
  }

  // 3. Check payload tamper / changed action details invalidation
  if (verifyPayload) {
    const checkHash = computeActionPayloadHash({
      actionType: verifyPayload.actionType ?? cp.actionType,
      targetId: verifyPayload.targetId ?? cp.targetId,
      destination: verifyPayload.destination ?? cp.destination,
      payload: verifyPayload.payload ?? cp.payload
    });
    if (checkHash !== cp.payloadHash) {
      cp.status = 'INVALIDATED';
      cp.resolvedAt = new Date().toISOString();
      appendAuditEntry({
        approvalId,
        event: 'APPROVAL_INVALIDATED_PAYLOAD_CHANGED',
        actionType: cp.actionType,
        targetId: cp.targetId,
        destination: cp.destination,
        payloadHash: checkHash,
        detail:
          'Action details or destination changed after checkpoint creation; previous approval invalidated.'
      });
      const err = new Error(
        'Action details changed after approval request was created; approval invalidated. Request a new checkpoint.'
      );
      err.code = 'APPROVAL_PAYLOAD_CHANGED';
      err.statusCode = 409;
      throw err;
    }
  }

  const normDecision = String(decision || '').toUpperCase();

  // 4. Handle human Rejection
  if (normDecision === 'REJECT' || normDecision === 'DENY') {
    cp.status = 'REJECTED';
    cp.reviewerDecision = 'REJECTED';
    cp.reviewerNote = reviewerNote || 'Rejected by human reviewer.';
    cp.resolvedAt = new Date().toISOString();

    if (cp.trueforgeContext && trueforgeEventNotifier) {
      await trueforgeEventNotifier(cp.trueforgeContext, {
        status: 'deny',
        reason: cp.reviewerNote
      });
    }

    appendAuditEntry({
      approvalId,
      event: 'HUMAN_REJECTED_ACTION_PREVENTED',
      actionType: cp.actionType,
      targetId: cp.targetId,
      destination: cp.destination,
      payloadHash: cp.payloadHash,
      detail: `Rejected by human reviewer: ${cp.reviewerNote}`
    });

    return {
      checkpoint: cp,
      executed: false,
      deduplicatedRetry: false,
      receipt: null
    };
  }

  if (normDecision !== 'APPROVE' && normDecision !== 'ALLOW') {
    const err = new Error('Decision must be APPROVE or REJECT.');
    err.code = 'INVALID_APPROVAL_DECISION';
    err.statusCode = 400;
    throw err;
  }

  // 5. Approved: synchronize with TrueForge turn event if bound, then execute once idempotently
  if (cp.trueforgeContext && trueforgeEventNotifier) {
    await trueforgeEventNotifier(cp.trueforgeContext, { status: 'allow' });
  }

  const receipt = {
    receiptId: `PUB-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    approvalId,
    actionType: cp.actionType,
    targetId: cp.targetId,
    destination: cp.destination,
    payloadHash: cp.payloadHash,
    publishedAt: new Date().toISOString(),
    simulationOnlyDisclaimersAttached: true
  };

  publishedRegistry.push({
    ...receipt,
    reportPreview: cp.reportPreview
  });
  idempotencyReceipts.set(cp.idempotencyKey, receipt);

  cp.status = 'APPROVED_EXECUTED';
  cp.reviewerDecision = 'APPROVED';
  cp.reviewerNote = reviewerNote || 'Approved by human reviewer.';
  cp.resolvedAt = receipt.publishedAt;
  cp.executionReceipt = receipt;

  appendAuditEntry({
    approvalId,
    event: 'HUMAN_APPROVED_ACTION_EXECUTED',
    actionType: cp.actionType,
    targetId: cp.targetId,
    destination: cp.destination,
    payloadHash: cp.payloadHash,
    detail: `Approved & published once (${receipt.receiptId}).`
  });

  return {
    checkpoint: cp,
    executed: true,
    deduplicatedRetry: false,
    receipt
  };
}

function appendAuditEntry(entry) {
  approvalAuditLog.push({
    auditId: `AUD-${Date.now()}-${approvalAuditLog.length + 1}`,
    timestamp: new Date().toISOString(),
    ...entry
  });
}

export function listApprovalCheckpoints() {
  // Auto-mark expired pending items on read
  const now = Date.now();
  for (const cp of approvalStore.values()) {
    if (cp.status === 'PENDING' && now > cp.expiresAtMs) {
      cp.status = 'EXPIRED';
      cp.resolvedAt = new Date().toISOString();
      appendAuditEntry({
        approvalId: cp.approvalId,
        event: 'APPROVAL_TIMEOUT_EXPIRED',
        actionType: cp.actionType,
        targetId: cp.targetId,
        destination: cp.destination,
        payloadHash: cp.payloadHash,
        detail: 'Expired passively past TTL window.'
      });
    }
  }
  return Array.from(approvalStore.values()).sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt))
  );
}

export function getApprovalAuditTrail() {
  return [...approvalAuditLog].reverse();
}

export function getPublishedRegistryEntries() {
  return [...publishedRegistry].reverse();
}

export function resetApprovalsForTests() {
  approvalStore.clear();
  idempotencyReceipts.clear();
  publishedRegistry.length = 0;
  approvalAuditLog.length = 0;
}
