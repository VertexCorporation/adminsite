import { createZapierSdk } from '@zapier/zapier-sdk';

const zapier = createZapierSdk({ maxNetworkRetries: 0, approvalMode: 'disabled' });
const endpoint = 'https://europe-west1-vertex-ai-1618.cloudfunctions.net/zapierContributorCallback';

export default async function main({ inputData, connections }) {
  if (!connections?.certificate_callback) throw Error('Certificate callback connection is required.');
  const request = JSON.parse(inputData.validationRequest);
  if (!['validateEvent', 'validateLegacyEvent'].includes(request.action) || !request.event || typeof request.event !== 'object')
    throw Error('Invalid certificate validation request.');
  const callback = body => zapier.fetch(endpoint, {
    connectionId: connections.certificate_callback,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    maxTimeSeconds: 15,
  });
  const response = await callback(request);
  if (!response.ok) throw Error('Certificate validation was rejected (HTTP ' + response.status + ').');
  const result = await response.json();
  if (result.valid !== true) throw Error('Certificate validation did not grant permission.');
  if (!result.emailSubject?.trim() || !result.emailHtml?.trim())
    throw Error('Validated backend email content is required.');

  const tenure = request.action === 'validateEvent';
  const correlation = {
    ...(tenure ? { certificateJobId: result.certificateJobId } : { issuanceId: result.issuanceId }),
    contributorId: result.contributorId,
    attemptId: result.attemptId,
  };
  let attachment;
  try {
    const prepared = await callback({ action: 'prepareCertificatePdf', event: request.event });
    if (!prepared.ok) throw Error('Could not prepare certificate attachment.');
    const { file } = await prepared.json();
    attachment = new URL(file);
    if (attachment.origin + attachment.pathname !== endpoint || !attachment.searchParams.has('pdf'))
      throw Error('Invalid certificate attachment URL.');
    // Check the actual PDF before any permanent Gmail delivery claim.
    const pdf = await fetch(attachment, { redirect: 'error', signal: AbortSignal.timeout(20000) });
    if (!pdf.ok || pdf.headers.get('content-type')?.split(';')[0] !== 'application/pdf')
      throw Error('Certificate attachment is unavailable.');
    const reader = pdf.body.getReader();
    try {
      const { value } = await reader.read();
      if (!value || new TextDecoder().decode(value.subarray(0,5)) !== '%PDF-')
        throw Error('Certificate attachment is invalid.');
    } finally {
      await reader.cancel();
    }
  } catch {
    await callback({ ...correlation, status: tenure ? 'pdf_failed' : 'failed', deliveryNotSent: true });
    throw Error('Certificate attachment could not be prepared. Gmail was not attempted.');
  }
  return {
    valid: true, certificateType: result.certificateType,
    emailSubject: result.emailSubject, emailHtml: result.emailHtml, file: attachment.toString(),
  };
}
