/** Seed catalogue. Categories, sub-categories and variant attributes follow Annexe A1. */
export const COLOURS: Record<string, { hex: string; family: string }> = {
  Black: { hex: '#1C1C1E', family: 'neutral' }, Ivory: { hex: '#F1EBDD', family: 'neutral' }, Cream: { hex: '#EFE4CC', family: 'neutral' },
  White: { hex: '#F7F5F0', family: 'neutral' }, Nude: { hex: '#D9B9A2', family: 'neutral' }, Grey: { hex: '#8A8F98', family: 'grey' },
  Tan: { hex: '#B98655', family: 'brown' }, Brown: { hex: '#6B4226', family: 'brown' }, Tortoise: { hex: '#8A5A2B', family: 'brown' },
  Red: { hex: '#B3202A', family: 'red' }, Burgundy: { hex: '#6E1E2C', family: 'red' }, Maroon: { hex: '#7A1F2B', family: 'red' },
  Rose: { hex: '#D98C9B', family: 'pink' }, Navy: { hex: '#1F2D4F', family: 'blue' }, Blue: { hex: '#3D6AA8', family: 'blue' },
  Olive: { hex: '#6B7344', family: 'green' }, Emerald: { hex: '#1F6B4F', family: 'green' },
  Gold: { hex: '#C9A24D', family: 'metallic' }, Silver: { hex: '#B9BDC4', family: 'metallic' }, Champagne: { hex: '#E3CFA3', family: 'metallic' },
};

export const CATEGORIES = [
  { slug: 'shoes', name: 'Shoes', description: 'Heels, flats, sandals, sneakers, boots and bridal footwear.',
    subs: [['heels', 'Heels'], ['flats', 'Flats'], ['sandals', 'Sandals'], ['sneakers', 'Sneakers'], ['boots', 'Boots'], ['bridal-formal', 'Bridal / Formal']] },
  { slug: 'handbags', name: 'Handbags', description: 'Totes, clutches, shoulder bags, crossbody bags and backpacks.',
    subs: [['tote', 'Tote'], ['clutch', 'Clutch'], ['shoulder', 'Shoulder'], ['crossbody', 'Crossbody'], ['backpack', 'Backpack']] },
  { slug: 'accessories', name: 'Accessories', description: 'Wallets, belts, sunglasses, scarves, jewellery and shoe care.',
    subs: [['wallets', 'Wallets'], ['belts', 'Belts'], ['sunglasses', 'Sunglasses'], ['scarves', 'Scarves'], ['jewellery', 'Jewellery'], ['shoe-care', 'Shoe care']] },
] as const;

export type SizeKind = 'shoe' | 'belt' | 'none';
export interface SeedProduct {
  code: string; name: string; cat: string; sub: string; price: number; sale?: number;
  colours: string[]; materials?: string[]; sizes: SizeKind; desc: string; returnable?: boolean; newDays?: number; stockBias?: 'low' | 'out' | 'high';
}

export const SHOE_SIZES = ['UK 3', 'UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8'];
export const BELT_SIZES = ['S', 'M', 'L'];
/** A1: UK 3-8 maps to EU 36-41 */
export const euSize = (uk: string) => { const n = Number(uk.replace('UK ', '')); return Number.isFinite(n) ? `EU ${n + 33}` : ''; };

