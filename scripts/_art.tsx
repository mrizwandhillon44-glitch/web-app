import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import ProductArt from '../src/components/ProductArt';
const items: [string, string, string][] = [
  ['heels','Block Heel Court Pumps','#6E1E2C'],['heels','Stiletto Slingbacks','#1C1C1E'],['flats','Leather Ballet Flats','#D98C9B'],['sandals','Crystal Embellished Sandals','#C9A24D'],
  ['sneakers','City Court Sneakers','#F7F5F0'],['boots','Leather Ankle Boots','#6B4226'],['boots','Knee-High Suede Boots','#B98655'],['bridal-formal','Pearl Bridal Heels','#F1EBDD'],
  ['tote','Leather Tote','#1F2D4F'],['clutch','Beaded Wedding Clutch','#E3CFA3'],['shoulder','Quilted Shoulder Bag','#D98C9B'],['crossbody','Mini Crossbody Bag','#B3202A'],
  ['backpack','Faux Leather Backpack','#8A8F98'],['wallets','Zip-Around Wallet','#B98655'],['belts','Classic Leather Belt','#1C1C1E'],['sunglasses','Cat-Eye Sunglasses','#8A5A2B'],
  ['scarves','Printed Silk Scarf','#3D6AA8'],['jewellery','Pearl Drop Earrings','#C9A24D'],['jewellery','Layered Chain Necklace','#B9BDC4'],['jewellery','Statement Cuff Bracelet','#C9A24D'],['shoe-care','Leather Care Kit','#1C1C1E'],
];
const cells = items.map(([s,n,c]) => `<div style="width:200px"><div style="width:200px;height:200px;position:relative;border-radius:12px;overflow:hidden">${renderToStaticMarkup(<ProductArt sub={s} name={n} colour={c} seed={n} />)}</div><div style="font:11px sans-serif;margin-top:4px">${s}</div></div>`).join('');
fs.writeFileSync('/tmp/art.html', `<html><body style="margin:0;padding:12px;background:#fbf7f2"><style>.art{position:absolute;inset:0;width:100%;height:100%}</style><div style="display:flex;flex-wrap:wrap;gap:12px;width:1100px">${cells}</div></body></html>`);
