import { useEffect, useState } from 'react';
import { CheckCircle2, FlaskConical, XCircle } from 'lucide-react';
import { Badge, Button, Card, Input, Select } from '../../components/ui';
import { api } from '../../services/api';
import type { ParserRule, PaymentMethod } from '../../types';
import { formatBdt } from '../../utils/format';
import { parseSmsWithRules, SAMPLE_SMS_BY_METHOD, type SmsParseResult } from '../../utils/smsParser';

export function SmsTesterPage() {
  const [rules, setRules] = useState<ParserRule[]>([]);
  const [method, setMethod] = useState<Exclude<PaymentMethod, 'binance'>>('bkash');
  const [sender, setSender] = useState(SAMPLE_SMS_BY_METHOD.bkash.sender);
  const [body, setBody] = useState(SAMPLE_SMS_BY_METHOD.bkash.body);
  const [result, setResult] = useState<SmsParseResult | null>(null);

  useEffect(() => {
    api.getParserRules().then(setRules).catch(() => {});
  }, []);

  const loadSample = (m: Exclude<PaymentMethod, 'binance'>) => {
    setMethod(m);
    setSender(SAMPLE_SMS_BY_METHOD[m].sender);
    setBody(SAMPLE_SMS_BY_METHOD[m].body);
    setResult(null);
  };

  const handleTest = () => {
    const parsed = parseSmsWithRules(body, sender, method, rules);
    setResult(parsed);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">SMS Tester</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Paste a raw MFS payment confirmation SMS to verify sender whitelisting and regex rule extraction.
        </p>
      </div>

      <Card padding="lg" className="space-y-5">
        <div className="flex flex-wrap gap-2">
          <span className="text-xs font-bold text-slate-400 self-center mr-1">Samples:</span>
          {(['bkash', 'nagad', 'rocket', 'upay'] as const).map((m) => (
            <Button key={m} size="sm" variant={method === m ? 'secondary' : 'outline'} onClick={() => loadSample(m)}>
              {m.toUpperCase()}
            </Button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select
            label="Method"
            value={method}
            onChange={(e) => setMethod(e.target.value as Exclude<PaymentMethod, 'binance'>)}
            options={[
              { value: 'bkash', label: 'bKash' },
              { value: 'nagad', label: 'Nagad' },
              { value: 'rocket', label: 'Rocket' },
              { value: 'upay', label: 'Upay' },
            ]}
          />
          <Input label="Sender ID" value={sender} onChange={(e) => setSender(e.target.value)} />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
            Raw SMS Body
          </label>
          <textarea
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-4 focus:ring-blue-500/15 focus:border-blue-500"
          />
        </div>

        <Button size="md" leftIcon={<FlaskConical className="h-4 w-4" />} onClick={handleTest}>
          Test SMS
        </Button>
      </Card>

      {result && (
        <Card padding="lg" className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Parse Result</h3>
            <Badge tone={result.senderValid && result.matchedRule ? 'green' : 'red'}>
              {result.senderValid && result.matchedRule ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Matched
                </>
              ) : (
                <>
                  <XCircle className="h-3.5 w-3.5" /> Failed
                </>
              )}
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            {[
              ['Sender Valid', result.senderValid ? 'Yes (whitelisted)' : 'No (ignored)'],
              ['Matched Rule', result.matchedRule ? `${result.matchedRule.name} (v${result.matchedRule.version})` : 'None'],
              ['TrxID', result.trxId ?? '—'],
              ['Amount', result.amount !== null ? formatBdt(result.amount) : '—'],
              ['Counterparty', result.counterparty ?? '—'],
              ['Balance', result.balance !== null ? formatBdt(result.balance) : '—'],
              ['Timestamp', result.timestamp ?? '—'],
            ].map(([label, val]) => (
              <div key={label} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70">
                <p className="text-[11px] font-bold uppercase text-slate-400">{label}</p>
                <p className="mt-1 font-mono font-bold text-slate-900 dark:text-white truncate">{val}</p>
              </div>
            ))}
          </div>

          {result.errors.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300 space-y-1">
              {result.errors.map((err) => (
                <p key={err}>• {err}</p>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
