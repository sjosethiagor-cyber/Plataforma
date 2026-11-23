// Presets e configurações oficiais 2026 para a Plataforma3D
export const PRINTER_PROFILES = [
  { id: 'bambu-a1-mini', name: 'Bambu Lab A1 Mini', watts: 80, kw: 0.08, category: 'bambu', desc: 'Leve e eficiente (~80W)' },
  { id: 'bambu-a1', name: 'Bambu Lab A1', watts: 110, kw: 0.11, category: 'bambu', desc: 'Média de 110W' },
  { id: 'bambu-p1p', name: 'Bambu Lab P1P', watts: 110, kw: 0.11, category: 'bambu', desc: 'Média de 110W' },
  { id: 'bambu-p1s', name: 'Bambu Lab P1S', watts: 120, kw: 0.12, category: 'bambu', desc: 'Fechada · Média de 120W' },
  { id: 'bambu-x1c', name: 'Bambu Lab X1 Carbon', watts: 130, kw: 0.13, category: 'bambu', desc: 'Gabinete aquecido (~130W)' },
  { id: 'bambu-h2d', name: 'Bambu Lab H2D', watts: 150, kw: 0.15, category: 'bambu', desc: 'Alta performance (~150W)' },
  { id: 'creality-ender3', name: 'Creality Ender 3 / V2 / V3', watts: 120, kw: 0.12, category: 'creality', desc: 'Mesa aquecida (~120W)' },
  { id: 'creality-k1', name: 'Creality K1 / K1 Max', watts: 140, kw: 0.14, category: 'creality', desc: 'CoreXY fechada (~140W)' },
  { id: 'neptune-4', name: 'Elegoo Neptune 4 / Pro', watts: 130, kw: 0.13, category: 'elegoo', desc: 'Alta velocidade (~130W)' },
  { id: 'resin-printer', name: 'Impressora de Resina (LCD 4K/8K)', watts: 65, kw: 0.065, category: 'resina', desc: 'UV LED (~65W)' },
  { id: 'custom', name: 'Personalizada (Definir Watts)', watts: 100, kw: 0.10, category: 'custom', desc: 'Defina o consumo manual' }
];

export const FILAMENT_PROFILES = [
  { id: 'pla', name: 'PLA Standard', defaultPrice: 80.00, density: 1.24 },
  { id: 'pla-silk', name: 'PLA Silk / Bicolor', defaultPrice: 110.00, density: 1.24 },
  { id: 'petg', name: 'PETG', defaultPrice: 85.00, density: 1.27 },
  { id: 'abs', name: 'ABS / ASA', defaultPrice: 90.00, density: 1.05 },
  { id: 'tpu', name: 'TPU / Flexível', defaultPrice: 135.00, density: 1.21 },
  { id: 'resina', name: 'Resina UV Standard (1L/kg)', defaultPrice: 120.00, density: 1.10 }
];

// Faixas oficiais de peso cobrado no Mercado Livre 2026 (maior entre peso físico e cubado C×L×A÷6000)
export const ML_WEIGHT_TIERS_GRAMS = [300, 500, 1000, 1500, 2000, 3000, 4000, 5000];

// Matriz oficial Mercado Envios (ajuda/40538 — produtos novos, Full/Coleta/Agências, Reputação Verde/Líder)
// Cada linha cruza a faixa de preço com os 8 degraus de peso acima (em R$).
export const ML_SHIPPING_MATRIX_2026 = [
  { minPrice: 0,   maxPrice: 19,       label: 'Abaixo de R$ 19',       rates: [5.65, 5.95, 6.05, 6.15, 6.25, 6.35, 6.45, 6.55] },
  { minPrice: 19,  maxPrice: 49,       label: 'De R$ 19 a R$ 48,99',   rates: [6.85, 6.95, 7.15, 7.35, 7.45, 8.65, 8.75, 8.85] },
  { minPrice: 49,  maxPrice: 79,       label: 'De R$ 49 a R$ 78,99',   rates: [8.15, 8.25, 8.45, 8.65, 8.75, 9.15, 9.75, 10.25] },
  { minPrice: 79,  maxPrice: 100,      label: 'De R$ 79 a R$ 99,99',   rates: [12.95, 13.85, 14.45, 14.75, 15.05, 16.45, 17.85, 19.75] },
  { minPrice: 100, maxPrice: 120,      label: 'De R$ 100 a R$ 119,99', rates: [14.95, 16.15, 16.85, 17.15, 17.65, 19.15, 20.75, 22.85] },
  { minPrice: 120, maxPrice: 150,      label: 'De R$ 120 a R$ 149,99', rates: [16.95, 18.15, 19.05, 19.45, 19.85, 21.65, 23.35, 26.05] },
  { minPrice: 150, maxPrice: 200,      label: 'De R$ 150 a R$ 199,99', rates: [19.05, 20.45, 21.35, 21.75, 22.25, 24.35, 26.35, 29.25] },
  { minPrice: 200, maxPrice: Infinity, label: 'R$ 200 ou mais',        rates: [21.65, 23.25, 24.45, 25.45, 25.55, 27.05, 29.25, 32.45] }
];

