const moneyFormatter = new Intl.NumberFormat('en-GH', {
  style: 'currency',
  currency: 'GHS',
});

/** Render integer pesewas as GH₵. The database never stores floats. */
export function formatPesewas(pesewas: number | bigint): string {
  const amount = typeof pesewas === 'bigint' ? Number(pesewas) / 100 : pesewas / 100;
  return moneyFormatter.format(amount);
}

/** Parse a user-entered cedi string ("1,250.50") into integer pesewas. */
export function parsePesewas(input: string): number | null {
  const cleaned = input.replace(/[₵\s,]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [cedis = '0', fraction = ''] = cleaned.split('.');
  return Number(cedis) * 100 + Number(fraction.padEnd(2, '0'));
}
