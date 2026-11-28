# Product photos

Drop real photos here and the shop uses them automatically (no code change, no restart needed in dev).

* File name = product code: `MS-HL-001.jpg` (also `.jpeg .png .webp .avif`). Square, at least 900 x 900 px, under ~300 KB works best.
* Optional gallery: `MS-HL-001-2.jpg` and `MS-HL-001-3.jpg` are shown as the 2nd and 3rd product-page views.
* Priority per product: photo URL set in **Admin > Products** > file in this folder > built-in prototype photos (heels, sneakers, tote and shoulder bags only) > automatic on-topic Pexels photo of that product type (list in `src/lib/photoUrls.ts`; photos are free to use under the Pexels licence, credit: Pexels contributors).
* If any photo fails to load, the shop tries the next photo of the same product type, and finally shows a plain grey placeholder (never a broken image or a drawing).
* Only use photos you own or are licensed to use.

Fastest: `npm run images:fetch` downloads free Pexels/Unsplash photos for every product (see the main README).

Bulk import from your own links (needs normal internet): make a CSV with `code,url` lines, then `npm run images:import -- photos.csv`.
Check progress with `npm run images:list`.

## Product codes

| Code | Product | Category / sub-category |
|---|---|---|
| MS-HL-001 | Block Heel Court Pumps | shoes / heels |
| MS-HL-002 | Stiletto Slingbacks | shoes / heels |
| MS-HL-003 | Satin Ankle-Strap Heels | shoes / heels |
| MS-FL-001 | Leather Ballet Flats | shoes / flats |
| MS-FL-002 | Pointed Mule Flats | shoes / flats |
| MS-SD-001 | Braided Strap Sandals | shoes / sandals |
| MS-SD-002 | Crystal Embellished Sandals | shoes / sandals |
| MS-SN-001 | City Court Sneakers | shoes / sneakers |
| MS-SN-002 | Chunky Platform Sneakers | shoes / sneakers |
| MS-BT-001 | Leather Ankle Boots | shoes / boots |
| MS-BT-002 | Knee-High Suede Boots | shoes / boots |
| MS-BR-001 | Pearl Bridal Heels | shoes / bridal-formal |
| MS-BR-002 | Embroidered Bridal Khussa | shoes / bridal-formal |
| MS-TT-001 | Leather Tote | handbags / tote |
| MS-TT-002 | Canvas Everyday Tote | handbags / tote |
| MS-CL-001 | Evening Clutch Bag | handbags / clutch |
| MS-CL-002 | Beaded Wedding Clutch | handbags / clutch |
| MS-SH-001 | Quilted Shoulder Bag | handbags / shoulder |
| MS-SH-002 | Slouchy Hobo Bag | handbags / shoulder |
| MS-CB-001 | Mini Crossbody Bag | handbags / crossbody |
| MS-CB-002 | Chain Strap Crossbody | handbags / crossbody |
| MS-BP-001 | Faux Leather Backpack | handbags / backpack |
| MS-BP-002 | Mini Canvas Backpack | handbags / backpack |
| MS-WL-001 | Zip-Around Wallet | accessories / wallets |
| MS-WL-002 | Compact Card Holder | accessories / wallets |
| MS-BE-001 | Classic Leather Belt | accessories / belts |
| MS-BE-002 | Woven Elastic Belt | accessories / belts |
| MS-SG-001 | Cat-Eye Sunglasses | accessories / sunglasses |
| MS-SG-002 | Oversized Round Sunglasses | accessories / sunglasses |
| MS-SC-001 | Printed Silk Scarf | accessories / scarves |
| MS-SC-002 | Pashmina Wrap | accessories / scarves |
| MS-JW-001 | Pearl Drop Earrings | accessories / jewellery |
| MS-JW-002 | Layered Chain Necklace | accessories / jewellery |
| MS-JW-003 | Statement Cuff Bracelet | accessories / jewellery |
| MS-SK-001 | Leather Care Kit | accessories / shoe-care |
| MS-SK-002 | Suede Protector Spray | accessories / shoe-care |
