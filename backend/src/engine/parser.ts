export interface ParserRuleRow {
  id: string;
  method: string;
  name: string;
  sender_whitelist_json: string;
  pattern: string;
  flags: string;
  groups_json: string;
  version: number;
  active: number;
}

export interface ParsedSms {
  matched: boolean;
  whitelisted: boolean;
  method: string | null;
  ruleId: string | null;
  trxId: string | null;
  amount: number | null;
  counterparty: string | null;
  balance: number | null;
  timestamp: string | null;
}

export function parseIncomingSms(sender: string, body: string, rules: ParserRuleRow[]): ParsedSms {
  const normalizedSender = sender.trim().toLowerCase();
  const activeRules = rules.filter((r) => r.active === 1);

  // Check sender whitelist first
  const senderCandidates = activeRules.filter((rule) => {
    const list = JSON.parse(rule.sender_whitelist_json) as string[];
    return list.some((s) => s.trim().toLowerCase() === normalizedSender);
  });

  if (senderCandidates.length === 0) {
    return {
      matched: false,
      whitelisted: false,
      method: null,
      ruleId: null,
      trxId: null,
      amount: null,
      counterparty: null,
      balance: null,
      timestamp: null,
    };
  }

  for (const rule of senderCandidates) {
    const groups = JSON.parse(rule.groups_json) as {
      amount: number;
      counterparty?: number;
      trxId: number;
      balance?: number;
    };
    const regex = new RegExp(rule.pattern, rule.flags || 'i');
    const match = regex.exec(body);
    if (!match) continue;

    const rawAmount = match[groups.amount];
    const amount = rawAmount ? Number(rawAmount.replace(/,/g, '')) : NaN;
    const trxId = match[groups.trxId]?.trim().toUpperCase() ?? null;
    const counterparty = groups.counterparty ? match[groups.counterparty]?.trim() ?? null : null;
    const rawBalance = groups.balance ? match[groups.balance] : null;
    const balance = rawBalance ? Number(rawBalance.replace(/,/g, '')) : null;
    const tsMatch = body.match(/\b(\d{1,2}\/\d{1,2}\/\d{2,4}\s+\d{1,2}:\d{2})\b/);

    return {
      matched: Boolean(trxId && Number.isFinite(amount)),
      whitelisted: true,
      method: rule.method,
      ruleId: rule.id,
      trxId,
      amount: Number.isFinite(amount) ? amount : null,
      counterparty,
      balance: Number.isFinite(balance) ? balance : null,
      timestamp: tsMatch ? tsMatch[1] : null,
    };
  }

  return {
    matched: false,
    whitelisted: true,
    method: senderCandidates[0]?.method ?? null,
    ruleId: null,
    trxId: null,
    amount: null,
    counterparty: null,
    balance: null,
    timestamp: null,
  };
}
