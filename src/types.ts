export type Category = 'Streaming' | 'Musique' | 'Logiciel' | 'Jeux' | 'Autre';

export interface Subscription {
  id: string;
  name: string;
  price: number;
  currency: string;
  category: Category;
  billingCycle: 'mensuel' | 'annuel';
  nextBillingDate: string;
  color: string;
}

export const CATEGORIES: Category[] = ['Streaming', 'Musique', 'Logiciel', 'Jeux', 'Autre'];

export const CATEGORY_COLORS: Record<Category, string> = {
  Streaming: 'bg-rose-500 shadow-rose-500/50',
  Musique: 'bg-emerald-500 shadow-emerald-500/50',
  Logiciel: 'bg-cyan-500 shadow-cyan-500/50',
  Jeux: 'bg-violet-500 shadow-violet-500/50',
  Autre: 'bg-slate-500 shadow-slate-500/50',
};
