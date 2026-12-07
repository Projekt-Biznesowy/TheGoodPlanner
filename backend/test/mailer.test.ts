import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCodeEmail } from '../src/mail/code-email.ts';
import { createSmtpMailer, transportOptions } from '../src/mail/smtp-mailer.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';

const PURPOSES = ['email_verify', 'password_reset'] as const;

test('every code email contains the 6-digit code and the 15-minute validity', () => {
  for (const purpose of PURPOSES) {
    const { text } = buildCodeEmail(purpose, '042917');
    assert.match(text, /\b042917\b/, purpose);
    assert.match(text, /15 minut/, purpose);
  }
});

test('a code email has no link', () => {
  for (const purpose of PURPOSES) {
    const { subject, text } = buildCodeEmail(purpose, '123456');
    assert.doesNotMatch(`${subject}\n${text}`, /https?:|www\.|\.(com|pl)\//i, purpose);
  }
});

test('the code is not in the subject', () => {
  for (const purpose of PURPOSES) {
    assert.ok(!buildCodeEmail(purpose, '123456').subject.includes('123456'), purpose);
  }
});

test('the two purposes have different subjects and texts', () => {
  const verify = buildCodeEmail('email_verify', '123456');
  const reset = buildCodeEmail('password_reset', '123456');
  assert.notEqual(verify.subject, reset.subject);
  assert.notEqual(verify.text, reset.text);
});

test('the password reset email says the password stays unchanged when the request was not the reader', () => {
  assert.match(buildCodeEmail('password_reset', '123456').text, /hasło pozostanie bez zmian/);
});

test('the memory mailer records messages in order and exposes the last one', async () => {
  const mailer = createMemoryMailer();
  await mailer.send({ to: 'a@student.pk.edu.pl', subject: 's1', text: 't1' });
  await mailer.send({ to: 'b@student.pk.edu.pl', subject: 's2', text: 't2' });
  assert.deepEqual(
    mailer.sent.map((message) => message.to),
    ['a@student.pk.edu.pl', 'b@student.pk.edu.pl'],
  );
  assert.equal(mailer.last()?.text, 't2');
});

test('the memory mailer clears recorded messages', async () => {
  const mailer = createMemoryMailer();
  await mailer.send({ to: 'a@student.pk.edu.pl', subject: 's', text: 't' });
  mailer.clear();
  assert.equal(mailer.last(), undefined);
});

test('the smtp mailer passes the configured sender and the message to the transport', async () => {
  const calls: unknown[] = [];
  const mailer = createSmtpMailer({
    url: 'smtp://127.0.0.1:1025',
    from: 'TheGoodPlanner <no-reply@example.test>',
    transport: {
      sendMail: async (message) => {
        calls.push(message);
      },
    },
  });
  await mailer.send({ to: 'a@student.pk.edu.pl', subject: 'Temat', text: 'Treść' });
  assert.deepEqual(calls, [
    { from: 'TheGoodPlanner <no-reply@example.test>', to: 'a@student.pk.edu.pl', subject: 'Temat', text: 'Treść' },
  ]);
});

test('a failed delivery rejects without the message text, the recipient or the transport message', async () => {
  const mailer = createSmtpMailer({
    url: 'smtp://user:pw@127.0.0.1:1025',
    from: 'no-reply@example.test',
    transport: {
      sendMail: async () => {
        throw Object.assign(new Error('550 rejected a@student.pk.edu.pl code 987654'), {
          code: 'EENVELOPE',
          command: 'RCPT TO',
          response: '550 987654',
        });
      },
    },
  });
  await assert.rejects(
    mailer.send({ to: 'a@student.pk.edu.pl', subject: 'Temat', text: 'kod 987654' }),
    (error: Error & { code?: string }) => {
      assert.equal(error.message, 'mail delivery failed');
      assert.equal(error.code, 'EENVELOPE');
      assert.equal(error.cause, undefined);
      assert.doesNotMatch(JSON.stringify(error) + error.stack, /987654|student\.pk|user:pw/);
      return true;
    },
  );
});

test('the transport options carry requireTLS and disable logging', () => {
  const on = transportOptions({ url: 'smtp://u:p@smtp.example.test', requireTls: true });
  assert.equal(on.requireTLS, true);
  assert.equal(on.logger, false);
  assert.equal(on.debug, false);
  assert.equal(transportOptions({ url: 'smtp://u:p@smtp.example.test' }).requireTLS, false);
});

test('an invalid SMTP URL fails without leaking the credentials', () => {
  assert.throws(
    () => createSmtpMailer({ url: 'smtp://user:topsecret@ho%00st:25', from: 'a@example.test' }),
    (error: Error) => {
      assert.doesNotMatch(error.message + JSON.stringify(error) + String(error), /topsecret|user:/);
      return true;
    },
  );
});
