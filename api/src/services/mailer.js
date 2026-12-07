import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

/*
 * Sends email through SMTP when SMTP_HOST is set (e.g. Gmail with an app password).
 * Without it nothing leaves the server: the letter goes to the console and to
 * `outbox` (used by tests). Either way sendMail never throws: a failed letter
 * must not fail the request that caused it.
 */

const SEND_TIMEOUT_MS = 10_000;
const OUTBOX_LIMIT = 50;

// Last letters that were not sent through SMTP (newest last).
export const outbox = [];

let transporter = null;
let transporterKey = '';

// Created lazily and re-created if the settings change (tests switch them).
function getTransporter() {
  const {
    host, port, secure, user, pass,
  } = env.smtp;
  const key = JSON.stringify(env.smtp);
  if (!transporter || key !== transporterKey) {
    transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: user ? { user, pass } : undefined,
      connectionTimeout: SEND_TIMEOUT_MS,
      greetingTimeout: SEND_TIMEOUT_MS,
      socketTimeout: SEND_TIMEOUT_MS,
    });
    transporterKey = key;
  }
  return transporter;
}

/**
 * message: { to, subject, text, html }
 * Returns true if the letter was handed to the SMTP server, false otherwise.
 */
// Tests may only talk to a fake SMTP server on this machine, never to a real one.
const isTestWithRealSmtp = () => process.env.NODE_ENV === 'test'
  && !['127.0.0.1', 'localhost', '::1'].includes(env.smtp.host);

export async function sendMail(message) {
  if (!env.smtp.host || isTestWithRealSmtp()) {
    outbox.push(message);
    if (outbox.length > OUTBOX_LIMIT) outbox.shift();
    if (process.env.NODE_ENV !== 'test') {
      console.info(`[mail not sent: SMTP_HOST is empty] to=${message.to} subject="${message.subject}"\n${message.text}`);
    }
    return false;
  }

  try {
    await getTransporter().sendMail({ from: env.mailFrom, ...message });
    return true;
  } catch (err) {
    console.error(`Email to ${message.to} failed: ${err.message}`);
    return false;
  }
}