export const PRODUCTS: SeedProduct[] = [
  // ---- Shoes
  { code: 'MS-HL-001', name: 'Block Heel Court Pumps', cat: 'shoes', sub: 'heels', price: 8500, colours: ['Black', 'Nude', 'Burgundy'], sizes: 'shoe', desc: 'A comfortable 7 cm block heel with a cushioned insole. Smart enough for the office, easy enough for a full day.', newDays: 4 },
  { code: 'MS-HL-002', name: 'Stiletto Slingbacks', cat: 'shoes', sub: 'heels', price: 11200, colours: ['Black', 'Gold'], sizes: 'shoe', desc: 'Pointed-toe slingbacks on a slim 9 cm heel with an adjustable buckle strap.' },
  { code: 'MS-HL-003', name: 'Satin Ankle-Strap Heels', cat: 'shoes', sub: 'heels', price: 9800, sale: 7840, colours: ['Champagne', 'Emerald'], sizes: 'shoe', desc: 'Soft satin finish with a secure ankle strap. Perfect for dinners and celebrations.' },
  { code: 'MS-FL-001', name: 'Leather Ballet Flats', cat: 'shoes', sub: 'flats', price: 5500, colours: ['Black', 'Tan', 'Rose'], sizes: 'shoe', desc: 'Soft leather ballet flats with a flexible sole that moulds to your foot.', newDays: 6 },
  { code: 'MS-FL-002', name: 'Pointed Mule Flats', cat: 'shoes', sub: 'flats', price: 4800, colours: ['Nude', 'Olive'], sizes: 'shoe', desc: 'Backless pointed flats that slip on in seconds. Lightweight and easy to style.' },
  { code: 'MS-SD-001', name: 'Braided Strap Sandals', cat: 'shoes', sub: 'sandals', price: 4200, colours: ['Tan', 'White'], sizes: 'shoe', desc: 'Hand-braided straps and a cork-effect footbed for warm days.' },
  { code: 'MS-SD-002', name: 'Crystal Embellished Sandals', cat: 'shoes', sub: 'sandals', price: 6900, sale: 5520, colours: ['Gold', 'Silver'], sizes: 'shoe', desc: 'Hand-set crystals across the strap. Dress them up for weddings and parties.' },
  { code: 'MS-SN-001', name: 'City Court Sneakers', cat: 'shoes', sub: 'sneakers', price: 7200, colours: ['White', 'Black'], sizes: 'shoe', desc: 'Clean low-top sneakers with a durable rubber cupsole and breathable lining.', newDays: 3 },
  { code: 'MS-SN-002', name: 'Chunky Platform Sneakers', cat: 'shoes', sub: 'sneakers', price: 8900, colours: ['White', 'Rose'], sizes: 'shoe', desc: 'A 4 cm platform sole adds height without the weight.', stockBias: 'low' },
  { code: 'MS-BT-001', name: 'Leather Ankle Boots', cat: 'shoes', sub: 'boots', price: 15000, colours: ['Black', 'Brown'], sizes: 'shoe', desc: 'Full-grain leather ankle boots with a side zip and a stacked heel.' },
  { code: 'MS-BT-002', name: 'Knee-High Suede Boots', cat: 'shoes', sub: 'boots', price: 18500, colours: ['Tan', 'Black'], sizes: 'shoe', desc: 'Soft suede that hugs the leg, finished with a hidden inner zip.', stockBias: 'low' },
  { code: 'MS-BR-001', name: 'Pearl Bridal Heels', cat: 'shoes', sub: 'bridal-formal', price: 16500, colours: ['Ivory', 'Champagne'], sizes: 'shoe', desc: 'Satin heels trimmed with freshwater-style pearls. Made for the big day.', newDays: 9 },
  { code: 'MS-BR-002', name: 'Embroidered Bridal Khussa', cat: 'shoes', sub: 'bridal-formal', price: 7800, colours: ['Gold', 'Red'], sizes: 'shoe', desc: 'Traditional khussa with zari embroidery and a padded insole.', stockBias: 'out' },
  // ---- Handbags
  { code: 'MS-TT-001', name: 'Leather Tote', cat: 'handbags', sub: 'tote', price: 12000, colours: ['Black', 'Tan', 'Navy'], materials: ['Leather'], sizes: 'none', desc: 'A roomy structured tote with an inner zip pocket and a padded laptop sleeve.', newDays: 2 },
  { code: 'MS-TT-002', name: 'Canvas Everyday Tote', cat: 'handbags', sub: 'tote', price: 4500, colours: ['Cream', 'Olive'], materials: ['Canvas'], sizes: 'none', desc: 'Heavyweight canvas with reinforced handles for everyday carrying.' },
  { code: 'MS-CL-001', name: 'Evening Clutch Bag', cat: 'handbags', sub: 'clutch', price: 9000, colours: ['Gold', 'Black'], materials: ['Satin'], sizes: 'none', desc: 'A slim clutch with a magnetic clasp and a detachable chain.' },
  { code: 'MS-CL-002', name: 'Beaded Wedding Clutch', cat: 'handbags', sub: 'clutch', price: 7500, colours: ['Champagne', 'Silver'], materials: ['Beaded fabric'], sizes: 'none', desc: 'Hand-beaded detailing that matches bridal and formal footwear.' },
  { code: 'MS-SH-001', name: 'Quilted Shoulder Bag', cat: 'handbags', sub: 'shoulder', price: 13500, colours: ['Black', 'Rose'], materials: ['Leather', 'Faux leather'], sizes: 'none', desc: 'Diamond-quilted shoulder bag with a gold-tone chain strap.' },
  { code: 'MS-SH-002', name: 'Slouchy Hobo Bag', cat: 'handbags', sub: 'shoulder', price: 10800, sale: 8640, colours: ['Brown', 'Cream'], materials: ['Faux leather'], sizes: 'none', desc: 'A relaxed hobo shape in buttery soft faux leather.' },
  { code: 'MS-CB-001', name: 'Mini Crossbody Bag', cat: 'handbags', sub: 'crossbody', price: 6800, colours: ['Red', 'Black', 'Tan'], materials: ['Faux leather'], sizes: 'none', desc: 'Compact enough for the essentials, with an adjustable strap.', newDays: 5 },
  { code: 'MS-CB-002', name: 'Chain Strap Crossbody', cat: 'handbags', sub: 'crossbody', price: 8200, colours: ['Black', 'Emerald'], materials: ['Leather'], sizes: 'none', desc: 'Flap-over crossbody with a woven chain-and-leather strap.' },
  { code: 'MS-BP-001', name: 'Faux Leather Backpack', cat: 'handbags', sub: 'backpack', price: 9200, colours: ['Black', 'Grey'], materials: ['Faux leather'], sizes: 'none', desc: 'A smart backpack with padded straps and two zipped compartments.' },
  { code: 'MS-BP-002', name: 'Mini Canvas Backpack', cat: 'handbags', sub: 'backpack', price: 5200, colours: ['Navy', 'Olive'], materials: ['Canvas'], sizes: 'none', desc: 'Light, small and easy to carry for weekends and travel.' },
  // ---- Accessories
  { code: 'MS-WL-001', name: 'Zip-Around Wallet', cat: 'accessories', sub: 'wallets', price: 3800, colours: ['Black', 'Tan', 'Rose'], sizes: 'none', desc: 'Twelve card slots, a coin pocket and a full-length note compartment.' },
  { code: 'MS-WL-002', name: 'Compact Card Holder', cat: 'accessories', sub: 'wallets', price: 2200, colours: ['Black', 'Navy'], sizes: 'none', desc: 'Slim card holder that fits in a back pocket or a small bag.' },
  { code: 'MS-BE-001', name: 'Classic Leather Belt', cat: 'accessories', sub: 'belts', price: 2800, colours: ['Black', 'Brown'], sizes: 'belt', desc: 'Genuine leather belt with a brushed metal buckle.' },
  { code: 'MS-BE-002', name: 'Woven Elastic Belt', cat: 'accessories', sub: 'belts', price: 1800, colours: ['Tan', 'Navy'], sizes: 'belt', desc: 'A stretchy woven belt that is comfortable all day.' },
  { code: 'MS-SG-001', name: 'Cat-Eye Sunglasses', cat: 'accessories', sub: 'sunglasses', price: 3500, colours: ['Black', 'Tortoise'], sizes: 'none', desc: 'UV400 lenses in a flattering cat-eye frame. Hard case included.' },
  { code: 'MS-SG-002', name: 'Oversized Round Sunglasses', cat: 'accessories', sub: 'sunglasses', price: 3900, colours: ['Brown', 'Black'], sizes: 'none', desc: 'Oversized round frames with UV400 protection.' },
  { code: 'MS-SC-001', name: 'Printed Silk Scarf', cat: 'accessories', sub: 'scarves', price: 2000, sale: 1200, colours: ['Rose', 'Blue'], sizes: 'none', desc: 'A lightweight silk-feel scarf with a hand-drawn floral print.' },
  { code: 'MS-SC-002', name: 'Pashmina Wrap', cat: 'accessories', sub: 'scarves', price: 5800, colours: ['Grey', 'Burgundy'], sizes: 'none', desc: 'A generous, soft-handle wrap for cooler evenings.' },
  { code: 'MS-JW-001', name: 'Pearl Drop Earrings', cat: 'accessories', sub: 'jewellery', price: 2400, colours: ['Gold', 'Silver'], sizes: 'none', returnable: false, desc: 'Pierced earrings with a pearl drop. For hygiene reasons pierced jewellery cannot be returned.' },
  { code: 'MS-JW-002', name: 'Layered Chain Necklace', cat: 'accessories', sub: 'jewellery', price: 3200, colours: ['Gold', 'Silver'], sizes: 'none', desc: 'Two delicate layers with an adjustable extender chain.' },
  { code: 'MS-JW-003', name: 'Statement Cuff Bracelet', cat: 'accessories', sub: 'jewellery', price: 2900, colours: ['Gold', 'Silver'], sizes: 'none', desc: 'A polished open cuff that fits most wrists.' },
  { code: 'MS-SK-001', name: 'Leather Care Kit', cat: 'accessories', sub: 'shoe-care', price: 1600, colours: ['Black'], sizes: 'none', desc: 'Cleaner, conditioner and a soft cloth to keep leather looking new.' },
  { code: 'MS-SK-002', name: 'Suede Protector Spray', cat: 'accessories', sub: 'shoe-care', price: 1200, colours: ['White'], sizes: 'none', desc: 'Water and stain repellent for suede and nubuck.' },
];

export const PROMOS = [
  { code: 'WELCOME10', kind: 'percentage', value: 10, startsDays: -60, endsDays: 120, min: 3000, limit: null, per: 1 },
  { code: 'FLAT500', kind: 'fixed', value: 500, startsDays: -30, endsDays: 90, min: 4000, limit: 200, per: 2 },
  { code: 'SHOES15', kind: 'percentage', value: 15, startsDays: -20, endsDays: 60, min: 8000, limit: null, per: null },
  { code: 'SUMMER20', kind: 'percentage', value: 20, startsDays: -150, endsDays: -45, min: 0, limit: null, per: null },
  { code: 'ONEUSE', kind: 'fixed', value: 300, startsDays: -5, endsDays: 30, min: 1500, limit: 1, per: 1 },
] as const;
