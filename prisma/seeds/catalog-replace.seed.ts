import 'dotenv/config';
import {
  BrandVerificationStatus,
  CompatibilityLevel,
  CosmeticTexture,
  DataSourceType,
  EvidenceStatus,
  JewelryCategory,
  JewelryMaterialType,
  PrismaClient,
  ProductAuthenticityType,
  ProductCategoryType,
  ProductCondition,
  ProductDisplayType,
  ProductStatus,
  ProductType,
} from '../generated/client';
import { PrismaPg } from '@prisma/adapter-pg';

type IngredientSeed = {
  name: string;
  role: string;
  concentration?: number;
};

type CosmeticSeed = {
  name: string;
  slug: string;
  sku: string;
  subcategory: string;
  shortDescription: string;
  ingredients: IngredientSeed[];
  concerns: string[];
  texture: CosmeticTexture;
  volume: number;
  price: number;
  salePrice?: number;
  stock: number;
  officialUrl: string;
  manufacturerTargets: string;
  usage: string;
  warnings: string;
  sizes?: Array<{
    label: string;
    volume: number;
    price: number;
    stock: number;
  }>;
};

type JewelrySeed = {
  name: string;
  slug: string;
  sku: string;
  subcategory: string;
  shortDescription: string;
  category: JewelryCategory;
  style: string;
  metal: string;
  finish: string;
  occasions: string[];
  price: number;
  stock: number;
  measurements: Array<{ type: string; value: number; unit: string }>;
  sizes?: string[];
  gemstone?: string;
};

const catalogSources = {
  ordinary: {
    name: 'The Ordinary official product pages',
    organization: 'DECIEM / The Ordinary',
    sourceUrl: 'https://theordinary.com/',
  },
  local: {
    name: 'Shop Now seed catalog notes',
    organization: 'Shop Now',
    sourceUrl: null,
  },
};

