import type { ParserRule, PaymentMethod } from '../types';

export interface SmsParseResult {
  senderValid: boolean;
  matchedRule: ParserRule | null;
  trxId: string | null;
  amount: number | null;
  counterparty: string | null;
  balance: number | null;
  timestamp: string | null;
  errors: string[];
}

export function parseSmsWithRules(
  rawBody: string,
  sender: string,
  method: PaymentMethod,
  rules: ParserRule[],
): SmsParseResult {
  const errors: string[] = [];
  const candidateRules = rules.filter((r) => r.active && r.method === method);

  if (candidateRules.length === 0) {
    return {
      senderValid: false,
      matchedRule: null,
      trxId: null,
      amount: null,
      counterparty: null,
      balance: null,
      timestamp: null,
      errors: [`No active parser rule found for ${method}`],
    };
  }

  const trimmedSender = sender.trim().toLowerCase();
  const senderValid = candidateRules.some((r) =>
    r.senderWhitelist.some((s) => s.toLowerCase() === trimmedSender),
  );
  if (!senderValid) {
    errors.push(
      `Sender "${sender || '(empty)'}" is not in whitelist (${candidateRules
        .flatMap((r) => r.senderWhitelist)
        .join(', ')})`,
    );
  }

  for (const rule of candidateRules) {
    try {
      const regex = new RegExp(rule.pattern, rule.flags || 'i');
      const match = regex.exec(rawBody);
      if (!match) continue;

      const rawAmount = match[rule.groups.amount];
      const parsedAmount = rawAmount ? Number(rawAmount.replace(/,/g, '')) : null;
      const trxId = match[rule.groups.trxId]?.trim().toUpperCase() ?? null;
      const counterparty = rule.groups.counterparty ? match[rule.groups.counterparty]?.trim() ?? null : null;
      const rawBalance = rule.groups.balance ? match[rule.groups.balance] : null;
      const balance = rawBalance ? Number(rawBalance.replace(/,/g, '')) : null;

      const tsMatch = rawBody.match(/\b(\d{1,2}\/\d{1,2}\/\d{2,4}\s+\d{1,2}:\d{2})\b/);

      return {
        senderValid,
        matchedRule: rule,
        trxId,
        amount: Number.isFinite(parsedAmount) ? parsedAmount : null,
        counterparty,
        balance: Number.isFinite(balance) ? balance : null,
        timestamp: tsMatch ? tsMatch[1] : null,
        errors,
      };
    } catch {
      errors.push(`Invalid regex in rule "${rule.name}"`);
    }
  }

  errors.push('Message text did not match any active rule pattern.');
  return {
    senderValid,
    matchedRule: null,
    trxId: null,
    amount: null,
    counterparty: null,
    balance: null,
    timestamp: null,
    errors,
  };
}

export const SAMPLE_SMS_BY_METHOD: Record<Exclude<PaymentMethod, 'binance'>, { sender: string; body: string }> = {
  bkash: {
    sender: 'bKash',
    body: 'You have received Tk 840.00 from 01712345678. Fee Tk 0.00. Balance Tk 1,240.50. TrxID DK49X8P2Q1 at 18/12/2026 10:33',
  },
  nagad: {
    sender: 'NAGAD',
    body: 'Money Received. Amount: Tk 500.00 Sender: 01812345678 Ref: N/A TxnID: 7A9KP2LM Balance: Tk 700.00 18/12/2026 10:35',
  },
  rocket: {
    sender: '16216',
    body: 'Tk500.00 received from A/C: 01712345678-1 Fee: Tk0, Your A/C Balance: Tk700.00 TxnId: 1294827164 18/12/26 10:40',
  },
  upay: {
    sender: 'Upay',
    body: 'You have received Tk 500.00 from 01912345678. TrxID UP58K9M2LP. Balance Tk 900.00',
  },
};
