import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { Business } from '../models/Business.js';
import { signAuthToken, requireAnyAuth } from '../middleware/auth.js';

const router = express.Router();

const EXPERIENCE_VALUES = [
  'planning',
  'less_than_6_months',
  '6_months_to_1_year',
  '1_to_3_years',
  '3_to_5_years',
  'more_than_5_years',
];

const GOAL_VALUES = [
  'increase_sales',
  'improve_inventory',
  'reduce_expenses',
  'find_profitable_products',
  'expand',
];

const ownerRegisterSchema = z.object({
  ownerName: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  businessName: z.string().min(2).max(100),
  categories: z.array(z.string().min(1)).min(1),
  businessExperience: z.enum(EXPERIENCE_VALUES).optional().default('planning'),
  country: z.string().min(2).max(80).optional().default('India'),
  state: z.string().max(80).optional().default(''),
  city: z.string().max(80).optional().default(''),
  pinCode: z.string().max(20).optional().default(''),
  mainGoal: z.enum(GOAL_VALUES).optional().default('increase_sales'),
  location: z.string().max(120).optional().default(''),
  phone: z.string().optional().default(''),
  tagline: z.string().optional().default(''),
  description: z.string().optional().default(''),
});

const customerRegisterSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  phone: z.string().max(30).optional().default(''),
  city: z.string().max(80).optional().default(''),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function slugifyBusinessId(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

// Business Owner Registration
router.post('/register', async (req, res, next) => {
  try {
    const parsed = ownerRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid registration details', details: parsed.error.flatten() });
    }

    const {
      ownerName,
      email,
      password,
      businessName,
      categories,
      businessExperience,
      country,
      state,
      city,
      pinCode,
      mainGoal,
      location,
      phone,
      tagline,
      description,
    } = parsed.data;

    const derivedLocation =
      location?.trim() || [city, state, country].filter((x) => x && x.trim()).join(', ') || 'India';

    if (!derivedLocation) {
      return res.status(400).json({ error: 'Please provide your city, state, or location.' });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    let baseSlug = slugifyBusinessId(businessName) || 'vyapaar-store';
    let businessId = baseSlug;
    let counter = 1;
    while (await Business.exists({ businessId })) {
      businessId = `${baseSlug}-${counter++}`;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: ownerName,
      email: email.toLowerCase(),
      passwordHash,
      role: 'owner',
      businessId,
      phone,
      city,
    });

    const business = await Business.create({
      businessId,
      name: businessName,
      tagline: tagline || `Welcome to ${businessName}`,
      description: description || `${businessName} located in ${derivedLocation}.`,
      categories: categories.map((c) => c.toLowerCase()),
      location: derivedLocation,
      country,
      state,
      city,
      pinCode,
      businessExperience,
      mainGoal,
      phone,
      email: email.toLowerCase(),
      status: 'open',
      isFeatured: false,
      isPopular: false,
      popularityScore: 60,
      ownerId: user._id,
    });

    const token = signAuthToken(user);
    return res.status(201).json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        businessId: user.businessId,
      },
      business,
    });
  } catch (err) {
    return next(err);
  }
});

// Business Owner Login
router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please provide a valid email and password.' });
    }

    const { email, password } = parsed.data;
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (!['owner', 'staff'].includes(user.role)) {
      return res.status(403).json({
        error: 'This account is registered as a Customer. Please sign in through the Customer Portal.',
      });
    }

    const business = await Business.findOne({ businessId: user.businessId }).lean();
    const token = signAuthToken(user);

    return res.json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        businessId: user.businessId,
      },
      business,
    });
  } catch (err) {
    return next(err);
  }
});

// Customer Registration
router.post('/customer/register', async (req, res, next) => {
  try {
    const parsed = customerRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid customer registration details', details: parsed.error.flatten() });
    }

    const { name, email, password, phone, city } = parsed.data;
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      role: 'customer',
      phone,
      city,
    });

    const token = signAuthToken(user);
    return res.status(201).json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        city: user.city,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// Customer Login
router.post('/customer/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please provide a valid email and password.' });
    }

    const { email, password } = parsed.data;
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.role !== 'customer') {
      return res.status(403).json({
        error: 'This is a Business Owner account. Please sign in through the Business Owner Login.',
      });
    }

    const token = signAuthToken(user);
    return res.json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        city: user.city,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAnyAuth, async (req, res, next) => {
  try {
    const business =
      req.user.role !== 'customer' && req.businessId
        ? await Business.findOne({ businessId: req.businessId }).lean()
        : null;
    return res.json({ user: req.user, business });
  } catch (err) {
    return next(err);
  }
});

router.get('/demo-accounts', async (req, res) => {
  res.json({
    accounts: [
      {
        businessId: 'abc-mobile-store',
        businessName: 'ABC Mobile Store',
        category: 'Electronics & Mobile',
        experience: '1–3 years (Growing)',
        ownerName: 'Rajesh Sharma',
        email: 'rajesh@abcmobile.in',
        password: 'DemoPassword123!',
      },
      {
        businessId: 'fashion-hub',
        businessName: 'Fashion Hub',
        category: 'Clothing and Fashion',
        experience: '3–5 years (Established)',
        ownerName: 'Priya Nair',
        email: 'priya@fashionhub.in',
        password: 'DemoPassword123!',
      },
      {
        businessId: 'fresh-mart',
        businessName: 'Fresh Mart',
        category: 'Grocery and Food',
        experience: 'Less than 6 months (New)',
        ownerName: 'Amit Kulkarni',
        email: 'amit@freshmart.in',
        password: 'DemoPassword123!',
      },
    ],
    demoCustomer: {
      name: 'Ananya Verma',
      email: 'ananya.customer@example.com',
      password: 'DemoPassword123!',
    },
  });
});

export default router;
