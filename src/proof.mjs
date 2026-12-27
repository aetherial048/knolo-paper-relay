import { verifyKnoloReceiptBundleV1, mountKnowledgeImageV5 } from '@knolo/core';
import { digest, need, MAX_RAW, TransferError } from './transfer.mjs';

const utf8 = new TextDecoder('utf-8', { fatal: true });

// Outside pins are optional, but a supplied mismatch is always an error.
// The public-sheet profile only accepts caller-redacted, allowed query receipts.
export async function replay(image, receipt, expectedPin = '') {
  need(image.length + receipt.length + 8 <= MAX_RAW, 'size');
  if (expectedPin) {
    need(/^[0-9a-f]{64}$/i.test(expectedPin), 'pin-format');
    need((await digest(image)) === expectedPin.toLowerCase(), 'pin');
  }
  let bundle;
  try {
    bundle = JSON.parse(utf8.decode(receipt));
  } catch {
    throw new TransferError('json');
  }
  need(bundle?.type === 'openclaw-knolo-query-v1', 'type');
  need(
    bundle.redacted?.caller === true &&
      bundle.receipt &&
      !Object.hasOwn(bundle.receipt, 'caller') &&
      !Object.hasOwn(bundle.receipt, 'recordDigest'),
    'redact'
  );
  let report;
  try {
    report = verifyKnoloReceiptBundleV1(bundle, image);
  } catch {
    throw new TransferError('replay');
  }
  need(
    report.ok && report.integrity === 'record-and-replay' && report.decision === 'allow',
    'decision'
  );
  const cite = {
    version: 'knolo-verified-answer-v1',
    bundleSha256: 'sha256-' + (await digest(receipt)),
    pack: { byteSha256: report.byteSha256, stateRoot: report.stateRoot }
  };
  if (bundle.pack.reference !== undefined) cite.pack.reference = bundle.pack.reference;

  // Render retrieved text from the actual mounted image, not a free-form answer
  // or a description supplied in some other record.
  const mounted = mountKnowledgeImageV5(image);
  const allowed = new Set(bundle.receipt.authorization.allowedHits.map((h) => h.objectId));
  const results = bundle.receipt.queryResult.hits
    .filter((hit) => allowed.has(hit.objectId))
    .map((hit) => {
      const item = mounted.objects.find((o) => o.id === hit.objectId);
      need(item, 'replay');
      let text;
      try {
        text = utf8.decode(item.bytes);
      } catch {
        text = null;
      }
      return { id: hit.objectId, kind: item.kind, text };
    });
  return {
    report,
    cite,
    results,
    plan: bundle.receipt.queryResult.plan,
    pinned: Boolean(expectedPin),
    objectCount: mounted.objects.length
  };
}
