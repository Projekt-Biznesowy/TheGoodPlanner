import nodemailer from 'nodemailer';
import type { Mailer } from './mailer.ts';

export interface MailTransport {
  sendMail(message: { from: string; to: string; subject: string; text: string }): Promise<unknown>;
}

export interface SmtpMailerOptions {
  url: string;
  from: string;
  requireTls?: boolean;
  transport?: MailTransport;
}

export function transportOptions(options: Pick<SmtpMailerOptions, 'url' | 'requireTls'>) {
  return {
    url: options.url,
    requireTLS: options.requireTls ?? false,
    logger: false,
    debug: false,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  };
}

function createNodemailerTransport(options: SmtpMailerOptions): MailTransport {
  try {
    return nodemailer.createTransport(transportOptions(options));
  } catch {
    throw new Error('SMTP_URL is not a valid SMTP URL');
  }
}

export function createSmtpMailer(options: SmtpMailerOptions): Mailer {
  const transport = options.transport ?? createNodemailerTransport(options);
  return {
    async send({ to, subject, text }) {
      try {
        await transport.sendMail({ from: options.from, to, subject, text });
      } catch (error) {
        const code = (error as { code?: unknown }).code;
        throw Object.assign(new Error('mail delivery failed'), typeof code === 'string' ? { code } : {});
      }
    },
  };
}
