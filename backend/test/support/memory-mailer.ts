import type { MailMessage, Mailer } from '../../src/mail/mailer.ts';

export interface MemoryMailer extends Mailer {
  sent: MailMessage[];
  last(): MailMessage | undefined;
  clear(): void;
}

export function createMemoryMailer(): MemoryMailer {
  const sent: MailMessage[] = [];
  return {
    sent,
    async send(message) {
      sent.push({ ...message });
    },
    last: () => sent[sent.length - 1],
    clear: () => {
      sent.length = 0;
    },
  };
}