export const ML_STEP_CEILINGS = [18.90, 48.90, 78.90, 99.90, 119.90, 149.90, 199.90];

export const MARKETPLACE_CONFIG = {
  ml_premium: {
    id: 'ml_premium',
    name: 'Mercado Livre Premium',
    badge: '19% + Envio Tabela 2026',
    tag: 'ML',
    subTag: 'Premium',
    color: '#ffe600',
    commissionPercent: 19.0,
    freeShippingThreshold: 79.0,
    fixedFeeUnderThreshold: 8.15,
    shippingRatesByWeight: ML_WEIGHT_TIERS_GRAMS.map((maxGrams, i) => ({
      maxGrams,
      cost: ML_SHIPPING_MATRIX_2026[3].rates[i]
    })),
    info: '19% de comissão + tabela oficial de envio 2026 por faixa de preço e peso cobrado (físico ou cubado).'
  },
  ml_classico: {
    id: 'ml_classico',
    name: 'Mercado Livre Clássico',
    badge: '14% + Envio Tabela 2026',
    tag: 'ML',
    subTag: 'Clássico',
    color: '#ffe600',
    commissionPercent: 14.0,
    freeShippingThreshold: 79.0,
    fixedFeeUnderThreshold: 8.15,
    shippingRatesByWeight: ML_WEIGHT_TIERS_GRAMS.map((maxGrams, i) => ({
      maxGrams,
      cost: ML_SHIPPING_MATRIX_2026[3].rates[i]
    })),
    info: '14% de comissão + tabela oficial de envio 2026 por faixa de preço e peso cobrado (físico ou cubado).'
  },
  shopee_fge: {
    id: 'shopee_fge',
    name: 'Shopee (Frete Grátis Extra 2026)',
    badge: '20% + R$ 4,00',
    tag: 'Shopee',
    subTag: 'FGE 2026',
    color: '#ff5722',
    commissionPercent: 20.0, // 14% padrão + 6% FGE
    commissionCap: 103.00,   // teto de comissão por item
    fixedFee: 4.00,
    cpfExtraFee: 5.00,
    estimatedShipping: 5.00,
    info: 'Taxas 2026: 14% comissão + 6% Frete Grátis Extra (teto de R$ 103 por item) + R$ 4,00 por item vendido.'
  },
  shopee_padrao: {
    id: 'shopee_padrao',
    name: 'Shopee (Padrão sem FGE)',
    badge: '14% + R$ 4,00',
    tag: 'Shopee',
    subTag: 'Padrão',
    color: '#ff5722',
    commissionPercent: 14.0,
    commissionCap: 103.00,
    fixedFee: 4.00,
    cpfExtraFee: 5.00,
    estimatedShipping: 0.00,
    info: 'Taxas 2026: 14% de comissão (teto de R$ 103 por item) + R$ 4,00 por item vendido.'
  },
  tiktok_shop: {
    id: 'tiktok_shop',
    name: 'TikTok Shop',
    badge: '14% + R$ 4,00',
    tag: 'TikTok',
    subTag: 'Shop',
    color: '#00f2fe',
    commissionPercent: 14.0,
    fixedFee: 4.00,
    estimatedShipping: 0.00,
    info: 'TikTok Shop: 14% de comissão padrão + R$ 4,00 de taxa por venda.'
  },
  venda_direta: {
    id: 'venda_direta',
    name: 'Venda Física / Direta (Pix)',
    badge: '0% Taxa de Canal',
    tag: 'Física/Pix',
    subTag: '0% taxa',
    color: '#00e5a0',
    commissionPercent: 0.0,
    cardFeePercent: 3.5,
    fixedFee: 0.0,
    estimatedShipping: 0.0,
    info: 'Venda presencial ou direta. 0% de comissão no Pix/Dinheiro ou taxa da maquininha.'
  }
};
