/** Money helpers. All calculated amounts are rounded half-up to 2 decimals at every step (A4). */
export type Currency = 'PKR' | 'GBP';

/** Round half-up to 2dp. The epsilon guards against binary floating point (e.g. 1.005). */
export const r2 = (n: number): number => {
  const sign = n < 0 ? -1 : 1;
  return (sign * Math.floor(Math.abs(n) * 100 + 0.5 + 1e-7)) / 100;
};

/** Format as "Rs 12,000.00" or "£24.48" */
export function fmt(amount: number, currency: Currency): string {
  const neg = amount < 0;
  const body = Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${neg ? '-' : ''}${currency === 'GBP' ? '£' : 'Rs '}${body}`;
}

/** GBP price = (PKR price / rate) x margin, where rate is PKR per GBP 1 (A4). */
export function pkrToGbp(pkr: number, rate: number, margin: number): number {
  return r2((pkr / rate) * margin);
}

export const currencyForCountry = (country: 'PK' | 'UK'): Currency => (country === 'UK' ? 'GBP' : 'PKR');
export const countryName = (c: string) => (c === 'UK' ? 'United Kingdom' : 'Pakistan');
