import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import {
  PrismaClient,
  UserRole,
  UserStatus,
  ProductStatus,
  ProductType,
  ProductCategoryType,
  ProductCondition,
  ProductAuthenticityType,
  ProductDisplayType,
  ProductMediaType,
  ProductImageRole,
  CosmeticTexture,
  JewelryCategory,
  JewelryMaterialType,
  BannerType,
  BannerStatus,
  PromoCarouselBannerStatus,
  OrderStatus,
  OrderPaymentStatus,
  OrderPaymentMethod,
  CouponDiscountType,
  NewsletterStatus,
  SupportRequestStatus,
} from '../generated/client';
import { PrismaPg } from '@prisma/adapter-pg';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is not set');
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('--- Starting Master Database Seeding ---');

  // 1. ADMIN USER
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase() || 'admin@example.com';
  const adminPassword = process.env.ADMIN_PASSWORD || 'adminpassword';
  const hashedAdminPassword = await bcrypt.hash(adminPassword, 10);

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      name: 'System Administrator',
      password: hashedAdminPassword,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
    },
    create: {
      name: 'System Administrator',
      email: adminEmail,
      password: hashedAdminPassword,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
    },
  });
  console.log(`[Admin] Seeded admin user: ${admin.email}`);

  // 2. 10 CUSTOMERS WITH SAVED ADDRESSES
  const customerPassword = await bcrypt.hash('customer123', 10);
  const customersData = [
    { name: 'Anika Rahman', email: 'anika.rahman@example.test', phone: '+8801711000001', address: 'House 12, Road 5, Dhanmondi', city: 'Dhaka', area: 'inside' },
    { name: 'Tanvir Ahmed', email: 'tanvir.ahmed@example.test', phone: '+8801711000002', address: 'Flat 4B, Sector 3, Uttara', city: 'Dhaka', area: 'inside' },
    { name: 'Sadia Islam', email: 'sadia.islam@example.test', phone: '+8801711000003', address: '45 GEC Circle', city: 'Chittagong', area: 'outside' },
    { name: 'Rahim Chowdhury', email: 'rahim.chowdhury@example.test', phone: '+8801711000004', address: 'Plot 8, Banani DOHS', city: 'Dhaka', area: 'inside' },
    { name: 'Farhana Yasmin', email: 'farhana.yasmin@example.test', phone: '+8801711000005', address: '22 Zindabazar', city: 'Sylhet', area: 'outside' },
    { name: 'Naimur Reza', email: 'naimur.reza@example.test', phone: '+8801711000006', address: 'Holding 33, Mirpur 10', city: 'Dhaka', area: 'inside' },
    { name: 'Samira Khan', email: 'samira.khan@example.test', phone: '+8801711000007', address: 'House 7, Gulshan 2', city: 'Dhaka', area: 'inside' },
    { name: 'Mehedi Hasan', email: 'mehedi.hasan@example.test', phone: '+8801711000008', address: '18 Station Road', city: 'Rajshahi', area: 'outside' },
    { name: 'Nusrat Jahan', email: 'nusrat.jahan@example.test', phone: '+8801711000009', address: 'House 19, Mohammadpur', city: 'Dhaka', area: 'inside' },
    { name: 'Tareq Mahmud', email: 'tareq.mahmud@example.test', phone: '+8801711000010', address: 'Flat 2A, Bashundhara R/A', city: 'Dhaka', area: 'inside' },
  ];

  const seededUsers = [];
  for (const c of customersData) {
    const user = await prisma.user.upsert({
      where: { email: c.email },
      update: {
        name: c.name,
        phoneNumber: c.phone,
        role: UserRole.USER,
        status: UserStatus.ACTIVE,
      },
      create: {
        name: c.name,
        email: c.email,
        phoneNumber: c.phone,
        password: customerPassword,
        role: UserRole.USER,
        status: UserStatus.ACTIVE,
      },
    });

    await prisma.savedAddress.deleteMany({ where: { userId: user.id } });
    await prisma.savedAddress.create({
      data: {
        userId: user.id,
        label: 'Home Address',
        recipientName: c.name,
        recipientPhone: c.phone,
        addressLine: c.address,
        city: c.city,
        deliveryArea: c.area,
        isDefault: true,
      },
    });
    seededUsers.push(user);
  }
  console.log(`[Users] Seeded ${seededUsers.length} customer accounts with addresses.`);

  // 3. 10 BRANDS
  const brandsData = [
    { name: 'Aura Skincare', slug: 'aura-skincare', country: 'France', description: 'Clean botanical skincare serums and moisturizers.' },
    { name: 'Lumina Derma', slug: 'lumina-derma', country: 'Germany', description: 'Advanced dermatological formulations for everyday radiance.' },
    { name: 'Velvet Botanics', slug: 'velvet-botanics', country: 'United Kingdom', description: 'Gentle clarifying essences and hydrating facial solutions.' },
    { name: 'Glow Science', slug: 'glow-science', country: 'Canada', description: 'High-potency skin essentials with transparent ingredients.' },
    { name: 'Pure Balance', slug: 'pure-balance', country: 'South Korea', description: 'Minimalist soothing skin hydration and balancing barriers.' },
    { name: 'Shobnow Fine Jewelry', slug: 'shobnow-fine-jewelry', country: 'Bangladesh', description: 'Handcrafted fine gold, silver, and gemstone designs.' },
    { name: 'Artisan Goldworks', slug: 'artisan-goldworks', country: 'Italy', description: 'Modern Italian-inspired golden silhouettes and accessories.' },
    { name: 'Elegance Gemstones', slug: 'elegance-gemstones', country: 'United States', description: 'Signature sparkling gemstone and solitaire jewelry pieces.' },
    { name: 'Nova Atelier', slug: 'nova-atelier', country: 'France', description: 'Minimalist geometric studs, delicate chains, and hoops.' },
    { name: 'Luxe Solitaire', slug: 'luxe-solitaire', country: 'United Kingdom', description: 'Timeless sparkle, anniversary bands, and evening pendants.' },
  ];

  const seededBrands = [];
  for (const b of brandsData) {
    const brand = await prisma.brand.upsert({
      where: { slug: b.slug },
      update: {
        name: b.name,
        logo: `/uploads/brands/${b.slug}.svg`,
        country: b.country,
        description: b.description,
        isActive: true,
      },
      create: {
        name: b.name,
        slug: b.slug,
        logo: `/uploads/brands/${b.slug}.svg`,
        country: b.country,
        description: b.description,
        isActive: true,
      },
    });
    seededBrands.push(brand);
  }
  console.log(`[Brands] Seeded ${seededBrands.length} brands.`);

  // 4. CATEGORIES & SUBCATEGORIES
  const cosmeticsCat = await prisma.category.upsert({
    where: { slug: 'cosmetics' },
    update: { name: 'Cosmetics', sortOrder: 0, isActive: true },
    create: { name: 'Cosmetics', slug: 'cosmetics', sortOrder: 0, isActive: true },
  });

  const jewelryCat = await prisma.category.upsert({
    where: { slug: 'jewelry' },
    update: { name: 'Jewelry', sortOrder: 1, isActive: true },
    create: { name: 'Jewelry', slug: 'jewelry', sortOrder: 1, isActive: true },
  });

  const cosmeticsSubcategories = [
    { name: 'Serums', slug: 'serums', image: '/uploads/products/catalog/niacinamide-serum.jpg' },
    { name: 'Moisturizers', slug: 'moisturizers', image: '/uploads/products/catalog/moisturizing-factors-cream.jpg' },
    { name: 'Cleansers', slug: 'cleansers', image: '/uploads/products/catalog/squalane-cleanser.jpg' },
    { name: 'Exfoliating Toners', slug: 'exfoliating-toners', image: '/uploads/products/catalog/glycolic-toner.jpg' },
    { name: 'Facial Oils', slug: 'facial-oils', image: '/uploads/products/catalog/plant-squalane.jpg' },
    { name: 'Eye Creams & Serums', slug: 'eye-creams-serums', image: '/uploads/products/catalog/caffeine-eye-serum.jpg' },
    { name: 'Barrier Support', slug: 'barrier-support', image: '/uploads/products/catalog/soothing-barrier-serum.jpg' },
    { name: 'Suspensions & Creams', slug: 'suspensions-creams', image: '/uploads/products/catalog/azelaic-suspension.jpg' },
    { name: 'Daily Sunscreens', slug: 'daily-sunscreens', image: '/uploads/products/demo-catalog/demo-glowshield-sunscreen.png' },
    { name: 'Acne & Clarity', slug: 'acne-clarity', image: '/uploads/products/catalog/salicylic-solution.jpg' },
  ];

  const jewelrySubcategories = [
    { name: 'Earrings', slug: 'earrings', image: '/uploads/products/catalog/polished-hoop-earrings.jpg' },
    { name: 'Necklaces', slug: 'necklaces', image: '/uploads/products/catalog/cable-chain-necklace.jpg' },
    { name: 'Rings', slug: 'rings', image: '/uploads/products/catalog/cz-solitaire-ring.jpg' },
    { name: 'Bracelets', slug: 'bracelets', image: '/uploads/products/catalog/tennis-bracelet.jpg' },
    { name: 'Anklets', slug: 'anklets', image: '/uploads/products/catalog/chain-anklet.jpg' },
    { name: 'Bangles', slug: 'bangles', image: '/uploads/products/catalog/slim-bangle.jpg' },
    { name: 'Pendants', slug: 'pendants', image: '/uploads/products/catalog/round-pendant-necklace.jpg' },
    { name: 'Bar Studs', slug: 'bar-studs', image: '/uploads/products/catalog/bar-stud-earrings.jpg' },
    { name: 'Pearl Jewelry', slug: 'pearl-jewelry', image: '/uploads/products/catalog/pearl-stud-earrings.jpg' },
    { name: 'Drop Earrings', slug: 'drop-earrings', image: '/uploads/products/catalog/cz-drop-earrings.jpg' },
  ];

  const seededSubcategories: Record<string, string> = {};

  for (let i = 0; i < cosmeticsSubcategories.length; i++) {
    const item = cosmeticsSubcategories[i];
    const sub = await prisma.subCategory.upsert({
      where: { slug: item.slug },
      update: { name: item.name, image: item.image, sortOrder: i, categoryId: cosmeticsCat.id, isActive: true },
      create: { name: item.name, slug: item.slug, image: item.image, sortOrder: i, categoryId: cosmeticsCat.id, isActive: true },
    });
    seededSubcategories[item.slug] = sub.id;
  }

  for (let i = 0; i < jewelrySubcategories.length; i++) {
    const item = jewelrySubcategories[i];
    const sub = await prisma.subCategory.upsert({
      where: { slug: item.slug },
      update: { name: item.name, image: item.image, sortOrder: i, categoryId: jewelryCat.id, isActive: true },
      create: { name: item.name, slug: item.slug, image: item.image, sortOrder: i, categoryId: jewelryCat.id, isActive: true },
    });
    seededSubcategories[item.slug] = sub.id;
  }
  console.log(`[Categories] Seeded 2 main categories and 20 subcategories.`);

  // 5. 20 PRODUCTS (10 COSMETICS + 10 JEWELRY)
  const productsList = [
    // Cosmetics 1-10
    {
      sku: 'SKIN-SERUM-NIA-01',
      slug: 'radiance-niacinamide-10-zinc-clarifying-serum',
      name: 'Radiance Clarifying Niacinamide 10% + Zinc Serum',
      shortDescription: 'High-potency balancing serum for clear, even-toned skin and oil control.',
      description: 'A soothing water-based daily serum designed to minimize visible shine, refine skin texture, and restore healthy clarity.',
      categoryType: ProductCategoryType.COSMETICS,
      categoryId: cosmeticsCat.id,
      subCategoryId: seededSubcategories['serums'],
      brandId: seededBrands[0].id,
      price: 950,
      salePrice: 850,
      stock: 45,
      isFeatured: true,
      imageFile: 'niacinamide-serum.jpg',
      texture: CosmeticTexture.SERUM,
      volume: 30,
    },
    {
      sku: 'SKIN-SERUM-HYA-02',
      slug: 'ultra-hyaluronic-acid-b5-hydration-elixir',
      name: 'Ultra Hyaluronic Acid 2% + B5 Moisture Hydrator',
      shortDescription: 'Deep multi-depth hydration serum with pro-vitamin B5.',
      description: 'Provides intense moisture and plumping hydration for dry and dehydrated skin with multi-molecular hyaluronic acid.',
      categoryType: ProductCategoryType.COSMETICS,
      categoryId: cosmeticsCat.id,
      subCategoryId: seededSubcategories['serums'],
      brandId: seededBrands[1].id,
      price: 1250,
      salePrice: 1090,
      stock: 40,
      isFeatured: true,
      imageFile: 'hyaluronic-serum.jpg',
      texture: CosmeticTexture.SERUM,
      volume: 30,
    },
    {
      sku: 'SKIN-CREAM-AZE-03',
      slug: 'brightening-azelaic-acid-10-suspension',
      name: 'Brightening Azelaic Acid 10% Smoothing Cream',
      shortDescription: 'Multi-functional brightening cream for redness and texture.',
      description: 'Gently illuminates the skin tone while visibly improving skin texture and reducing the look of blemishes.',
      categoryType: ProductCategoryType.COSMETICS,
      categoryId: cosmeticsCat.id,
      subCategoryId: seededSubcategories['suspensions-creams'],
      brandId: seededBrands[2].id,
      price: 1850,
      salePrice: 1650,
      stock: 35,
      isFeatured: true,
      imageFile: 'azelaic-suspension.jpg',
      texture: CosmeticTexture.CREAM,
      volume: 30,
    },
    {
      sku: 'SKIN-MOIST-NMF-04',
      slug: 'natural-ceramide-barrier-daily-moisturizer',
      name: 'Ceramide Barrier Daily Moisture Cream + HA',
      shortDescription: 'Skin-identical moisturizing factors for lasting hydration.',
      description: 'Non-greasy hydrating cream enriched with amino acids, ceramides, and hyaluronic acid to strengthen skin surface protection.',
      categoryType: ProductCategoryType.COSMETICS,
      categoryId: cosmeticsCat.id,
      subCategoryId: seededSubcategories['moisturizers'],
      brandId: seededBrands[3].id,
      price: 990,
      salePrice: 890,
      stock: 50,
      isFeatured: true,
      imageFile: 'moisturizing-factors-cream.jpg',
      texture: CosmeticTexture.CREAM,
      volume: 50,
    },
    {
      sku: 'SKIN-CLEAN-SQL-05',
      slug: 'pure-squalane-nourishing-facial-cleanser',
      name: 'Pure Squalane Gentle Melt Cleanser',
      shortDescription: 'Gentle balm-to-oil cleanser that melts makeup and impurities.',
      description: 'A mild cleansing formulation designed to remove makeup while leaving the skin feeling smooth, hydrated, and supple.',
      categoryType: ProductCategoryType.COSMETICS,
      categoryId: cosmeticsCat.id,
      subCategoryId: seededSubcategories['cleansers'],
      brandId: seededBrands[4].id,
      price: 1390,
      salePrice: 1220,
      stock: 30,
      isFeatured: true,
      imageFile: 'squalane-cleanser.jpg',
      texture: CosmeticTexture.BALM,
      volume: 50,
    },
    {
      sku: 'SKIN-TONER-GLY-06',
      slug: 'glow-glycolic-acid-7-exfoliating-toner',
      name: 'Glow Exfoliating Glycolic Acid 7% Facial Toner',
      shortDescription: 'Gentle exfoliating solution for improved skin radiance.',
      description: 'Features 7% glycolic acid with soothing botanicals to brighten clarity and smooth uneven textural irregularities.',
      categoryType: ProductCategoryType.COSMETICS,
      categoryId: cosmeticsCat.id,
      subCategoryId: seededSubcategories['exfoliating-toners'],
      brandId: seededBrands[0].id,
      price: 1650,
      salePrice: 1490,
      stock: 28,
      isFeatured: true,
      imageFile: 'glycolic-toner.jpg',
      texture: CosmeticTexture.LIQUID,
      volume: 100,
    },
    {
      sku: 'SKIN-OIL-SQL-07',
      slug: 'pure-plant-derived-squalane-facial-oil',
      name: '100% Plant-Derived Squalane Hydrating Oil',
      shortDescription: 'Pure lightweight facial oil for moisture retention and softness.',
      description: 'A lightweight hydrocarbon solution that delivers fast-absorbing non-comedogenic moisture to skin and hair.',
      categoryType: ProductCategoryType.COSMETICS,
      categoryId: cosmeticsCat.id,
      subCategoryId: seededSubcategories['facial-oils'],
      brandId: seededBrands[1].id,
      price: 1150,
      salePrice: 990,
      stock: 32,
      isFeatured: true,
      imageFile: 'plant-squalane.jpg',
      texture: CosmeticTexture.OIL,
      volume: 30,
    },
    {
      sku: 'SKIN-EYE-CAF-08',
      slug: 'energizing-caffeine-5-eye-contour-serum',
      name: 'Energizing Caffeine 5% + EGCG Eye Contour Serum',
      shortDescription: 'Refreshing eye treatment targeting puffiness and dark shadows.',
      description: 'Formulated with high concentrations of caffeine and green tea catechins to refresh tired eye contours.',
      categoryType: ProductCategoryType.COSMETICS,
      categoryId: cosmeticsCat.id,
      subCategoryId: seededSubcategories['eye-creams-serums'],
      brandId: seededBrands[2].id,
      price: 1290,
      salePrice: 1150,
      stock: 40,
      isFeatured: true,
      imageFile: 'caffeine-eye-serum.jpg',
      texture: CosmeticTexture.SERUM,
      volume: 30,
    },
    {
      sku: 'SKIN-BARRIER-SOOTH-09',
      slug: 'soothing-ceramide-barrier-recovery-serum',
      name: 'Soothing Barrier Defense Recovery Serum',
      shortDescription: 'Multi-action restorative serum for sensitive and irritated skin.',
      description: 'Specially crafted with skin-identical lipids, phytoceramides, and vitamin B12 to comfort delicate and stressed skin barriers.',
      categoryType: ProductCategoryType.COSMETICS,
      categoryId: cosmeticsCat.id,
      subCategoryId: seededSubcategories['barrier-support'],
      brandId: seededBrands[3].id,
      price: 1950,
      salePrice: 1750,
      stock: 38,
      isFeatured: true,
      imageFile: 'soothing-barrier-serum.jpg',
      texture: CosmeticTexture.SERUM,
      volume: 30,
    },
    {
      sku: 'SKIN-ACNE-SAL-10',
      slug: 'clarifying-salicylic-acid-2-clarity-solution',
      name: 'Clarifying Salicylic Acid 2% Blemish Solution',
      shortDescription: 'Direct BHA treatment targeting blackheads and congestion.',
      description: 'Exfoliates within pore walls to combat congestion and support clearer, refreshed skin with consistent use.',
      categoryType: ProductCategoryType.COSMETICS,
      categoryId: cosmeticsCat.id,
      subCategoryId: seededSubcategories['acne-clarity'],
      brandId: seededBrands[4].id,
      price: 1100,
      salePrice: 980,
      stock: 35,
      isFeatured: true,
      imageFile: 'salicylic-solution.jpg',
      texture: CosmeticTexture.LIQUID,
      volume: 30,
    },

    // Jewelry 11-20
    {
      sku: 'JEW-HOOP-GOLD-01',
      slug: 'polished-gold-classic-hoop-earrings',
      name: 'Classic 18K Gold Polished Hoop Earrings',
      shortDescription: 'Timeless high-polish golden hoops for daily sophistication.',
      description: 'Crafted with premium durable finish, these lightweight hoops provide a comfortable secure click clasp and brilliant reflection.',
      categoryType: ProductCategoryType.JEWELRY,
      categoryId: jewelryCat.id,
      subCategoryId: seededSubcategories['earrings'],
      brandId: seededBrands[5].id,
      price: 3800,
      salePrice: 3400,
      stock: 25,
      isFeatured: true,
      imageFile: 'polished-hoop-earrings.jpg',
      jewelryCategory: JewelryCategory.EARRING,
    },
    {
      sku: 'JEW-CHAIN-NECK-02',
      slug: 'shimmering-cable-chain-necklace',
      name: 'Shimmering Golden Cable Chain Necklace',
      shortDescription: 'Delicate shimmering link chain suitable for standalone or layered wear.',
      description: 'An essential layering chain featuring precision-faceted links that catch light from every angle, finished with a sturdy lobster clasp.',
      categoryType: ProductCategoryType.JEWELRY,
      categoryId: jewelryCat.id,
      subCategoryId: seededSubcategories['necklaces'],
      brandId: seededBrands[6].id,
      price: 4500,
      salePrice: 3990,
      stock: 20,
      isFeatured: true,
      imageFile: 'cable-chain-necklace.jpg',
      jewelryCategory: JewelryCategory.NECKLACE,
    },
    {
      sku: 'JEW-RING-SOL-03',
      slug: 'brilliant-sparkle-solitaire-statement-ring',
      name: 'Brilliant Sparkle Solitaire Statement Ring',
      shortDescription: 'Flawless sparkling solitaire center stone set in fine 18K yellow gold.',
      description: 'A classic 4-prong solitaire setting showcasing an ultra-clear faceted brilliant stone with a comfortable comfort-fit rounded band.',
      categoryType: ProductCategoryType.JEWELRY,
      categoryId: jewelryCat.id,
      subCategoryId: seededSubcategories['rings'],
      brandId: seededBrands[7].id,
      price: 5200,
      salePrice: 4600,
      stock: 18,
      isFeatured: true,
      imageFile: 'cz-solitaire-ring.jpg',
      jewelryCategory: JewelryCategory.RING,
    },
    {
      sku: 'JEW-BRACE-TENNIS-04',
      slug: 'shimmering-gemstone-classic-tennis-bracelet',
      name: 'Timeless Gemstone Classic Tennis Bracelet',
      shortDescription: 'Continuous row of sparkling bezel-set gems with double safety lock.',
      description: 'Drape your wrist in pure elegance with this seamless tennis bracelet, designed for both daytime refinement and evening glamour.',
      categoryType: ProductCategoryType.JEWELRY,
      categoryId: jewelryCat.id,
      subCategoryId: seededSubcategories['bracelets'],
      brandId: seededBrands[8].id,
      price: 6800,
      salePrice: 5900,
      stock: 15,
      isFeatured: true,
      imageFile: 'tennis-bracelet.jpg',
      jewelryCategory: JewelryCategory.BRACELET,
    },
    {
      sku: 'JEW-ANKLET-CHAIN-05',
      slug: 'delicate-golden-breeze-chain-anklet',
      name: 'Delicate Golden Breeze Cable Chain Anklet',
      shortDescription: 'Subtle high-polish golden ankle chain with adjustable extender.',
      description: 'A chic, understated summer essential with water-resistant golden plating and custom extender links for an ideal fit.',
      categoryType: ProductCategoryType.JEWELRY,
      categoryId: jewelryCat.id,
      subCategoryId: seededSubcategories['anklets'],
      brandId: seededBrands[9].id,
      price: 2400,
      salePrice: 2100,
      stock: 22,
      isFeatured: true,
      imageFile: 'chain-anklet.jpg',
      jewelryCategory: JewelryCategory.ANKLET,
    },
    {
      sku: 'JEW-BANGLE-SLIM-06',
      slug: 'sculpted-minimalist-slim-gold-bangle',
      name: 'Sculpted Minimalist Slim Golden Bangle',
      shortDescription: 'Sleek oval bangle featuring an easy hinge closure.',
      description: 'Crafted with ergonomic contours for effortless wrist stacking, this sleek polished golden bangle is a modern jewelry staple.',
      categoryType: ProductCategoryType.JEWELRY,
      categoryId: jewelryCat.id,
      subCategoryId: seededSubcategories['bangles'],
      brandId: seededBrands[5].id,
      price: 4200,
      salePrice: 3750,
      stock: 19,
      isFeatured: true,
      imageFile: 'slim-bangle.jpg',
      jewelryCategory: JewelryCategory.BRACELET,
    },
    {
      sku: 'JEW-PEND-ROUND-07',
      slug: 'celestial-round-pendant-necklace',
      name: 'Celestial Halo Round Pendant Necklace',
      shortDescription: 'Glowing medallion pendant with micro-pavé accents.',
      description: 'A radiant talisman pendant on an adjustable chain, celebrating modern elegance with artisanal craftsmanship.',
      categoryType: ProductCategoryType.JEWELRY,
      categoryId: jewelryCat.id,
      subCategoryId: seededSubcategories['pendants'],
      brandId: seededBrands[6].id,
      price: 4900,
      salePrice: 4200,
      stock: 24,
      isFeatured: true,
      imageFile: 'round-pendant-necklace.jpg',
      jewelryCategory: JewelryCategory.PENDANT,
    },
    {
      sku: 'JEW-STUD-BAR-08',
      slug: 'geometric-modern-bar-stud-earrings',
      name: 'Geometric Modern Bar Stud Earrings',
      shortDescription: 'Architectural clean line studs in radiant yellow gold.',
      description: 'Crisp geometric lines and mirrored finish make these lightweight bar studs an effortless companion for daily wear.',
      categoryType: ProductCategoryType.JEWELRY,
      categoryId: jewelryCat.id,
      subCategoryId: seededSubcategories['bar-studs'],
      brandId: seededBrands[7].id,
      price: 2800,
      salePrice: 2450,
      stock: 30,
      isFeatured: true,
      imageFile: 'bar-stud-earrings.jpg',
      jewelryCategory: JewelryCategory.EARRING,
    },
    {
      sku: 'JEW-STUD-PEARL-09',
      slug: 'luminous-freshwater-pearl-stud-earrings',
      name: 'Luminous Natural Pearl Stud Earrings',
      shortDescription: 'Pristine lustrous pearl studs mounted on 18K gold posts.',
      description: 'Hand-selected luminous round pearls with deep iridescence and hypoallergenic solid posts for all-day comfort.',
      categoryType: ProductCategoryType.JEWELRY,
      categoryId: jewelryCat.id,
      subCategoryId: seededSubcategories['pearl-jewelry'],
      brandId: seededBrands[8].id,
      price: 3500,
      salePrice: 2990,
      stock: 25,
      isFeatured: true,
      imageFile: 'pearl-stud-earrings.jpg',
      jewelryCategory: JewelryCategory.EARRING,
    },
    {
      sku: 'JEW-DROP-CZ-10',
      slug: 'cascade-sparkling-drop-earrings',
      name: 'Cascade Sparkling Chandelier Drop Earrings',
      shortDescription: 'Graceful articulated drop earrings with crystal brilliance.',
      description: 'Movement-catching drop earrings that sway gracefully, reflecting light brilliantly for celebratory evenings.',
      categoryType: ProductCategoryType.JEWELRY,
      categoryId: jewelryCat.id,
      subCategoryId: seededSubcategories['drop-earrings'],
      brandId: seededBrands[9].id,
      price: 4700,
      salePrice: 4100,
      stock: 20,
      isFeatured: true,
      imageFile: 'cz-drop-earrings.jpg',
      jewelryCategory: JewelryCategory.EARRING,
    },
  ];

  const seededProducts = [];
  for (const p of productsList) {
    const product = await prisma.product.upsert({
      where: { sku: p.sku },
      update: {
        name: p.name,
        slug: p.slug,
        shortDescription: p.shortDescription,
        description: p.description,
        productType: ProductType.SIMPLE,
        productCategory: p.categoryType,
        condition: ProductCondition.NEW,
        authenticityType: ProductAuthenticityType.ORIGINAL,
        authenticityVerified: true,
        status: ProductStatus.ACTIVE,
        displayType: ProductDisplayType.NORMAL,
        price: p.price,
        salePrice: p.salePrice,
        stock: p.stock,
        isFeatured: p.isFeatured,
        isActive: true,
        isDeleted: false,
        categoryId: p.categoryId,
        subCategoryId: p.subCategoryId,
        brandId: p.brandId,
        sellerName: 'Shobnow Flagship Store',
      },
      create: {
        sku: p.sku,
        name: p.name,
        slug: p.slug,
        shortDescription: p.shortDescription,
        description: p.description,
        productType: ProductType.SIMPLE,
        productCategory: p.categoryType,
        condition: ProductCondition.NEW,
        authenticityType: ProductAuthenticityType.ORIGINAL,
        authenticityVerified: true,
        status: ProductStatus.ACTIVE,
        displayType: ProductDisplayType.NORMAL,
        price: p.price,
        salePrice: p.salePrice,
        stock: p.stock,
        isFeatured: p.isFeatured,
        isActive: true,
        isDeleted: false,
        categoryId: p.categoryId,
        subCategoryId: p.subCategoryId,
        brandId: p.brandId,
        sellerName: 'Shobnow Flagship Store',
      },
    });

    // Variant
    await prisma.productVariant.deleteMany({ where: { productId: product.id } });
    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        sku: `${p.sku}-STD`,
        variantName: 'Standard',
        sellingPrice: p.salePrice || p.price,
        stockQuantity: p.stock,
        isDefault: true,
        isActive: true,
      },
    });

    // Media
    await prisma.productMedia.deleteMany({ where: { productId: product.id } });
    const imageUrl = `/uploads/products/catalog/${p.imageFile}`;
    await prisma.productMedia.create({
      data: {
        productId: product.id,
        variantId: variant.id,
        imageUrl,
        thumbnailUrl: imageUrl,
        imageRole: ProductImageRole.FRONT,
        isPrimary: true,
        sortOrder: 0,
        altText: p.name,
      },
    });

    // Attributes
    await prisma.productAttribute.deleteMany({ where: { productId: product.id } });
    await prisma.productAttribute.createMany({
      data: [
        { productId: product.id, name: 'Authenticity', value: '100% Genuine Guaranteed', sortOrder: 0 },
        { productId: product.id, name: 'Condition', value: 'Brand New In Box', sortOrder: 1 },
        { productId: product.id, name: 'Return Policy', value: '7-day hassle-free exchange', sortOrder: 2 },
      ],
    });

    // Cosmetic Detail
    if (p.categoryType === ProductCategoryType.COSMETICS && p.texture && p.volume) {
      await prisma.cosmeticDetail.upsert({
        where: { productId: product.id },
        update: { texture: p.texture, volume: p.volume },
        create: { productId: product.id, texture: p.texture, volume: p.volume },
      });
    }

    // Jewelry Detail
    if (p.categoryType === ProductCategoryType.JEWELRY && p.jewelryCategory) {
      await prisma.jewelryDetail.upsert({
        where: { productId: product.id },
        update: {
          category: p.jewelryCategory,
          metalType: '18K Gold Plated Brass',
          finish: 'High Polish Gloss',
        },
        create: {
          productId: product.id,
          category: p.jewelryCategory,
          metalType: '18K Gold Plated Brass',
          finish: 'High Polish Gloss',
        },
      });
    }

    seededProducts.push(product);
  }
  console.log(`[Products] Seeded ${seededProducts.length} verified products with media, variants, and specs.`);

  // 6. 10 PRODUCT REVIEWS
  const reviewComments = [
    { rating: 5, title: 'Absolute game changer!', comment: 'The quality surpassed my expectations. Packaging was beautiful and delivery was fast.' },
    { rating: 5, title: 'Exceptional quality & look', comment: 'I have been using this daily and it feels premium. Highly recommend to everyone!' },
    { rating: 4, title: 'Very pleased with purchase', comment: 'Good value for money and looks just as shown on the website.' },
    { rating: 5, title: 'Superb craftsmanship', comment: 'Every detail is neat and elegant. Will definitely be placing more orders.' },
    { rating: 5, title: 'Delighted with the results', comment: 'Gentle on my skin and feels wonderful. Authentic product as described.' },
    { rating: 4, title: 'Great everyday essential', comment: 'Works seamlessly in my routine. Very satisfied with customer service too.' },
    { rating: 5, title: 'Stunning sparkle and finish', comment: 'Got so many compliments wearing this! The finish is dazzling.' },
    { rating: 5, title: 'Top notch quality', comment: 'Fast delivery in Dhaka and carefully packaged. 10/10 shopping experience.' },
    { rating: 5, title: 'Perfect gift choice', comment: 'Bought this as a surprise gift and it was loved instantly. Thank you Shobnow!' },
    { rating: 4, title: 'Dependable and elegant', comment: 'A reliable choice with top quality materials. Worth every taka.' },
  ];

  await prisma.productReview.deleteMany({});
  for (let i = 0; i < 10; i++) {
    const user = seededUsers[i % seededUsers.length];
    const product = seededProducts[i % seededProducts.length];
    const rev = reviewComments[i];

    await prisma.productReview.create({
      data: {
        productId: product.id,
        userId: user.id,
        rating: rev.rating,
        title: rev.title,
        comment: rev.comment,
        isVerifiedPurchase: true,
      },
    });
  }
  console.log(`[Reviews] Seeded 10 customer product reviews.`);

  // 7. BANNERS (Hero PRIMARY, SECONDARY, MIDDLE, LAST_MIDDLE, FOOTER)
  await prisma.banner.deleteMany({});

  // 1 Primary
  await prisma.banner.create({
    data: {
      id: 'banner-hero-primary-01',
      title: 'BEAUTY FESTIVAL\nGLOW YOUR WAY',
      subtitle: 'Discover skincare and radiant jewelry for your everyday signature look.',
      image: '/uploads/banners/beauty-festival-hero.png',
      targetUrl: '/shop',
      type: BannerType.PRIMARY,
      position: 1,
      sortOrder: 1,
      status: BannerStatus.ACTIVE,
    },
  });

  // 4 Secondary
  const secondaryBanners = [
    { id: 'banner-hero-sec-01', title: 'Skincare Essentials', subtitle: 'Find your everyday glow', file: 'skincare-essentials.png', pos: 1 },
    { id: 'banner-hero-sec-02', title: 'The Jewelry Edit', subtitle: 'A little shine for every day', file: 'jewelry-edit.png', pos: 2 },
    { id: 'banner-hero-sec-03', title: 'Beauty Favorites', subtitle: 'Discover something lovely', file: 'beauty-favorites.png', pos: 3 },
    { id: 'banner-hero-sec-04', title: 'Special Festival Edition', subtitle: 'Celebration collections for you', file: 'black-friday-beauty.png', pos: 4 },
  ];
  for (const b of secondaryBanners) {
    await prisma.banner.create({
      data: {
        id: b.id,
        title: b.title,
        subtitle: b.subtitle,
        image: `/uploads/banners/${b.file}`,
        targetUrl: '/shop',
        type: BannerType.SECONDARY,
        position: b.pos,
        sortOrder: b.pos,
        status: BannerStatus.ACTIVE,
      },
    });
  }

  // 1 Middle
  await prisma.banner.create({
    data: {
      id: 'banner-middle-01',
      title: 'Curated Elegance',
      subtitle: 'Premium cosmetics and timeless accessories',
      image: '/uploads/banners/beauty-festival-hero.png',
      targetUrl: '/shop',
      type: BannerType.MIDDLE,
      position: null,
      sortOrder: null,
      status: BannerStatus.ACTIVE,
    },
  });

  // 2 Last Middle (Dual Promo Banners)
  await prisma.banner.create({
    data: {
      id: 'banner-last-middle-01',
      title: 'Radiant Skincare Picks',
      subtitle: 'Pure formulations for a refreshed complexion',
      image: '/uploads/banners/skincare-essentials.png',
      targetUrl: '/shop?category=cosmetics',
      type: BannerType.LAST_MIDDLE,
      position: 1,
      sortOrder: null,
      status: BannerStatus.ACTIVE,
    },
  });
  await prisma.banner.create({
    data: {
      id: 'banner-last-middle-02',
      title: 'Golden Hour Jewelry',
      subtitle: 'Sparkle through day and night',
      image: '/uploads/banners/jewelry-edit.png',
      targetUrl: '/shop?category=jewelry',
      type: BannerType.LAST_MIDDLE,
      position: 2,
      sortOrder: null,
      status: BannerStatus.ACTIVE,
    },
  });

  // 2 Footer Banners
  await prisma.banner.create({
    data: {
      id: 'banner-footer-01',
      title: 'Hydration & Glow',
      subtitle: 'Gentle dermatological care',
      image: '/uploads/banners/skincare-essentials.png',
      targetUrl: '/shop?category=cosmetics',
      type: BannerType.FOOTER,
      position: 1,
      sortOrder: 1,
      status: BannerStatus.ACTIVE,
    },
  });
  await prisma.banner.create({
    data: {
      id: 'banner-footer-02',
      title: 'Luxury Jewelry Edit',
      subtitle: 'Charming modern accessories',
      image: '/uploads/banners/beauty-favorites.png',
      targetUrl: '/shop?category=jewelry',
      type: BannerType.FOOTER,
      position: 2,
      sortOrder: 2,
      status: BannerStatus.ACTIVE,
    },
  });
  console.log(`[Banners] Seeded Primary, Secondary, Middle, Dual Promo, and Footer banners.`);

  // 8. PROMO CAROUSEL BANNERS
  await prisma.promoCarouselBanner.deleteMany({});
  const promoCarouselList = [
    { id: 'promo-car-01', title: 'Grand Beauty Festival', subtitle: 'Glamour Makeup Special · Buy 2, Get 1 Free', file: 'beauty-festival.png', pos: 1 },
    { id: 'promo-car-02', title: 'Your Daily Glow', subtitle: 'Gentle skincare essentials for your daily routine', file: 'skincare-glow.png', pos: 2 },
    { id: 'promo-car-03', title: 'A Little Golden Moment', subtitle: 'Discover jewelry you will cherish forever', file: 'jewelry-edit.png', pos: 3 },
    { id: 'promo-car-04', title: 'Celebrate in Style', subtitle: 'Beauty, jewelry and more—find all your favorites', file: 'shopping-festival.png', pos: 4 },
  ];
  for (const p of promoCarouselList) {
    await prisma.promoCarouselBanner.create({
      data: {
        id: p.id,
        title: p.title,
        subtitle: p.subtitle,
        image: `/uploads/promo-carousel/${p.file}`,
        targetUrl: '/shop',
        position: p.pos,
        sortOrder: p.pos,
        status: PromoCarouselBannerStatus.ACTIVE,
      },
    });
  }
  console.log(`[PromoCarousel] Seeded 4 promotional carousel slides.`);

  // 9. PROMO BAR
  await prisma.promoBar.upsert({
    where: { id: 'main' },
    update: {
      headline: 'Free shipping on orders over ৳2000 | 100% Authentic Products',
      offerText: 'Special Weekend Sale: 15% OFF with coupon SAVE15',
      deliveryText: 'Express Same-Day Delivery in Dhaka',
      isActive: true,
      startsAt: null,
      endsAt: null,
    },
    create: {
      id: 'main',
      headline: 'Free shipping on orders over ৳2000 | 100% Authentic Products',
      offerText: 'Special Weekend Sale: 15% OFF with coupon SAVE15',
      deliveryText: 'Express Same-Day Delivery in Dhaka',
      isActive: true,
      startsAt: null,
      endsAt: null,
    },
  });
  console.log(`[PromoBar] Seeded active promotional top notification bar.`);

  // 10. 10 COUPONS
  const couponsList = [
    { code: 'WELCOME10', name: 'New Customer Welcome', description: '10% discount on your first order', type: CouponDiscountType.PERCENT, val: 10, minOrder: 1000 },
    { code: 'GLOW20', name: 'Glow Skincare Sale', description: '20% off all skincare products', type: CouponDiscountType.PERCENT, val: 20, minOrder: 2000 },
    { code: 'SAVE15', name: 'Weekend Special', description: '15% storewide discount', type: CouponDiscountType.PERCENT, val: 15, minOrder: 1500 },
    { code: 'BEAUTY500', name: 'Beauty Bonanza', description: '৳500 flat discount on orders over ৳3000', type: CouponDiscountType.FIXED, val: 500, minOrder: 3000 },
    { code: 'FREESHIP', name: 'Free Delivery Credit', description: '৳120 delivery fee waiver', type: CouponDiscountType.FIXED, val: 120, minOrder: 1200 },
    { code: 'JEWELRY1000', name: 'Fine Jewelry Treat', description: '৳1000 flat discount on luxury jewelry', type: CouponDiscountType.FIXED, val: 1000, minOrder: 5000 },
    { code: 'FESTIVAL50', name: 'Festival Voucher', description: '৳50 quick discount', type: CouponDiscountType.FIXED, val: 50, minOrder: 500 },
    { code: 'SKINCARE10', name: 'Pure Skincare', description: '10% discount on cleansers and serums', type: CouponDiscountType.PERCENT, val: 10, minOrder: 1200 },
    { code: 'VIP2026', name: 'VIP Member Exclusive', description: '25% discount for premium members', type: CouponDiscountType.PERCENT, val: 25, minOrder: 4000 },
    { code: 'SHOBNOW100', name: 'Shobnow Reward', description: '৳100 instant discount voucher', type: CouponDiscountType.FIXED, val: 100, minOrder: 1000 },
  ];

  await prisma.coupon.deleteMany({});
  for (const cp of couponsList) {
    await prisma.coupon.create({
      data: {
        code: cp.code,
        name: cp.name,
        description: cp.description,
        discountType: cp.type,
        discountValue: cp.val,
        minimumOrder: cp.minOrder,
        isActive: true,
      },
    });
  }
  console.log(`[Coupons] Seeded ${couponsList.length} promotional coupons.`);

  // 11. 10 ORDERS
  await prisma.orderPayment.deleteMany({});
  await prisma.orderEvent.deleteMany({});
  await prisma.orderItem.deleteMany({});
  await prisma.order.deleteMany({});

  const orderStatuses = [
    { status: OrderStatus.DELIVERY_CONFIRMED, payStatus: OrderPaymentStatus.CONFIRMED, method: OrderPaymentMethod.BKASH },
    { status: OrderStatus.DELIVERY_CONFIRMED, payStatus: OrderPaymentStatus.CONFIRMED, method: OrderPaymentMethod.NAGAD },
    { status: OrderStatus.PAYMENT_CONFIRMED, payStatus: OrderPaymentStatus.CONFIRMED, method: OrderPaymentMethod.CALL_CONFIRMATION },
    { status: OrderStatus.PAYMENT_CONFIRMED, payStatus: OrderPaymentStatus.CONFIRMED, method: OrderPaymentMethod.ROCKET },
    { status: OrderStatus.PAYMENT_REVIEW, payStatus: OrderPaymentStatus.SUBMITTED, method: OrderPaymentMethod.BKASH },
    { status: OrderStatus.PAYMENT_REVIEW, payStatus: OrderPaymentStatus.SUBMITTED, method: OrderPaymentMethod.BANK_TRANSFER },
    { status: OrderStatus.PENDING_PAYMENT, payStatus: OrderPaymentStatus.PENDING, method: OrderPaymentMethod.CALL_CONFIRMATION },
    { status: OrderStatus.PAYMENT_CONFIRMED, payStatus: OrderPaymentStatus.CONFIRMED, method: OrderPaymentMethod.BKASH },
    { status: OrderStatus.DELIVERY_CONFIRMED, payStatus: OrderPaymentStatus.CONFIRMED, method: OrderPaymentMethod.NAGAD },
    { status: OrderStatus.CANCELLED, payStatus: OrderPaymentStatus.REJECTED, method: OrderPaymentMethod.BKASH },
  ];

  for (let i = 0; i < 10; i++) {
    const user = seededUsers[i];
    const cfg = orderStatuses[i];
    const orderNum = `SN-2026-${String(i + 1).padStart(4, '0')}`;
    const prod1 = seededProducts[i % seededProducts.length];
    const prod2 = seededProducts[(i + 1) % seededProducts.length];
    const price1 = Number(prod1.salePrice || prod1.price);
    const price2 = Number(prod2.salePrice || prod2.price);
    const subtotal = price1 + price2;
    const deliveryFee = 60;
    const total = subtotal + deliveryFee;

    const order = await prisma.order.create({
      data: {
        orderNumber: orderNum,
        userId: user.id,
        status: cfg.status,
        paymentStatus: cfg.payStatus,
        paymentMethod: cfg.method,
        currencyCode: 'BDT',
        subtotal,
        discountAmount: 0,
        deliveryFee,
        total,
        recipientName: user.name || 'Valued Customer',
        recipientPhone: user.phoneNumber || '+8801711000000',
        recipientEmail: user.email,
        addressLine: `House ${10 + i}, Road ${i + 1}, Sector 4`,
        city: 'Dhaka',
        area: 'inside',
        createdAt: new Date(Date.now() - (10 - i) * 86400000),
      },
    });

    // Items
    await prisma.orderItem.create({
      data: {
        orderId: order.id,
        productId: prod1.id,
        productName: prod1.name,
        productSlug: prod1.slug,
        sku: prod1.sku,
        unitPrice: price1,
        quantity: 1,
        lineTotal: price1,
      },
    });
    await prisma.orderItem.create({
      data: {
        orderId: order.id,
        productId: prod2.id,
        productName: prod2.name,
        productSlug: prod2.slug,
        sku: prod2.sku,
        unitPrice: price2,
        quantity: 1,
        lineTotal: price2,
      },
    });

    // Payment record
    if (cfg.payStatus !== OrderPaymentStatus.PENDING) {
      await prisma.orderPayment.create({
        data: {
          orderId: order.id,
          method: cfg.method,
          status: cfg.payStatus,
          transactionId: `TRX-${cfg.method}-${1000 + i}`,
          payerPhone: user.phoneNumber || '+8801711000000',
          amount: total,
        },
      });
    }

    // Timeline event
    await prisma.orderEvent.create({
      data: {
        orderId: order.id,
        status: cfg.status,
        message: `Order #${orderNum} status set to ${cfg.status}`,
      },
    });
  }
  console.log(`[Orders] Seeded 10 customer orders with items, payments, and timelines.`);

  // 12. 10 WISHLIST ITEMS
  await prisma.wishlistItem.deleteMany({});
  for (let i = 0; i < 10; i++) {
    await prisma.wishlistItem.create({
      data: {
        userId: seededUsers[i].id,
        productId: seededProducts[(i + 3) % seededProducts.length].id,
      },
    });
  }
  console.log(`[Wishlist] Seeded 10 wishlist entries.`);

  // 13. 10 NEWSLETTER SUBSCRIBERS
  await prisma.newsletterSubscriber.deleteMany({});
  const subscriberEmails = [
    'vip.subscriber01@example.test',
    'vip.subscriber02@example.test',
    'vip.subscriber03@example.test',
    'vip.subscriber04@example.test',
    'vip.subscriber05@example.test',
    'vip.subscriber06@example.test',
    'vip.subscriber07@example.test',
    'vip.subscriber08@example.test',
    'vip.subscriber09@example.test',
    'vip.subscriber10@example.test',
  ];
  for (const email of subscriberEmails) {
    await prisma.newsletterSubscriber.create({
      data: {
        email,
        status: NewsletterStatus.SUBSCRIBED,
        source: 'storefront-footer',
      },
    });
  }
  console.log(`[Newsletter] Seeded 10 newsletter subscribers.`);

  // 14. 10 SUPPORT REQUESTS
  await prisma.supportRequest.deleteMany({});
  const supportTickets = [
    { name: 'Nafis Iqbal', email: 'nafis@example.test', phone: '+8801811223344', subject: 'Inquiry regarding shipping to Chittagong', message: 'Hello, what is the standard delivery timeline for outer Dhaka orders?', status: SupportRequestStatus.RESOLVED },
    { name: 'Sharmin Akter', email: 'sharmin@example.test', phone: '+8801911223344', subject: 'Product inquiry: Sensitive skin serum', message: 'Can you confirm if the Niacinamide serum is suitable for reactive skin?', status: SupportRequestStatus.RESOLVED },
    { name: 'Ashikur Rahman', email: 'ashik@example.test', phone: '+8801711223344', subject: 'Order status check for SN-2026-0003', message: 'Could you please confirm if my order has been dispatched today?', status: SupportRequestStatus.IN_PROGRESS },
    { name: 'Sabrina Hossain', email: 'sabrina@example.test', phone: '+8801611223344', subject: 'Ring sizing guidance', message: 'I want to purchase the solitaire ring. How do I determine my exact size?', status: SupportRequestStatus.NEW },
    { name: 'Zahid Hasan', email: 'zahid@example.test', phone: '+8801511223344', subject: 'Gift packaging request', message: 'Can my order be delivered with celebratory gift wrapping?', status: SupportRequestStatus.IN_PROGRESS },
    { name: 'Ruma Begum', email: 'ruma@example.test', phone: '+8801811556677', subject: 'Payment confirmation query', message: 'I paid via bKash and sent transaction id. Please verify payment.', status: SupportRequestStatus.RESOLVED },
    { name: 'Kamrul Islam', email: 'kamrul@example.test', phone: '+8801911556677', subject: 'Restock notification for Tennis Bracelet', message: 'When will additional pieces of the classic tennis bracelet arrive?', status: SupportRequestStatus.NEW },
    { name: 'Laila Arjumand', email: 'laila@example.test', phone: '+8801711556677', subject: 'Return & Exchange policy inquiry', message: 'Can I exchange a jewelry piece if the size does not fit comfortably?', status: SupportRequestStatus.RESOLVED },
    { name: 'Sabbir Hossain', email: 'sabbir@example.test', phone: '+8801611556677', subject: 'Wholesale / Corporate gift query', message: 'We are looking to order custom gift sets for an annual corporate event.', status: SupportRequestStatus.NEW },
    { name: 'Tasnim Ahmed', email: 'tasnim@example.test', phone: '+8801511556677', subject: 'Authenticity verification query', message: 'Are all cosmetics sourced with verified manufacturer batch codes?', status: SupportRequestStatus.RESOLVED },
  ];

  for (const st of supportTickets) {
    await prisma.supportRequest.create({
      data: {
        name: st.name,
        email: st.email,
        phone: st.phone,
        subject: st.subject,
        message: st.message,
        status: st.status,
      },
    });
  }
  console.log(`[Support] Seeded 10 customer support requests.`);

  console.log('--- Master Database Seeding Completed Successfully! ---');
}

main()
  .catch((e) => {
    console.error('Master seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
