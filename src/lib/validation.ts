/** Input validation (A2): shared by the API (authoritative) and the forms (instant feedback). */
import { z } from 'zod';

export const PK_MOBILE = /^\+923\d{9}$/;   // +92 then 10 digits starting with 3
export const UK_MOBILE = /^\+447\d{9}$/;   // +44 then 10 digits starting with 7
export const UK_POSTCODE = /^(GIR ?0AA|[A-PR-UWYZ]([0-9]{1,2}|[A-HK-Y][0-9]([0-9ABEHMNPRV-Y])?|[0-9][A-HJKPS-UW]) ?[0-9][ABD-HJLNP-UW-Z]{2})$/i;

/** Accepts "+92 300 1234567", "0300-1234567", "03001234567" and returns "+923001234567". */
export function normaliseMobile(input: string, region: 'PK' | 'UK'): string {
  let s = input.replace(/[\s\-()]/g, '');
  if (region === 'PK') {
    if (/^03\d{9}$/.test(s)) s = '+92' + s.slice(1);
    else if (/^923\d{9}$/.test(s)) s = '+' + s;
    else if (/^3\d{9}$/.test(s)) s = '+92' + s;
  } else {
    if (/^07\d{9}$/.test(s)) s = '+44' + s.slice(1);
    else if (/^447\d{9}$/.test(s)) s = '+' + s;
    else if (/^7\d{9}$/.test(s)) s = '+44' + s;
  }
  return s;
}
export const mobileMessage = (region: 'PK' | 'UK') =>
  region === 'PK' ? 'Enter a Pakistan mobile: +92 followed by 10 digits starting with 3 (e.g. +92 300 1234567)'
                  : 'Enter a UK mobile: +44 followed by 10 digits starting with 7 (e.g. +44 7700 900123)';
export const validMobile = (m: string, region: 'PK' | 'UK') => (region === 'PK' ? PK_MOBILE : UK_MOBILE).test(m);

export const passwordSchema = z.string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password needs at least one upper-case letter')
  .regex(/[a-z]/, 'Password needs at least one lower-case letter')
  .regex(/[0-9]/, 'Password needs at least one number');

export const regionSchema = z.enum(['PK', 'UK'], { error: 'Choose Pakistan or United Kingdom' });

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(80),
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address')),
  mobile: z.string().trim().min(1, 'Enter your mobile number'),
  password: passwordSchema,
  region: regionSchema,
}).superRefine((v, ctx) => {
  const m = normaliseMobile(v.mobile, v.region);
  if (!validMobile(m, v.region)) ctx.addIssue({ code: 'custom', path: ['mobile'], message: mobileMessage(v.region) });
});

export const loginSchema = z.object({
  email: z.string().trim().pipe(z.email('Enter a valid email address')),
  password: z.string().min(1, 'Enter your password'),
});

export const addressSchema = z.object({
  label: z.string().trim().max(30).default('Home'),
  recipientName: z.string().trim().min(2, 'Enter the recipient name').max(80),
  phone: z.string().trim().min(1, 'Enter a contact number'),
  line1: z.string().trim().min(3, 'Enter the street address').max(120),
  line2: z.string().trim().max(120).optional().default(''),
  city: z.string().trim().min(2, 'Enter the city').max(60),
  province: z.string().trim().max(60).optional().default(''),
  postcode: z.string().trim().max(12).optional().default(''),
  country: regionSchema,
  isDefault: z.boolean().optional().default(false),
}).superRefine((v, ctx) => {
  if (v.country === 'PK' && !v.province) ctx.addIssue({ code: 'custom', path: ['province'], message: 'Province is required for Pakistan addresses' });
  if (v.country === 'UK') {
    if (!v.postcode) ctx.addIssue({ code: 'custom', path: ['postcode'], message: 'Postcode is required for UK addresses' });
    else if (!UK_POSTCODE.test(v.postcode)) ctx.addIssue({ code: 'custom', path: ['postcode'], message: 'Enter a valid UK postcode (e.g. SW1A 1AA)' });
  }
  const m = normaliseMobile(v.phone, v.country);
  if (!validMobile(m, v.country)) ctx.addIssue({ code: 'custom', path: ['phone'], message: mobileMessage(v.country) });
});

export const PROVINCES = ['Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan', 'Islamabad Capital Territory', 'Gilgit-Baltistan', 'Azad Jammu & Kashmir'];
