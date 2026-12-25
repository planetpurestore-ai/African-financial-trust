import test from 'node:test';
import assert from 'node:assert/strict';
import { emailConfigured, sendTransactionalEmail } from '../../src/lib/email.js';
import { scanUpload } from '../../src/modules/documents/scanner.js';

test('email integration reports unconfigured state without exposing a token', async () => {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
    assert.equal(emailConfigured(), false);
    assert.deepEqual(await sendTransactionalEmail({to:'test@example.com',subject:'test',html:'',text:''}), {sent:false,reason:'email_not_configured'});
  }
});

test('upload scanner is explicitly marked unavailable when no clamd host is configured', async () => {
  if (!process.env.UPLOAD_SCANNER_HOST && process.env.NODE_ENV !== 'production') {
    assert.deepEqual(await scanUpload('/not-read-when-scanner-is-unconfigured'), {scanned:false,reason:'scanner_not_configured'});
  }
});