const cosmeticProducts: CosmeticSeed[] = [
  {
    name: 'Niacinamide 10% + Zinc 1% Oil Control Serum',
    slug: 'niacinamide-10-zinc-1-oil-control-serum',
    sku: 'TO-NIA-ZINC',
    subcategory: 'Serums',
    shortDescription: 'Water-based serum with niacinamide and zinc PCA.',
    ingredients: [
      { name: 'Niacinamide', role: 'Key active', concentration: 10 },
      { name: 'Zinc PCA', role: 'Key active', concentration: 1 },
    ],
    concerns: [
      'Blemish-prone appearance',
      'Visible shine',
      'Uneven texture',
      'Dullness',
    ],
    texture: CosmeticTexture.SERUM,
    volume: 30,
    price: 950,
    salePrice: 850,
    stock: 35,
    officialUrl:
      'https://theordinary.com/en-us/niacinamide-10-zinc-1-serum-100436.html',
    manufacturerTargets:
      'Signs of congestion, dryness, dullness, textural irregularities and visible shine; brand states it is suited to all skin types.',
    usage:
      'Apply a few drops to clean skin in the morning and evening, following the current package directions.',
    warnings:
      'Patch testing is advised. Stop use if irritation occurs. Formula and ingredient label may vary by region and over time.',
  },
  {
    name: 'Hyaluronic Acid 2% + B5 (Original Formulation)',
    slug: 'hyaluronic-acid-2-b5-original-serum',
    sku: 'TO-HA-B5-ORIG',
    subcategory: 'Serums',
    shortDescription:
      'Hydrating water-based serum with hyaluronic acid and panthenol.',
    ingredients: [
      { name: 'Sodium Hyaluronate', role: 'Key ingredient' },
      { name: 'Sodium Hyaluronate Crosspolymer', role: 'Key ingredient' },
      { name: 'Panthenol', role: 'Pro-vitamin B5' },
    ],
    concerns: ['Dehydration', 'Dryness'],
    texture: CosmeticTexture.SERUM,
    volume: 30,
    price: 1250,
    stock: 28,
    officialUrl:
      'https://theordinary.com/en-us/hyaluronic-acid-2-b5-serum-original-formulation-100425.html',
    manufacturerTargets:
      'Dehydration and dryness; brand states it is suited to all skin types.',
    usage:
      'Apply a few drops to clean skin in the morning and evening as directed on the package.',
    warnings:
      'Patch testing is advised. Stop use if irritation occurs. Formula and ingredient label may vary by region and over time.',
    sizes: [
      { label: '30 ml', volume: 30, price: 1250, stock: 18 },
      { label: '60 ml', volume: 60, price: 2050, stock: 10 },
    ],
  },
  {
    name: 'Azelaic Acid Suspension 10%',
    slug: 'azelaic-acid-suspension-10',
    sku: 'TO-AZA-10',
    subcategory: 'Serums',
    shortDescription: 'Silicone suspension formulated with 10% azelaic acid.',
    ingredients: [
      { name: 'Azelaic Acid', role: 'Key active', concentration: 10 },
    ],
    concerns: [
      'Uneven skin tone',
      'Uneven texture',
      'Dullness',
      'Visible redness',
    ],
    texture: CosmeticTexture.CREAM,
    volume: 30,
    price: 1850,
    salePrice: 1690,
    stock: 22,
    officialUrl:
      'https://theordinary.com/en-us/azelaic-acid-suspension-10-exfoliator-100407.html',
    manufacturerTargets:
      'Textural irregularities, dullness, look of redness and uneven skin tone; brand states it is suited to all skin types.',
    usage:
      'Use in the treatment step after water-based products and before heavier creams, following the package directions.',
    warnings:
      'Patch testing is advised. Avoid eyes and broken skin. Stop use if irritation occurs; follow the package and sun-protection guidance.',
    sizes: [
      { label: '30 ml', volume: 30, price: 1850, stock: 15 },
      { label: '100 ml', volume: 100, price: 3990, stock: 7 },
    ],
  },
  {
    name: 'Natural Moisturizing Factors + HA',
    slug: 'natural-moisturizing-factors-ha-moisturizer',
    sku: 'TO-NMF-HA',
    subcategory: 'Moisturizers',
    shortDescription:
      'Cream moisturizer with skin-identical moisturizing factors and hyaluronic acid.',
    ingredients: [
      { name: 'Glycerin', role: 'Humectant' },
      { name: 'Sodium Hyaluronate', role: 'Key ingredient' },
      { name: 'Urea', role: 'Natural moisturizing factor' },
      { name: 'Sodium PCA', role: 'Natural moisturizing factor' },
    ],
    concerns: ['Dryness', 'Dehydration'],
    texture: CosmeticTexture.CREAM,
    volume: 30,
    price: 950,
    stock: 32,
    officialUrl:
      'https://theordinary.com/en-us/natural-moisturizing-factors-ha-moisturizer-rdn-natural-moisturizing-factors-ha-30ml.html',
    manufacturerTargets:
      'Dryness; brand states it is suited to all skin types.',
    usage:
      'Apply after serums as the final moisturizing step, morning and evening as needed.',
    warnings:
      'Patch testing is advised. Check the current package ingredient list for sensitivities.',
    sizes: [
      { label: '30 ml', volume: 30, price: 950, stock: 20 },
      { label: '100 ml', volume: 100, price: 2150, stock: 12 },
    ],
  },
  {
    name: 'Salicylic Acid 2% Solution',
    slug: 'salicylic-acid-2-solution',
    sku: 'TO-SAL-2',
    subcategory: 'Serums',
    shortDescription:
      'Water-based 2% salicylic acid serum for blemish-prone skin.',
    ingredients: [
      { name: 'Salicylic Acid', role: 'Active ingredient', concentration: 2 },
    ],
    concerns: ['Blemish-prone appearance', 'Congestion', 'Uneven texture'],
    texture: CosmeticTexture.SERUM,
    volume: 30,
    price: 1100,
    stock: 24,
    officialUrl:
      'https://theordinary.com/en-us/salicylic-acid-2-solution-acne-control-100098.html',
    manufacturerTargets:
      'Acne, textural irregularities and signs of congestion; brand specifies acne-prone skin.',
    usage:
      'Use according to the package. The manufacturer describes use in the treatment step and gives specific frequency guidance.',
    warnings:
      'May increase irritation or dryness, especially alongside other topical acne treatments. Patch test; avoid eyes and follow daytime sun protection guidance.',
  },
  {
    name: 'Glycolic Acid 7% Exfoliating Toner',
    slug: 'glycolic-acid-7-exfoliating-toner',
    sku: 'TO-GLY-7-TONER',
    subcategory: 'Exfoliating Toners',
    shortDescription:
      'Water-based exfoliating toner formulated with 7% glycolic acid.',
    ingredients: [
      { name: 'Glycolic Acid', role: 'AHA exfoliant', concentration: 7 },
      { name: 'Aloe Barbadensis Leaf Water', role: 'Supporting ingredient' },
      { name: 'Panax Ginseng Root Extract', role: 'Supporting ingredient' },
    ],
    concerns: ['Uneven texture', 'Dullness', 'Uneven skin tone'],
    texture: CosmeticTexture.LIQUID,
    volume: 100,
    price: 1650,
    stock: 20,
    officialUrl:
      'https://theordinary.com/en-us/glycolic-acid-7-exfoliating-toner-100418.html',
    manufacturerTargets:
      'Textural irregularities, dullness and uneven skin tone; brand states it is suited to all skin types.',
    usage: 'Use in the evening as directed on the package; avoid the eye area.',
    warnings:
      'Do not use on sensitive, peeling or compromised skin. Exfoliation may increase sun sensitivity; use sun protection and patch test.',
    sizes: [
      { label: '100 ml', volume: 100, price: 1650, stock: 12 },
      { label: '240 ml', volume: 240, price: 2790, stock: 8 },
    ],
  },
  {
    name: 'Squalane Cleanser',
    slug: 'squalane-cleanser',
    sku: 'TO-SQUALANE-CLEANSER',
    subcategory: 'Cleansers',
    shortDescription:
      'Emollient cleanser designed to remove makeup and daily impurities.',
    ingredients: [
      { name: 'Squalane', role: 'Key ingredient' },
      { name: 'Coco-Caprylate/Caprate', role: 'Emollient cleanser base' },
    ],
    concerns: ['Cleansing', 'Dryness'],
    texture: CosmeticTexture.BALM,
    volume: 50,
    price: 1350,
    stock: 25,
    officialUrl:
      'https://theordinary.com/en-us/squalane-face-cleanser-100722.html',
    manufacturerTargets:
      'Makeup and daily impurity removal; use is described for all skin types by the manufacturer.',
    usage:
      'Warm a small amount between palms until it becomes an oil, massage over dry skin, then rinse as directed.',
    warnings:
      'Avoid direct eye contact. Check current packaging for the full ingredient list and directions.',
    sizes: [
      { label: '50 ml', volume: 50, price: 1350, stock: 15 },
      { label: '150 ml', volume: 150, price: 2550, stock: 10 },
    ],
  },
  {
    name: 'Soothing & Barrier Support Serum',
    slug: 'soothing-barrier-support-serum',
    sku: 'TO-SOOTH-BARRIER',
    subcategory: 'Barrier Support',
    shortDescription:
      'Emulsion serum with barrier-supporting and soothing technologies.',
    ingredients: [
      { name: 'Niacinamide', role: 'Key ingredient', concentration: 2 },
      { name: 'Centella Asiatica Phytotechnologies', role: 'Key ingredient' },
      { name: 'Bisabolol', role: 'Key ingredient' },
      { name: 'Ceramides', role: 'Key ingredient' },
    ],
    concerns: ['Barrier support', 'Visible redness', 'Dryness'],
    texture: CosmeticTexture.SERUM,
    volume: 30,
    price: 2490,
    stock: 16,
    officialUrl:
      'https://theordinary.com/en-us/soothing-barrier-support-serum-100634.html',
    manufacturerTargets:
      'Barrier support and the look of redness; brand states it is suited to all skin types.',
    usage:
      'Apply after cleansing and toning, in the morning or evening, as directed on the package.',
    warnings:
      'Patch test. Stop use if irritation occurs. Formula and ingredient list may vary by region and over time.',
  },
  {
    name: '100% Plant-Derived Squalane',
    slug: '100-percent-plant-derived-squalane',
    sku: 'TO-PLANT-SQUALANE',
    subcategory: 'Facial Oils',
    shortDescription: 'Lightweight emollient oil with plant-derived squalane.',
    ingredients: [
      {
        name: 'Squalane',
        role: 'Single-ingredient formulation',
        concentration: 100,
      },
    ],
    concerns: ['Dryness', 'Dehydration'],
    texture: CosmeticTexture.OIL,
    volume: 30,
    price: 1450,
    stock: 19,
    officialUrl:
      'https://theordinary.com/en-us/100-plant-derived-squalane-face-oil-rdn-100pct-plant-derived-squalane-30ml.html',
    manufacturerTargets:
      'Hydration and dryness; manufacturer describes the product as suitable for all skin types.',
    usage:
      'Apply a few drops to the face as needed, following the package directions.',
    warnings:
      'Patch testing is advised. Check the current label for the ingredient declaration and directions.',
  },
  {
    name: 'Caffeine Solution 5% + EGCG Eye Serum',
    slug: 'caffeine-solution-5-egcg-eye-serum',
    sku: 'TO-CAFFEINE-EGCG',
    subcategory: 'Eye Care',
    shortDescription: 'Water-based eye serum with caffeine and EGCG.',
    ingredients: [
      { name: 'Caffeine', role: 'Key active', concentration: 5 },
      { name: 'Epigallocatechin Gallatyl Glucoside', role: 'Key ingredient' },
    ],
    concerns: ['Dark circles', 'Puffiness'],
    texture: CosmeticTexture.SERUM,
    volume: 30,
    price: 1550,
    stock: 18,
    officialUrl:
      'https://theordinary.com/en-us/caffeine-solution-5-egcg-eye-serum-100412.html',
    manufacturerTargets:
      'Dark circles and puffiness around the eye area; brand states it is suited to all skin types.',
    usage:
      'Apply a small amount around the eye contour after cleansing and before heavier products, as directed on the package.',
    warnings:
      'Avoid direct contact with eyes. Patch test and stop use if irritation occurs.',
  },
];

