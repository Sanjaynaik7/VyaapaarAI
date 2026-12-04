import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Category } from '../models/Category.js';
import { Business } from '../models/Business.js';
import { User } from '../models/User.js';
import { Product } from '../models/Product.js';
import { Customer } from '../models/Customer.js';
import { Enquiry } from '../models/Enquiry.js';
import { Quotation } from '../models/Quotation.js';
import { Order } from '../models/Order.js';
import { Workflow } from '../models/Workflow.js';
import { AIActivity } from '../models/AIActivity.js';
import { Notification } from '../models/Notification.js';

const CATEGORIES = [
  {
    name: 'Electronics',
    slug: 'electronics',
    description: 'Audio gear, smart gadgets, chargers, and everyday electronics.',
    icon: 'Cpu',
    accentColor: 'indigo',
    displayOrder: 1,
  },
  {
    name: 'Clothing and Fashion',
    slug: 'clothing-and-fashion',
    description: 'Apparel, ethnic wear, footwear, and lifestyle fashion.',
    icon: 'Shirt',
    accentColor: 'purple',
    displayOrder: 2,
  },
  {
    name: 'Grocery and Food',
    slug: 'grocery-and-food',
    description: 'Fresh produce, daily staples, organic oils, and pantry essentials.',
    icon: 'ShoppingBasket',
    accentColor: 'emerald',
    displayOrder: 3,
  },
  {
    name: 'Mobile and Accessories',
    slug: 'mobile-and-accessories',
    description: 'Earphones, fast chargers, screen guards, and mobile accessories.',
    icon: 'Smartphone',
    accentColor: 'blue',
    displayOrder: 4,
  },
  {
    name: 'Home and Furniture',
    slug: 'home-and-furniture',
    description: 'Home decor, storage solutions, lighting, and compact furniture.',
    icon: 'Sofa',
    accentColor: 'amber',
    displayOrder: 5,
  },
  {
    name: 'Beauty and Personal Care',
    slug: 'beauty-and-personal-care',
    description: 'Skincare, grooming essentials, fragrances, and wellness products.',
    icon: 'Sparkles',
    accentColor: 'pink',
    displayOrder: 6,
  },
  {
    name: 'Sports and Fitness',
    slug: 'sports-and-fitness',
    description: 'Activewear, yoga mats, dumbbells, and outdoor sports equipment.',
    icon: 'Dumbbell',
    accentColor: 'cyan',
    displayOrder: 7,
  },
];

