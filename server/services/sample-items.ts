/**
 * Sample inventory for seeded pilot accounts (FR1.2): 12 items, 4 of which expire
 * within 7 days of `today`. Seeded items log no event (R-01).
 */
import { addDays } from '../../shared/domain.ts';
import type { FoodItemCreateInput } from '../../shared/schemas.ts';

export function sampleItems(today: string): FoodItemCreateInput[] {
  const inDays = (days: number): string => addDays(today, days);
  return [
    { name: 'Lapte', category: 'dairy', quantity: 1, unit: 'l', expiryDate: inDays(2), location: 'fridge' },
    { name: 'Iaurt', category: 'dairy', quantity: 4, unit: 'pcs', expiryDate: inDays(5), location: 'fridge' },
    { name: 'Piept de pui', category: 'meat_fish', quantity: 500, unit: 'g', expiryDate: inDays(1), location: 'fridge' },
    { name: 'Roșii', category: 'fruit_vegetables', quantity: 1, unit: 'kg', expiryDate: inDays(6), location: 'fridge' },
    { name: 'Brânză telemea', category: 'dairy', quantity: 400, unit: 'g', expiryDate: inDays(14), location: 'fridge' },
    { name: 'Ouă', category: 'other', quantity: 10, unit: 'pcs', expiryDate: inDays(20), location: 'fridge' },
    { name: 'Pâine', category: 'bakery', quantity: 1, unit: 'pcs', expiryDate: inDays(9), location: 'pantry' },
    { name: 'Orez', category: 'dry_goods', quantity: 1, unit: 'kg', expiryDate: inDays(300), location: 'pantry' },
    { name: 'Paste', category: 'dry_goods', quantity: 500, unit: 'g', expiryDate: inDays(240), location: 'pantry' },
    { name: 'Fasole conservă', category: 'canned', quantity: 2, unit: 'pcs', expiryDate: inDays(400), location: 'pantry' },
    { name: 'Mazăre congelată', category: 'frozen', quantity: 1, unit: 'pack', expiryDate: null, location: 'freezer' },
    { name: 'Ulei de floarea-soarelui', category: 'sauces_spices', quantity: 1, unit: 'l', expiryDate: null, location: 'pantry' },
  ];
}
