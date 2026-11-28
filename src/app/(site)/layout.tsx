import Header from '@/components/Header';
import Footer from '@/components/Footer';
import PhotoSync from '@/components/PhotoSync';
import { getRules } from '@/lib/rules';

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const rules = await getRules();
  const freeFrom = { PKR: rules.delivery.PK[rules.delivery.PK.length - 1].below, GBP: rules.delivery.UK[rules.delivery.UK.length - 1].below };
  return (<><Header freeFrom={freeFrom} /><main id="main">{children}</main><Footer /><PhotoSync /></>);
}
