import bn from './bn.json';
import en from './en.json';
import { useAppStore } from '../store/useAppStore';

export type Dictionary = typeof en;

export function useT() {
  const lang = useAppStore((s) => s.lang);
  const dict = lang === 'bn' ? bn : en;
  return { lang, t: dict };
}