export async function seedIfEmpty() {
  const existingBusinesses = await Business.countDocuments();
  const existingCategories = await Category.countDocuments();

  if (existingCategories === 0) {
    await Category.insertMany(CATEGORIES);
  }

  if (existingBusinesses > 0) {
    return { seeded: false, message: 'Database already contains business data.' };
  }

  console.log('[Seed] Seeding VyapaarAI multi-business demo data...');
  const passwordHash = await bcrypt.hash('DemoPassword123!', 10);

  // 1. Owners
  const ownersData = [
    {
      name: 'Rajesh Sharma',
      email: 'rajesh@abcmobile.in',
      passwordHash,
      role: 'owner',
      businessId: 'abc-mobile-store',
    },
    {
      name: 'Priya Nair',
      email: 'priya@fashionhub.in',
      passwordHash,
      role: 'owner',
      businessId: 'fashion-hub',
    },
    {
      name: 'Amit Kulkarni',
      email: 'amit@freshmart.in',
      passwordHash,
      role: 'owner',
      businessId: 'fresh-mart',
    },
    {
      name: 'Ananya Verma',
      email: 'ananya.customer@example.com',
      passwordHash,
      role: 'customer',
      phone: '+91 98765 43210',
      city: 'Bengaluru',
    },
  ];
  const createdUsers = await User.insertMany(ownersData);
  const createdOwners = createdUsers;
  const demoCustomerUser = createdUsers[3];

  // 2. Businesses
  const businessesData = [
    {
      businessId: 'abc-mobile-store',
      name: 'ABC Mobile Store',
      tagline: 'Smart Audio, Mobile Accessories & Genuine Gadgets',
      description:
        'Trusted local electronics and mobile accessories store offering wholesale & retail audio gear, fast chargers, and wearables with next-day delivery.',
      categories: ['electronics', 'mobile-and-accessories'],
      location: 'Nehru Place, New Delhi',
      address: 'Shop 14, Ground Floor, Nehru Place Market, New Delhi 110019',
      phone: '+91 98101 23456',
      email: 'orders@abcmobile.in',
      brandColor: '#4f46e5',
      status: 'open',
      isFeatured: true,
      isPopular: true,
      popularityScore: 95,
      manualBenchmarkMinutes: 25,
      businessExperience: '1_to_3_years',
      country: 'India',
      state: 'Delhi',
      city: 'New Delhi',
      pinCode: '110019',
      mainGoal: 'increase_sales',
      ownerId: createdOwners[0]._id,
    },
    {
      businessId: 'fashion-hub',
      name: 'Fashion Hub',
      tagline: 'Contemporary Apparel, Ethnic Wear & Everyday Style',
      description:
        'Boutique clothing and lifestyle fashion store serving retail shoppers and bulk corporate/event apparel orders across Bengaluru.',
      categories: ['clothing-and-fashion', 'beauty-and-personal-care'],
      location: 'MG Road, Bengaluru',
      address: '42 Church Street Cross, MG Road, Bengaluru 560001',
      phone: '+91 98450 67890',
      email: 'hello@fashionhub.in',
      brandColor: '#7c3aed',
      status: 'open',
      isFeatured: true,
      isPopular: true,
      popularityScore: 88,
      manualBenchmarkMinutes: 30,
      businessExperience: '3_to_5_years',
      country: 'India',
      state: 'Karnataka',
      city: 'Bengaluru',
      pinCode: '560001',
      mainGoal: 'improve_inventory',
      ownerId: createdOwners[1]._id,
    },
    {
      businessId: 'fresh-mart',
      name: 'Fresh Mart',
      tagline: 'Farm-Fresh Groceries, Staples & Organic Pantry',
      description:
        'Neighborhood grocery and organic food store delivering staples, cold-pressed oils, and seasonal fruits directly to homes and cafes.',
      categories: ['grocery-and-food'],
      location: 'Kothrud, Pune',
      address: 'Plot 7, Paud Road, Kothrud, Pune 411038',
      phone: '+91 97654 32109',
      email: 'care@freshmart.in',
      brandColor: '#2563eb',
      status: 'open',
      isFeatured: true,
      isPopular: false,
      popularityScore: 78,
      manualBenchmarkMinutes: 20,
      businessExperience: 'less_than_6_months',
      country: 'India',
      state: 'Maharashtra',
      city: 'Pune',
      pinCode: '411038',
      mainGoal: 'find_profitable_products',
      ownerId: createdOwners[2]._id,
    },
  ];
  await Business.insertMany(businessesData);

  // 3. Products
  const productsData = [
    // ABC Mobile Store
    {
      businessId: 'abc-mobile-store',
      name: 'Wireless Earphones',
      sku: 'ABC-EAR-01',
      category: 'Audio & Earphones',
      description: 'TWS Bluetooth 5.3 wireless earphones with 30h battery case and ENC mic.',
      price: 500,
      stock: 15,
      lowStockThreshold: 5,
      unit: 'piece',
      isActive: true,
    },
    {
      businessId: 'abc-mobile-store',
      name: 'USB-C 65W Fast Charger',
      sku: 'ABC-CHG-02',
      category: 'Chargers & Cables',
      description: 'GaN 65W dual-port PD fast charger compatible with laptops and smartphones.',
      price: 799,
      stock: 25,
      lowStockThreshold: 5,
      unit: 'piece',
      isActive: true,
    },
    {
      businessId: 'abc-mobile-store',
      name: 'Smartwatch Pro AMOLED',
      sku: 'ABC-WAT-03',
      category: 'Wearables',
      description: '1.43" AMOLED fitness smartwatch with Bluetooth calling and SpO2 tracking.',
      price: 2499,
      stock: 4,
      lowStockThreshold: 5,
      unit: 'piece',
      isActive: true,
    },
    {
      businessId: 'abc-mobile-store',
      name: 'Tempered Glass Screen Guard',
      sku: 'ABC-GLS-04',
      category: 'Accessories',
      description: '9H edge-to-edge oleophobic tempered glass protector pack.',
      price: 199,
      stock: 40,
      lowStockThreshold: 10,
      unit: 'piece',
      isActive: true,
    },
    {
      businessId: 'abc-mobile-store',
      name: 'Portable Bluetooth Speaker',
      sku: 'ABC-SPK-05',
      category: 'Audio & Earphones',
      description: '12W IPX5 splash-proof wireless speaker with deep bass.',
      price: 1499,
      stock: 12,
      lowStockThreshold: 4,
      unit: 'piece',
      isActive: true,
    },
    {
      businessId: 'abc-mobile-store',
      name: 'Neckband Wireless Pro',
      sku: 'ABC-NCK-06',
      category: 'Audio & Earphones',
      description: 'Magnetic sports neckband earphones with fast charge (10 min = 10 hrs).',
      price: 650,
      stock: 20,
      lowStockThreshold: 5,
      unit: 'piece',
      isActive: true,
    },

    // Fashion Hub
    {
      businessId: 'fashion-hub',
      name: 'Cotton Casual Shirt',
      sku: 'FH-SHT-01',
      category: "Men's Wear",
      description: '100% breathable combed cotton button-down shirt in classic indigo.',
      price: 899,
      stock: 22,
      lowStockThreshold: 5,
      unit: 'piece',
      isActive: true,
    },
    {
      businessId: 'fashion-hub',
      name: 'Denim Slim Fit Jeans',
      sku: 'FH-JNS-02',
      category: 'Bottomwear',
      description: 'Stretch comfort mid-rise slim fit denim jeans.',
      price: 1499,
      stock: 14,
      lowStockThreshold: 4,
      unit: 'piece',
      isActive: true,
    },
    {
      businessId: 'fashion-hub',
      name: 'Festive Embroidered Kurta Set',
      sku: 'FH-KRT-03',
      category: 'Ethnic Wear',
      description: 'Handcrafted silk-blend festive kurta with matching churidar.',
      price: 1899,
      stock: 3,
      lowStockThreshold: 5,
      unit: 'set',
      isActive: true,
    },
    {
      businessId: 'fashion-hub',
      name: 'Canvas Everyday Sneakers',
      sku: 'FH-SNK-04',
      category: 'Footwear',
      description: 'Lightweight cushioned sole casual sneakers.',
      price: 1299,
      stock: 16,
      lowStockThreshold: 4,
      unit: 'pair',
      isActive: true,
    },
    {
      businessId: 'fashion-hub',
      name: 'Linen Summer Shirt',
      sku: 'FH-LIN-05',
      category: "Men's Wear",
      description: 'Relaxed fit pure linen shirt ideal for humid weather.',
      price: 999,
      stock: 18,
      lowStockThreshold: 5,
      unit: 'piece',
      isActive: true,
    },

    // Fresh Mart
    {
      businessId: 'fresh-mart',
      name: 'Premium Basmati Rice 5kg',
      sku: 'FM-RIC-01',
      category: 'Staples & Grains',
      description: 'Aged extra-long grain aromatic Himalayan basmati rice.',
      price: 450,
      stock: 30,
      lowStockThreshold: 6,
      unit: 'bag',
      isActive: true,
    },
    {
      businessId: 'fresh-mart',
      name: 'Cold-Pressed Mustard Oil 1L',
      sku: 'FM-OIL-02',
      category: 'Oils & Ghee',
      description: 'Traditional kachi ghani unrefined mustard oil.',
      price: 220,
      stock: 24,
      lowStockThreshold: 5,
      unit: 'bottle',
      isActive: true,
    },
    {
      businessId: 'fresh-mart',
      name: 'Wild Forest Organic Honey 500g',
      sku: 'FM-HNY-03',
      category: 'Organic',
      description: 'Raw unprocessed forest honey with zero added sugar.',
      price: 350,
      stock: 4,
      lowStockThreshold: 5,
      unit: 'jar',
      isActive: true,
    },
    {
      businessId: 'fresh-mart',
      name: 'Alphonso Mango Box (1 Dozen)',
      sku: 'FM-MNG-04',
      category: 'Fresh Fruits',
      description: 'GI-tagged Ratnagiri Devgad Alphonso mangoes, carbide-free.',
      price: 650,
      stock: 12,
      lowStockThreshold: 3,
      unit: 'box',
      isActive: true,
    },
    {
      businessId: 'fresh-mart',
      name: 'Chakki Fresh Whole Wheat Atta 10kg',
      sku: 'FM-ATA-05',
      category: 'Staples & Grains',
      description: 'Stone-ground MP Sharbati whole wheat flour.',
      price: 420,
      stock: 20,
      lowStockThreshold: 5,
      unit: 'bag',
      isActive: true,
    },
  ];

  const insertedProducts = await Product.insertMany(productsData);
  const charger = insertedProducts.find((p) => p.sku === 'ABC-CHG-02');
  const shirt = insertedProducts.find((p) => p.sku === 'FH-SHT-01');
  const rice = insertedProducts.find((p) => p.sku === 'FM-RIC-01');

  // 4. Sample completed workflow & pending workflow so dashboards have initial analytics
  const cust1 = await Customer.create({
    businessId: 'abc-mobile-store',
    name: 'Vikram Mehta',
    phone: '+91 98220 11223',
    email: 'vikram@example.com',
    totalEnquiries: 1,
    totalOrders: 1,
  });

  const sampleQuoteToken1 = crypto.randomBytes(16).toString('hex');
  const sampleTrackToken1 = crypto.randomBytes(16).toString('hex');

  const enq1 = await Enquiry.create({
    businessId: 'abc-mobile-store',
    customerId: cust1._id,
    customerName: cust1.name,
    customerPhone: cust1.phone,
    customerEmail: cust1.email,
    rawMessage: 'Need 3 USB-C 65W Fast Chargers for office team delivery by Friday.',
    conversationHistory: [
      {
        role: 'customer',
        text: 'Need 3 USB-C 65W Fast Chargers for office team delivery by Friday.',
      },
    ],
    extractedData: {
      items: [
        {
          productQuery: 'USB-C 65W Fast Charger',
          matchedProductId: charger._id,
          matchedProductName: charger.name,
          quantity: 3,
        },
      ],
      deliveryPreference: 'Friday delivery',
      deliveryDate: 'Friday',
      notes: 'Office team order',
    },
    status: 'ordered',
    messageHash: 'seed-abc-1',
    trackingToken: sampleTrackToken1,
  });

  const quote1 = await Quotation.create({
    businessId: 'abc-mobile-store',
    quotationNumber: 'QT-ABC-1001',
    enquiryId: enq1._id,
    customerId: cust1._id,
    customerName: cust1.name,
    customerPhone: cust1.phone,
    customerEmail: cust1.email,
    items: [
      {
        productId: charger._id,
        productName: charger.name,
        sku: charger.sku,
        quantity: 3,
        unitPrice: charger.price,
        lineTotal: charger.price * 3,
        availableStockAtQuote: 28,
      },
    ],
    subtotal: charger.price * 3,
    discountType: 'none',
    discountValue: 0,
    discountAmount: 0,
    totalAmount: charger.price * 3,
    deliveryDetails: 'Friday delivery',
    status: 'accepted',
    accessToken: sampleQuoteToken1,
    approvedAt: new Date(Date.now() - 3600 * 1000 * 5),
    acceptedAt: new Date(Date.now() - 3600 * 1000 * 4),
  });

  const order1 = await Order.create({
    businessId: 'abc-mobile-store',
    orderNumber: 'ORD-ABC-1001',
    quotationId: quote1._id,
    enquiryId: enq1._id,
    customerId: cust1._id,
    customerName: cust1.name,
    customerPhone: cust1.phone,
    customerEmail: cust1.email,
    items: [
      {
        productId: charger._id,
        productName: charger.name,
        quantity: 3,
        unitPrice: charger.price,
        lineTotal: charger.price * 3,
      },
    ],
    subtotal: charger.price * 3,
    discountAmount: 0,
    totalAmount: charger.price * 3,
    deliveryDetails: 'Friday delivery',
    status: 'confirmed',
    stockDeducted: true,
    trackingToken: sampleTrackToken1,
    statusHistory: [
      { status: 'confirmed', note: 'Order confirmed & stock deducted atomically.' },
    ],
  });

  const wf1 = await Workflow.create({
    businessId: 'abc-mobile-store',
    enquiryId: enq1._id,
    currentStep: 'completed',
    status: 'completed',
    startedAt: new Date(Date.now() - 3600 * 1000 * 6),
    completedAt: new Date(Date.now() - 3600 * 1000 * 4),
    automatedDurationMs: 4200,
    estimatedManualDurationMs: 25 * 60 * 1000,
    timeSavedMs: 25 * 60 * 1000 - 4200,
    isDemoMode: true,
  });

  enq1.workflowId = wf1._id;
  enq1.quotationId = quote1._id;
  enq1.orderId = order1._id;
  await enq1.save();

  await Notification.create({
    businessId: 'abc-mobile-store',
    orderId: order1._id,
    quotationId: quote1._id,
    enquiryId: enq1._id,
    customerId: cust1._id,
    channel: 'in_app',
    recipient: cust1.phone,
    subject: 'Order Confirmed - ORD-ABC-1001',
    message: 'Hi Vikram, your order ORD-ABC-1001 for 3x USB-C 65W Fast Charger (₹2,397) is confirmed!',
    status: 'sent',
    attempts: 1,
    sentAt: new Date(Date.now() - 3600 * 1000 * 4),
  });

  await AIActivity.insertMany([
    {
      businessId: 'abc-mobile-store',
      workflowId: wf1._id,
      enquiryId: enq1._id,
      agentName: 'Customer Enquiry Agent',
      eventType: 'enquiry_received',
      title: 'Enquiry parsed for 3x USB-C 65W Fast Charger',
      description: 'Extracted product, quantity (3), and Friday delivery requirement.',
      severity: 'info',
      isDemoMode: true,
    },
    {
      businessId: 'abc-mobile-store',
      workflowId: wf1._id,
      enquiryId: enq1._id,
      agentName: 'Inventory Agent',
      eventType: 'inventory_checked',
      title: 'Stock verified: 28 units available',
      description: 'Sufficient stock confirmed for USB-C 65W Fast Charger.',
      severity: 'success',
      isDemoMode: true,
    },
    {
      businessId: 'abc-mobile-store',
      workflowId: wf1._id,
      enquiryId: enq1._id,
      agentName: 'Order Management Agent',
      eventType: 'order_created',
      title: 'Order ORD-ABC-1001 created & stock updated',
      description: 'Stock reduced from 28 to 25 units after owner approval and customer acceptance.',
      severity: 'success',
      isDemoMode: true,
    },
  ]);

  // Sample pending quotation for Fashion Hub (demonstrates Approval Centre immediately)
  const cust2 = await Customer.create({
    businessId: 'fashion-hub',
    name: 'Ananya Verma',
    phone: '+91 98765 43210',
    email: 'ananya.customer@example.com',
    totalEnquiries: 1,
    totalOrders: 0,
  });

  const enq2 = await Enquiry.create({
    businessId: 'fashion-hub',
    customerUserId: demoCustomerUser._id,
    customerId: cust2._id,
    customerName: cust2.name,
    customerPhone: cust2.phone,
    customerEmail: cust2.email,
    rawMessage: 'Hi, I need 4 Cotton Casual Shirts for a team event this Saturday.',
    conversationHistory: [
      {
        role: 'customer',
        text: 'Hi, I need 4 Cotton Casual Shirts for a team event this Saturday.',
      },
    ],
    extractedData: {
      items: [
        {
          productQuery: 'Cotton Casual Shirt',
          matchedProductId: shirt._id,
          matchedProductName: shirt.name,
          quantity: 4,
        },
      ],
      deliveryPreference: 'This Saturday',
      deliveryDate: 'Saturday',
      notes: 'Team event',
    },
    status: 'quoted',
    messageHash: 'seed-fh-1',
    trackingToken: crypto.randomBytes(16).toString('hex'),
  });

  const quote2 = await Quotation.create({
    businessId: 'fashion-hub',
    quotationNumber: 'QT-FH-1001',
    enquiryId: enq2._id,
    customerUserId: demoCustomerUser._id,
    customerId: cust2._id,
    customerName: cust2.name,
    customerPhone: cust2.phone,
    customerEmail: cust2.email,
    items: [
      {
        productId: shirt._id,
        productName: shirt.name,
        sku: shirt.sku,
        quantity: 4,
        unitPrice: shirt.price,
        lineTotal: shirt.price * 4,
        availableStockAtQuote: shirt.stock,
      },
    ],
    subtotal: shirt.price * 4,
    discountType: 'none',
    discountValue: 0,
    discountAmount: 0,
    totalAmount: shirt.price * 4,
    deliveryDetails: 'This Saturday',
    status: 'pending_approval',
    accessToken: crypto.randomBytes(16).toString('hex'),
  });

  const wf2 = await Workflow.create({
    businessId: 'fashion-hub',
    enquiryId: enq2._id,
    currentStep: 'awaiting_owner_approval',
    status: 'paused',
    startedAt: new Date(Date.now() - 1800 * 1000),
    estimatedManualDurationMs: 30 * 60 * 1000,
    stateSnapshot: {
      businessId: 'fashion-hub',
      enquiryId: enq2._id.toString(),
      quotationId: quote2._id.toString(),
    },
    isDemoMode: true,
  });

  enq2.workflowId = wf2._id;
  enq2.quotationId = quote2._id;
  await enq2.save();

  await AIActivity.create({
    businessId: 'fashion-hub',
    workflowId: wf2._id,
    enquiryId: enq2._id,
    agentName: 'Pricing & Quotation Agent',
    eventType: 'waiting_owner_approval',
    title: 'Quotation QT-FH-1001 awaiting owner approval',
    description: '4x Cotton Casual Shirt = ₹3,596. Paused for owner review in Approval Centre.',
    severity: 'warning',
    isDemoMode: true,
  });

  // Sample completed order for Fresh Mart
  const cust3 = await Customer.create({
    businessId: 'fresh-mart',
    name: 'Sneha Joshi',
    phone: '+91 98230 77889',
    email: 'sneha@example.com',
    totalEnquiries: 1,
    totalOrders: 1,
  });

  const enq3 = await Enquiry.create({
    businessId: 'fresh-mart',
    customerId: cust3._id,
    customerName: cust3.name,
    customerPhone: cust3.phone,
    customerEmail: cust3.email,
    rawMessage: 'Please send 2 bags of Premium Basmati Rice 5kg tomorrow morning.',
    extractedData: {
      items: [
        {
          productQuery: 'Premium Basmati Rice 5kg',
          matchedProductId: rice._id,
          matchedProductName: rice.name,
          quantity: 2,
        },
      ],
      deliveryPreference: 'Tomorrow morning',
      deliveryDate: 'Tomorrow',
    },
    status: 'ordered',
    messageHash: 'seed-fm-1',
    trackingToken: crypto.randomBytes(16).toString('hex'),
  });

  const quote3 = await Quotation.create({
    businessId: 'fresh-mart',
    quotationNumber: 'QT-FM-1001',
    enquiryId: enq3._id,
    customerId: cust3._id,
    customerName: cust3.name,
    customerPhone: cust3.phone,
    customerEmail: cust3.email,
    items: [
      {
        productId: rice._id,
        productName: rice.name,
        sku: rice.sku,
        quantity: 2,
        unitPrice: rice.price,
        lineTotal: rice.price * 2,
        availableStockAtQuote: 32,
      },
    ],
    subtotal: rice.price * 2,
    totalAmount: rice.price * 2,
    deliveryDetails: 'Tomorrow morning',
    status: 'accepted',
    accessToken: crypto.randomBytes(16).toString('hex'),
    approvedAt: new Date(Date.now() - 7200 * 1000),
    acceptedAt: new Date(Date.now() - 6900 * 1000),
  });

  const order3 = await Order.create({
    businessId: 'fresh-mart',
    orderNumber: 'ORD-FM-1001',
    quotationId: quote3._id,
    enquiryId: enq3._id,
    customerId: cust3._id,
    customerName: cust3.name,
    customerPhone: cust3.phone,
    customerEmail: cust3.email,
    items: [
      {
        productId: rice._id,
        productName: rice.name,
        quantity: 2,
        unitPrice: rice.price,
        lineTotal: rice.price * 2,
      },
    ],
    subtotal: rice.price * 2,
    discountAmount: 0,
    totalAmount: rice.price * 2,
    deliveryDetails: 'Tomorrow morning',
    status: 'delivered',
    stockDeducted: true,
    trackingToken: enq3.trackingToken,
    statusHistory: [
      { status: 'confirmed', note: 'Order confirmed.' },
      { status: 'delivered', note: 'Delivered to customer.' },
    ],
  });

  const wf3 = await Workflow.create({
    businessId: 'fresh-mart',
    enquiryId: enq3._id,
    currentStep: 'completed',
    status: 'completed',
    startedAt: new Date(Date.now() - 7500 * 1000),
    completedAt: new Date(Date.now() - 6900 * 1000),
    automatedDurationMs: 3600,
    estimatedManualDurationMs: 20 * 60 * 1000,
    timeSavedMs: 20 * 60 * 1000 - 3600,
    isDemoMode: true,
  });

  enq3.workflowId = wf3._id;
  enq3.quotationId = quote3._id;
  enq3.orderId = order3._id;
  await enq3.save();

  // 5. Historical multi-week orders for realistic Moving Average forecasting, Analytics & RAG
  const earphone = insertedProducts.find((p) => p.sku === 'ABC-EAR-01');
  const speaker = insertedProducts.find((p) => p.sku === 'ABC-SPK-05');
  const neckband = insertedProducts.find((p) => p.sku === 'ABC-NCK-06');
  const smartwatch = insertedProducts.find((p) => p.sku === 'ABC-WAT-03');
  const jeans = insertedProducts.find((p) => p.sku === 'FH-JNS-02');
  const kurta = insertedProducts.find((p) => p.sku === 'FH-KRT-03');
  const sneakers = insertedProducts.find((p) => p.sku === 'FH-SNK-04');

  const historicalSpecs = [
    {
      businessId: 'abc-mobile-store',
      daysAgo: 26,
      customerName: 'Rohan Kapoor',
      customerPhone: '+91 98102 33445',
      product: earphone,
      qty: 6,
      quoteNum: 'QT-ABC-0991',
      orderNum: 'ORD-ABC-0991',
      status: 'delivered',
    },
    {
      businessId: 'abc-mobile-store',
      daysAgo: 19,
      customerName: 'Neha Singh',
      customerPhone: '+91 98103 44556',
      product: charger,
      qty: 5,
      quoteNum: 'QT-ABC-0992',
      orderNum: 'ORD-ABC-0992',
      status: 'delivered',
    },
    {
      businessId: 'abc-mobile-store',
      daysAgo: 13,
      customerName: 'Arjun Malhotra',
      customerPhone: '+91 98104 55667',
      product: earphone,
      qty: 8,
      quoteNum: 'QT-ABC-0993',
      orderNum: 'ORD-ABC-0993',
      status: 'delivered',
    },
    {
      businessId: 'abc-mobile-store',
      daysAgo: 8,
      customerName: 'Ananya Verma',
      customerPhone: '+91 98765 43210',
      customerEmail: 'ananya.customer@example.com',
      customerUserId: demoCustomerUser._id,
      product: speaker,
      qty: 3,
      quoteNum: 'QT-ABC-0994',
      orderNum: 'ORD-ABC-0994',
      status: 'shipped',
    },
    {
      businessId: 'abc-mobile-store',
      daysAgo: 4,
      customerName: 'Deepak Gupta',
      customerPhone: '+91 98105 66778',
      product: smartwatch,
      qty: 2,
      quoteNum: 'QT-ABC-0995',
      orderNum: 'ORD-ABC-0995',
      status: 'confirmed',
    },
    {
      businessId: 'abc-mobile-store',
      daysAgo: 2,
      customerName: 'Pooja Bhatia',
      customerPhone: '+91 98106 77889',
      product: neckband,
      qty: 4,
      quoteNum: 'QT-ABC-0996',
      orderNum: 'ORD-ABC-0996',
      status: 'packed',
    },
    {
      businessId: 'fashion-hub',
      daysAgo: 24,
      customerName: 'Meera Iyer',
      customerPhone: '+91 98451 11223',
      product: shirt,
      qty: 6,
      quoteNum: 'QT-FH-0991',
      orderNum: 'ORD-FH-0991',
      status: 'delivered',
    },
    {
      businessId: 'fashion-hub',
      daysAgo: 16,
      customerName: 'Siddharth Rao',
      customerPhone: '+91 98452 22334',
      product: jeans,
      qty: 4,
      quoteNum: 'QT-FH-0992',
      orderNum: 'ORD-FH-0992',
      status: 'delivered',
    },
    {
      businessId: 'fashion-hub',
      daysAgo: 9,
      customerName: 'Kavita Shetty',
      customerPhone: '+91 98453 33445',
      product: kurta,
      qty: 3,
      quoteNum: 'QT-FH-0993',
      orderNum: 'ORD-FH-0993',
      status: 'delivered',
    },
    {
      businessId: 'fashion-hub',
      daysAgo: 3,
      customerName: 'Rohan Desai',
      customerPhone: '+91 98454 44556',
      product: sneakers,
      qty: 5,
      quoteNum: 'QT-FH-0994',
      orderNum: 'ORD-FH-0994',
      status: 'confirmed',
    },
  ];

  for (const spec of historicalSpecs) {
    const dt = new Date(Date.now() - spec.daysAgo * 24 * 3600 * 1000);
    const hCust = await Customer.create({
      businessId: spec.businessId,
      name: spec.customerName,
      phone: spec.customerPhone,
      email: spec.customerEmail || '',
      totalEnquiries: 1,
      totalOrders: 1,
      lastInteractionAt: dt,
    });
    const hToken = crypto.randomBytes(16).toString('hex');
    const hEnq = await Enquiry.create({
      businessId: spec.businessId,
      customerUserId: spec.customerUserId || undefined,
      customerId: hCust._id,
      customerName: spec.customerName,
      customerPhone: spec.customerPhone,
      customerEmail: spec.customerEmail || '',
      rawMessage: `Need ${spec.qty} ${spec.product.name} for delivery.`,
      extractedData: {
        items: [
          {
            productQuery: spec.product.name,
            matchedProductId: spec.product._id,
            matchedProductName: spec.product.name,
            quantity: spec.qty,
          },
        ],
        deliveryPreference: 'Standard delivery',
        deliveryDate: 'Standard',
      },
      status: 'ordered',
      messageHash: `seed-${spec.orderNum}`,
      trackingToken: hToken,
      createdAt: dt,
      updatedAt: dt,
    });
    const total = spec.product.price * spec.qty;
    const hQuote = await Quotation.create({
      businessId: spec.businessId,
      quotationNumber: spec.quoteNum,
      enquiryId: hEnq._id,
      customerUserId: spec.customerUserId || undefined,
      customerId: hCust._id,
      customerName: spec.customerName,
      customerPhone: spec.customerPhone,
      customerEmail: spec.customerEmail || '',
      items: [
        {
          productId: spec.product._id,
          productName: spec.product.name,
          sku: spec.product.sku,
          quantity: spec.qty,
          unitPrice: spec.product.price,
          lineTotal: total,
          availableStockAtQuote: spec.product.stock + spec.qty,
        },
      ],
      subtotal: total,
      totalAmount: total,
      deliveryDetails: 'Standard delivery',
      status: 'accepted',
      accessToken: crypto.randomBytes(16).toString('hex'),
      approvedAt: dt,
      acceptedAt: dt,
      createdAt: dt,
      updatedAt: dt,
    });
    const hOrder = await Order.create({
      businessId: spec.businessId,
      orderNumber: spec.orderNum,
      quotationId: hQuote._id,
      enquiryId: hEnq._id,
      customerUserId: spec.customerUserId || undefined,
      customerId: hCust._id,
      customerName: spec.customerName,
      customerPhone: spec.customerPhone,
      customerEmail: spec.customerEmail || '',
      items: [
        {
          productId: spec.product._id,
          productName: spec.product.name,
          quantity: spec.qty,
          unitPrice: spec.product.price,
          lineTotal: total,
        },
      ],
      subtotal: total,
      discountAmount: 0,
      totalAmount: total,
      deliveryDetails: 'Standard delivery',
      status: spec.status,
      stockDeducted: true,
      trackingToken: hToken,
      statusHistory: [{ status: spec.status, note: 'Historical order record.', timestamp: dt }],
      createdAt: dt,
      updatedAt: dt,
    });
    hEnq.quotationId = hQuote._id;
    hEnq.orderId = hOrder._id;
    await hEnq.save();
  }

  console.log('[Seed] Demo data seeded successfully for ABC Mobile Store, Fashion Hub, and Fresh Mart.');

  // Trigger RAG sync to generate embeddings
  try {
    const { syncBusinessRAGIndex } = await import('../services/ragService.js');
    console.log('[Seed] Syncing RAG index (generating embeddings)...');
    const businessIds = ['abc-mobile-store', 'fashion-hub', 'fresh-mart'];
    for (const businessId of businessIds) {
      const result = await syncBusinessRAGIndex(businessId, { forceReembed: false });
      console.log(`[Seed] ${businessId}: synced=${result.syncedCount}, embedded=${result.embeddedNowCount}`);
      if (result.embeddingError) {
        console.error(`[Seed] ${businessId} embedding error:`, result.embeddingError);
      }
    }
  } catch (ragErr) {
    console.warn('[Seed] RAG sync failed (continuing):', ragErr.message);
  }

  return { seeded: true, message: 'Seeded 3 businesses, 7 categories, 16 products, and sample workflows.' };
}

// Allow running directly via `npm run seed`
if (process.argv[1] && process.argv[1].endsWith('seedData.js')) {
  import('dotenv/config').then(async () => {
    const { connectDatabase, disconnectDatabase } = await import('../config/db.js');
    await connectDatabase();
    const result = await seedIfEmpty();
    console.log(result);
    await disconnectDatabase();
    process.exit(0);
  });
}