const jewelryProducts: JewelrySeed[] = [
  {
    name: 'Minimalist Polished Hoop Earrings',
    slug: 'minimalist-polished-hoop-earrings',
    sku: 'SNS-EAR-HOOP-01',
    subcategory: 'Earrings',
    shortDescription: 'Lightweight, polished steel hoops for everyday wear.',
    category: JewelryCategory.EARRING,
    style: 'Minimalist',
    metal:
      'Stainless steel (sample specification; supplier verification pending)',
    finish: 'Polished silver tone',
    occasions: ['Everyday', 'Work'],
    price: 690,
    stock: 24,
    measurements: [
      { type: 'Outer diameter', value: 20, unit: 'mm' },
      { type: 'Hoop width', value: 3, unit: 'mm' },
    ],
  },
  {
    name: 'Gold-Tone Cubic Zirconia Solitaire Ring',
    slug: 'gold-tone-cubic-zirconia-solitaire-ring',
    sku: 'SNS-RING-CZ-01',
    subcategory: 'Rings',
    shortDescription:
      'Gold-tone band with a clear cubic zirconia centre stone.',
    category: JewelryCategory.RING,
    style: 'Solitaire',
    metal:
      'Stainless steel (sample specification; supplier verification pending)',
    finish: 'Gold-tone plated; plating durability not verified',
    occasions: ['Party', 'Gift'],
    price: 1190,
    stock: 18,
    measurements: [{ type: 'Stone diameter', value: 5, unit: 'mm' }],
    sizes: ['6', '7', '8'],
    gemstone: 'Cubic zirconia (simulated; supplier verification pending)',
  },
  {
    name: 'Everyday Cable Chain Necklace',
    slug: 'everyday-cable-chain-necklace',
    sku: 'SNS-NECK-CABLE-01',
    subcategory: 'Necklaces',
    shortDescription: 'Simple cable chain with adjustable everyday length.',
    category: JewelryCategory.NECKLACE,
    style: 'Classic',
    metal:
      'Stainless steel (sample specification; supplier verification pending)',
    finish: 'Polished silver tone',
    occasions: ['Everyday', 'Work'],
    price: 890,
    stock: 30,
    measurements: [
      { type: 'Chain length', value: 45, unit: 'cm' },
      { type: 'Extension', value: 5, unit: 'cm' },
    ],
    sizes: ['40 cm', '45 cm'],
  },
  {
    name: 'Imitation Pearl Stud Earrings',
    slug: 'imitation-pearl-stud-earrings',
    sku: 'SNS-EAR-PEARL-01',
    subcategory: 'Earrings',
    shortDescription:
      'Round imitation pearl studs with a simple post-back design.',
    category: JewelryCategory.EARRING,
    style: 'Classic',
    metal:
      'Stainless steel (sample specification; supplier verification pending)',
    finish: 'Silver tone',
    occasions: ['Work', 'Wedding guest'],
    price: 590,
    stock: 22,
    measurements: [{ type: 'Pearl diameter', value: 8, unit: 'mm' }],
    gemstone: 'Imitation pearl (simulated; not natural pearl)',
  },
  {
    name: 'Slim Everyday Bangle',
    slug: 'slim-everyday-bangle',
    sku: 'SNS-BANGLE-SLIM-01',
    subcategory: 'Bracelets & Bangles',
    shortDescription: 'Slim open bangle with a smooth rounded profile.',
    category: JewelryCategory.BRACELET,
    style: 'Minimalist',
    metal:
      'Stainless steel (sample specification; supplier verification pending)',
    finish: 'Gold tone; plating durability not verified',
    occasions: ['Everyday', 'Gift'],
    price: 990,
    stock: 16,
    measurements: [
      { type: 'Inner diameter', value: 60, unit: 'mm' },
      { type: 'Band width', value: 3, unit: 'mm' },
    ],
    sizes: ['Small', 'Medium'],
  },
  {
    name: 'Cubic Zirconia Tennis Bracelet',
    slug: 'cubic-zirconia-tennis-bracelet',
    sku: 'SNS-BRACELET-TENNIS-01',
    subcategory: 'Bracelets & Bangles',
    shortDescription:
      'Linked bracelet set with clear simulated cubic zirconia stones.',
    category: JewelryCategory.BRACELET,
    style: 'Dress',
    metal:
      'Stainless steel (sample specification; supplier verification pending)',
    finish: 'Rhodium-tone finish; supplier verification pending',
    occasions: ['Party', 'Wedding guest'],
    price: 1490,
    stock: 12,
    measurements: [
      { type: 'Bracelet length', value: 18, unit: 'cm' },
      { type: 'Stone diameter', value: 3, unit: 'mm' },
    ],
    gemstone: 'Cubic zirconia (simulated; supplier verification pending)',
  },
  {
    name: 'Round Pendant Chain Necklace',
    slug: 'round-pendant-chain-necklace',
    sku: 'SNS-NECK-PENDANT-01',
    subcategory: 'Necklaces',
    shortDescription: 'Small round pendant on a fine adjustable chain.',
    category: JewelryCategory.NECKLACE,
    style: 'Everyday',
    metal:
      'Stainless steel (sample specification; supplier verification pending)',
    finish: 'Gold tone; plating durability not verified',
    occasions: ['Everyday', 'Gift'],
    price: 1090,
    stock: 15,
    measurements: [
      { type: 'Chain length', value: 45, unit: 'cm' },
      { type: 'Pendant diameter', value: 12, unit: 'mm' },
    ],
    gemstone: 'Clear glass accent (supplier verification pending)',
  },
  {
    name: 'Adjustable Chain Anklet',
    slug: 'adjustable-chain-anklet',
    sku: 'SNS-ANKLET-CHAIN-01',
    subcategory: 'Anklets',
    shortDescription: 'Fine chain anklet with a short extension chain.',
    category: JewelryCategory.ANKLET,
    style: 'Minimalist',
    metal:
      'Stainless steel (sample specification; supplier verification pending)',
    finish: 'Polished silver tone',
    occasions: ['Everyday', 'Summer'],
    price: 650,
    stock: 20,
    measurements: [
      { type: 'Chain length', value: 23, unit: 'cm' },
      { type: 'Extension', value: 5, unit: 'cm' },
    ],
  },
  {
    name: 'Geometric Bar Stud Earrings',
    slug: 'geometric-bar-stud-earrings',
    sku: 'SNS-EAR-BAR-01',
    subcategory: 'Earrings',
    shortDescription: 'Small geometric bar studs with a clean modern profile.',
    category: JewelryCategory.EARRING,
    style: 'Geometric',
    metal:
      'Stainless steel (sample specification; supplier verification pending)',
    finish: 'Polished silver tone',
    occasions: ['Everyday', 'Work'],
    price: 520,
    stock: 26,
    measurements: [
      { type: 'Bar length', value: 10, unit: 'mm' },
      { type: 'Bar width', value: 2, unit: 'mm' },
    ],
  },
  {
    name: 'Cubic Zirconia Drop Earrings',
    slug: 'cubic-zirconia-drop-earrings',
    sku: 'SNS-EAR-DROP-CZ-01',
    subcategory: 'Earrings',
    shortDescription:
      'Drop earrings with clear simulated cubic zirconia accents.',
    category: JewelryCategory.EARRING,
    style: 'Dress',
    metal:
      'Stainless steel (sample specification; supplier verification pending)',
    finish: 'Gold tone; plating durability not verified',
    occasions: ['Party', 'Wedding guest'],
    price: 1290,
    stock: 10,
    measurements: [{ type: 'Total drop', value: 25, unit: 'mm' }],
    gemstone: 'Cubic zirconia (simulated; supplier verification pending)',
  },
];

const categoryDefinitions = [
  {
    name: 'Cosmetics',
    slug: 'cosmetics',
    sortOrder: 1,
    subcategories: [
      'Serums',
      'Moisturizers',
      'Cleansers',
      'Exfoliating Toners',
      'Eye Care',
      'Facial Oils',
      'Barrier Support',
    ],
  },
  {
    name: 'Jewelry',
    slug: 'jewelry',
    sortOrder: 2,
    subcategories: [
      'Rings',
      'Earrings',
      'Necklaces',
      'Bracelets & Bangles',
      'Anklets',
    ],
  },
];

const skinTypeSeeds = ['Normal', 'Dry', 'Oily', 'Combination', 'Sensitive'];
const concernSeeds = [
  'Blemish-prone appearance',
  'Visible shine',
  'Uneven texture',
  'Dullness',
  'Dehydration',
  'Dryness',
  'Uneven skin tone',
  'Visible redness',
  'Congestion',
  'Barrier support',
  'Dark circles',
  'Puffiness',
  'Cleansing',
];

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function requireLocalReplaceFlag() {
  if (!process.argv.includes('--replace')) {
    throw new Error(
      'Refusing to run: pass --replace to replace the existing catalog on the local database.',
    );
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to replace catalog when NODE_ENV=production.');
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is not configured.');
  const parsed = new URL(connectionString);
  const databaseName = parsed.pathname.replace(/^\//, '');
  if (
    !['localhost', '127.0.0.1', '::1'].includes(parsed.hostname) ||
    databaseName !== 'mydb'
  ) {
    throw new Error(
      'Refusing to replace catalog: this seed is restricted to the local mydb database.',
    );
  }
  return connectionString;
}

async function seed() {
  const connectionString = requireLocalReplaceFlag();
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  try {
    const before = await prisma.$queryRaw<
      Array<{ database: string }>
    >`SELECT current_database() AS database`;
    if (before[0]?.database !== 'mydb')
      throw new Error(
        'Connected database is not the permitted local mydb database.',
      );

    const countsBefore = await Promise.all([
      prisma.product.count(),
      prisma.brand.count(),
      prisma.category.count(),
      prisma.subCategory.count(),
      prisma.user.count(),
      prisma.order.count(),
      prisma.orderItem.count(),
    ]);
    console.log(
      `Replacing catalog in local database ${before[0].database}; current products/brands/categories/subcategories: ${countsBefore.slice(0, 4).join('/')}.`,
    );
    console.log(
      `Users and orders are outside the replacement scope and will be preserved (${countsBefore[4]} users, ${countsBefore[5]} orders, ${countsBefore[6]} order items).`,
    );

    const seeded = await prisma.$transaction(
      async (tx) => {
        // Product dependencies cascade from Product; order-item snapshots survive via SetNull.
        await tx.product.deleteMany();
        await tx.subCategory.deleteMany();
        await tx.category.deleteMany();
        await tx.brand.deleteMany();

        const ordinaryBrand = await tx.brand.create({
          data: {
            name: 'The Ordinary',
            slug: 'the-ordinary',
            country: 'Canada',
            website: 'https://theordinary.com/',
            description:
              'Brand name for sourced manufacturer product information. Shop Now has not verified supplier, batch, or product authenticity.',
            verificationStatus: BrandVerificationStatus.UNVERIFIED,
            isActive: true,
          },
        });
        const shopNowBrand = await tx.brand.create({
          data: {
            name: 'Shop Now Studio',
            slug: 'shop-now-studio',
            description:
              'Placeholder house-brand identity for jewelry catalog test records; no supplier or material certification is implied.',
            verificationStatus: BrandVerificationStatus.UNVERIFIED,
            isActive: true,
          },
        });

        const categoryMap = new Map<
          string,
          { id: string; subcategories: Map<string, string> }
        >();
        for (const definition of categoryDefinitions) {
          const category = await tx.category.create({
            data: {
              name: definition.name,
              slug: definition.slug,
              sortOrder: definition.sortOrder,
              isActive: true,
              isDeleted: false,
            },
          });
          const subcategoryMap = new Map<string, string>();
          for (const [index, name] of definition.subcategories.entries()) {
            const subcategory = await tx.subCategory.create({
              data: {
                name,
                slug: `${definition.slug}-${slugify(name)}`,
                sortOrder: index + 1,
                categoryId: category.id,
                isActive: true,
              },
            });
            subcategoryMap.set(name, subcategory.id);
          }
          categoryMap.set(definition.name, {
            id: category.id,
            subcategories: subcategoryMap,
          });
        }

        const source = await tx.dataSource.upsert({
          where: { name: catalogSources.ordinary.name },
          create: {
            name: catalogSources.ordinary.name,
            organization: catalogSources.ordinary.organization,
            sourceUrl: catalogSources.ordinary.sourceUrl,
            type: DataSourceType.BRAND,
            trustLevel: 80,
            isActive: true,
          },
          update: {
            organization: catalogSources.ordinary.organization,
            sourceUrl: catalogSources.ordinary.sourceUrl,
            type: DataSourceType.BRAND,
            trustLevel: 80,
            isActive: true,
          },
        });
        const demoSource = await tx.dataSource.upsert({
          where: { name: catalogSources.local.name },
          create: {
            name: catalogSources.local.name,
            organization: catalogSources.local.organization,
            type: DataSourceType.ADMIN,
            trustLevel: 0,
            isActive: true,
          },
          update: {
            organization: catalogSources.local.organization,
            type: DataSourceType.ADMIN,
            trustLevel: 0,
            isActive: true,
          },
        });

        const skinTypes = new Map<string, string>();
        for (const name of skinTypeSeeds) {
          const row = await tx.skinType.upsert({
            where: { name },
            create: { name, slug: slugify(name), isActive: true },
            update: { isActive: true },
          });
          skinTypes.set(name, row.id);
        }
        const concerns = new Map<string, string>();
        for (const name of concernSeeds) {
          const row = await tx.skinConcern.upsert({
            where: { name },
            create: { name, slug: slugify(name), isActive: true },
            update: { isActive: true },
          });
          concerns.set(name, row.id);
        }

        const ingredientNames = [
          ...new Set(
            cosmeticProducts.flatMap((product) =>
              product.ingredients.map((ingredient) => ingredient.name),
            ),
          ),
        ];
        const ingredientIds = new Map<string, string>();
        for (const name of ingredientNames) {
          const row = await tx.ingredient.upsert({
            where: { name },
            create: {
              name,
              slug: slugify(name),
              description:
                'Catalog ingredient reference. Review product-specific evidence and current packaging before making a suitability claim.',
              functions: [],
              safetyNotes:
                'May not suit every person. Check current product packaging and consult a qualified professional for persistent or serious skin concerns.',
              allergen: false,
            },
            update: {},
          });
          ingredientIds.set(name, row.id);
        }

        const steel = await tx.jewelryMaterial.upsert({
          where: { name: 'Stainless steel (sample, unverified)' },
          create: {
            name: 'Stainless steel (sample, unverified)',
            type: JewelryMaterialType.METAL,
            description:
              'Seed demonstration vocabulary only; actual alloy and nickel content require supplier documentation.',
          },
          update: {
            description:
              'Seed demonstration vocabulary only; actual alloy and nickel content require supplier documentation.',
          },
        });
        const cubicZirconia = await tx.gemstone.upsert({
          where: { name: 'Cubic zirconia (simulated, unverified)' },
          create: {
            name: 'Cubic zirconia (simulated, unverified)',
            description:
              'Sample catalog classification; stone identity and grading are not supplier-verified.',
          },
          update: {
            description:
              'Sample catalog classification; stone identity and grading are not supplier-verified.',
          },
        });
        const imitationPearl = await tx.gemstone.upsert({
          where: { name: 'Imitation pearl (simulated)' },
          create: {
            name: 'Imitation pearl (simulated)',
            description:
              'Simulated pearl-look component; not a natural or cultured pearl claim.',
          },
          update: {
            description:
              'Simulated pearl-look component; not a natural or cultured pearl claim.',
          },
        });
        const glass = await tx.gemstone.upsert({
          where: { name: 'Glass accent (unverified)' },
          create: {
            name: 'Glass accent (unverified)',
            description:
              'Sample catalog classification; exact component requires supplier confirmation.',
          },
          update: {
            description:
              'Sample catalog classification; exact component requires supplier confirmation.',
          },
        });

        for (const [index, item] of cosmeticProducts.entries()) {
          const catalogCategory = categoryMap.get('Cosmetics')!;
          const categoryId = catalogCategory.id;
          const subCategoryId = catalogCategory.subcategories.get(
            item.subcategory,
          )!;
          const productType = item.sizes
            ? ProductType.VARIABLE
            : ProductType.SIMPLE;
          const product = await tx.product.create({
            data: {
              name: item.name,
              slug: item.slug,
              sku: item.sku,
              productType,
              productCategory: ProductCategoryType.COSMETICS,
              condition: ProductCondition.NEW,
              authenticityType: ProductAuthenticityType.ORIGINAL,
              authenticityVerified: false,
              status: ProductStatus.ACTIVE,
              displayType:
                index < 2
                  ? ProductDisplayType.NEW_ARRIVAL
                  : ProductDisplayType.NORMAL,
              price: item.price,
              salePrice: item.salePrice,
              stock: item.stock,
              isFeatured: index === 0,
              isActive: true,
              isDeleted: false,
              shippingRequired: true,
              taxable: true,
              sellerName: 'Shop Now sample catalog',
              manufacturer: 'DECIEM (The Ordinary)',
              shortDescription: item.shortDescription,
              description: `${item.shortDescription}\n\nSeed record for local catalog and recommendation testing. Manufacturer information is cited below, but supplier, batch, local stock, price, and authenticity are not verified. Confirm the exact product packaging and supplier documentation before offering this as real inventory. Cosmetic suggestions are not medical advice.`,
              categoryId,
              subCategoryId,
              brandId: ordinaryBrand.id,
              metadata: {
                create: {
                  metaTitle: item.name,
                  metaDescription: item.shortDescription,
                  metaKeywords: [
                    'The Ordinary',
                    'skincare',
                    item.subcategory.toLowerCase(),
                  ],
                },
              },
              cosmeticDetails: {
                create: {
                  texture: item.texture,
                  skinTypes: [
                    'Normal',
                    'Dry',
                    'Oily',
                    'Combination',
                    'Sensitive',
                  ],
                  concerns: item.concerns,
                  benefits: item.concerns,
                  usageInstructions: item.usage,
                  warnings: item.warnings,
                  ingredientsLabel: `Key ingredients listed by the manufacturer: ${item.ingredients.map((ingredient) => ingredient.name).join(', ')}. This is not a complete INCI label; formulations can vary by region and date. Check the package.`,
                  fragranceFree: null,
                  alcoholFree: null,
                  vegan: null,
                  crueltyFree: null,
                  volume: item.volume,
                  volumeUnit: 'ml',
                },
              },
              ...(item.sizes
                ? {
                    variants: {
                      create: item.sizes.map((size, variantIndex) => ({
                        variantName: size.label,
                        sku: `${item.sku}-${size.volume}ML`,
                        volume: size.volume,
                        unit: 'ml',
                        sellingPrice: size.price,
                        stockQuantity: size.stock,
                        isDefault: variantIndex === 0,
                        isActive: true,
                      })),
                    },
                  }
                : {}),
            },
            select: { id: true },
          });

          await tx.productIngredient.createMany({
            data: item.ingredients.map((ingredient, order) => ({
              productId: product.id,
              ingredientId: ingredientIds.get(ingredient.name)!,
              concentration: ingredient.concentration,
              concentrationUnit:
                ingredient.concentration === undefined ? undefined : '%',
              ingredientRole: ingredient.role,
              isKeyIngredient: true,
              sortOrder: order,
              evidenceStatus: EvidenceStatus.PENDING,
            })),
          });
          for (const type of skinTypeSeeds) {
            await tx.productSkinCompatibility.create({
              data: {
                productId: product.id,
                skinTypeId: skinTypes.get(type)!,
                compatibility: CompatibilityLevel.UNKNOWN,
                notes: `No Shop Now compatibility review is recorded for ${type.toLowerCase()} skin. Check manufacturer guidance and patch test.`,
                evidenceStatus: EvidenceStatus.PENDING,
              },
            });
          }
          for (const concern of item.concerns) {
            await tx.productConcernCompatibility.create({
              data: {
                productId: product.id,
                concernId: concerns.get(concern)!,
                compatibility: CompatibilityLevel.UNKNOWN,
                notes:
                  'This is the manufacturer-stated product target, not a diagnosis or a verified personal recommendation.',
                evidenceStatus: EvidenceStatus.PENDING,
              },
            });
          }
          await tx.productDataEvidence.createMany({
            data: [
              {
                productId: product.id,
                dataSourceId: source.id,
                fieldName: 'key_ingredients',
                assertedValue: item.ingredients.map((ingredient) => ({
                  name: ingredient.name,
                  concentrationPercent: ingredient.concentration ?? null,
                })),
                status: EvidenceStatus.PENDING,
                citation: item.officialUrl,
              },
              {
                productId: product.id,
                dataSourceId: source.id,
                fieldName: 'manufacturer_targets',
                assertedValue: item.manufacturerTargets,
                status: EvidenceStatus.PENDING,
                citation: item.officialUrl,
              },
              {
                productId: product.id,
                dataSourceId: demoSource.id,
                fieldName: 'seed_price_stock_note',
                assertedValue:
                  'BDT price and stock are local test placeholders, not a current supplier quote or verified inventory.',
                status: EvidenceStatus.PENDING,
              },
            ],
          });
        }

        for (const item of jewelryProducts) {
          const catalogCategory = categoryMap.get('Jewelry')!;
          const product = await tx.product.create({
            data: {
              name: item.name,
              slug: item.slug,
              sku: item.sku,
              productType: item.sizes
                ? ProductType.VARIABLE
                : ProductType.SIMPLE,
              productCategory: ProductCategoryType.JEWELRY,
              condition: ProductCondition.NEW,
              authenticityType: ProductAuthenticityType.UNBRANDED,
              authenticityVerified: false,
              status: ProductStatus.ACTIVE,
              displayType: ProductDisplayType.NORMAL,
              price: item.price,
              stock: item.stock,
              isFeatured: false,
              isActive: true,
              isDeleted: false,
              shippingRequired: true,
              taxable: true,
              sellerName: 'Shop Now sample catalog',
              shortDescription: item.shortDescription,
              description: `${item.shortDescription}\n\nSeed record for local catalog testing only. Material, plating, stone identity, finish, dimensions, supplier, price, and stock are illustrative catalog values and have not been verified against a physical sample or supplier certificate. Do not treat this as a material or authenticity guarantee.`,
              categoryId: catalogCategory.id,
              subCategoryId: catalogCategory.subcategories.get(
                item.subcategory,
              )!,
              brandId: shopNowBrand.id,
              metadata: {
                create: {
                  metaTitle: item.name,
                  metaDescription: item.shortDescription,
                  metaKeywords: [
                    'jewelry',
                    item.subcategory.toLowerCase(),
                    item.style.toLowerCase(),
                  ],
                },
              },
              jewelryDetails: {
                create: {
                  category: item.category,
                  metalType: item.metal,
                  plating: item.finish,
                  finish: item.finish,
                  style: item.style,
                  gender: 'Unisex',
                  occasion: item.occasions,
                  careInstructions:
                    'Keep dry; avoid perfumes, household chemicals, and abrasive cleaning. These sample-care notes do not confirm the material composition.',
                  authenticityNotes:
                    'Unverified local seed item. Supplier, alloy, stone identity, and any precious-metal claims require documentation.',
                },
              },
              ...(item.sizes
                ? {
                    variants: {
                      create: item.sizes.map((size, variantIndex) => ({
                        variantName: size,
                        sku: `${item.sku}-${slugify(size).toUpperCase()}`,
                        size,
                        sellingPrice: item.price,
                        stockQuantity: Math.floor(
                          item.stock / item.sizes!.length,
                        ),
                        isDefault: variantIndex === 0,
                        isActive: true,
                      })),
                    },
                  }
                : {}),
            },
            select: { id: true },
          });
          const detail = await tx.jewelryDetail.findUniqueOrThrow({
            where: { productId: product.id },
            select: { id: true },
          });
          await tx.productJewelryMaterial.create({
            data: {
              productId: product.id,
              jewelryDetailId: detail.id,
              materialId: steel.id,
              isMainMaterial: true,
            },
          });
          await tx.jewelryMeasurement.createMany({
            data: item.measurements.map((measurement) => ({
              productId: product.id,
              jewelryDetailId: detail.id,
              measurementType: measurement.type,
              value: measurement.value,
              unit: measurement.unit,
              notes:
                'Illustrative seed measurement; confirm against physical sample.',
            })),
          });
          if (item.sizes) {
            await tx.jewelrySizeOption.createMany({
              data: item.sizes.map((size, order) => ({
                productId: product.id,
                label: 'Size',
                value: size,
                isAvailable: true,
                sortOrder: order,
              })),
            });
          }
          if (item.gemstone) {
            const gemstoneId = item.gemstone.startsWith('Cubic zirconia')
              ? cubicZirconia.id
              : item.gemstone.startsWith('Imitation pearl')
                ? imitationPearl.id
                : glass.id;
            await tx.productGemstone.create({
              data: {
                productId: product.id,
                jewelryDetailId: detail.id,
                gemstoneId,
              },
            });
          }
          await tx.productDataEvidence.create({
            data: {
              productId: product.id,
              dataSourceId: demoSource.id,
              fieldName: 'sample_jewelry_specifications',
              assertedValue: {
                metal: item.metal,
                finish: item.finish,
                measurements: item.measurements,
                gemstone: item.gemstone ?? null,
              },
              status: EvidenceStatus.PENDING,
              citation: 'Seeded sample data; no supplier evidence supplied.',
            },
          });
        }

        return {
          cosmetics: cosmeticProducts.length,
          jewelry: jewelryProducts.length,
        };
      },
      { maxWait: 10_000, timeout: 60_000 },
    );

    const [
      products,
      cosmetics,
      jewelry,
      brands,
      categories,
      subcategories,
      cosmeticsWithDetails,
      jewelryWithDetails,
      cosmeticEvidence,
      orders,
      users,
    ] = await Promise.all([
      prisma.product.count(),
      prisma.product.count({
        where: { productCategory: ProductCategoryType.COSMETICS },
      }),
      prisma.product.count({
        where: { productCategory: ProductCategoryType.JEWELRY },
      }),
      prisma.brand.count(),
      prisma.category.count(),
      prisma.subCategory.count(),
      prisma.cosmeticDetail.count(),
      prisma.jewelryDetail.count(),
      prisma.productDataEvidence.count({
        where: {
          fieldName: { in: ['key_ingredients', 'manufacturer_targets'] },
        },
      }),
      prisma.order.count(),
      prisma.user.count(),
    ]);
    const result = {
      ...seeded,
      verifiedCounts: {
        products,
        cosmetics,
        jewelry,
        brands,
        categories,
        subcategories,
        cosmeticsWithDetails,
        jewelryWithDetails,
        cosmeticEvidence,
      },
      preserved: { orders, users },
    };
    if (
      products !== 20 ||
      cosmetics !== 10 ||
      jewelry !== 10 ||
      cosmeticsWithDetails !== 10 ||
      jewelryWithDetails !== 10
    ) {
      throw new Error(`Seed verification failed: ${JSON.stringify(result)}`);
    }
    console.log('Catalog seed and database checks passed:');
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

void seed().catch((error: unknown) => {
  console.error(
    'Catalog replacement seed failed:',
    error instanceof Error ? error.message : 'unknown error',
  );
  process.exitCode = 1;
});
